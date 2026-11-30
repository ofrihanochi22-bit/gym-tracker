import { useNavigate } from 'react-router';
import { regions } from '../catalog';
import { daysLabel, daysSince, freshness, lastTrainedByRegion, recommendRegion } from '../logic';
import { enterRegion, useActiveWorkout, useAllLogs } from '../workout';

export default function Home() {
  const navigate = useNavigate();
  const logs = useAllLogs();
  const workout = useActiveWorkout();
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
