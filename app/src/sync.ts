import type { Table } from 'dexie';
import { useSyncExternalStore } from 'react';
import { getAccount, neon, refreshSession } from './auth';
import { db, LOCAL_USER_ID, type ExerciseLog, type PlanItem, type UserSettings, type Workout, type WorkoutPlan } from './db';

/**
 * Local-first sync with Neon (D24).
 * - Every local write marks the row dirty. push() upserts dirty rows (plans, then workouts before logs, for the FK).
 * - pull() fetches rows whose server updated_at is newer than the last cursor.
 * - Conflicts: a row with unpushed local changes is not overwritten; otherwise the server copy wins.
 *   In practice the last device to push wins.
 */

export type SyncStatus = 'idle' | 'syncing' | 'error' | 'offline' | 'signed-out';

interface SyncState {
  status: SyncStatus;
  lastSyncedAt: string | null;
  pending: number;
}

let state: SyncState = { status: 'idle', lastSyncedAt: localStorage.getItem('lastSyncedAt'), pending: 0 };
const listeners = new Set<() => void>();

function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}

async function countPending(): Promise<number> {
  const [w, l, s, p] = await Promise.all([
    db.workouts.where('dirty').equals(1).count(),
    db.exercise_logs.where('dirty').equals(1).count(),
    db.user_settings.where('dirty').equals(1).count(),
    db.workout_plans.where('dirty').equals(1).count(),
  ]);
  return w + l + s + p;
}

export async function refreshPending(): Promise<number> {
  const pending = await countPending();
  setState({ pending });
  return pending;
}

/** Moves stage-2 data (user_id "local") and any rows without an owner to the signed-in account. */
async function adoptLocalRows(userId: string) {
  await db.transaction('rw', [db.workouts, db.exercise_logs, db.user_settings, db.workout_plans], async () => {
    await db.workouts.where('user_id').equals(LOCAL_USER_ID).modify({ user_id: userId, dirty: 1 });
    await db.workout_plans.where('user_id').equals(LOCAL_USER_ID).modify({ user_id: userId, dirty: 1 });
    await db.exercise_logs.filter((l) => l.user_id === LOCAL_USER_ID).modify({ user_id: userId, dirty: 1 });
    const localSettings = await db.user_settings.get(LOCAL_USER_ID);
    if (localSettings) {
      await db.user_settings.delete(LOCAL_USER_ID);
      if (!(await db.user_settings.get(userId))) {
        await db.user_settings.put({ ...localSettings, user_id: userId, dirty: 1 });
      }
    }
  });
}

// ---- push ----

function stripLocal<T extends { dirty: 0 | 1 }>(row: T): Omit<T, 'dirty'> {
  const { dirty: _dirty, ...rest } = row;
  return rest;
}

/** Clears the dirty flag only if the row was not edited again while the request was in flight. */
async function markClean<T extends { updated_at: string; dirty: 0 | 1 }>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  table: Table<T, string, any>,
  key: string,
  pushedUpdatedAt: string,
) {
  await table
    .where(':id')
    .equals(key)
    .modify((row) => {
      if (row.updated_at === pushedUpdatedAt) row.dirty = 0;
    });
}

async function push(userId: string) {
  const plans = await db.workout_plans.where('dirty').equals(1).filter((p) => p.user_id === userId).toArray();
  if (plans.length) {
    const rows = plans.map((p) => {
      const { updated_at: _u, ...rest } = stripLocal(p);
      return rest;
    });
    const { error } = await neon.from('workout_plans').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(`workout_plans: ${error.message}`);
    for (const p of plans) await markClean(db.workout_plans, p.id, p.updated_at);
  }

  const workouts = await db.workouts.where('dirty').equals(1).filter((w) => w.user_id === userId).toArray();
  if (workouts.length) {
    const rows = workouts.map((w) => {
      const { updated_at: _u, ...rest } = stripLocal(w);
      return { ...rest, plan_id: rest.plan_id ?? null };
    });
    const { error } = await neon.from('workouts').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(`workouts: ${error.message}`);
    for (const w of workouts) await markClean(db.workouts, w.id, w.updated_at);
  }

  const logs = await db.exercise_logs.where('dirty').equals(1).filter((l) => l.user_id === userId).toArray();
  if (logs.length) {
    const rows = logs.map((l) => {
      const { updated_at: _u, ...rest } = stripLocal(l);
      return rest;
    });
    const { error } = await neon.from('exercise_logs').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(`exercise_logs: ${error.message}`);
    for (const l of logs) await markClean(db.exercise_logs, l.id, l.updated_at);
  }

  const settings = await db.user_settings.get(userId);
  if (settings?.dirty) {
    const { updated_at: _u, ...row } = stripLocal(settings);
    const { error } = await neon.from('user_settings').upsert(row, { onConflict: 'user_id' });
    if (error) throw new Error(`user_settings: ${error.message}`);
    await markClean(db.user_settings, settings.user_id, settings.updated_at);
  }
}

// ---- pull ----

const PAGE = 500;
/** Re-read a small overlap so rows committed slightly out of order are not missed. Upserts are idempotent. */
const CURSOR_OVERLAP_MS = 60_000;

async function getCursor(table: string): Promise<string> {
  return (await db.meta.get(`cursor:${table}`))?.value ?? new Date(0).toISOString();
}

async function setCursor(table: string, value: string) {
  await db.meta.put({ key: `cursor:${table}`, value });
}

