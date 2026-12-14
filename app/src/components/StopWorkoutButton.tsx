import { useNavigate } from 'react-router';
import { db } from '../db';
import { endWorkout } from '../workout';

/**
 * Stops the active workout from anywhere, after one confirmation (D31).
 * Logged exercises are kept in history; a workout with nothing logged is discarded, as in endWorkout.
 */
export default function StopWorkoutButton({ workoutId, className, label = 'הפסקת אימון' }: { workoutId: string; className: string; label?: string }) {
  const navigate = useNavigate();

  async function stop() {
    const count = (await db.exercise_logs.where('workout_id').equals(workoutId).toArray()).filter((l) => !l.deleted_at).length;
    const message =
      count === 0
        ? 'להפסיק את האימון?\nלא תועדו בו תרגילים, ולכן הוא לא יישמר בהיסטוריה.'
        : `להפסיק את האימון?\n${count === 1 ? 'התרגיל שתיעדת יישמר' : `${count} התרגילים שתיעדת יישמרו`} בהיסטוריה.`;
    if (!window.confirm(message)) return;
    await endWorkout(workoutId);
    navigate('/', { replace: true });
  }

  return (
    <button type="button" className={className} onClick={stop}>
      {label}
    </button>
  );
}
