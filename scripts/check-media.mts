/**
 * Hourly availability check for the ad-free video sources (D32).
 * Runs in GitHub Actions (.github/workflows/media-status.yml) with Node 24, which runs TypeScript directly.
 *
 *   node scripts/check-media.mts <output.json>
 *
 * For each Piped / Invidious instance it resolves a few real catalog videos and downloads the first
 * 64 KB of each file. The output lists the working instances (fastest first) and the provider order the
 * app should try: every provider with a working instance, then YouTube. A provider that recovers moves
 * back up on the next run.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolveStream, type ProxyProvider } from '../app/src/streams.ts';

const root = new URL('../', import.meta.url);
const sources = JSON.parse(readFileSync(new URL('app/data/media-sources.json', root), 'utf8')) as {
  order: string[];
  piped: string[];
  invidious: string[];
};
const exercises = JSON.parse(readFileSync(new URL('app/data/exercises.json', root), 'utf8')) as { youtube_id?: string }[];

const SAMPLE_SIZE = 2;
const KEEP = 3;
const MAX_CANDIDATES = 15;
const TIMEOUT_MS = 20_000;

async function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await run(ctrl.signal);
  } finally {
    clearTimeout(timer);
  }
}

/** Public instance lists, added after our own list. A list that cannot be read is skipped. */
async function discovered(provider: ProxyProvider): Promise<string[]> {
  try {
    if (provider === 'piped') {
      const list = await withTimeout(async (signal) =>
        (await (await fetch('https://piped-instances.kavin.rocks/', { signal })).json()) as { api_url: string }[],
      );
      return list.map((i) => i.api_url);
    }
    const list = await withTimeout(async (signal) =>
      (await (await fetch('https://api.invidious.io/instances.json?sort_by=health', { signal })).json()) as [
        string,
        { type: string; uri: string },
      ][],
    );
    return list.filter(([, i]) => i.type === 'https').map(([, i]) => i.uri);
  } catch (err) {
    console.log(`${provider}: public instance list unavailable (${(err as Error).message})`);
    return [];
  }
}

function sampleVideos(): string[] {
  const ids = exercises.map((e) => e.youtube_id).filter((id): id is string => !!id);
  const picked = new Set<string>();
  while (picked.size < Math.min(SAMPLE_SIZE, ids.length)) picked.add(ids[Math.floor(Math.random() * ids.length)]);
  return [...picked];
}

/** Resolves every sample video and reads the start of its file. Returns the total time, or throws. */
async function check(provider: ProxyProvider, instance: string, videos: string[]): Promise<number> {
  const started = Date.now();
  for (const id of videos) {
    await withTimeout(async (signal) => {
      const url = await resolveStream(provider, instance, id, signal);
      const res = await fetch(url, { signal, headers: { Range: 'bytes=0-65535' } });
      const type = res.headers.get('content-type') ?? '';
      if (res.status !== 200 && res.status !== 206) throw new Error(`file HTTP ${res.status}`);
      if (!type.startsWith('video/') && !type.startsWith('application/octet-stream')) throw new Error(`file type ${type}`);
      await res.arrayBuffer();
    });
  }
  return Date.now() - started;
}

async function checkProvider(provider: ProxyProvider, videos: string[]): Promise<string[]> {
  const candidates = [...new Set([...sources[provider], ...(await discovered(provider))].map((u) => u.replace(/\/+$/, '')))]
    .slice(0, MAX_CANDIDATES);
  const results = await Promise.all(
    candidates.map(async (instance) => {
      try {
        const ms = await check(provider, instance, videos);
        console.log(`  ok   ${provider} ${instance} (${ms} ms)`);
        return { instance, ms };
      } catch (err) {
        console.log(`  fail ${provider} ${instance}: ${(err as Error).message}`);
        return null;
      }
    }),
  );
  return results
    .filter((r): r is { instance: string; ms: number } => r !== null)
    .sort((a, b) => a.ms - b.ms)
    .slice(0, KEEP)
    .map((r) => r.instance);
}

const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/check-media.mts <output.json>');

const videos = sampleVideos();
console.log(`Sample videos: ${videos.join(', ')}`);
const [piped, invidious] = await Promise.all([checkProvider('piped', videos), checkProvider('invidious', videos)]);
const working: Record<ProxyProvider, string[]> = { piped, invidious };
const order = [...(sources.order.filter((p) => p !== 'youtube' && working[p as ProxyProvider]?.length)), 'youtube'];

const status = { checked_at: new Date().toISOString(), order, piped, invidious, sample_videos: videos };
writeFileSync(out, JSON.stringify(status, null, 2) + '\n');
console.log(`Order: ${order.join(' → ')}`);
