import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useState } from 'react';
import { getExercise, isTimed } from './catalog';
import { db, newId, nowIso, type ExerciseLog, type PlanItem, type Workout, type WorkoutPlan } from './db';
import { scheduleSync } from './sync';
import { currentUserId, planRunKey } from './workout';

/** Saved workouts (D28): CRUD, ordering on the home screen, and the on-device run state of the current workout. */

export const REST_OPTIONS = [null, 60, 90, 120, 180] as const;

const alive = (p: WorkoutPlan) => !p.deleted_at;

// ---- Hooks ----

/** The user's saved workouts in home-screen order. */
export function usePlans(): WorkoutPlan[] | undefined {
  return useLiveQuery(async () => (await db.workout_plans.toArray()).filter(alive).sort(byOrder));
}

export function usePlan(planId: string | null | undefined): WorkoutPlan | null | undefined {
  // undefined = loading, null = missing or deleted.
  // The id travels with the result: when planId changes, useLiveQuery briefly returns the previous result.
  const result = useLiveQuery(async () => {
    if (!planId) return { planId, plan: null };
    const plan = await db.workout_plans.get(planId);
    return { planId, plan: plan && alive(plan) ? plan : null };
  }, [planId]);
  if (!planId) return null;
  return result && result.planId === planId ? result.plan : undefined;
}

/** Every plan by id, deleted ones included, so history can still show the name of a plan that was removed. */
export function usePlanNames(): Map<string, string> | undefined {
  return useLiveQuery(async () => new Map((await db.workout_plans.toArray()).map((p) => [p.id, p.name])));
}

function byOrder(a: WorkoutPlan, b: WorkoutPlan) {
  return a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at);
}

// ---- Writes ----

async function nextSortOrder(): Promise<number> {
  const all = (await db.workout_plans.toArray()).filter(alive);
  return all.reduce((max, p) => Math.max(max, p.sort_order), -1) + 1;
}

export async function createPlan(name: string, items: PlanItem[]): Promise<string> {
  const plan: WorkoutPlan = {
    id: newId(),
    user_id: currentUserId(),
    name: name.trim(),
    sort_order: await nextSortOrder(),
    items,
    last_used_at: null,
    created_at: nowIso(),
    updated_at: nowIso(),
    deleted_at: null,
    dirty: 1,
  };
  await db.workout_plans.add(plan);
  scheduleSync();
  return plan.id;
}

export async function updatePlan(planId: string, patch: Partial<Pick<WorkoutPlan, 'name' | 'items' | 'last_used_at'>>): Promise<void> {
  await db.workout_plans.update(planId, {
    ...patch,
    ...(patch.name !== undefined && { name: patch.name.trim() }),
    updated_at: nowIso(),
    dirty: 1,
  });
  scheduleSync();
}

/** Soft delete (D25), so the removal reaches every device. */
export async function deletePlan(planId: string): Promise<void> {
  await db.workout_plans.update(planId, { deleted_at: nowIso(), updated_at: nowIso(), dirty: 1 });
  scheduleSync();
}

export async function duplicatePlan(planId: string): Promise<string | undefined> {
  const source = await db.workout_plans.get(planId);
  if (!source) return undefined;
  return createPlan(`${source.name} (עותק)`, source.items.map((i) => ({ ...i })));
}

