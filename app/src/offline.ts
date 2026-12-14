import { useEffect, useState } from 'react';
import { exercises, mediaUrls, warmupMoves } from './catalog';

/** Must match the runtime cache name in vite.config.ts. */
const MEDIA_CACHE = 'exercise-media-v1';

/** Asks the browser not to evict our IndexedDB data under storage pressure (local-first data). */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    // Not supported – data still works, it is just not protected from eviction.
  }
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

function allMediaUrls(): string[] {
  const ids = new Set([...exercises.map((e) => e.media_id), ...warmupMoves.map((m) => m.media_id)]);
  return [...ids].flatMap((id) => mediaUrls(id));
}

export interface MediaCacheStatus {
  cached: number;
  total: number;
}

export async function getMediaCacheStatus(): Promise<MediaCacheStatus> {
  const urls = allMediaUrls();
  if (!('caches' in window)) return { cached: 0, total: urls.length };
  const cache = await caches.open(MEDIA_CACHE);
  const hits = await Promise.all(urls.map((u) => cache.match(u)));
  return { cached: hits.filter(Boolean).length, total: urls.length };
}

/** Downloads every demo image into the cache so the whole catalog works offline in the gym. */
export async function downloadAllMedia(onProgress: (status: MediaCacheStatus) => void): Promise<MediaCacheStatus> {
  const urls = allMediaUrls();
  const cache = await caches.open(MEDIA_CACHE);
  let cached = 0;
  const queue = [...urls];
  const worker = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      try {
        if (!(await cache.match(url))) {
          const res = await fetch(url, { mode: 'cors' });
          if (res.ok) await cache.put(url, res);
          else continue;
        }
        cached++;
        onProgress({ cached, total: urls.length });
      } catch {
        // Network error: leave this one for the next attempt.
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return { cached, total: urls.length };
}

// ---- Install prompt (Android/desktop Chrome; iOS needs manual "Add to Home Screen") ----

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const INSTALL_EVENT = 'install-availability';

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e as BeforeInstallPromptEvent;
  window.dispatchEvent(new Event(INSTALL_EVENT));
});
window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  window.dispatchEvent(new Event(INSTALL_EVENT));
});

export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function isIos(): boolean {
  // iPadOS Safari reports a Mac user agent; touch support tells it apart.
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

export function isAndroid(): boolean {
  return /android/i.test(navigator.userAgent);
}

export function useInstallPrompt() {
  const [canInstall, setCanInstall] = useState(deferredPrompt !== null);
  useEffect(() => {
    const update = () => setCanInstall(deferredPrompt !== null);
    window.addEventListener(INSTALL_EVENT, update);
    return () => window.removeEventListener(INSTALL_EVENT, update);
  }, []);
  const install = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    setCanInstall(false);
  };
  return { canInstall, install };
}
