import { Link, Navigate, useParams } from 'react-router';
import { exercisesFor, getMuscle, getRegion, TYPE_LABEL, TYPE_ORDER } from '../catalog';
import ScreenHeader from '../components/ScreenHeader';
import type { ExerciseLog } from '../db';
import { formatLog } from '../logic';
import { useActiveWorkout, useAllLogs, useSkipped } from '../workout';

export default function MuscleScreen() {
  const { regionId = '', muscleId = '' } = useParams();
  const region = getRegion(regionId);
  const muscle = getMuscle(regionId, muscleId);
  const workout = useActiveWorkout();
  const allLogs = useAllLogs();
  const { isSkipped, toggle } = useSkipped(workout?.id);

  if (!region || !muscle) return <Navigate to="/" replace />;

  const list = exercisesFor(region.id, muscle.id);
  // allLogs is newest first, so the first match is the latest log.
  const latest = new Map<string, ExerciseLog>();
  for (const log of allLogs ?? []) if (!latest.has(log.exercise_id)) latest.set(log.exercise_id, log);

  return (
    <>
      <ScreenHeader title={muscle.name_he} subtitle={region.name_he} back={`/region/${region.id}`} />
      {TYPE_ORDER.map((type) => {
        const ofType = list.filter((e) => e.type === type);
        if (ofType.length === 0) return null;
        return (
          <section key={type}>
            <h2 className="section-title">{TYPE_LABEL[type]}</h2>
            <ul className="list">
              {ofType.map((ex) => {
                const last = latest.get(ex.id);
                const doneNow = last && workout && last.workout_id === workout.id;
                const skipped = isSkipped(`exercise:${ex.id}`);
                return (
                  <li key={ex.id} className={skipped ? 'list-row is-skipped' : 'list-row'}>
                    <Link to={`/exercise/${ex.id}`} className="list-row__main">
                      <span className="list-row__title">
                        {doneNow && <span className="check">✓ </span>}
                        {ex.name_he}
                      </span>
                      <span className="muted">
                        {skipped ? 'דילגת' : last ? `${doneNow ? 'היום' : 'בפעם הקודמת'}: ${formatLog(last)}` : 'עוד לא בוצע'}
                      </span>
                    </Link>
                    <button type="button" className="btn btn--ghost" onClick={() => toggle(`exercise:${ex.id}`)}>
                      {skipped ? 'ביטול' : 'דלג'}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}
