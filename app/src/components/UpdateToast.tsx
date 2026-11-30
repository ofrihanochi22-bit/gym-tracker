import { useRegisterSW } from 'virtual:pwa-register/react';

/** Shows when a new version is waiting; the user decides when to reload (never mid-set). */
export default function UpdateToast() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Check for a new version every hour while the app stays open.
      if (registration) setInterval(() => void registration.update(), 60 * 60 * 1000);
    },
  });

  if (!needRefresh) return null;
  return (
    <div className="toast" role="status">
      <span>גרסה חדשה זמינה</span>
      <button type="button" className="btn btn--primary" onClick={() => updateServiceWorker(true)}>
        עדכון
      </button>
      <button type="button" className="btn btn--ghost" onClick={() => setNeedRefresh(false)}>
        אחר כך
      </button>
    </div>
  );
}
