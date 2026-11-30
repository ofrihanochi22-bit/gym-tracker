import { useOnline } from '../offline';

export default function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div className="offline-banner" role="status">
      אין חיבור לאינטרנט · הכול נשמר במכשיר
    </div>
  );
}
