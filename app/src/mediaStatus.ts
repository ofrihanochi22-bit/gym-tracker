import sources from '../data/media-sources.json';
import type { Provider, ProxyProvider } from './streams';

/**
 * Which video source to try first (D32). The hourly check publishes media-status.json to the `status`
 * branch; the app reads it at most once an hour, keeps the last copy on the device, and falls back to
 * the defaults in data/media-sources.json.
 */
const STATUS_URL = 'https://raw.githubusercontent.com/ofrihanochi22-bit/gym-tracker/status/media-status.json';
const STORAGE_KEY = 'media-status';
const MAX_AGE_MS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 3000;
/** Instances tried per provider before moving to the next provider, so a bad hour costs seconds, not minutes. */
const PER_PROVIDER = 2;

export interface MediaStatus {
  order: Provider[];
  piped: string[];
  invidious: string[];
}

interface StoredStatus extends MediaStatus {
  fetched_at: number;
}

const PROVIDERS: Provider[] = ['piped', 'invidious', 'youtube'];

const DEFAULT_STATUS: MediaStatus = {
  order: sources.order.filter((p): p is Provider => PROVIDERS.includes(p as Provider)),
  piped: sources.piped.slice(0, PER_PROVIDER),
  invidious: sources.invidious.slice(0, PER_PROVIDER),
};

function isStatus(v: unknown): v is MediaStatus {
  const s = v as MediaStatus;
  const urls = (a: unknown) => Array.isArray(a) && a.every((u) => typeof u === 'string' && u.startsWith('https://'));
  return (
    !!s && Array.isArray(s.order) && s.order.every((p) => PROVIDERS.includes(p)) && urls(s.piped) && urls(s.invidious)
  );
}

function readStored(): StoredStatus | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as StoredStatus | null;
    return v && isStatus(v) && typeof v.fetched_at === 'number' ? v : null;
  } catch {
    return null;
  }
}

let pending: Promise<MediaStatus> | null = null;

async function load(): Promise<MediaStatus> {
  const stored = readStored();
  if (stored && Date.now() - stored.fetched_at < MAX_AGE_MS) return stored;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch(STATUS_URL, { cache: 'no-store', signal: ctrl.signal }).finally(() => clearTimeout(timer));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json: unknown = await res.json();
    if (!isStatus(json)) throw new Error('bad status file');
    const fresh: StoredStatus = { order: json.order, piped: json.piped, invidious: json.invidious, fetched_at: Date.now() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    return fresh;
  } catch {
    return stored ?? DEFAULT_STATUS;
  }
}

export function getMediaStatus(): Promise<MediaStatus> {
  pending ??= load().finally(() => setTimeout(() => (pending = null), MAX_AGE_MS));
  return pending;
}

/** Instances that failed in this app session; skipped for the next videos. */
const failedThisSession = new Set<string>();

export interface Candidate {
  provider: ProxyProvider;
  instance: string;
}

export function markFailed(c: Candidate): void {
  failedThisSession.add(`${c.provider} ${c.instance}`);
}

/** Ad-free sources to try in order. YouTube is always the last resort and is not listed. */
export function candidatesFrom(status: MediaStatus): Candidate[] {
  const out: Candidate[] = [];
  for (const provider of status.order) {
    if (provider === 'youtube') break;
    status[provider]
      .filter((instance) => !failedThisSession.has(`${provider} ${instance}`))
      .slice(0, PER_PROVIDER)
      .forEach((instance) => out.push({ provider, instance }));
  }
  return out;
}
