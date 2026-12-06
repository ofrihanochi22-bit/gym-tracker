import Dexie, { type EntityTable } from 'dexie';

/** Records created before sign-in existed (stage 2, D18) carry this id; they move to the account on first sign-in. */
export const LOCAL_USER_ID = 'local';

/** Local-only sync bookkeeping: 1 = changed on this device and not yet pushed to Neon (D24). */
type Dirty = 0 | 1;

export interface Workout {
  id: string;
  user_id: string;
  started_at: string; // ISO timestamp
  ended_at: string | null;
  regions: string[];
  /** The saved workout this one was started from (D28); null for a free workout. */
  plan_id?: string | null;
  updated_at: string;
  deleted_at: string | null;
  dirty: Dirty;
}

/** One exercise of a saved workout, with its target (D28). For timed exercises `reps` is seconds (D19). */
export interface PlanItem {
  exercise_id: string;
  sets: number;
  reps: number;
  weight_kg: number;
  /** Rest between sets; when set, the timer starts by itself after saving. null = no rest timer for this exercise. */
  rest_seconds: number | null;
  /** Done alternately with the next exercise: one set here, one set there (D29). Pairs of two only. */
  paired_with_next?: boolean;
}

/** A saved workout (D28): a named, ordered list of catalog exercises with targets. */
export interface WorkoutPlan {
  id: string;
  user_id: string;
  name: string;
  sort_order: number;
  items: PlanItem[];
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  dirty: Dirty;
}

export interface ExerciseLog {
  id: string;
  workout_id: string;
  user_id: string;
  exercise_id: string;
  sets: number;
  reps: number;
  weight_kg: number;
  note: string;
  created_at: string; // ISO timestamp
  updated_at: string;
  deleted_at: string | null;
  dirty: Dirty;
}

export interface UserSettings {
  user_id: string;
  rest_timer_enabled: boolean;
  rest_seconds: number;
  updated_at: string;
  dirty: Dirty;
}

/** Key/value store for sync cursors. */
export interface Meta {
  key: string;
  value: string;
}

export const DEFAULT_SETTINGS: Omit<UserSettings, 'user_id'> = {
  rest_timer_enabled: false,
  rest_seconds: 90,
  updated_at: new Date(0).toISOString(),
  dirty: 0,
};

export const db = new Dexie('gym-tracker') as Dexie & {
  workouts: EntityTable<Workout, 'id'>;
  exercise_logs: EntityTable<ExerciseLog, 'id'>;
  user_settings: EntityTable<UserSettings, 'user_id'>;
  workout_plans: EntityTable<WorkoutPlan, 'id'>;
  meta: EntityTable<Meta, 'key'>;
};

db.version(1).stores({
  workouts: 'id, user_id, started_at',
  exercise_logs: 'id, workout_id, exercise_id, created_at',
  user_settings: 'user_id',
});

// v2 (stage 4): soft delete + sync flags. Existing rows are marked dirty so they upload on first sync.
db.version(2)
  .stores({
    workouts: 'id, user_id, started_at, dirty',
    exercise_logs: 'id, workout_id, exercise_id, created_at, dirty',
    user_settings: 'user_id, dirty',
    meta: 'key',
  })
  .upgrade(async (tx) => {
    const now = new Date().toISOString();
    await tx.table('workouts').toCollection().modify((w) => {
      w.updated_at = now;
      w.deleted_at = null;
      w.dirty = 1;
    });
    await tx.table('exercise_logs').toCollection().modify((l) => {
      l.updated_at = now;
      l.deleted_at = null;
      l.dirty = 1;
    });
    await tx.table('user_settings').toCollection().modify((s) => {
      s.updated_at = now;
      s.dirty = 1;
    });
  });

// v3 (D28): saved workouts.
db.version(3).stores({
  workout_plans: 'id, user_id, dirty',
});

export function newId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}
