import exercisesJson from '../data/exercises.json';
import regionsJson from '../data/regions.json';
import warmupJson from '../data/warmup.json';

export type ExerciseType = 'free_weight' | 'machine' | 'bodyweight';

export interface Exercise {
  id: string;
  region: string;
  muscle: string;
  type: ExerciseType;
  name_he: string;
  tips_he: string[];
  mistakes_he: string[];
  media_id: string;
}

export interface Muscle {
  id: string;
  name_he: string;
}

export interface Region {
  id: string;
  name_he: string;
  muscles: Muscle[];
}

/** A warm-up move (D20). Empty `regions` means it fits every workout. */
export interface WarmupMove {
  id: string;
  name_he: string;
  media_id: string;
  dose_he: string;
  tips_he: string[];
  regions: string[];
}

export const warmupMoves = warmupJson as WarmupMove[];

/** General moves first, then those that match any of the workout's regions (file order). */
export function warmupFor(regionIds: string[]): WarmupMove[] {
  return warmupMoves.filter((m) => m.regions.length === 0 || m.regions.some((r) => regionIds.includes(r)));
}

export const exercises = exercisesJson as Exercise[];
export const regions = regionsJson as Region[];

const exerciseById = new Map(exercises.map((e) => [e.id, e]));
const regionById = new Map(regions.map((r) => [r.id, r]));

export function getExercise(id: string): Exercise | undefined {
  return exerciseById.get(id);
}

export function getRegion(id: string): Region | undefined {
  return regionById.get(id);
}

export function getMuscle(regionId: string, muscleId: string): Muscle | undefined {
  return getRegion(regionId)?.muscles.find((m) => m.id === muscleId);
}

export function exercisesFor(regionId: string, muscleId: string): Exercise[] {
  return exercises.filter((e) => e.region === regionId && e.muscle === muscleId);
}

/** Static holds: the "reps" field stores seconds held (D19). */
const TIMED_EXERCISE_IDS = new Set(['plank', 'side-plank']);

export function isTimed(exerciseId: string): boolean {
  return TIMED_EXERCISE_IDS.has(exerciseId);
}

export const TYPE_ORDER: ExerciseType[] = ['free_weight', 'machine', 'bodyweight'];

export const TYPE_LABEL: Record<ExerciseType, string> = {
  free_weight: 'משקולות חופשיות',
  machine: 'מכשיר',
  bodyweight: 'משקל גוף',
};

const MEDIA_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

/** Start and end frames of the demo (Free Exercise DB has 0.jpg and 1.jpg for every catalog entry). */
export function mediaUrls(mediaId: string): [string, string] {
  return [`${MEDIA_BASE}${mediaId}/0.jpg`, `${MEDIA_BASE}${mediaId}/1.jpg`];
}
