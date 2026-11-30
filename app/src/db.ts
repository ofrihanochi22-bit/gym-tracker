import Dexie, { type EntityTable } from 'dexie';

/** Until sign-in exists (stage 4) every record belongs to this placeholder user (D18). */
export const LOCAL_USER_ID = 'local';

export interface Workout {
  id: string;
  user_id: string;
  started_at: string; // ISO timestamp
  ended_at: string | null;
  regions: string[];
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
}

export interface UserSettings {
  user_id: string;
  rest_timer_enabled: boolean;
  rest_seconds: number;
}

export const DEFAULT_SETTINGS: UserSettings = {
  user_id: LOCAL_USER_ID,
  rest_timer_enabled: false,
  rest_seconds: 90,
};

export const db = new Dexie('gym-tracker') as Dexie & {
  workouts: EntityTable<Workout, 'id'>;
  exercise_logs: EntityTable<ExerciseLog, 'id'>;
  user_settings: EntityTable<UserSettings, 'user_id'>;
};

db.version(1).stores({
  workouts: 'id, user_id, started_at',
  exercise_logs: 'id, workout_id, exercise_id, created_at',
  user_settings: 'user_id',
});

export function newId(): string {
  return crypto.randomUUID();
}
