import { useState } from 'react';
import { useNavigate } from 'react-router';
import { signInWithGoogle, signOutEverywhere, useAccount, useSessionState } from '../auth';
import { clearLocalData, syncNow, useSyncState } from '../sync';

function syncLabel(status: string, pending: number, lastSyncedAt: string | null): string {
  if (status === 'syncing') return 'מסנכרן…';
  if (status === 'offline') return pending > 0 ? `אין חיבור · ${pending} שינויים ממתינים` : 'אין חיבור';
  if (status === 'error') return pending > 0 ? `הסנכרון נכשל · ${pending} שינויים ממתינים` : 'הסנכרון נכשל';
  if (pending > 0) return `${pending} שינויים ממתינים`;
  if (!lastSyncedAt) return 'עוד לא סונכרן';
  const time = new Date(lastSyncedAt).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `✓ מסונכרן · ${time}`;
}

export default function AccountCard() {
  const account = useAccount();
  const session = useSessionState();
  const { status, pending, lastSyncedAt } = useSyncState();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  if (!account) return null;

  async function signOut() {
    if (pending > 0 && !window.confirm(`יש ${pending} שינויים שעוד לא סונכרנו ויימחקו מהמכשיר. להתנתק בכל זאת?`)) return;
    setBusy(true);
    try {
      if (pending > 0) await syncNow();
      await signOutEverywhere();
      await clearLocalData();
      navigate('/', { replace: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="account">
        {account.image && <img src={account.image} alt="" className="account__avatar" referrerPolicy="no-referrer" />}
        <div className="account__text">
          <strong>{account.name || account.email}</strong>
          <span className="muted">{account.email}</span>
        </div>
      </div>
      <p className="muted" aria-live="polite">{syncLabel(status, pending, lastSyncedAt)}</p>
      {session === 'missing' && (
        <div className="notice">
          <span>ההתחברות פגה. הנתונים שמורים במכשיר, אבל כדי לסנכרן צריך להתחבר שוב.</span>
          <button type="button" className="btn btn--primary" onClick={() => void signInWithGoogle()}>
            התחברות מחדש
          </button>
        </div>
      )}
      <div className="actions">
        <button type="button" className="btn btn--secondary" onClick={() => void syncNow()} disabled={status === 'syncing' || busy}>
          סנכרון עכשיו
        </button>
        <button type="button" className="btn btn--ghost" onClick={signOut} disabled={busy}>
          התנתקות
        </button>
      </div>
    </section>
  );
}