/** Moves a plan one place up (-1) or down (+1) in the home-screen order. */
export async function movePlan(planId: string, dir: -1 | 1): Promise<void> {
  await db.transaction('rw', db.workout_plans, async () => {
    const list = (await db.workout_plans.toArray()).filter(alive).sort(byOrder);
    const i = list.findIndex((p) => p.id === planId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    // Renumber all, so older equal sort_order values cannot keep the order ambiguous.
    for (let k = 0; k < list.length; k++) {
      if (list[k].sort_order !== k) {
        await db.workout_plans.update(list[k].id, { sort_order: k, updated_at: nowIso(), dirty: 1 });
      }
    }
  });
  scheduleSync();
}

/** Target for an exercise newly added to a plan: its latest performance, else 3 × 10 (30 s for holds) with no weight. */
export function defaultItem(exerciseId: string, latest?: ExerciseLog): PlanItem {
  if (latest) {
    return { exercise_id: exerciseId, sets: latest.sets, reps: latest.reps, weight_kg: latest.weight_kg, rest_seconds: null };
  }
  return { exercise_id: exerciseId, sets: 3, reps: isTimed(exerciseId) ? 30 : 10, weight_kg: 0, rest_seconds: null };
}

/** Latest log per exercise (logs are given newest first). */
export function latestLogs(logs: ExerciseLog[] | undefined): Map<string, ExerciseLog> {
  const latest = new Map<string, ExerciseLog>();
  for (const log of logs ?? []) if (!latest.has(log.exercise_id)) latest.set(log.exercise_id, log);
  return latest;
}

/** Regions of the plan's exercises, in first-appearance order (for the warm-up, D20). */
export function planRegions(items: Pick<PlanItem, 'exercise_id'>[]): string[] {
  const out: string[] = [];
  for (const i of items) {
    const r = getExercise(i.exercise_id)?.region;
    if (r && !out.includes(r)) out.push(r);
  }
  return out;
}

// ---- Alternating pairs (D29): item i with paired_with_next is done alternately with item i+1 ----

/** Index of the exercise this one alternates with, or -1. Flags that would chain three exercises are ignored. */
export function partnerIndex(items: PlanItem[], i: number): number {
  const linkedToNext = (k: number): boolean =>
    k >= 0 && k < items.length - 1 && Boolean(items[k].paired_with_next) && !linkedToNext(k - 1);
  if (linkedToNext(i)) return i + 1;
  if (linkedToNext(i - 1)) return i - 1;
  return -1;
}

/** Drops flags that do not form a valid pair (last item, chains), so stored data stays clean. */
export function normalizePairs<T extends PlanItem>(items: T[]): T[] {
  return items.map((it, i) => {
    const valid = partnerIndex(items, i) === i + 1;
    if (valid === Boolean(it.paired_with_next)) return it;
    const { paired_with_next: _p, ...rest } = it;
    return (valid ? { ...rest, paired_with_next: true } : rest) as T;
  });
}

/** Links item i with the next one, or unlinks the pair it is in. */
export function togglePair<T extends PlanItem>(items: T[], i: number): T[] {
  const partner = partnerIndex(items, i);
  const next = [...items];
  if (partner >= 0) {
    const first = Math.min(i, partner);
    const { paired_with_next: _p, ...rest } = next[first];
    next[first] = rest as T;
    return next;
  }
  if (i >= items.length - 1 || partnerIndex(items, i + 1) >= 0) return items;
  next[i] = { ...next[i], paired_with_next: true };
  return next;
}

/** Moves item j right after item i and pairs them (D30). Both must be free of other pairs. */
export function pairWith<T extends PlanItem>(items: T[], i: number, j: number): T[] {
  const moved = items[j];
  const rest = items.filter((_, k) => k !== j);
  const at = rest.indexOf(items[i]);
  rest.splice(at + 1, 0, moved);
  rest[at] = { ...rest[at], paired_with_next: true };
  return normalizePairs(rest);
}

/** Inserts a new item right after item i, paired with it (D30). */
export function insertPaired<T extends PlanItem>(items: T[], i: number, item: T): T[] {
  const next = [...items];
  next.splice(i + 1, 0, item);
  next[i] = { ...next[i], paired_with_next: true };
  return normalizePairs(next);
}

/** Can item i be linked with the next one (neither is already in a pair)? */
export function canPairWithNext(items: PlanItem[], i: number): boolean {
  return i < items.length - 1 && partnerIndex(items, i) < 0 && partnerIndex(items, i + 1) < 0;
}

/** Removes item i; its partner stays in the plan as a regular exercise. */
export function removeAt<T extends PlanItem>(items: T[], i: number): T[] {
  const next = items.map((it, k) => {
    if (k === i - 1 && partnerIndex(items, k) === i) {
      const { paired_with_next: _p, ...rest } = it;
      return rest as T;
    }
    return it;
  });
  next.splice(i, 1);
  return normalizePairs(next);
}

/** Moves the exercise at `index` one block up/down; a pair moves together. Returns the new array. */
export function moveBlock<T extends PlanItem>(items: T[], index: number, dir: -1 | 1): T[] {
  const blocks: T[][] = [];
  for (let i = 0; i < items.length; i++) {
    if (partnerIndex(items, i) === i + 1) {
      blocks.push([items[i], items[i + 1]]);
      i++;
    } else {
      blocks.push([items[i]]);
    }
  }
  let b = 0;
  for (let seen = 0; b < blocks.length; b++) {
    seen += blocks[b].length;
    if (index < seen) break;
  }
  const j = b + dir;
  if (j < 0 || j >= blocks.length) return items;
  [blocks[b], blocks[j]] = [blocks[j], blocks[b]];
  return normalizePairs(blocks.flat());
}

/** Whether the arrow in this direction would move anything for the exercise at `index`. */
export function canMove(items: PlanItem[], index: number, dir: -1 | 1): boolean {
  return moveBlock(items, index, dir) !== items;
}

// ---- Run state of the current workout (on the device only) ----

export type RunOrigin = 'plan' | 'swap' | 'added';

export interface RunItem extends PlanItem {
  origin: RunOrigin;
}

export interface PlanRun {
  planId: string;
  items: RunItem[];
  /** True once the user swapped, added or reordered exercises. Skipping is not a change. */
  changed: boolean;
}

const RUN_EVENT = 'plan-run-changed';

function readRun(workoutId: string): PlanRun | null {
  try {
    const raw = localStorage.getItem(planRunKey(workoutId));
    return raw ? (JSON.parse(raw) as PlanRun) : null;
  } catch {
    return null;
  }
}

function writeRun(workoutId: string, run: PlanRun) {
  localStorage.setItem(planRunKey(workoutId), JSON.stringify(run));
  window.dispatchEvent(new Event(RUN_EVENT));
}

export function runFromPlan(plan: WorkoutPlan): PlanRun {
  return { planId: plan.id, items: plan.items.map((i) => ({ ...i, origin: 'plan' })), changed: false };
}

/** Writes the initial run state for a workout that was just started from a plan. */
export function initRun(workoutId: string, plan: WorkoutPlan) {
  writeRun(workoutId, runFromPlan(plan));
}

/**
 * Run state of the active workout, when it was started from a plan.
 * On a device that has no run state yet (e.g. the workout was started on another phone), it is built from the plan.
 */
export function usePlanRun(workout: Workout | null | undefined) {
  const workoutId = workout?.id;
  const plan = usePlan(workout?.plan_id);
  const [run, setRun] = useState<PlanRun | null>(() => (workoutId ? readRun(workoutId) : null));

  useEffect(() => {
    const sync = () => setRun(workoutId ? readRun(workoutId) : null);
    sync();
    window.addEventListener(RUN_EVENT, sync);
    return () => window.removeEventListener(RUN_EVENT, sync);
  }, [workoutId]);

  useEffect(() => {
    if (workoutId && plan && !readRun(workoutId)) writeRun(workoutId, runFromPlan(plan));
  }, [workoutId, plan]);

  const change = useCallback(
    (fn: (items: RunItem[]) => RunItem[]) => {
      if (!workoutId) return;
      const current = readRun(workoutId);
      if (!current) return;
      writeRun(workoutId, { ...current, items: fn([...current.items]), changed: true });
    },
    [workoutId],
  );

  const active = workout?.plan_id && run && run.planId === workout.plan_id ? run : null;

  return {
    run: active,
    plan,
    move: (index: number, dir: -1 | 1) => change((items) => moveBlock(items, index, dir)),
    swap: (index: number, item: PlanItem) =>
      change((items) =>
        items.map((it, k) => {
          if (k !== index) return it;
          const { paired_with_next: _p, ...target } = item;
          return { ...target, ...(it.paired_with_next && { paired_with_next: true }), origin: 'swap' };
        }),
      ),
    add: (item: PlanItem) => change((items) => [...items, { ...item, origin: 'added' }]),
  };
}

/**
 * The exercise to go to after `currentId`: the next one in order that is neither logged nor skipped,
 * wrapping around to earlier ones that were passed over. undefined = everything is done.
 */
export function nextInRun(items: RunItem[], currentId: string, isDone: (id: string) => boolean): string | undefined {
  const start = items.findIndex((i) => i.exercise_id === currentId);
  for (let step = 1; step <= items.length; step++) {
    const item = items[(start + step + items.length) % items.length];
    if (item.exercise_id !== currentId && !isDone(item.exercise_id)) return item.exercise_id;
  }
  return undefined;
}
