import { Link, useNavigate } from 'react-router';
import { warmupFor } from '../catalog';
import ExerciseDemo from '../components/ExerciseDemo';
import ScreenHeader from '../components/ScreenHeader';
import { planRegions, usePlanRun } from '../plans';
import { useActiveWorkout, useWarmup } from '../workout';

/** Warm-up before the workout (D20): general cardio plus mobility moves for the chosen regions. Not logged. */
export default function Warmup() {
  const navigate = useNavigate();
  const workout = useActiveWorkout();
  const { isMoveDone, toggleMove, close } = useWarmup(workout?.id);
  const { run } = usePlanRun(workout);

  if (workout === undefined) return null;
  if (workout === null) {
    return (
      <>
        <ScreenHeader title="חימום" back="/" />
        <p className="empty">בחר אזור כדי להתחיל אימון, והחימום יותאם אליו.</p>
        <div className="actions">
          <Link to="/" className="btn btn--primary btn--big">לבחירת אזור</Link>
        </div>
      </>
    );
  }

  // A saved workout warms up for the regions of its exercises (D28); a free workout for the regions chosen so far.
  const moves = warmupFor(run ? planRegions(run.items) : workout.regions);
  const lastRegion = workout.regions[workout.regions.length - 1];
  const firstExercise = run?.items[0]?.exercise_id;
  const backTo = run ? (firstExercise ? `/exercise/${firstExercise}` : '/run') : lastRegion ? `/region/${lastRegion}` : '/';
  const doneCount = moves.filter((m) => isMoveDone(m.id)).length;

  function finish() {
    close();
    navigate(backTo);
  }

  return (
    <>
      <ScreenHeader title="חימום" subtitle={`כ־8–10 דקות · ${doneCount} מתוך ${moves.length} בוצעו`} back={run ? '/run' : backTo} />
      <ul className="list">
        {moves.map((move) => {
          const done = isMoveDone(move.id);
          return (
            <li key={move.id} className={done ? 'warmup-card is-done' : 'warmup-card'}>
              <ExerciseDemo mediaId={move.media_id} alt={move.name_he} small />
              <div className="warmup-card__body">
                <span className="list-row__title">{move.name_he}</span>
                <span className="warmup-card__dose">{move.dose_he}</span>
                <ul className="bullets warmup-card__tips">
                  {move.tips_he.map((t) => <li key={t}>{t}</li>)}
                </ul>
                <button type="button" className={done ? 'btn btn--done' : 'btn btn--secondary'} onClick={() => toggleMove(move.id)} aria-pressed={done}>
                  {done ? '✓ בוצע' : 'סמן כבוצע'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="card muted">
        לפני התרגיל הראשון בכל שריר: סט חימום קל של 10–12 חזרות עם כמחצית ממשקל העבודה.
      </p>
      <div className="actions">
        <button type="button" className="btn btn--primary btn--big" onClick={finish}>
          סיימתי את החימום
        </button>
        {run && doneCount === 0 && (
          <button type="button" className="btn btn--ghost" onClick={finish}>
            דלג על החימום
          </button>
        )}
      </div>
    </>
  );
}
