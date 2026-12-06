import { useState } from 'react';
import { useOnline } from '../offline';

/**
 * Short YouTube tutorial inside the app (D27). Shows only a thumbnail until tapped,
 * so nothing is downloaded from YouTube unless the user asks for the video.
 */
export default function YouTubeDemo({ videoId, title }: { videoId: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  const online = useOnline();

  if (!online) return <p className="yt yt--offline muted">סרטון ההדרכה זמין רק עם חיבור לאינטרנט.</p>;

  if (playing) {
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

  return (
    <button type="button" className="yt yt__poster" onClick={() => setPlaying(true)} aria-label={`הפעל סרטון הדרכה: ${title}`}>
      <img src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`} alt="" loading="lazy" />
      <span className="yt__play" aria-hidden="true">▶</span>
      <span className="yt__caption">סרטון הדרכה ביוטיוב (באנגלית)</span>
    </button>
  );
}
