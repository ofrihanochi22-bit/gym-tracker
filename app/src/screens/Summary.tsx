import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { getExercise, getRegion } from '../catalog';
import { formatTarget } from '../components/PlanItemCard';
import ScreenHeader from '../components/ScreenHeader';
import type { ExerciseLog, PlanItem } from '../db';
import { formatLog, overloadSuggestion } from '../logic';
import { updatePlan, usePlanRun, type RunItem } from '../plans';
import { deleteExerciseLog, endWorkout, useActiveWorkout, useAllLogs, useWorkoutLogs } from '../workout';

interface TargetUpdate {
  exerciseId: string;
  from: PlanItem;
  to: PlanItem;
  reason: string;
}

/**
 * D28: exercises whose target can be raised – the logged performance beat the target, or the progressive-overload
 * rule suggests more. `allLogs` is newest first and includes this workout.
 */
function targetUpdates(items: RunItem[], logs: ExerciseLog[], allLogs: ExerciseLog[]): TargetUpdate[] {
  const out: TargetUpdate[] = [];
  for (const item of items) {
    const log = logs.find((l) => l.exercise_id === item.exercise_id);
    const ex = getExercise(item.exercise_id);
    if (!log || !ex) continue;
    const beat =
      log.weight_kg > item.weight_kg ||
      (log.weight_kg === item.weight_kg && log.sets >= item.sets && log.reps > item.reps);
    if (beat) {
      out.push({
        exerciseId: item.exercise_id,
        from: item,
        to: { ...item, sets: log.sets, reps: log.reps, weight_kg: log.weight_kg },
        reason: 'עברת את היעד',
      });
      continue;
    }
    const s = overloadSuggestion(allLogs.filter((l) => l.exercise_id === item.exercise_id), ex.type);
    if (s && (s.weight_kg > item.weight_kg || s.reps > item.reps)) {
      out.push({
        exerciseId: item.exercise_id,
        from: item,
        to: { ...item, sets: log.sets, reps: s.reps, weight_kg: s.weight_kg },
        reason: 'הצעה להתקדם',
      });
    }
  }
  return out;
}

const stripOrigin = ({ origin: _o, ...item }: RunItem): PlanItem => item;

export default function Summary() {
  const navigate = useNavigate();
  const workout = useActiveWorkout();
  const logs = useWorkoutLogs(workout?.id);
  const allLogs = useAllLogs();
  const { run, plan } = usePlanRun(workout);
  const [saveChanges, setSaveChanges] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);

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

  // Saved workout (D28): offer to keep this run's changes in the plan, and to raise targets.
  const planMode = Boolean(run && plan);
  const updates =
    run && plan && logs && allLogs
      ? targetUpdates(
          run.items.filter((i) => saveChanges || i.origin === 'plan'),
          logs,
          allLogs,
        )
      : [];

  async function finish() {
    if (!workout) return;
    if (run && plan && hasLogs) {
      let items: PlanItem[] = saveChanges && run.changed ? run.items.map(stripOrigin) : plan.items;
      const picked = updates.filter((u) => chosen.includes(u.exerciseId));
      items = items.map((i) => picked.find((u) => u.exerciseId === i.exercise_id)?.to ?? i);
      if ((saveChanges && run.changed) || picked.length) await updatePlan(plan.id, { items });
    }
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
      {planMode && hasLogs && run && plan && (run.changed || updates.length > 0) && (
        <section className="card plan-updates">
          <h2 className="card__title">עדכון האימון "{plan.name}"</h2>
          {run.changed && (
            <label className="check-row">
              <input type="checkbox" checked={saveChanges} onChange={(e) => setSaveChanges(e.target.checked)} />
              <span>
                <strong>לשמור את השינויים באימון</strong>
                <span className="muted">החלפות, תוספות וסדר התרגילים מהיום</span>
              </span>
            </label>
          )}
          {updates.length > 0 && (
            <>
              <p className="muted">לעדכן את היעד ב־{updates.length === 1 ? 'תרגיל אחד' : `${updates.length} תרגילים`}?</p>
              {updates.map((u) => (
                <label key={u.exerciseId} className="check-row">
                  <input
                    type="checkbox"
                    checked={chosen.includes(u.exerciseId)}
                    onChange={(e) =>
                      setChosen(e.target.checked ? [...chosen, u.exerciseId] : chosen.filter((id) => id !== u.exerciseId))
                    }
                  />
                  <span>
                    <strong>{getExercise(u.exerciseId)?.name_he}</strong>
                    <span className="muted">
                      {u.reason}: {formatTarget({ ...u.from, rest_seconds: null })} ← {formatTarget({ ...u.to, rest_seconds: null })}
                    </span>
                  </span>
                </label>
              ))}
            </>
          )}
        </section>
      )}
      <div className="actions">
        {planMode ? (
          <button type="button" className="btn btn--secondary btn--big" onClick={() => navigate('/run')}>
            חזרה לאימון
          </button>
        ) : (
          <button type="button" className="btn btn--secondary btn--big" onClick={() => navigate('/')}>
            הוספת אזור
          </button>
        )}
        <button type="button" className="btn btn--primary btn--big" onClick={finish}>
          סיום האימון
        </button>
      </div>
      {!hasLogs && <p className="muted pad center">אימון בלי תרגילים מתועדים לא יישמר בהיסטוריה.</p>}
    </>
  );
}
