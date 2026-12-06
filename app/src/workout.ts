import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useState } from 'react';
import { getAccount } from './auth';
import { db, DEFAULT_SETTINGS, LOCAL_USER_ID, newId, nowIso, type ExerciseLog, type UserSettings, type Workout } from './db';
import { scheduleSync } from './sync';

/** A workout left open longer than this is closed automatically (the user forgot to end it). */
const STALE_WORKOUT_MS = 12 * 60 * 60 * 1000;

/** Owner of new records: the signed-in account (D23), or the stage-2 placeholder before the first sign-in. */
export function currentUserId(): string {
  return getAccount()?.id ?? LOCAL_USER_ID;
}

const alive = <T extends { deleted_at: string | null }>(row: T) => !row.deleted_at;

async function findActiveWorkout(): Promise<Workout | undefined> {
  const open = await db.workouts
    .orderBy('started_at')
    .reverse()
    .filter((w) => alive(w) && !w.ended_at)
    .toArray();
  let active: Workout | undefined;
  for (const w of open) {
    const age = Date.now() - new Date(w.started_at).getTime();
    if (!active && age < STALE_WORKOUT_MS) {
      active = w;
    } else {
      await endWorkout(w.id);
    }
  }
  return active;
}

/** Ends any open workout and starts a new one from a saved workout (D28). */
export async function startPlanWorkout(planId: string): Promise<Workout> {
  const active = await db.transaction('rw', db.workouts, db.exercise_logs, findActiveWorkout);
  if (active) await endWorkout(active.id);
  const w: Workout = {
    id: newId(),
    user_id: currentUserId(),
    started_at: nowIso(),
    ended_at: null,
    regions: [],
    plan_id: planId,
    updated_at: nowIso(),
    deleted_at: null,
    dirty: 1,
  };
  await db.workouts.add(w);
  scheduleSync();
  return w;
}

/** Returns the active workout, starting one if needed, and records the region in it. */
export async function enterRegion(regionId: string): Promise<Workout> {
  const workout = await db.transaction('rw', db.workouts, db.exercise_logs, async () => {
    let w = await findActiveWorkout();
    if (!w) {
      w = {
        id: newId(),
        user_id: currentUserId(),
        started_at: nowIso(),
        ended_at: null,
        regions: [],
        plan_id: null,
        updated_at: nowIso(),
        deleted_at: null,
        dirty: 1,
      };
      await db.workouts.add(w);
    }
    if (!w.regions.includes(regionId)) {
      w.regions = [...w.regions, regionId];
      await db.workouts.update(w.id, { regions: w.regions, updated_at: nowIso(), dirty: 1 });
    }
    return w;
  });
  scheduleSync();
  return workout;
}

/** Ends the workout. A workout without any logged exercise is discarded (soft delete) instead of kept in history. */
export async function endWorkout(workoutId: string): Promise<void> {
  const logs = (await db.exercise_logs.where('workout_id').equals(workoutId).toArray()).filter(alive);
  if (logs.length === 0) {
    await db.workouts.update(workoutId, { deleted_at: nowIso(), updated_at: nowIso(), dirty: 1 });
  } else {
    const lastLog = logs.reduce((a, b) => (a.created_at > b.created_at ? a : b));
    const now = Date.now();
    const started = (await db.workouts.get(workoutId))?.started_at;
    const stale = started && now - new Date(started).getTime() >= STALE_WORKOUT_MS;
    await db.workouts.update(workoutId, {
      ended_at: stale ? lastLog.created_at : new Date(now).toISOString(),
      updated_at: nowIso(),
      dirty: 1,
    });
  }
  clearSkipped(workoutId);
  localStorage.removeItem(planRunKey(workoutId));
  scheduleSync();
}

export interface LogInput {
  sets: number;
  reps: number;
  weight_kg: number;
  note: string;
}

/** Saves the exercise for this workout; logging it again in the same workout replaces the earlier entry. */
export async function saveExerciseLog(workoutId: string, exerciseId: string, input: LogInput): Promise<void> {
  await db.transaction('rw', db.exercise_logs, async () => {
    const existing = await db.exercise_logs
      .where('workout_id')
      .equals(workoutId)
      .filter((l) => alive(l) && l.exercise_id === exerciseId)
      .first();
    const log: ExerciseLog = {
      id: existing?.id ?? newId(),
      workout_id: workoutId,
      user_id: currentUserId(),
      exercise_id: exerciseId,
      ...input,
      note: input.note.trim(),
      created_at: existing?.created_at ?? nowIso(),
      updated_at: nowIso(),
      deleted_at: null,
      dirty: 1,
    };
    await db.exercise_logs.put(log);
  });
  scheduleSync();
}

export async function deleteExerciseLog(logId: string): Promise<void> {
  await db.exercise_logs.update(logId, { deleted_at: nowIso(), updated_at: nowIso(), dirty: 1 });
  scheduleSync();
}

// ---- Hooks (deleted rows are hidden everywhere) ----

export function useActiveWorkout(): Workout | null | undefined {
  // undefined = still loading, null = no active workout
  return useLiveQuery(async () => {
    const latestOpen = await db.workouts
      .orderBy('started_at')
      .reverse()
      .filter((w) => alive(w) && !w.ended_at)
      .first();
    if (!latestOpen || Date.now() - new Date(latestOpen.started_at).getTime() >= STALE_WORKOUT_MS) return null;
    return latestOpen;
  });
}