async function pullTable<T extends { updated_at: string; dirty: 0 | 1 }>(
  name: 'workouts' | 'exercise_logs' | 'user_settings' | 'workout_plans',
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  table: Table<T, string, any>,
  keyOf: (row: T) => string,
  normalize: (row: Record<string, unknown>) => Omit<T, 'dirty'>,
) {
  const cursor = await getCursor(name);
  const since = new Date(new Date(cursor).getTime() - CURSOR_OVERLAP_MS).toISOString();
  let maxSeen = cursor;
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await neon
      .from(name)
      .select('*')
      .gt('updated_at', since)
      .order('updated_at', { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) throw new Error(`${name}: ${error.message}`);
    const rows = (data ?? []) as Record<string, unknown>[];
    await db.transaction('rw', table, async () => {
      for (const raw of rows) {
        const incoming = normalize(raw);
        const local = await table.get(keyOf(incoming as T));
        if (local?.dirty) continue; // unpushed local edit wins until it is pushed
        await table.put({ ...incoming, dirty: 0 } as T);
      }
    });
    for (const raw of rows) if (String(raw.updated_at) > maxSeen) maxSeen = String(raw.updated_at);
    if (rows.length < PAGE) break;
  }
  await setCursor(name, maxSeen);
}

const iso = (v: unknown) => (v == null ? null : new Date(String(v)).toISOString());

async function pull() {
  await pullTable<Workout>('workouts', db.workouts, (r) => r.id, (r) => ({
    id: String(r.id),
    user_id: String(r.user_id),
    started_at: iso(r.started_at)!,
    ended_at: iso(r.ended_at),
    regions: (r.regions as string[]) ?? [],
    plan_id: r.plan_id == null ? null : String(r.plan_id),
    updated_at: iso(r.updated_at)!,
    deleted_at: iso(r.deleted_at),
  }));
  await pullTable<ExerciseLog>('exercise_logs', db.exercise_logs, (r) => r.id, (r) => ({
    id: String(r.id),
    workout_id: String(r.workout_id),
    user_id: String(r.user_id),
    exercise_id: String(r.exercise_id),
    sets: Number(r.sets),
    reps: Number(r.reps),
    weight_kg: Number(r.weight_kg),
    note: String(r.note ?? ''),
    created_at: iso(r.created_at)!,
    updated_at: iso(r.updated_at)!,
    deleted_at: iso(r.deleted_at),
  }));
  await pullTable<UserSettings>('user_settings', db.user_settings, (r) => r.user_id, (r) => ({
    user_id: String(r.user_id),
    rest_timer_enabled: Boolean(r.rest_timer_enabled),
    rest_seconds: Number(r.rest_seconds),
    updated_at: iso(r.updated_at)!,
  }));
  await pullTable<WorkoutPlan>('workout_plans', db.workout_plans, (r) => r.id, (r) => ({
    id: String(r.id),
    user_id: String(r.user_id),
    name: String(r.name),
    sort_order: Number(r.sort_order),
    items: ((r.items as PlanItem[]) ?? []).map((i) => ({
      exercise_id: String(i.exercise_id),
      sets: Number(i.sets),
      reps: Number(i.reps),
      weight_kg: Number(i.weight_kg),
      rest_seconds: i.rest_seconds == null ? null : Number(i.rest_seconds),
      ...(i.paired_with_next && { paired_with_next: true }),
    })),
    last_used_at: iso(r.last_used_at),
    created_at: iso(r.created_at)!,
    updated_at: iso(r.updated_at)!,
    deleted_at: iso(r.deleted_at),
  }));
}

// ---- orchestration ----

let running: Promise<void> | null = null;
let again = false;

/** Runs one push+pull cycle; overlapping calls are coalesced into one extra run. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await runOnce();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function runOnce() {
  const account = getAccount();
  if (!account) {
    setState({ status: 'signed-out' });
    return;
  }
  if (!navigator.onLine) {
    setState({ status: 'offline', pending: await countPending() });
    return;
  }
  setState({ status: 'syncing' });
  try {
    const token = await refreshSession();
    if (!token) {
      setState({ status: 'error', pending: await countPending() });
      return;
    }
    await adoptLocalRows(account.id);
    await push(account.id);
    await pull();
    const now = new Date().toISOString();
    localStorage.setItem('lastSyncedAt', now);
    setState({ status: 'idle', lastSyncedAt: now, pending: await countPending() });
  } catch (err) {
    console.warn('sync failed', err);
    setState({ status: 'error', pending: await countPending() });
  }
}

let debounce: number | undefined;

/** Called after every local write: sync shortly after, so several quick edits go in one request. */
export function scheduleSync(delayMs = 2000) {
  window.clearTimeout(debounce);
  debounce = window.setTimeout(() => void syncNow(), delayMs);
  void refreshPending();
}

let started = false;

/** Starts background sync triggers: app start, reconnect, returning to the app, and every 5 minutes. */
export function startSync() {
  if (started) return;
  started = true;
  void syncNow();
  window.addEventListener('online', () => void syncNow());
  window.addEventListener('offline', () => setState({ status: 'offline' }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow();
  });
  window.setInterval(() => void syncNow(), 5 * 60 * 1000);
}

/** Removes this account's data from the device (after sign-out). */
export async function clearLocalData() {
  await db.transaction('rw', [db.workouts, db.exercise_logs, db.user_settings, db.workout_plans, db.meta], async () => {
    await Promise.all([
      db.workouts.clear(),
      db.exercise_logs.clear(),
      db.user_settings.clear(),
      db.workout_plans.clear(),
      db.meta.clear(),
    ]);
  });
  localStorage.removeItem('lastSyncedAt');
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('skipped:') || key.startsWith('plan-run:')) localStorage.removeItem(key);
  }
  setState({ status: 'signed-out', lastSyncedAt: null, pending: 0 });
}
