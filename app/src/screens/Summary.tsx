import { Link, useNavigate } from 'react-router';
import { getExercise, getRegion } from '../catalog';
import ScreenHeader from '../components/ScreenHeader';
import { formatLog } from '../logic';
import { deleteExerciseLog, endWorkout, useActiveWorkout, useWorkoutLogs } from '../workout';

export default function Summary() {
  const navigate = useNavigate();
  const workout = useActiveWorkout();
  const logs = useWorkoutLogs(workout?.id);

  if (workout === undefined) return null;
  if (workout === null) {
    return (
      <>
        <ScreenHeader title="סיכום אימון" />
        <p className="empty">אין אימון פעיל כרגע.</p>
        <div className="actions">
          <Link to="/" className="btn btn--primary btn--big">התחלת אימון</Link>
        </div>
      </>
    );
  }

  const minutes = Math.max(1, Math.round((Date.now() - new Date(workout.started_at).getTime()) / 60000));
  const hasLogs = (logs?.length ?? 0) > 0;

  async function finish() {
    if (!workout) return;
    await endWorkout(workout.id);
    navigate(hasLogs ? '/history' : '/');
  }

  return (
    <>
      <ScreenHeader title="סיכום אימון" subtitle={`${minutes} דקות עד עכשיו`} />
      {workout.regions.map((regionId) => {
        const regionLogs = (logs ?? []).filter((l) => getExercise(l.exercise_id)?.region === regionId);
        return (
          <section key={regionId}>
            <h2 className="section-title">{getRegion(regionId)?.name_he}</h2>
            {regionLogs.length === 0 ? (
              <p className="muted pad">לא תועדו תרגילים באזור הזה.</p>
            ) : (
              <ul className="list">
                {regionLogs.map((log) => (
                  <li key={log.id} className="list-row">
                    <Link to={`/exercise/${log.exercise_id}`} className="list-row__main">
                      <span className="list-row__title">{getExercise(log.exercise_id)?.name_he}</span>
                      <span className="muted">
                        {formatLog(log)}
                        {log.note && ` · ${log.note}`}
                      </span>
                    </Link>
                    <button type="button" className="btn btn--ghost" onClick={() => deleteExerciseLog(log.id)} aria-label="מחיקת התרגיל מהאימון">
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      <div className="actions">
        <button type="button" className="btn btn--secondary btn--big" onClick={() => navigate('/')}>
          הוספת אזור
        </button>
        <button type="button" className="btn btn--primary btn--big" onClick={finish}>
          סיום האימון
        </button>
      </div>
      {!hasLogs && <p className="muted pad center">אימון בלי תרגילים מתועדים לא יישמר בהיסטוריה.</p>}
    </>
  );
}
