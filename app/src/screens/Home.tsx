import { Link, useNavigate } from 'react-router';
import { InstallCard } from '../components/OfflineSettings';
import { regions } from '../catalog';
import { daysLabel, daysSince, freshness, lastTrainedByRegion, recommendRegion } from '../logic';
import { usePlans } from '../plans';
import { enterRegion, useActiveWorkout, useAllLogs } from '../workout';
import { lastUsedLabel } from './PlanDetails';

export default function Home() {
  const navigate = useNavigate();
  const logs = useAllLogs();
  const workout = useActiveWorkout();
  const plans = usePlans();
  const lastTrained = lastTrainedByRegion(logs ?? []);
  const recommended = logs ? recommendRegion(lastTrained) : undefined;

  async function open(regionId: string) {
    await enterRegion(regionId);
    navigate(`/region/${regionId}`);
  }

  return (
    <>
      <header className="screen-header">
        <div>
          <h1>{workout ? 'איזה אזור עכשיו?' : 'איזה חלק בגוף אתה רוצה לאמן?'}</h1>
        </div>
      </header>
      <InstallCard dismissible />
      {plans && (
        <section className="plans-row" aria-label="האימונים שלי">
          <div className="plans-row__head">
            <h2 className="section-title">האימונים שלי</h2>
            {plans.length > 1 && (
              <Link to="/plans" className="plans-row__manage">
                סידור
              </Link>
            )}
          </div>
          <div className="plans-row__scroll">
            {plans.map((plan) => (
              <Link
                key={plan.id}
                to={`/plans/${plan.id}`}
                className={`plan-card${workout?.plan_id === plan.id ? ' is-active' : ''}`}
              >
                <span className="plan-card__name">{plan.name}</span>
                <span className="muted">{plan.items.length === 1 ? 'תרגיל אחד' : `${plan.items.length} תרגילים`}</span>
                <span className="muted">{workout?.plan_id === plan.id ? 'באימון עכשיו' : lastUsedLabel(plan.last_used_at)}</span>
              </Link>
            ))}
            <Link to="/plans/new" className="plan-card plan-card--new">
              <span className="plan-card__plus" aria-hidden="true">+</span>
              <span>{plans.length ? 'אימון חדש' : 'בנה אימון משלך'}</span>
            </Link>
          </div>
        </section>
      )}
      {plans && plans.length > 0 && <h2 className="section-title">או לפי אזור בגוף</h2>}
      <div className="region-grid">
        {regions.map((region) => {
          const last = lastTrained.get(region.id);
          const days = last ? daysSince(last) : null;
          const inWorkout = workout?.regions.includes(region.id);
          return (
            <button
              key={region.id}
              type="button"
              className={`region-card fresh-${freshness(days)}`}
              onClick={() => open(region.id)}
            >
              {region.id === recommended && <span className="badge">מומלץ</span>}
              <span className="region-card__name">{region.name_he}</span>
              <span className="region-card__days">
                <span className="fresh-dot" aria-hidden="true" />
                {daysLabel(days)}
              </span>
              {inWorkout && <span className="region-card__current">באימון הנוכחי</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}
