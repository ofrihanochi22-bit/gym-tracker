import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useState } from 'react';
import { db, DEFAULT_SETTINGS, LOCAL_USER_ID, newId, type ExerciseLog, type UserSettings, type Workout } from './db';

/** A workout left open longer than this is closed automatically (the user forgot to end it). */
const STALE_WORKOUT_MS = 12 * 60 * 60 * 1000;

async function findActiveWorkout(): Promise<Workout | undefined> {
  const open = await db.workouts.orderBy('started_at').reverse().filter((w) => !w.ended_at).toArray();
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

/** Returns the active workout, starting one if needed, and records the region in it. */
export async function enterRegion(regionId: string): Promise<Workout> {
  return db.transaction('rw', db.workouts, db.exercise_logs, async () => {
    let workout = await findActiveWorkout();
    if (!workout) {
      workout = { id: newId(), user_id: LOCAL_USER_ID, started_at: new Date().toISOString(), ended_at: null, regions: [] };
      await db.workouts.add(workout);
    }
    if (!workout.regions.includes(regionId)) {
      workout.regions = [...workout.regions, regionId];
      await db.workouts.update(workout.id, { regions: workout.regions });
    }
    return workout;
  });
}

/** Ends the workout. A workout without any logged exercise is discarded instead of kept in history. */
export async function endWorkout(workoutId: string): Promise<void> {
  const logs = await db.exercise_logs.where('workout_id').equals(workoutId).toArray();
  if (logs.length === 0) {
    await db.workouts.delete(workoutId);
  } else {
    const lastLog = logs.reduce((a, b) => (a.created_at > b.created_at ? a : b));
    const now = Date.now();
    const started = (await db.workouts.get(workoutId))?.started_at;
    const stale = started && now - new Date(started).getTime() >= STALE_WORKOUT_MS;
    await db.workouts.update(workoutId, { ended_at: stale ? lastLog.created_at : new Date(now).toISOString() });
  }
  clearSkipped(workoutId);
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
      .filter((l) => l.exercise_id === exerciseId)
      .first();
    const log: ExerciseLog = {
      id: existing?.id ?? newId(),
      workout_id: workoutId,
      user_id: LOCAL_USER_ID,
      exercise_id: exerciseId,
      ...input,
      note: input.note.trim(),
      created_at: new Date().toISOString(),
    };
    await db.exercise_logs.put(log);
  });
}

export async function deleteExerciseLog(logId: string): Promise<void> {
  await db.exercise_logs.delete(logId);
}

// ---- Hooks ----

export function useActiveWorkout(): Workout | null | undefined {
  // undefined = still loading, null = no active workout
  return useLiveQuery(async () => {
    const latestOpen = await db.workouts.orderBy('started_at').reverse().filter((w) => !w.ended_at).first();
    if (!latestOpen || Date.now() - new Date(latestOpen.started_at).getTime() >= STALE_WORKOUT_MS) return null;
    return latestOpen;
  });
}

/** Closes workouts left open for too long. Run once at app start. */
export async function closeStaleWorkouts(): Promise<void> {
  await db.transaction('rw', db.workouts, db.exercise_logs, findActiveWorkout);
}

export function useAllLogs(): ExerciseLog[] | undefined {
  return useLiveQuery(() => db.exercise_logs.orderBy('created_at').reverse().toArray());
}

export function useWorkoutLogs(workoutId: string | undefined): ExerciseLog[] | undefined {
  return useLiveQuery(
    async () => (workoutId ? db.exercise_logs.where('workout_id').equals(workoutId).sortBy('created_at') : []),
    [workoutId],
  );
}

/** Logs for one exercise, newest first. */
export function useExerciseHistory(exerciseId: string): ExerciseLog[] | undefined {
  return useLiveQuery(
    async () => (await db.exercise_logs.where('exercise_id').equals(exerciseId).sortBy('created_at')).reverse(),
    [exerciseId],
  );
}

export function useFinishedWorkouts(): Workout[] | undefined {
  return useLiveQuery(async () => (await db.workouts.orderBy('started_at').reverse().toArray()).filter((w) => w.ended_at));
}

export function useSettings(): UserSettings {
  return useLiveQuery(() => db.user_settings.get(LOCAL_USER_ID)) ?? DEFAULT_SETTINGS;
}

export async function updateSettings(patch: Partial<Omit<UserSettings, 'user_id'>>): Promise<void> {
  const current = (await db.user_settings.get(LOCAL_USER_ID)) ?? DEFAULT_SETTINGS;
  await db.user_settings.put({ ...current, ...patch });
}

// ---- Skips (per workout, kept on the device only – D18) ----

const skipKey = (workoutId: string) => `skipped:${workoutId}`;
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
