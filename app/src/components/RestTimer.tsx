import { useEffect, useState } from 'react';

/**
 * Optional rest timer (FR-4a). Vibrates when the rest is over, where supported.
 * Each time `startSignal` grows (a set was saved in a saved workout with rest, D28), the timer starts by itself.
 */
export default function RestTimer({ seconds, startSignal = 0 }: { seconds: number; startSignal?: number }) {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (startSignal > 0) {
      setNow(Date.now());
      setEndsAt(Date.now() + seconds * 1000);
    }
  }, [startSignal, seconds]);

  useEffect(() => {
    if (endsAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [endsAt]);

  const remaining = endsAt === null ? seconds : Math.max(0, Math.ceil((endsAt - now) / 1000));

  useEffect(() => {
    if (endsAt !== null && remaining === 0) {
      navigator.vibrate?.([200, 100, 200]);
      setEndsAt(null);
    }
  }, [endsAt, remaining]);

  const mm = Math.floor(remaining / 60);
  const ss = String(remaining % 60).padStart(2, '0');

  return (
    <div className="card rest-timer">
      <span className="rest-timer__time" aria-live="polite">
        {mm}:{ss}
      </span>
      {endsAt === null ? (
        <button type="button" className="btn btn--secondary" onClick={() => { setNow(Date.now()); setEndsAt(Date.now() + seconds * 1000); }}>
          התחלת מנוחה
        </button>
      ) : (
        <button type="button" className="btn btn--secondary" onClick={() => setEndsAt(null)}>
          עצירה
        </button>
      )}
    </div>
  );
}
