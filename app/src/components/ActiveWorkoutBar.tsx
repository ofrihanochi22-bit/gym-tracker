import { Link, useLocation } from 'react-router';
import { usePlanRun } from '../plans';
import { useActiveWorkout, useWorkoutLogs } from '../workout';

export default function ActiveWorkoutBar() {
  const workout = useActiveWorkout();
  const logs = useWorkoutLogs(workout?.id);
  const { run, plan } = usePlanRun(workout);
  const { pathname } = useLocation();
  if (!workout || pathname === '/summary' || pathname === '/run') return null;
  const count = logs?.length ?? 0;
  if (run && plan) {
    const done = run.items.filter((i) => logs?.some((l) => l.exercise_id === i.exercise_id)).length;
    return (
      <Link to="/run" className="active-bar">
        <span className="active-bar__dot" aria-hidden="true" />
        <span>
          {plan.name} · {done}/{run.items.length}
        </span>
        <span className="active-bar__action">לרשימה ←</span>
      </Link>
    );
  }
  return (
    <Link to="/summary" className="active-bar">
      <span className="active-bar__dot" aria-hidden="true" />
      <span>אימון פעיל{count > 0 && ` · ${count === 1 ? 'תרגיל אחד' : `${count} תרגילים`}`}</span>
      <span className="active-bar__action">לסיכום ←</span>
    </Link>
  );
}
