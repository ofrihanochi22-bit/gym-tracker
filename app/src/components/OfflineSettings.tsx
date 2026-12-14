import { useEffect, useState } from 'react';
import { downloadAllMedia, getMediaCacheStatus, isAndroid, isIos, isStandalone, useInstallPrompt, useOnline, type MediaCacheStatus } from '../offline';

const HINT_DISMISSED = 'install-hint-dismissed';

/** Install guide. On the home screen (dismissible) it shows only on phones, until closed. */
export function InstallCard({ dismissible = false }: { dismissible?: boolean }) {
  const { canInstall, install } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(() => dismissible && localStorage.getItem(HINT_DISMISSED) === '1');
  if (isStandalone() || dismissed) return null;
  if (dismissible && !isIos() && !isAndroid()) return null;

  function dismiss() {
    localStorage.setItem(HINT_DISMISSED, '1');
    setDismissed(true);
  }

  return (
    <section className="card">
      <div className="install-card__head">
        <strong>התקנה על הטלפון</strong>
        {dismissible && (
          <button type="button" className="install-card__close" aria-label="סגירה" onClick={dismiss}>
            ✕
          </button>
        )}
      </div>
      {canInstall ? (
        <>
          <p className="muted">האפליקציה תיפתח ממסך הבית, במסך מלא, וגם בלי חיבור.</p>
          <button type="button" className="btn btn--primary btn--big" onClick={install}>
            התקנת האפליקציה
          </button>
        </>
      ) : isIos() ? (
        <p className="muted">
          כפתור השיתוף ⬆️ ← "הוספה למסך הבית" ← "הוסף". אחרי ההתקנה צריך להתחבר שוב מתוך האפליקציה.
        </p>
      ) : (
        <p className="muted">בתפריט הדפדפן (⋮): "התקנת אפליקציה" או "הוספה למסך הבית".</p>
      )}
      {dismissible && <p className="muted">ההסבר נמצא גם בהגדרות.</p>}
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
