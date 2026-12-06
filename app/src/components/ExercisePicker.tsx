import { useEffect, useMemo, useState } from 'react';
import { exercises, regions, TYPE_LABEL, TYPE_ORDER, type Exercise } from '../catalog';
import { ExerciseThumb } from './ExerciseDemo';

interface Props {
  title: string;
  /** Exercise ids already chosen; they show a ✓ and tapping removes them (multi mode only). */
  selected?: string[];
  /** Called with the tapped exercise. In multi mode the picker stays open. */
  onPick: (exercise: Exercise) => void;
  onClose: () => void;
  /** Limit the list (e.g. to the same muscle when swapping). */
  only?: (exercise: Exercise) => boolean;
  multi?: boolean;
  /** Exercises that cannot be picked (already in the workout). */
  disabled?: string[];
}

const typeRank = (e: Exercise) => TYPE_ORDER.indexOf(e.type);

/** Full-screen catalog picker (D28): region → muscle groups, plus a Hebrew search. */
export default function ExercisePicker({ title, selected = [], onPick, onClose, only, multi, disabled = [] }: Props) {
  const [query, setQuery] = useState('');
  const pool = useMemo(() => (only ? exercises.filter(only) : exercises), [only]);
  const q = query.trim();

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const muscleName = (e: Exercise) =>
    regions.find((r) => r.id === e.region)?.muscles.find((m) => m.id === e.muscle)?.name_he ?? '';

  const row = (e: Exercise) => {
    const isSelected = selected.includes(e.id);
    const isDisabled = !isSelected && disabled.includes(e.id);
    return (
      <li key={e.id}>
        <button
          type="button"
          className={`picker-row${isSelected ? ' is-selected' : ''}`}
          onClick={() => onPick(e)}
          disabled={isDisabled}
          aria-pressed={multi ? isSelected : undefined}
        >
          <ExerciseThumb mediaId={e.media_id} />
          <span className="list-row__text">
            <span className="list-row__title">{e.name_he}</span>
            <span className="muted">
              {q ? `${muscleName(e)} · ` : ''}
              {TYPE_LABEL[e.type]}
              {isDisabled && ' · כבר באימון'}
            </span>
          </span>
          <span className="picker-row__mark" aria-hidden="true">
            {isSelected ? '✓' : multi ? '+' : '←'}
          </span>
        </button>
      </li>
    );
  };

  const results = q ? pool.filter((e) => e.name_he.includes(q) || muscleName(e).includes(q)) : [];
  const groupedRegions = regions.filter((r) => pool.some((e) => e.region === r.id));
  const singleRegion = groupedRegions.length === 1;

  return (
    <div className="picker" role="dialog" aria-modal="true" aria-label={title}>
      <header className="picker__header">
        <h2>{title}</h2>
        <button type="button" className="btn btn--primary" onClick={onClose}>
          {multi ? `סיום${selected.length ? ` (${selected.length})` : ''}` : 'ביטול'}
        </button>
      </header>
      <input
        type="search"
        className="picker__search"
        placeholder="חיפוש תרגיל או שריר"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="חיפוש"
      />
      <div className="picker__body">
        {q ? (
          results.length ? <ul className="list">{results.map(row)}</ul> : <p className="empty">לא נמצאו תרגילים.</p>
        ) : (
          groupedRegions.map((region) => (
            <details key={region.id} className="picker__region" open={singleRegion}>
              <summary>
                {region.name_he}
                {(() => {
                  const n = selected.filter((id) => pool.find((e) => e.id === id)?.region === region.id).length;
                  return n > 0 ? <span className="picker__count">{n}</span> : null;
                })()}
              </summary>
              {region.muscles.map((muscle) => {
                const list = pool.filter((e) => e.region === region.id && e.muscle === muscle.id).sort((a, b) => typeRank(a) - typeRank(b));
                if (!list.length) return null;
                return (
                  <section key={muscle.id}>
                    <h3 className="section-title">{muscle.name_he}</h3>
                    <ul className="list">{list.map(row)}</ul>
                  </section>
                );
              })}
            </details>
          ))
        )}
      </div>
    </div>
  );
}
