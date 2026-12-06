import { Link } from 'react-router';
import ScreenHeader from '../components/ScreenHeader';
import { movePlan, usePlans } from '../plans';
import { lastUsedLabel } from './PlanDetails';

/** Manage saved workouts: their order on the home screen (D28). */
export default function Plans() {
  const plans = usePlans();
  if (!plans) return null;
  return (
    <>
      <ScreenHeader title="האימונים שלי" subtitle="הסדר כאן הוא הסדר במסך הבית" back="/" />
      {plans.length === 0 ? (
        <p className="empty">עוד לא בנית אימון.</p>
      ) : (
        <ul className="list">
          {plans.map((plan, index) => (
            <li key={plan.id} className="list-row">
              <Link to={`/plans/${plan.id}`} className="list-row__main">
                <span className="list-row__title">{plan.name}</span>
                <span className="muted">
                  {plan.items.length} תרגילים · {lastUsedLabel(plan.last_used_at)}
                </span>
              </Link>
              <div className="plan-item__arrows">
                <button type="button" className="icon-btn" onClick={() => movePlan(plan.id, -1)} disabled={index === 0} aria-label="הזזה למעלה">
                  ↑
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => movePlan(plan.id, 1)}
                  disabled={index === plans.length - 1}
                  aria-label="הזזה למטה"
                >
                  ↓
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="actions">
        <Link to="/plans/new" className="btn btn--primary btn--big">
          + אימון חדש
        </Link>
      </div>
    </>
  );
}
