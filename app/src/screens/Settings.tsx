import { InstallCard, OfflineMediaCard } from '../components/OfflineSettings';
import ScreenHeader from '../components/ScreenHeader';
import { updateSettings, useSettings } from '../workout';

const REST_OPTIONS = [60, 90, 120, 180];

function restLabel(seconds: number): string {
  return seconds < 120 ? `${seconds} שנ׳` : `${seconds / 60} דק׳`;
}

export default function Settings() {
  const settings = useSettings();
  return (
    <>
      <ScreenHeader title="הגדרות" />
      <section className="card">
        <label className="toggle">
          <span>
            <strong>טיימר מנוחה</strong>
            <span className="muted"> · מוצג במסך התרגיל</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-label="טיימר מנוחה"
            checked={settings.rest_timer_enabled}
            onChange={(e) => updateSettings({ rest_timer_enabled: e.target.checked })}
          />
        </label>
        {settings.rest_timer_enabled && (
          <div className="chips" role="radiogroup" aria-label="משך המנוחה">
            {REST_OPTIONS.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={settings.rest_seconds === s}
                className="chip"
                onClick={() => updateSettings({ rest_seconds: s })}
              >
                {restLabel(s)}
              </button>
            ))}
          </div>
        )}
      </section>
      <InstallCard />
      <OfflineMediaCard />
      <section className="card">
        <strong>חשבון</strong>
        <p className="muted">התחברות עם Google וסנכרון בין מכשירים יתווספו בשלב 4. בינתיים הנתונים נשמרים רק במכשיר הזה.</p>
      </section>
    </>
  );
}
