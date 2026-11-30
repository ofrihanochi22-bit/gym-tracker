import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { exercisesFor, getExercise, getRegion } from '../catalog';
import ScreenHeader from '../components/ScreenHeader';
import { useActiveWorkout, useSkipped, useWarmup, useWorkoutLogs } from '../workout';

export default function RegionScreen() {
  const { regionId = '' } = useParams();
  const navigate = useNavigate();
  const region = getRegion(regionId);
  const workout = useActiveWorkout();
  const logs = useWorkoutLogs(workout?.id);
  const { isSkipped, toggle } = useSkipped(workout?.id);
  const warmup = useWarmup(workout?.id);
  // Offer the warm-up until something is logged or the user finishes/dismisses it.
  const showWarmup = workout && logs?.length === 0 && !warmup.isClosed;

  if (!region) return <Navigate to="/" replace />;

  return (
    <>
      <ScreenHeader title={region.name_he} subtitle="בחר שריר" back="/" />
      {showWarmup && (
        <section className="card warmup-offer">
          <strong>🔥 חימום מומלץ · כ־8–10 דקות</strong>
          <span className="muted">אירובי קל ותנועות למפרקים שיעבדו היום.</span>
          <div className="warmup-offer__actions">
            <button type="button" className="btn btn--primary" onClick={() => navigate('/warmup')}>
              לחימום
            </button>
            <button type="button" className="btn btn--ghost" onClick={warmup.close}>
              דלג
            </button>
          </div>
        </section>
      )}
      <ul className="list">
        {region.muscles.map((muscle) => {
          const done = (logs ?? []).filter((l) => {
            const ex = getExercise(l.exercise_id);
            return ex?.region === region.id && ex.muscle === muscle.id;
          }).length;
          const skipped = isSkipped(`muscle:${muscle.id}`);
          const total = exercisesFor(region.id, muscle.id).length;
          return (
            <li key={muscle.id} className={skipped ? 'list-row is-skipped' : 'list-row'}>
              <Link to={`/region/${region.id}/${muscle.id}`} className="list-row__main">
                <span className="list-row__title">{muscle.name_he}</span>
                <span className="muted">
                  {skipped ? 'דילגת' : done > 0 ? `✓ ${done} מתוך ${total} תרגילים` : `${total} תרגילים`}
                </span>
              </Link>
              <button type="button" className="btn btn--ghost" onClick={() => toggle(`muscle:${muscle.id}`)}>
                {skipped ? 'ביטול דילוג' : 'דלג'}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="actions">
        <button type="button" className="btn btn--primary" onClick={() => navigate('/summary')}>
          סיימתי את האזור
        </button>
      </div>
    </>
  );
}
