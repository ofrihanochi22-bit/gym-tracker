import { useEffect, useState } from 'react';
import { mediaUrls } from '../catalog';

/** Animates the start/end frames from Free Exercise DB by swapping them (D1). */
export default function ExerciseDemo({ mediaId, alt, small = false }: { mediaId: string; alt: string; small?: boolean }) {
  const urls = mediaUrls(mediaId);
  const [frame, setFrame] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    const timer = window.setInterval(() => setFrame((f) => 1 - f), 900);
    return () => window.clearInterval(timer);
  }, [mediaId]);

  if (failed) {
    return <div className={small ? 'demo demo--small demo--empty' : 'demo demo--empty'}>{small ? 'אין הדגמה' : 'ההדגמה לא זמינה כרגע (אין חיבור?)'}</div>;
  }

  return (
    <div className={small ? 'demo demo--small' : 'demo'}>
      {urls.map((url, i) => (
        <img
          key={url}
          src={url}
          crossOrigin="anonymous"
          alt={i === 0 ? alt : ''}
          className={frame === i ? 'demo__img is-visible' : 'demo__img'}
          onError={() => setFailed(true)}
        />
      ))}
    </div>
  );
}

/** Small static start frame for exercise lists (D27). Hidden if it fails to load. */
export function ExerciseThumb({ mediaId }: { mediaId: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="thumb thumb--empty" aria-hidden="true" />;
  return <img className="thumb" src={mediaUrls(mediaId)[0]} crossOrigin="anonymous" alt="" loading="lazy" onError={() => setFailed(true)} />;
}
