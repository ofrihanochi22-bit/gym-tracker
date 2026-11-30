import { useEffect, useState } from 'react';
import { downloadAllMedia, getMediaCacheStatus, isIos, isStandalone, useInstallPrompt, useOnline, type MediaCacheStatus } from '../offline';

export function InstallCard() {
  const { canInstall, install } = useInstallPrompt();
  if (isStandalone()) return null;
  return (
    <section className="card">
      <strong>התקנה על הטלפון</strong>
      {canInstall ? (
        <>
          <p className="muted">האפליקציה תיפתח ממסך הבית, במסך מלא, וגם בלי חיבור.</p>
          <button type="button" className="btn btn--primary btn--big" onClick={install}>
            התקנת האפליקציה
          </button>
        </>
      ) : isIos() ? (
        <p className="muted">בספארי: כפתור השיתוף ⬆️ ← "הוספה למסך הבית".</p>
      ) : (
        <p className="muted">בתפריט הדפדפן (⋮): "התקנת אפליקציה" או "הוספה למסך הבית".</p>
      )}
    </section>
  );
}

export function OfflineMediaCard() {
  const online = useOnline();
  const [status, setStatus] = useState<MediaCacheStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getMediaCacheStatus().then(setStatus);
  }, []);

  async function download() {
    setBusy(true);
    try {
      await downloadAllMedia(setStatus);
      setStatus(await getMediaCacheStatus());
    } finally {
      setBusy(false);
    }
  }

  if (!('caches' in window)) return null;
  const complete = status !== null && status.cached >= status.total;

  return (
    <section className="card">
      <strong>הדגמות לשימוש בלי חיבור</strong>
      <p className="muted">
        הדגמה נשמרת במכשיר אחרי שצופים בה. כדי שכל ההדגמות יעבדו גם בלי קליטה, אפשר להוריד את כולן מראש (כ־7MB, מומלץ ב־Wi‑Fi).
      </p>
      {status && (
        <p>
          {complete ? '✓ כל ההדגמות שמורות במכשיר' : `שמורות ${status.cached} מתוך ${status.total} תמונות`}
        </p>
      )}
      {!complete && (
        <button type="button" className="btn btn--secondary btn--big" onClick={download} disabled={busy || !online}>
          {busy ? 'מוריד…' : online ? 'הורדת כל ההדגמות' : 'אין חיבור כרגע'}
        </button>
      )}
    </section>
  );
}
