import { getExercise, isTimed, regions, type ExerciseType } from './catalog';
import type { ExerciseLog } from './db';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole calendar days between the given time and today (local time). */
export function daysSince(iso: string, now = new Date()): number {
  const then = new Date(iso);
  const a = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((b - a) / DAY_MS);
}

export type Freshness = 'green' | 'yellow' | 'red' | 'never';

/** SPEC 5ג: up to 4 days green, 5–8 yellow, 9+ red. */
export function freshness(days: number | null): Freshness {
  if (days === null) return 'never';
  if (days <= 4) return 'green';
  if (days <= 8) return 'yellow';
  return 'red';
}

export function daysLabel(days: number | null): string {
  if (days === null) return 'עוד לא אומן';
  if (days === 0) return 'אומן היום';
  if (days === 1) return 'אתמול';
  return `לפני ${days} ימים`;
}

/** Latest log time per region, derived from the logged exercises. */
export function lastTrainedByRegion(logs: ExerciseLog[]): Map<string, string> {
  const result = new Map<string, string>();
  for (const log of logs) {
    const region = getExercise(log.exercise_id)?.region;
    if (!region) continue;
    const prev = result.get(region);
    if (!prev || log.created_at > prev) result.set(region, log.created_at);
  }
  return result;
}

/** SPEC 5ג / D6: an untrained region first (catalog order), otherwise the one trained longest ago. */
export function recommendRegion(lastTrained: Map<string, string>): string | undefined {
  const untrained = regions.find((r) => !lastTrained.has(r.id));
  if (untrained) return untrained.id;
  let best: string | undefined;
  for (const r of regions) {
    if (!best || lastTrained.get(r.id)! < lastTrained.get(best)!) best = r.id;
  }
  return best;
}

export interface OverloadSuggestion {
  text: string;
  weight_kg: number;
  reps: number;
}

/**
 * SPEC 5ג + D17 + D19: if the two latest logs used the same weight and the latest matched
 * or beat the earlier one's sets and reps, suggest +2.5 kg (or +2 reps for bodyweight).
 * `history` must be sorted newest first and exclude the current workout.
 */
export function overloadSuggestion(history: ExerciseLog[], type: ExerciseType): OverloadSuggestion | null {
  if (history.length < 2) return null;
  const [last, prev] = history;
  if (last.weight_kg !== prev.weight_kg) return null;
  if (last.sets < prev.sets || last.reps < prev.reps) return null;
  if (isTimed(last.exercise_id)) {
    return { text: 'החזקת את אותו זמן פעמיים ברצף. אפשר לנסות להוסיף 10 שניות.', weight_kg: last.weight_kg, reps: last.reps + 10 };
  }
  if (type === 'bodyweight') {
    return { text: 'ביצעת את אותו ביצוע פעמיים ברצף. אפשר לנסות 2 חזרות נוספות.', weight_kg: last.weight_kg, reps: last.reps + 2 };
  }
  return { text: 'ביצעת את אותו משקל פעמיים ברצף. אפשר לנסות להוסיף 2.5 ק"ג.', weight_kg: last.weight_kg + 2.5, reps: last.reps };
}

export function formatLog(log: Pick<ExerciseLog, 'exercise_id' | 'sets' | 'reps' | 'weight_kg'>): string {
  const base = isTimed(log.exercise_id) ? `${log.sets} × ${log.reps} שנ׳` : `${log.sets} × ${log.reps}`;
  return log.weight_kg > 0 ? `${base} · ${formatKg(log.weight_kg)} ק"ג` : base;
}

export function formatKg(kg: number): string {
  return Number.isInteger(kg) ? String(kg) : kg.toFixed(1);
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric' });
}
