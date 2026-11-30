import { createClient } from '@neon/neon-js';
import { useSyncExternalStore } from 'react';

/**
 * Neon client: Managed Better Auth (Google sign-in) + Data API (D23).
 * The URLs are public; access is enforced by RLS in the database.
 */
export const neon = createClient({
  auth: { url: import.meta.env.VITE_NEON_AUTH_URL },
  dataApi: { url: import.meta.env.VITE_NEON_DATA_API_URL },
});

export interface Account {
  id: string;
  name: string;
  email: string;
  image: string | null;
}

/**
 * The signed-in account is cached on the device so the app opens offline in the gym.
 * The server session is only needed for syncing.
 */
const ACCOUNT_KEY = 'account';
const listeners = new Set<() => void>();
let cached: Account | null = readAccount();

function readAccount(): Account | null {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function setAccount(account: Account | null) {
  if (account) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
  else localStorage.removeItem(ACCOUNT_KEY);
  cached = account;
  listeners.forEach((l) => l());
}

export function getAccount(): Account | null {
  return cached;
}

export function useAccount(): Account | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => cached,
  );
}

export type SessionState = 'unknown' | 'active' | 'missing';
let sessionState: SessionState = 'unknown';
const sessionListeners = new Set<() => void>();

function setSessionState(s: SessionState) {
  sessionState = s;
  sessionListeners.forEach((l) => l());
}

/** Whether the server session is usable for sync ("missing" = must sign in again to sync). */
export function useSessionState(): SessionState {
  return useSyncExternalStore(
    (cb) => {
      sessionListeners.add(cb);
      return () => sessionListeners.delete(cb);
    },
    () => sessionState,
  );
}

/**
 * Checks the server session (also completes the OAuth redirect) and returns a JWT for the Data API.
 * Returns null when offline or signed out. Never clears the cached account by itself,
 * so a network problem can't lock the user out of their local data.
 */
export async function refreshSession(): Promise<string | null> {
  if (!navigator.onLine) return null;
  try {
    const { data } = await neon.auth.getSession();
    const user = data?.user;
    const token = data?.session?.token ?? null;
    if (!user || !token) {
      setSessionState('missing');
      return null;
    }
    const current = getAccount();
    const next: Account = { id: user.id, name: user.name ?? '', email: user.email ?? '', image: user.image ?? null };
    if (!current || current.id !== next.id || current.name !== next.name || current.image !== next.image) {
      setAccount(next);
    }
    setSessionState('active');
    return token;
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<void> {
  await neon.auth.signIn.social({
    provider: 'google',
    callbackURL: `${window.location.origin}${import.meta.env.BASE_URL}`,
  });
}

/** Signs out on the server (best effort) and forgets the account on this device. */
export async function signOutEverywhere(): Promise<void> {
  try {
    if (navigator.onLine) await neon.auth.signOut();
  } finally {
    setAccount(null);
    setSessionState('unknown');
  }
}
