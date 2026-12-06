import { useState } from 'react';
import { exercises, getExercise, getRegion, isTimed } from '../catalog';
import ProgressChart from '../components/ProgressChart';
import ScreenHeader from '../components/ScreenHeader';
import type { ExerciseLog } from '../db';
import { formatDate, formatLog } from '../logic';
import { usePlanNames } from '../plans';
import { useAllLogs, useFinishedWorkouts } from '../workout';

export default function History() {
  const [tab, setTab] = useState<'workouts' | 'progress'>('workouts');
  return (
    <>
      <ScreenHeader title="היסטוריה" />
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'workouts'} className="tabs__tab" onClick={() => setTab('workouts')}>
          אימונים
        </button>
        <button type="button" role="tab" aria-selected={tab === 'progress'} className="tabs__tab" onClick={() => setTab('progress')}>
          גרף התקדמות
        </button>
      </div>
      {tab === 'workouts' ? <WorkoutList /> : <Progress />}
    </>
  );
}

function WorkoutList() {
  const workouts = useFinishedWorkouts();
  const logs = useAllLogs();
  const planNames = usePlanNames();
  if (!workouts || !logs) return null;
  if (workouts.length === 0) return <p className="empty">עוד אין אימונים שהסתיימו.</p>;

  // logs are newest first; group them oldest first inside each workout.
  const byWorkout = new Map<string, ExerciseLog[]>();
  for (const log of [...logs].reverse()) {
    byWorkout.set(log.workout_id, [...(byWorkout.get(log.workout_id) ?? []), log]);
  }

  return (
    <ul className="history">
      {workouts.map((w) => {
        const wLogs = byWorkout.get(w.id) ?? [];
        const minutes = w.ended_at ? Math.round((new Date(w.ended_at).getTime() - new Date(w.started_at).getTime()) / 60000) : 0;
        return (
          <li key={w.id} className="card">
            <details>
              <summary>
                <strong>
                  {formatDate(w.started_at)}
                  {w.plan_id && planNames?.get(w.plan_id) && <span className="history__plan"> · {planNames.get(w.plan_id)}</span>}
                </strong>
                <span>{w.regions.map((r) => getRegion(r)?.name_he).join(' · ')}</span>
                <span className="muted">
                  {wLogs.length === 1 ? 'תרגיל אחד' : `${wLogs.length} תרגילים`}
                  {minutes > 0 && ` · ${minutes} דק׳`}
                </span>
              </summary>
              <ul className="history__logs">
                {wLogs.map((l) => (
                  <li key={l.id}>
                    <span>{getExercise(l.exercise_id)?.name_he}</span>
                    <span className="muted">
                      {formatLog(l)}
                      {l.note && ` · ${l.note}`}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

function Progress() {
  const logs = useAllLogs();
  const [selected, setSelected] = useState('');
  if (!logs) return null;

  const logged = exercises.filter((e) => logs.some((l) => l.exercise_id === e.id));
  if (logged.length === 0) return <p className="empty">הגרף יופיע אחרי שתתעד את התרגיל הראשון.</p>;

  const exerciseId = logged.some((e) => e.id === selected) ? selected : logged[0].id;
  const exercise = getExercise(exerciseId)!;
  const exLogs = logs.filter((l) => l.exercise_id === exerciseId).reverse(); // oldest first
  // Bodyweight exercises without added weight are tracked by reps instead.
  const byReps = exercise.type === 'bodyweight' && exLogs.every((l) => l.weight_kg === 0);
  const timed = isTimed(exerciseId);

  return (
    <section className="card">
      <label className="field">
        <span>תרגיל</span>
        <select value={exerciseId} onChange={(e) => setSelected(e.target.value)}>
          {logged.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name_he}
            </option>
          ))}
        </select>
      </label>
      <p className="muted">{byReps ? (timed ? 'זמן החזקה לסט לאורך זמן (שניות)' : 'חזרות לסט לאורך זמן') : 'משקל עבודה לאורך זמן (ק"ג)'}</p>
      <ProgressChart
        points={exLogs.map((l) => ({ date: l.created_at, value: byReps ? l.reps : l.weight_kg }))}
        unit={byReps ? (timed ? 'שניות' : 'חזרות') : 'ק"ג'}
      />
    </section>
  );
}
