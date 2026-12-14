import { useEffect, useState } from 'react';
import { useOnline } from '../offline';
import { candidatesFrom, getMediaStatus, markFailed, type Candidate } from '../mediaStatus';
import { resolveStream } from '../streams';

/** Time to get a file link from an instance, and then for the file to start loading. */
const RESOLVE_TIMEOUT_MS = 4000;
const LOAD_TIMEOUT_MS = 6000;
/** Longest wait for any ad-free source before falling back to YouTube. */
const TOTAL_BUDGET_MS = 9000;

type Phase =
  | { kind: 'poster' }
  | { kind: 'trying'; candidates: Candidate[]; index: number; url: string | null; loaded: boolean }
  | { kind: 'youtube' };

/**
 * Short tutorial video inside the app (D27). Shows only a thumbnail until tapped, so nothing is
 * downloaded unless the user asks for the video. On tap it tries the ad-free sources in the order
 * from the hourly check (D32): Piped, then Invidious, each as a plain <video>. If none starts within
 * a few seconds, it falls back to the regular YouTube player (which may show ads).
 */
export default function YouTubeDemo({ videoId, title }: { videoId: string; title: string }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'poster' });
  const online = useOnline();

  // A new exercise (same screen, new video) starts again from the thumbnail.
  useEffect(() => setPhase({ kind: 'poster' }), [videoId]);

  const next = (failed?: Candidate) => {
    if (failed) markFailed(failed);
    setPhase((p) => {
      if (p.kind !== 'trying') return p;
      const index = p.index + 1;
      return index < p.candidates.length ? { ...p, index, url: null, loaded: false } : { kind: 'youtube' };
    });
  };

  const trying = phase.kind === 'trying' ? phase : null;
  const current = trying ? trying.candidates[trying.index] : null;

  // Overall budget: when every source is slow, the user should not wait more than a few seconds.
  const attempt = trying?.candidates;
  useEffect(() => {
    if (!attempt?.length) return;
    const timer = setTimeout(
      () => setPhase((p) => (p.kind === 'trying' && p.candidates === attempt && !p.loaded ? { kind: 'youtube' } : p)),
      TOTAL_BUDGET_MS,
    );
    return () => clearTimeout(timer);
  }, [attempt]);

  // Step 1: ask the current instance for a direct file link.
  useEffect(() => {
    if (!trying || !current || trying.url) return;
    let cancelled = false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), RESOLVE_TIMEOUT_MS);
    resolveStream(current.provider, current.instance, videoId, ctrl.signal)
      .then((url) => {
        if (!cancelled) setPhase((p) => (p.kind === 'trying' && p.index === trying.index ? { ...p, url } : p));
      })
      .catch(() => {
        // A timeout counts as a failure; leaving the screen does not.
        if (!cancelled) next(current);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      cancelled = true;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [trying?.index, trying?.url, current, videoId]);

  // Step 2: the file must start loading in time (loadedmetadata or error ends the wait).
  useEffect(() => {
    if (!trying?.url || trying.loaded || !current) return;
    const timer = setTimeout(() => next(current), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [trying?.url, trying?.loaded]);

  const start = async () => {
    setPhase({ kind: 'trying', candidates: [], index: 0, url: null, loaded: false });
    const candidates = candidatesFrom(await getMediaStatus());
    setPhase(candidates.length ? { kind: 'trying', candidates, index: 0, url: null, loaded: false } : { kind: 'youtube' });
  };

  if (!online) return <p className="yt yt--offline muted">סרטון ההדרכה זמין רק עם חיבור לאינטרנט.</p>;

  if (phase.kind === 'youtube') {
    return (
      <div className="yt">
        <iframe
          className="yt__frame"
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0`}
          title={`סרטון הדרכה: ${title}`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </div>
    );
  }

  const poster = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  if (trying?.url && current) {
    return (
      <div className="yt">
        <video
          key={trying.url}
          className="yt__frame"
          src={trying.url}
          poster={poster}
          title={`סרטון הדרכה: ${title}`}
          controls
          autoPlay
          playsInline
          preload="auto"
          onLoadedMetadata={() => setPhase((p) => (p.kind === 'trying' ? { ...p, loaded: true } : p))}
          onError={() => next(current)}
        />
        {!trying.loaded && <span className="yt__status">טוען סרטון…</span>}
      </div>
    );
  }

  const loading = phase.kind === 'trying';
  return (
    <button
      type="button"
      className="yt yt__poster"
      onClick={start}
      disabled={loading}
      aria-label={`הפעל סרטון הדרכה: ${title}`}
    >
      <img src={poster} alt="" loading="lazy" />
      {loading ? <span className="yt__status">טוען סרטון…</span> : <span className="yt__play" aria-hidden="true">▶</span>}
      <span className="yt__caption">סרטון הדרכה (באנגלית)</span>
    </button>
  );
}
