import { Navigate, useNavigate, useParams } from 'react-router';
import { getExercise } from '../catalog';
import { ExerciseThumb } from '../components/ExerciseDemo';
import { formatTarget } from '../components/PlanItemCard';
import ScreenHeader from '../components/ScreenHeader';
import { daysSince } from '../logic';
import { deletePlan, duplicatePlan, initRun, partnerIndex, updatePlan, usePlan } from '../plans';
import { startPlanWorkout, useActiveWorkout } from '../workout';

/** CSS modifier for an exercise in an alternating pair (D29). */
export function pairClass(items: Parameters<typeof partnerIndex>[0], index: number): string {
  const p = partnerIndex(items, index);
  return p < 0 ? '' : p > index ? ' is-pair-first' : ' is-pair-second';
}

export function lastUsedLabel(iso: string | null): string {
  if (!iso) return 'עוד לא בוצע';
  const days = daysSince(iso);
  if (days === 0) return 'בוצע היום';
  if (days === 1) return 'בוצע אתמול';
  return `בוצע לפני ${days} ימים`;
}

/** A saved workout: its exercises and targets, with start, edit, duplicate and delete (D28). */
export default function PlanDetails() {
  const { planId = '' } = useParams();
  const navigate = useNavigate();
  const plan = usePlan(planId);
  const workout = useActiveWorkout();

  if (plan === undefined || workout === undefined) return null;
  if (plan === null) return <Navigate to="/" replace />;

  const runningThis = workout?.plan_id === plan.id;

  async function start() {
    if (!plan) return;
    if (runningThis) return navigate('/run');
    if (workout && !window.confirm(`יש אימון פעיל. לסיים אותו ולהתחיל את "${plan.name}"?`)) return;
    const w = await startPlanWorkout(plan.id);
    initRun(w.id, plan);
    await updatePlan(plan.id, { last_used_at: w.started_at });
    navigate('/warmup');
  }

  async function duplicate() {
    if (!plan) return;
    const id = await duplicatePlan(plan.id);
    if (id) navigate(`/plans/${id}/edit`);
  }

  async function remove() {
    if (!plan || !window.confirm(`למחוק את האימון "${plan.name}"? ההיסטוריה של האימונים שכבר בוצעו נשמרת.`)) return;
    await deletePlan(plan.id);
    navigate('/', { replace: true });
  }

  return (
    <>
      <ScreenHeader
        title={plan.name}
        subtitle={`${plan.items.length === 1 ? 'תרגיל אחד' : `${plan.items.length} תרגילים`} · ${lastUsedLabel(plan.last_used_at)}`}
        back="/"
      />
      <ol className="list plan-list">
        {plan.items.map((item, index) => {
          const ex = getExercise(item.exercise_id);
          if (!ex) return null;
          return (
            <li key={item.exercise_id} className={`list-row${pairClass(plan.items, index)}`}>
              {partnerIndex(plan.items, index) === index + 1 && <span className="pair-label">⇅ לסירוגין – סט מפה, סט מפה</span>}
              <span className="plan-item__num">{index + 1}</span>
              <div className="list-row__main list-row__main--thumb">
                <ExerciseThumb mediaId={ex.media_id} />
                <span className="list-row__text">
                  <span className="list-row__title">{ex.name_he}</span>
                  <span className="muted">{formatTarget(item)}</span>
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="actions">
        <button type="button" className="btn btn--primary btn--big" onClick={start}>
          {runningThis ? 'המשך האימון' : 'התחל אימון'}
        </button>
        <div className="actions__row">
          <button type="button" className="btn btn--secondary" onClick={() => navigate(`/plans/${plan.id}/edit`)}>
            עריכה
          </button>
          <button type="button" className="btn btn--secondary" onClick={duplicate}>
            שכפול
          </button>
          <button type="button" className="btn btn--secondary btn--danger" onClick={remove}>
            מחיקה
          </button>
        </div>
      </div>
    </>
  );
}
