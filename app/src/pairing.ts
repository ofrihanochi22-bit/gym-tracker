import { exercises, getExercise, type Exercise } from './catalog';
import type { PlanItem } from './db';

/**
 * Which exercises suit alternating sets (D30). Rules use the catalog's primary muscle only:
 * - antagonist: opposing muscles – the classic pair, one rests while the other works.
 * - separate: different areas that do not tire each other.
 * - conflict: the same muscle, or muscles that work together, so one exercise pre-tires the other.
 */
export type PairFit = 'antagonist' | 'separate' | 'conflict';

const ANTAGONISTS: [string[], string[]][] = [
  [['biceps'], ['triceps']],
  [['upper_chest', 'mid_lower_chest'], ['lats', 'upper_back_traps']],
  [['quads'], ['hamstrings']],
  [['front_delts'], ['rear_delts']],
  [['rectus_abdominis'], ['lower_back']],
];

/** Muscles that work together across regions (pressing, pulling, grip, hip hinge). */
const SYNERGISTS: [string[], string[]][] = [
  [['upper_chest', 'mid_lower_chest'], ['triceps', 'front_delts']],
  [['front_delts', 'side_delts'], ['triceps']],
  [['lats', 'upper_back_traps'], ['biceps', 'forearms', 'rear_delts']],
  [['biceps'], ['forearms']],
  [['lower_back'], ['hamstrings', 'glutes']],
];

const matches = (rules: [string[], string[]][], a: string, b: string) =>
  rules.some(([x, y]) => (x.includes(a) && y.includes(b)) || (x.includes(b) && y.includes(a)));

/** Exercises listed under one muscle that also load its opposite (the pullover works chest and lats). */
const MIXED = new Set(['dumbbell-pullover']);

export function pairFit(a: Exercise, b: Exercise): PairFit {
  if (a.muscle === b.muscle) return 'conflict';
  if (matches(ANTAGONISTS, a.muscle, b.muscle)) return MIXED.has(a.id) || MIXED.has(b.id) ? 'conflict' : 'antagonist';
  if (matches(SYNERGISTS, a.muscle, b.muscle)) return 'conflict';
  // Calves work with anything; otherwise two muscles of the same area tire each other.
  if (a.region === b.region && a.muscle !== 'calves' && b.muscle !== 'calves') return 'conflict';
  return 'separate';
}

export const FIT_LABEL: Record<Exclude<PairFit, 'conflict'>, string> = {
  antagonist: 'שרירים מנוגדים',
  separate: 'אזורים שונים',
};

/** Free weights and bodyweight can be done anywhere, so they are easier to alternate with a station. */
const portable = (e: Exercise) => e.type === 'dumbbell' || e.type === 'bodyweight';

export interface PartnerSuggestion {
  index: number;
  fit: Exclude<PairFit, 'conflict'>;
}

/**
 * Up to `limit` exercises of the plan that suit alternating with item `i`, best first:
 * opposing muscles, then easy-to-move equipment, then the closest in order.
 * `isFree(k)` says whether item k is not already in a pair.
 */
export function suggestPartners(items: PlanItem[], i: number, isFree: (k: number) => boolean, limit = 3): PartnerSuggestion[] {
  const base = getExercise(items[i].exercise_id);
  if (!base) return [];
  const out: (PartnerSuggestion & { score: number })[] = [];
  items.forEach((it, k) => {
    if (k === i || !isFree(k)) return;
    const ex = getExercise(it.exercise_id);
    if (!ex) return;
    const fit = pairFit(base, ex);
    if (fit === 'conflict') return;
    const score = (fit === 'antagonist' ? 100 : 0) + (portable(ex) ? 10 : 0) - Math.abs(k - i);
    out.push({ index: k, fit, score });
  });
  return out.sort((a, b) => b.score - a.score).slice(0, limit).map(({ index, fit }) => ({ index, fit }));
}

/** Catalog exercises for the opposing muscle that are not in the plan yet (easy-to-move equipment first). */
export function catalogPartners(items: PlanItem[], i: number, limit = 2): Exercise[] {
  const base = getExercise(items[i].exercise_id);
  if (!base) return [];
  const inPlan = new Set(items.map((it) => it.exercise_id));
  return exercises
    .filter((e) => !inPlan.has(e.id) && pairFit(base, e) === 'antagonist')
    .sort((a, b) => Number(portable(b)) - Number(portable(a)))
    .slice(0, limit);
}
