/**
 * Turns a YouTube id into a direct, ad-free MP4 link through Piped or Invidious (D32).
 * Shared by the app (YouTubeDemo) and the hourly check (scripts/check-media.mts), so it has
 * no imports and uses only `fetch`.
 */

export type Provider = 'piped' | 'invidious' | 'youtube';
export type ProxyProvider = Exclude<Provider, 'youtube'>;

interface PipedStream { url: string; mimeType?: string; videoOnly?: boolean; quality?: string; height?: number }
interface InvidiousStream { url: string; type?: string; qualityLabel?: string; resolution?: string }

/** "720p" / "360p60" → 720 / 360; anything else → 0. */
function heightOf(label: string | undefined): number {
  const m = /(\d{3,4})p/.exec(label ?? '');
  return m ? Number(m[1]) : 0;
}

async function getJson(url: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = (await res.json()) as Record<string, unknown>;
  if (json.error) throw new Error(String(json.error).split('\n')[0].slice(0, 160));
  return json;
}

/** Best MP4 with both picture and sound (no player library needed to play it). */
async function piped(instance: string, videoId: string, signal?: AbortSignal): Promise<string> {
  const json = await getJson(`${instance}/streams/${encodeURIComponent(videoId)}`, signal);
  const streams = ((json.videoStreams as PipedStream[] | undefined) ?? []).filter(
    (s) => !s.videoOnly && (s.mimeType ?? '').startsWith('video/mp4') && s.url,
  );
  // Prefer the YouTube copy (proxied by the instance) over an LBRY mirror, then the highest quality.
  streams.sort(
    (a, b) =>
      Number(a.quality === 'LBRY') - Number(b.quality === 'LBRY') ||
      (b.height ?? heightOf(b.quality)) - (a.height ?? heightOf(a.quality)),
  );
  if (!streams.length) throw new Error('no muxed mp4');
  return streams[0].url;
}

async function invidious(instance: string, videoId: string, signal?: AbortSignal): Promise<string> {
  // local=true makes the instance proxy the file, so it is not tied to the instance's IP.
  const json = await getJson(
    `${instance}/api/v1/videos/${encodeURIComponent(videoId)}?local=true&fields=formatStreams,error`,
    signal,
  );
  const streams = ((json.formatStreams as InvidiousStream[] | undefined) ?? []).filter(
    (s) => (s.type ?? '').startsWith('video/mp4') && s.url,
  );
  streams.sort((a, b) => heightOf(b.qualityLabel ?? b.resolution) - heightOf(a.qualityLabel ?? a.resolution));
  if (!streams.length) throw new Error('no muxed mp4');
  return new URL(streams[0].url, instance).href;
}

export function resolveStream(
  provider: ProxyProvider,
  instance: string,
  videoId: string,
  signal?: AbortSignal,
): Promise<string> {
  return provider === 'piped' ? piped(instance, videoId, signal) : invidious(instance, videoId, signal);
}
