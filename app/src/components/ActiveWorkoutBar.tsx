import { Link, useLocation } from 'react-router';
import { useActiveWorkout, useWorkoutLogs } from '../workout';

export default function ActiveWorkoutBar() {
  const workout = useActiveWorkout();
  const logs = useWorkoutLogs(workout?.id);
  const { pathname } = useLocation();
  if (!workout || pathname === '/summary') return null;
  const count = logs?.length ?? 0;
  return (
    <Link to="/summary" className="active-bar">
      <span className="active-bar__dot" aria-hidden="true" />
      <span>אימון פעיל{count > 0 && ` · ${count === 1 ? 'תרגיל אחד' : `${count} תרגילים`}`}</span>
      <span className="active-bar__action">לסיכום ←</span>
    </Link>
  );
}