/** Closes workouts left open for too long. Run once at app start. */
export async function closeStaleWorkouts(): Promise<void> {
  await db.transaction('rw', db.workouts, db.exercise_logs, findActiveWorkout);
}

export function useAllLogs(): ExerciseLog[] | undefined {
  return useLiveQuery(() => db.exercise_logs.orderBy('created_at').reverse().filter(alive).toArray());
}

export function useWorkoutLogs(workoutId: string | undefined): ExerciseLog[] | undefined {
  return useLiveQuery(
    async () =>
      workoutId ? (await db.exercise_logs.where('workout_id').equals(workoutId).sortBy('created_at')).filter(alive) : [],
    [workoutId],
  );
}

/** Logs for one exercise, newest first. */
export function useExerciseHistory(exerciseId: string): ExerciseLog[] | undefined {
  return useLiveQuery(
    async () => (await db.exercise_logs.where('exercise_id').equals(exerciseId).sortBy('created_at')).filter(alive).reverse(),
    [exerciseId],
  );
}

export function useFinishedWorkouts(): Workout[] | undefined {
  return useLiveQuery(async () =>
    (await db.workouts.orderBy('started_at').reverse().toArray()).filter((w) => alive(w) && w.ended_at),
  );
}

export function useSettings(): UserSettings {
  const userId = currentUserId();
  return useLiveQuery(() => db.user_settings.get(userId), [userId]) ?? { ...DEFAULT_SETTINGS, user_id: userId };
}

export async function updateSettings(patch: Partial<Pick<UserSettings, 'rest_timer_enabled' | 'rest_seconds'>>): Promise<void> {
  const userId = currentUserId();
  const current = (await db.user_settings.get(userId)) ?? { ...DEFAULT_SETTINGS, user_id: userId };
  await db.user_settings.put({ ...current, ...patch, updated_at: nowIso(), dirty: 1 });
  scheduleSync();
}

// ---- Skips (per workout, kept on the device only – D18) ----

const skipKey = (workoutId: string) => `skipped:${workoutId}`;
/** Run state of a saved workout (order, swaps, additions), kept on the device for the current workout only (D28). */
export const planRunKey = (workoutId: string) => `plan-run:${workoutId}`;
const SKIP_EVENT = 'skipped-changed';

function readSkipped(workoutId: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(skipKey(workoutId)) ?? '[]');
  } catch {
    return [];
  }
}

function clearSkipped(workoutId: string) {
  localStorage.removeItem(skipKey(workoutId));
  window.dispatchEvent(new Event(SKIP_EVENT));
}

/** Skipped muscles ("muscle:<id>") and exercises ("exercise:<id>") of the given workout. */
export function useSkipped(workoutId: string | undefined) {
  const [skipped, setSkipped] = useState<string[]>(() => (workoutId ? readSkipped(workoutId) : []));

  useEffect(() => {
    const sync = () => setSkipped(workoutId ? readSkipped(workoutId) : []);
    sync();
    window.addEventListener(SKIP_EVENT, sync);
    return () => window.removeEventListener(SKIP_EVENT, sync);
  }, [workoutId]);

  const toggle = useCallback(
    (key: string) => {
      if (!workoutId) return;
      const current = readSkipped(workoutId);
      const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
      localStorage.setItem(skipKey(workoutId), JSON.stringify(next));
      window.dispatchEvent(new Event(SKIP_EVENT));
    },
    [workoutId],
  );

  return { isSkipped: (key: string) => skipped.includes(key), toggle };
}

/** Warm-up state of the current workout, kept with the skips: "warmup:closed" and "warmup-move:<id>". */
export function useWarmup(workoutId: string | undefined) {
  const { isSkipped, toggle } = useSkipped(workoutId);
  return {
    isClosed: isSkipped('warmup:closed'),
    close: () => {
      if (!isSkipped('warmup:closed')) toggle('warmup:closed');
    },
    isMoveDone: (moveId: string) => isSkipped(`warmup-move:${moveId}`),
    toggleMove: (moveId: string) => toggle(`warmup-move:${moveId}`),
  };
}

// ---- Weight step (per exercise, kept on the device only – D26) ----

export const WEIGHT_STEPS = [0.5, 1, 2.5] as const;
const DEFAULT_WEIGHT_STEP = 1;
const weightStepKey = (exerciseId: string) => `weight-step:${exerciseId}`;

/** How much the weight −/+ buttons change by for this exercise; remembered per exercise, since machines differ. */
export function useWeightStep(exerciseId: string) {
  const read = () => {
    const v = Number(localStorage.getItem(weightStepKey(exerciseId)));
    return (WEIGHT_STEPS as readonly number[]).includes(v) ? v : DEFAULT_WEIGHT_STEP;
  };
  const [step, setStep] = useState(read);
  useEffect(() => setStep(read()), [exerciseId]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (v: number) => {
    localStorage.setItem(weightStepKey(exerciseId), String(v));
    setStep(v);
  };
  return [step, choose] as const;
}
