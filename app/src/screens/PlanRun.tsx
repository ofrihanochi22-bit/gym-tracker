import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { getExercise, getMuscle } from '../catalog';
import { ExerciseThumb } from '../components/ExerciseDemo';
import ExercisePicker from '../components/ExercisePicker';
import { formatTarget } from '../components/PlanItemCard';
import ScreenHeader from '../components/ScreenHeader';
import StopWorkoutButton from '../components/StopWorkoutButton';
import { formatLog } from '../logic';
import { canMove, defaultItem, latestLogs, partnerIndex, usePlanRun } from '../plans';
import { pairClass } from './PlanDetails';
import { useActiveWorkout, useAllLogs, useSkipped, useWarmup, useWorkoutLogs } from '../workout';

/**
 * All exercises of the saved workout being performed (D28): ✓ for logged ones, jump to any exercise,
 * reorder, skip, swap for another exercise of the same muscle, or add an exercise for this workout only.
 */
export default function PlanRun() {
  const navigate = useNavigate();
  const workout = useActiveWorkout();
  const { run, plan, move, swap, add } = usePlanRun(workout);
  const logs = useWorkoutLogs(workout?.id);
  const allLogs = useAllLogs();
  const { isSkipped, toggle } = useSkipped(workout?.id);
  const warmup = useWarmup(workout?.id);
  const [picker, setPicker] = useState<{ mode: 'add' } | { mode: 'swap'; index: number } | null>(null);

  if (workout === undefined || plan === undefined) return null;
  if (!workout || !workout.plan_id || !plan) return <Navigate to="/" replace />;
  if (!run) return null;

  const logById = new Map((logs ?? []).map((l) => [l.exercise_id, l]));
  const isDone = (id: string) => logById.has(id) || isSkipped(`exercise:${id}`);
  const doneCount = run.items.filter((i) => logById.has(i.exercise_id)).length;
  const firstOpen = run.items.find((i) => !isDone(i.exercise_id))?.exercise_id;
  const showWarmup = (logs?.length ?? 0) === 0 && !warmup.isClosed;
  const latest = latestLogs(allLogs);
  const swapIndex = picker?.mode === 'swap' ? picker.index : -1;
  const swapFrom = swapIndex >= 0 ? getExercise(run.items[swapIndex].exercise_id) : undefined;

  return (
    <>
      <ScreenHeader title={plan.name} subtitle={`${doneCount} מתוך ${run.items.length} תרגילים בוצעו`} back="/" />

      {showWarmup && (
        <section className="card warmup-offer">
          <strong>🔥 חימום מומלץ · כ־8–10 דקות</strong>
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

      <ol className="list">
        {run.items.map((item, index) => {
          const ex = getExercise(item.exercise_id);
          if (!ex) return null;
          const log = logById.get(ex.id);
          const skipped = !log && isSkipped(`exercise:${ex.id}`);
          return (
            <li key={ex.id} className={`list-row run-row${skipped ? ' is-skipped' : ''}${log ? ' is-done' : ''}${pairClass(run.items, index)}`}>
              {partnerIndex(run.items, index) === index + 1 && <span className="pair-label">⇅ לסירוגין – סט מפה, סט מפה</span>}
              <span className="plan-item__num">{log ? '✓' : index + 1}</span>
              <Link to={`/exercise/${ex.id}`} className="list-row__main list-row__main--thumb">
                <ExerciseThumb mediaId={ex.media_id} />
                <span className="list-row__text">
                  <span className="list-row__title">{ex.name_he}</span>
                  <span className="muted">
                    {log ? `בוצע: ${formatLog(log)}` : skipped ? 'דילגת' : `יעד: ${formatTarget(item)}`}
                    {item.origin === 'swap' && ' · הוחלף'}
                    {item.origin === 'added' && ' · נוסף'}
                  </span>
                </span>
              </Link>
              <div className="run-row__tools">
                <div className="plan-item__arrows">
                  <button type="button" className="icon-btn" onClick={() => move(index, -1)} disabled={!canMove(run.items, index, -1)} aria-label="הזזה למעלה">
                    ↑
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => move(index, 1)}
                    disabled={!canMove(run.items, index, 1)}
                    aria-label="הזזה למטה"
                  >
                    ↓
                  </button>
                </div>
              </div>
              {!log && (
                <div className="run-row__actions">
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => setPicker({ mode: 'swap', index })}>
                    החלפה
                  </button>
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => toggle(`exercise:${ex.id}`)}>
                    {skipped ? 'ביטול דילוג' : 'דלג'}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <button type="button" className="btn btn--secondary" onClick={() => setPicker({ mode: 'add' })}>
        + הוספת תרגיל לאימון הזה
      </button>

      <div className="actions">
        {firstOpen ? (
          <button type="button" className="btn btn--primary btn--big" onClick={() => navigate(`/exercise/${firstOpen}`)}>
            {doneCount === 0 ? 'לתרגיל הראשון ←' : 'לתרגיל הבא ←'}
          </button>
        ) : null}
        <button type="button" className={`btn btn--big ${firstOpen ? 'btn--secondary' : 'btn--primary'}`} onClick={() => navigate('/summary')}>
          לסיכום האימון
        </button>
        <StopWorkoutButton workoutId={workout.id} className="btn btn--ghost btn--danger" />
      </div>

      {picker?.mode === 'add' && (
        <ExercisePicker
          title="הוספת תרגיל"
          disabled={run.items.map((i) => i.exercise_id)}
          onClose={() => setPicker(null)}
          onPick={(e) => {
            add(defaultItem(e.id, latest.get(e.id)));
            setPicker(null);
          }}
        />
      )}
      {picker?.mode === 'swap' && swapFrom && (
        <ExercisePicker
          title={`החלפה: ${getMuscle(swapFrom.region, swapFrom.muscle)?.name_he ?? ''}`}
          only={(e) => e.region === swapFrom.region && e.muscle === swapFrom.muscle && e.id !== swapFrom.id}
          disabled={run.items.map((i) => i.exercise_id)}
          onClose={() => setPicker(null)}
          onPick={(e) => {
            swap(swapIndex, { ...defaultItem(e.id, latest.get(e.id)), rest_seconds: run.items[swapIndex].rest_seconds });
            setPicker(null);
          }}
        />
      )}
    </>
  );
}
