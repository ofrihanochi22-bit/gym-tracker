import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import ExercisePicker from '../components/ExercisePicker';
import PlanItemCard from '../components/PlanItemCard';
import ScreenHeader from '../components/ScreenHeader';
import type { PlanItem } from '../db';
import { getExercise } from '../catalog';
import { catalogPartners, FIT_LABEL, pairFit, suggestPartners } from '../pairing';
import {
  canMove,
  canPairWithNext,
  createPlan,
  defaultItem,
  insertPaired,
  latestLogs,
  moveBlock,
  pairWith,
  partnerIndex,
  normalizePairs,
  removeAt,
  togglePair,
  updatePlan,
  usePlan,
} from '../plans';
import { useAllLogs } from '../workout';

/** Build or edit a saved workout (D28): name, catalog exercises, order (arrows) and a target per exercise. */
export default function PlanEditor() {
  const { planId } = useParams();
  const navigate = useNavigate();
  const existing = usePlan(planId);
  const logs = useAllLogs();
  const [name, setName] = useState('');
  const [items, setItems] = useState<PlanItem[]>([]);
  const [loaded, setLoaded] = useState(!planId);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (loaded || !existing) return;
    setName(existing.name);
    setItems(existing.items.map((i) => ({ ...i })));
    setLoaded(true);
  }, [existing, loaded]);

  if (planId && existing === null) {
    return (
      <>
        <ScreenHeader title="עריכת אימון" back="/" />
        <p className="empty">האימון לא נמצא.</p>
      </>
    );
  }
  if (!loaded) return null;

  const latest = latestLogs(logs);
  const backTo = planId ? `/plans/${planId}` : '/';

  function toggleExercise(exerciseId: string) {
    setError('');
    const at = items.findIndex((i) => i.exercise_id === exerciseId);
    if (at >= 0) {
      setItems(removeAt(items, at));
    } else {
      setItems([...items, defaultItem(exerciseId, latest.get(exerciseId))]);
    }
    setOpenIndex(null);
  }

  function move(index: number, dir: -1 | 1) {
    const openId = openIndex === null ? null : items[openIndex]?.exercise_id;
    const next = moveBlock(items, index, dir);
    setItems(next);
    setOpenIndex(openId ? next.findIndex((i) => i.exercise_id === openId) : null);
  }

  async function save() {
    if (!name.trim()) return setError('צריך לתת לאימון שם.');
    if (items.length === 0) return setError('צריך להוסיף לפחות תרגיל אחד.');
    const clean = normalizePairs(items);
    const id = planId ? (await updatePlan(planId, { name, items: clean }), planId) : await createPlan(name, clean);
    navigate(`/plans/${id}`, { replace: true });
  }

  return (
    <>
      <ScreenHeader title={planId ? 'עריכת אימון' : 'אימון חדש'} back={backTo} />
      <label className="field">
        <span>שם האימון</span>
        <input
          type="text"
          value={name}
          maxLength={40}
          placeholder="למשל: חזה וכתפיים"
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
        />
      </label>

      <section>
        <h2 className="section-title">תרגילים לפי סדר הביצוע{items.length > 0 && ` · ${items.length}`}</h2>
        {items.length === 0 ? (
          <p className="muted pad">עוד לא נבחרו תרגילים.</p>
        ) : (
          <ul className="list">
            {items.map((item, index) => {
              const partner = partnerIndex(items, index);
              // Only an open, unpaired exercise needs suggestions (D30).
              const suggestions =
                openIndex === index && partner < 0 ? suggestPartners(items, index, (k) => partnerIndex(items, k) < 0) : [];
              return (
                <PlanItemCard
                  key={item.exercise_id}
                  item={item}
                  index={index}
                  pair={partner < 0 ? null : partner > index ? 'first' : 'second'}
                  partnerName={partner >= 0 ? getExercise(items[partner].exercise_id)?.name_he : undefined}
                  canPairWith={canPairWithNext(items, index) ? getExercise(items[index + 1].exercise_id)?.name_he : undefined}
                  canMoveUp={canMove(items, index, -1)}
                  canMoveDown={canMove(items, index, 1)}
                  onTogglePair={() => setItems(togglePair(items, index))}
                  pairConflict={
                    partner > index &&
                    pairFit(getExercise(item.exercise_id)!, getExercise(items[partner].exercise_id)!) === 'conflict'
                  }
                  suggestions={suggestions.map((sug) => ({
                    name: getExercise(items[sug.index].exercise_id)?.name_he ?? '',
                    label: FIT_LABEL[sug.fit],
                    onPick: () => {
                      const next = pairWith(items, index, sug.index);
                      setItems(next);
                      setOpenIndex(next.findIndex((i) => i.exercise_id === item.exercise_id));
                    },
                  }))}
                  catalogSuggestions={
                    partner < 0 && !suggestions.some((sug) => sug.fit === 'antagonist')
                      ? catalogPartners(items, index).map((e) => ({
                          name: e.name_he,
                          onAdd: () => setItems(insertPaired(items, index, defaultItem(e.id, latest.get(e.id)))),
                        }))
                      : []
                  }
                  open={openIndex === index}
                  onToggle={() => setOpenIndex(openIndex === index ? null : index)}
                  onChange={(next) => setItems(items.map((it, k) => (k === index ? next : it)))}
                  onMove={(dir) => move(index, dir)}
                  onRemove={() => {
                    setItems(removeAt(items, index));
                    setOpenIndex(null);
                  }}
                />
              );
            })}
          </ul>
        )}
        {items.length > 0 && (
          <p className="muted pad hint">
            לחיצה על תרגיל פותחת את היעד (סטים, חזרות, משקל ומנוחה) ואת האפשרות לבצע אותו לסירוגין עם התרגיל הבא.
          </p>
        )}
      </section>

      <button type="button" className="btn btn--secondary btn--big" onClick={() => setPicking(true)}>
        + הוספת תרגילים
      </button>

      {error && <p className="form-error">{error}</p>}
      <div className="actions">
        <button type="button" className="btn btn--primary btn--big" onClick={save}>
          שמירת האימון
        </button>
      </div>

      {picking && (
        <ExercisePicker
          title="בחירת תרגילים"
          multi
          selected={items.map((i) => i.exercise_id)}
          onPick={(e) => toggleExercise(e.id)}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  );
}
