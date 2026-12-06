import { getExercise, isTimed } from '../catalog';
import type { PlanItem } from '../db';
import { formatKg } from '../logic';
import { REST_OPTIONS } from '../plans';
import { ExerciseThumb } from './ExerciseDemo';
import Stepper from './Stepper';

/** Short target line, e.g. "3 × 10 · 40 ק"ג · מנוחה 90 שנ׳". */
export function formatTarget(item: PlanItem): string {
  const reps = isTimed(item.exercise_id) ? `${item.reps} שנ׳` : String(item.reps);
  let text = `${item.sets} × ${reps}`;
  if (item.weight_kg > 0) text += ` · ${formatKg(item.weight_kg)} ק"ג`;
  if (item.rest_seconds) text += ` · מנוחה ${item.rest_seconds} שנ׳`;
  return text;
}

interface Props {
  item: PlanItem;
  index: number;
  open: boolean;
  /** Position in an alternating pair (D29), if any. */
  pair: 'first' | 'second' | null;
  /** Name of the next exercise, when this one can be paired with it. */
  canPairWith?: string;
  partnerName?: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onTogglePair: () => void;
  /** The pair works the same or cooperating muscles (D30). */
  pairConflict?: boolean;
  /** Plan exercises that suit alternating with this one (D30). */
  suggestions?: { name: string; label: string; onPick: () => void }[];
  /** Catalog exercises for the opposing muscle, offered when the plan has none (D30). */
  catalogSuggestions?: { name: string; onAdd: () => void }[];
  onToggle: () => void;
  onChange: (item: PlanItem) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}

/** One exercise in the plan editor: a summary row with ↑/↓ and ✕, that expands to edit the target (D28). */
export default function PlanItemCard({
  item,
  index,
  open,
  pair,
  canPairWith,
  partnerName,
  canMoveUp,
  canMoveDown,
  onTogglePair,
  pairConflict,
  suggestions = [],
  catalogSuggestions = [],
  onToggle,
  onChange,
  onMove,
  onRemove,
}: Props) {
  const exercise = getExercise(item.exercise_id);
  if (!exercise) return null;
  const timed = isTimed(exercise.id);
  const set = (patch: Partial<PlanItem>) => onChange({ ...item, ...patch });

  return (
    <li className={`plan-item${open ? ' is-open' : ''}${pair ? ` is-pair-${pair}` : ''}`}>
      {pair === 'first' && (
        <span className="pair-label">
          ⇅ לסירוגין – סט מפה, סט מפה
          {pairConflict && <span className="pair-label__warn"> · ⚠ שרירים דומים, פחות מומלץ</span>}
        </span>
      )}
      <div className="plan-item__row">
        <span className="plan-item__num">{index + 1}</span>
        <button type="button" className="plan-item__main" onClick={onToggle} aria-expanded={open}>
          <ExerciseThumb mediaId={exercise.media_id} />
          <span className="list-row__text">
            <span className="list-row__title">{exercise.name_he}</span>
            <span className="muted">{formatTarget(item)}</span>
          </span>
        </button>
        <div className="plan-item__arrows">
          <button type="button" className="icon-btn" onClick={() => onMove(-1)} disabled={!canMoveUp} aria-label="הזזה למעלה">
            ↑
          </button>
          <button type="button" className="icon-btn" onClick={() => onMove(1)} disabled={!canMoveDown} aria-label="הזזה למטה">
            ↓
          </button>
        </div>
      </div>
      {open && (
        <div className="plan-item__edit">
          <div className="stepper-grid stepper-grid--2">
            <Stepper label="סטים" value={item.sets} step={1} min={1} onChange={(sets) => set({ sets })} />
            {timed ? (
              <Stepper label="זמן החזקה" value={item.reps} step={5} min={5} unit="שנ׳" onChange={(reps) => set({ reps })} />
            ) : (
              <Stepper label="חזרות" value={item.reps} step={1} min={1} onChange={(reps) => set({ reps })} />
            )}
          </div>
          <Stepper
            label={exercise.type === 'bodyweight' ? 'משקל נוסף' : 'משקל יעד'}
            value={item.weight_kg}
            step={exercise.type === 'barbell' ? 2.5 : 1}
            unit='ק"ג'
            onChange={(weight_kg) => set({ weight_kg })}
          />
          <div className="field">
            <span>מנוחה בין סטים</span>
            <div className="chips" role="radiogroup" aria-label="מנוחה בין סטים">
              {REST_OPTIONS.map((s) => (
                <button
                  key={String(s)}
                  type="button"
                  role="radio"
                  aria-checked={item.rest_seconds === s}
                  className="chip chip--small"
                  onClick={() => set({ rest_seconds: s })}
                >
                  {s === null ? 'בלי' : `${s} שנ׳`}
                </button>
              ))}
            </div>
          </div>
          {!pair && (suggestions.length > 0 || catalogSuggestions.length > 0) && (
            <div className="pair-suggest">
              <span className="pair-suggest__title">⇅ מתאים לסירוגין עם:</span>
              {suggestions.map((s) => (
                <button key={s.name} type="button" className="pair-suggest__btn" onClick={s.onPick}>
                  <span className="list-row__title">{s.name}</span>
                  <span className="pair-suggest__tag">{s.label}</span>
                </button>
              ))}
              {catalogSuggestions.length > 0 && (
                <>
                  <span className="muted">
                    {suggestions.length ? 'או להוסיף מהקטלוג תרגיל לשריר המנוגד:' : 'אין באימון תרגיל לשריר המנוגד. להוסיף מהקטלוג:'}
                  </span>
                  {catalogSuggestions.map((s) => (
                    <button key={s.name} type="button" className="pair-suggest__btn pair-suggest__btn--add" onClick={s.onAdd}>
                      <span className="list-row__title">+ {s.name}</span>
                      <span className="pair-suggest__tag">שרירים מנוגדים</span>
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
          {pair ? (
            <button type="button" className="btn btn--secondary" onClick={onTogglePair}>
              ביטול הסירוגין עם {partnerName}
            </button>
          ) : (
            canPairWith && (
              <button type="button" className="btn btn--secondary" onClick={onTogglePair}>
                ⇅ לסירוגין עם התרגיל הבא ({canPairWith})
              </button>
            )
          )}
          <button type="button" className="btn btn--ghost btn--danger" onClick={onRemove}>
            הסרה מהאימון
          </button>
        </div>
      )}
    </li>
  );
}
