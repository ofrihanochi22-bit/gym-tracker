import { useState } from 'react';
import { signInWithGoogle } from '../auth';
import { useOnline } from '../offline';

/** Screen 1 in SPEC 5א: sign in with Google. Needed once per device; afterwards the app works offline. */
export default function Login() {
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle(); // redirects to Google
    } catch {
      setError('ההתחברות נכשלה. נסה שוב.');
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <img src={`${import.meta.env.BASE_URL}pwa-192x192.png`} alt="" className="login__logo" width={96} height={96} />
      <h1>Gym Tracker</h1>
      <p className="muted">מעקב אימוני כוח, עם סנכרון בין המכשירים שלך.</p>
      <button type="button" className="btn btn--primary btn--big login__google" onClick={signIn} disabled={busy || !online}>
        <span className="login__g" aria-hidden="true">G</span>
        {busy ? 'מעביר ל־Google…' : 'כניסה עם Google'}
      </button>
      {!online && <p className="muted">צריך חיבור לאינטרנט בכניסה הראשונה.</p>}
      {error && <p className="login__error">{error}</p>}
    </main>
  );
}
