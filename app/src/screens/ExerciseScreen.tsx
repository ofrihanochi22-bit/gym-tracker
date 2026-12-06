import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { getExercise, getMuscle, isTimed, TYPE_LABEL } from '../catalog';
import ExerciseDemo from '../components/ExerciseDemo';
import ExercisePicker from '../components/ExercisePicker';
import { formatTarget } from '../components/PlanItemCard';
import RestTimer from '../components/RestTimer';
import ScreenHeader from '../components/ScreenHeader';
import Stepper from '../components/Stepper';
import YouTubeDemo from '../components/YouTubeDemo';
import { formatDate, formatLog, overloadSuggestion } from '../logic';
import { defaultItem, latestLogs, nextInRun, partnerIndex, usePlanRun } from '../plans';
import {
  enterRegion,
  saveExerciseLog,
  useActiveWorkout,
  useAllLogs,
  useExerciseHistory,
  useSettings,
  useSkipped,
  useWeightStep,
  useWorkoutLogs,
  WEIGHT_STEPS,
  type LogInput,
} from '../workout';

export default function ExerciseScreen() {
  const { exerciseId = '' } = useParams();
  const navigate = useNavigate();
  const exercise = getExercise(exerciseId);
  const workout = useActiveWorkout();
  const history = useExerciseHistory(exerciseId);
  const settings = useSettings();
  const { isSkipped, toggle } = useSkipped(workout?.id);
  const [weightStep, setWeightStep] = useWeightStep(exerciseId);
  const planRun = usePlanRun(workout);
  const workoutLogs = useWorkoutLogs(workout?.id);
  const allLogs = useAllLogs();

  const [form, setForm] = useState<LogInput | null>(null);
  const [saved, setSaved] = useState(false);
  const [restSignal, setRestSignal] = useState(0);
  const [swapping, setSwapping] = useState(false);

  // Saved-workout mode (D28): this exercise is part of the run of the active workout.
  const run = planRun.run;
  const runIndex = run ? run.items.findIndex((i) => i.exercise_id === exerciseId) : -1;
  const runItem = runIndex >= 0 ? run!.items[runIndex] : undefined;
  const planLoading = Boolean(workout?.plan_id) && planRun.plan === undefined;

  const current = workout ? history?.find((l) => l.workout_id === workout.id) : undefined;
  const past = (history ?? []).filter((l) => l.workout_id !== workout?.id);
  const previous = past[0];
  const suggestion = exercise ? overloadSuggestion(past, exercise.type) : null;

  // Prefill once data has loaded: this workout's entry, else the saved-workout target, else the suggestion,
  // else the last performance.
  useEffect(() => {
    if (form || history === undefined || workout === undefined || planLoading || !exercise) return;
    if (!current && runItem) {
      setForm({ sets: runItem.sets, reps: runItem.reps, weight_kg: runItem.weight_kg, note: '' });
      return;
    }
    const source = current ?? previous;
    setForm({
      sets: source?.sets ?? 3,
      reps: current ? current.reps : suggestion?.reps ?? source?.reps ?? (isTimed(exercise.id) ? 30 : 10),
      weight_kg: current ? current.weight_kg : suggestion?.weight_kg ?? source?.weight_kg ?? (exercise.type === 'bodyweight' ? 0 : 10),
      note: current?.note ?? '',
    });
  }, [form, history, workout, planLoading, exercise, current, previous, suggestion, runItem]);

  if (!exercise) return <Navigate to="/" replace />;

  const muscle = getMuscle(exercise.region, exercise.muscle);
  const backTo = runItem ? '/run' : `/region/${exercise.region}/${exercise.muscle}`;
  const skipKey = `exercise:${exercise.id}`;
  const loggedIds = new Set((workoutLogs ?? []).map((l) => l.exercise_id));

  /** Next exercise of the saved workout that is neither logged nor skipped; the summary when all are done. */
  function goNext() {
    if (!run) return navigate(backTo);
    const next = nextInRun(run.items, exerciseId, (id) => loggedIds.has(id) || isSkipped(`exercise:${id}`));
    navigate(next ? `/exercise/${next}` : '/summary');
  }
  const update = (patch: Partial<LogInput>) => {
    setSaved(false);
    setForm((f) => (f ? { ...f, ...patch } : f));
  };

  async function save() {
    if (!form || !exercise) return;
    const w = await enterRegion(exercise.region);
    await saveExerciseLog(w.id, exercise.id, form);
    if (isSkipped(skipKey)) toggle(skipKey);
    setSaved(true);
    if (runItem?.rest_seconds) setRestSignal((n) => n + 1);
  }

  const doneCount = run ? run.items.filter((i) => loggedIds.has(i.exercise_id) || i.exercise_id === exerciseId && saved).length : 0;

  return (
    <>
      <ScreenHeader title={exercise.name_he} subtitle={`${muscle?.name_he ?? ''} · ${TYPE_LABEL[exercise.type]}`} back={backTo} />

      {run && runItem && planRun.plan && (
        <button type="button" className="run-progress" onClick={() => navigate('/run')}>
          <span>
            <strong>
              תרגיל {runIndex + 1} מתוך {run.items.length}
            </strong>{' '}
            · {planRun.plan.name}
          </span>
          <span className="run-progress__bar" aria-hidden="true">
            <span style={{ width: `${(doneCount / run.items.length) * 100}%` }} />
          </span>
          <span className="run-progress__link">כל התרגילים ←</span>
        </button>
      )}

      {run && runItem && (() => {
        const p = partnerIndex(run.items, runIndex);
        if (p < 0) return null;
        const pair = p > runIndex ? [runIndex, p] : [p, runIndex];
        return (
          <div className="pair-switch">
            <span className="pair-switch__title">⇅ לסירוגין – סט מפה, סט מפה</span>
            <div className="pair-switch__tabs" role="tablist">
              {pair.map((k) => {
                const id = run.items[k].exercise_id;
                const isCurrent = id === exerciseId;
                const done = loggedIds.has(id) || (isCurrent && saved);
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    className="pair-switch__tab"
                    onClick={() => !isCurrent && navigate(`/exercise/${id}`, { replace: true })}
                  >
                    {done && <span className="check">✓ </span>}
                    {getExercise(id)?.name_he}
                  </button>
                );
              })}
            </div>
            <span className="muted">עוברים בין התרגילים בכל סט. בסוף מתעדים כל תרגיל בלשונית שלו.</span>
          </div>
        );
      })()}
      <ExerciseDemo mediaId={exercise.media_id} alt={exercise.name_he} />
      {exercise.youtube_id && <YouTubeDemo videoId={exercise.youtube_id} title={exercise.name_he} />}

      <section className="card">
        <h2 className="card__title">דגשי ביצוע</h2>
        <ul className="bullets">
          {exercise.tips_he.map((t) => <li key={t}>{t}</li>)}
        </ul>
        <h2 className="card__title card__title--warn">טעויות נפוצות</h2>
        <ul className="bullets bullets--warn">
          {exercise.mistakes_he.map((t) => <li key={t}>{t}</li>)}
        </ul>
      </section>

      <section className="card">
          {runItem && (
          <p className="target">
            <span className="muted">היעד באימון: </span>
            <strong>{formatTarget(runItem)}</strong>
          </p>
        )}
        <h2 className="card__title">בפעם הקודמת</h2>
        {previous ? (
          <p className="previous">
            <strong>{formatLog(previous)}</strong>
            <span className="muted"> · {formatDate(previous.created_at)}</span>
            {previous.note && <span className="previous__note">„{previous.note}"</span>}
          </p>
        ) : (
          <p className="muted">זו הפעם הראשונה שאתה מבצע את התרגיל.</p>
        )}
        {suggestion && <p className="suggestion">💪 {suggestion.text}</p>}
      </section>

      {form && (
        <section className="card log-form">
          <h2 className="card__title">{current ? 'עדכון הביצוע של היום' : 'תיעוד ביצוע'}</h2>
          <div className="stepper-grid">
            <Stepper label="סטים" value={form.sets} step={1} min={1} onChange={(sets) => update({ sets })} />
            {isTimed(exercise.id) ? (
              <Stepper label="זמן החזקה" value={form.reps} step={5} min={5} unit="שנ׳" onChange={(reps) => update({ reps })} />
            ) : (
              <Stepper label="חזרות" value={form.reps} step={1} min={1} onChange={(reps) => update({ reps })} />
            )}
          </div>
          <Stepper
            label={exercise.type === 'bodyweight' ? 'משקל נוסף' : 'משקל'}
            value={form.weight_kg}
            step={weightStep}
            unit='ק"ג'
            onChange={(weight_kg) => update({ weight_kg })}
          />
          <div className="weight-step">
            <span className="muted">קפיצות של</span>
            <div className="chips" role="radiogroup" aria-label="גודל הקפיצה במשקל">
              {WEIGHT_STEPS.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={weightStep === s}
                  className="chip chip--small"
                  onClick={() => setWeightStep(s)}
                >
                  {s} ק"ג
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span>הערה (לא חובה)</span>
            <input type="text" value={form.note} onChange={(e) => update({ note: e.target.value })} placeholder="למשל: הסט האחרון היה קשה" />
          </label>
          <button type="button" className="btn btn--primary btn--big" onClick={save}>
            {saved ? '✓ נשמר' : current ? 'עדכון' : 'שמירה'}
          </button>
          {saved && runItem && (
            <button type="button" className="btn btn--primary btn--big" onClick={goNext}>
              {nextInRun(run!.items, exerciseId, (id) => loggedIds.has(id) || id === exerciseId || isSkipped(`exercise:${id}`))
                ? 'לתרגיל הבא ←'
                : 'סיימתי – לסיכום'}
            </button>
          )}
          {saved && !runItem && (
            <button type="button" className="btn btn--secondary" onClick={() => navigate(backTo)}>
              לתרגיל הבא
            </button>
          )}
        </section>
      )}

      {runItem?.rest_seconds ? (
        <RestTimer seconds={runItem.rest_seconds} startSignal={restSignal} />
      ) : (
        settings.rest_timer_enabled && <RestTimer seconds={settings.rest_seconds} />
      )}

      {!current && (
        <div className="actions">
          {runItem && (
            <button type="button" className="btn btn--secondary" onClick={() => setSwapping(true)}>
              החלפה בתרגיל אחר
            </button>
          )}
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              if (!isSkipped(skipKey)) toggle(skipKey);
              if (runItem) goNext();
              else navigate(backTo);
            }}
          >
            דלג על התרגיל
          </button>
        </div>
      )}

      {swapping && runItem && run && (
        <ExercisePicker
          title={`החלפה: ${muscle?.name_he ?? ''}`}
          only={(e) => e.region === exercise.region && e.muscle === exercise.muscle && e.id !== exercise.id}
          disabled={run.items.map((i) => i.exercise_id)}
          onClose={() => setSwapping(false)}
          onPick={(e) => {
            const latest = latestLogs(allLogs).get(e.id);
            planRun.swap(runIndex, { ...defaultItem(e.id, latest), rest_seconds: runItem.rest_seconds });
            setSwapping(false);
            navigate(`/exercise/${e.id}`, { replace: true });
          }}
        />
      )}
    </>
  );
}
