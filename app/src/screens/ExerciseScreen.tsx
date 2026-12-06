import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { getExercise, getMuscle, isTimed, TYPE_LABEL } from '../catalog';
import ExerciseDemo from '../components/ExerciseDemo';
import RestTimer from '../components/RestTimer';
import ScreenHeader from '../components/ScreenHeader';
import Stepper from '../components/Stepper';
import YouTubeDemo from '../components/YouTubeDemo';
import { formatDate, formatLog, overloadSuggestion } from '../logic';
import { enterRegion, saveExerciseLog, useActiveWorkout, useExerciseHistory, useSettings, useSkipped, useWeightStep, WEIGHT_STEPS, type LogInput } from '../workout';

export default function ExerciseScreen() {
  const { exerciseId = '' } = useParams();
  const navigate = useNavigate();
  const exercise = getExercise(exerciseId);
  const workout = useActiveWorkout();
  const history = useExerciseHistory(exerciseId);
  const settings = useSettings();
  const { isSkipped, toggle } = useSkipped(workout?.id);
  const [weightStep, setWeightStep] = useWeightStep(exerciseId);

  const [form, setForm] = useState<LogInput | null>(null);
  const [saved, setSaved] = useState(false);

  const current = workout ? history?.find((l) => l.workout_id === workout.id) : undefined;
  const past = (history ?? []).filter((l) => l.workout_id !== workout?.id);
  const previous = past[0];
  const suggestion = exercise ? overloadSuggestion(past, exercise.type) : null;

  // Prefill once data has loaded: this workout's entry, else the suggestion, else the last performance.
  useEffect(() => {
    if (form || history === undefined || workout === undefined || !exercise) return;
    const source = current ?? previous;
    setForm({
      sets: source?.sets ?? 3,
      reps: current ? current.reps : suggestion?.reps ?? source?.reps ?? (isTimed(exercise.id) ? 30 : 10),
      weight_kg: current ? current.weight_kg : suggestion?.weight_kg ?? source?.weight_kg ?? (exercise.type === 'bodyweight' ? 0 : 10),
      note: current?.note ?? '',
    });
  }, [form, history, workout, exercise, current, previous, suggestion]);

  if (!exercise) return <Navigate to="/" replace />;

  const muscle = getMuscle(exercise.region, exercise.muscle);
  const backTo = `/region/${exercise.region}/${exercise.muscle}`;
  const skipKey = `exercise:${exercise.id}`;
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
  }

  return (
    <>
      <ScreenHeader title={exercise.name_he} subtitle={`${muscle?.name_he ?? ''} · ${TYPE_LABEL[exercise.type]}`} back={backTo} />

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
          {saved && (
            <button type="button" className="btn btn--secondary" onClick={() => navigate(backTo)}>
              לתרגיל הבא
            </button>
          )}
        </section>
      )}

      {settings.rest_timer_enabled && <RestTimer seconds={settings.rest_seconds} />}

      {!current && (
        <div className="actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              if (!isSkipped(skipKey)) toggle(skipKey);
              navigate(backTo);
            }}
          >
            דלג על התרגיל
          </button>
        </div>
      )}
    </>
  );
}
