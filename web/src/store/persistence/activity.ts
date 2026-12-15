import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { mergeActivity } from '@/store/persistence/sync/mergeStrategies';
import { pullActivity, pushActivity, type ActivityDayRow } from '@/platform';
import { readStorageJson } from './storage';

/**
 * Per-day study activity — the source for the day-streak and the GitHub-style
 * heatmap on the learner dashboard. Kept deliberately import-free of progress.ts /
 * srs.ts (they call `logActivityToday` one-way) so there is no store cycle.
 * Synced to `study_events` (kind=activity_day) when signed in.
 */
export interface ActivityData {
  /** 'YYYY-MM-DD' (local date) → number of study events that day. */
  days: Record<string, number>;
}

const KEY = STORAGE_KEYS.ACTIVITY;
const EMPTY: ActivityData = { days: {} };

/** Local calendar date as 'YYYY-MM-DD'. */
export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isActivityData(value: unknown): value is ActivityData {
  if (!value || typeof value !== 'object') return false;
  const days = (value as Partial<ActivityData>).days;
  if (!days || typeof days !== 'object') return false;
  return Object.values(days).every((n) => typeof n === 'number' && Number.isFinite(n));
}

function load(): ActivityData {
  const raw = readStorageJson<ActivityData>(KEY, { days: {} }, isActivityData);
  const days: Record<string, number> = {};
  for (const [k, n] of Object.entries(raw.days)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && n > 0) days[k] = Math.round(n);
  }
  return { days };
}

function rowsToData(rows: ActivityDayRow[]): ActivityData {
  const days: Record<string, number> = {};
  for (const row of rows) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(row.date) && row.count > 0) {
      days[row.date] = Math.round(row.count);
    }
  }
  return { days };
}

function dataToRows(data: ActivityData): ActivityDayRow[] {
  return Object.entries(data.days)
    .filter(([, count]) => count > 0)
    .map(([date, count]) => ({ date, count }));
}

/** The server's per-request row ceiling for activity days, pull and push alike. */
export const MAX_ACTIVITY_SYNC_DAYS = 400;

/**
 * The newest days only: the server refuses a longer push outright, so a learner
 * past 400 active days could never sync a new one. Older days are already
 * stored (counts merge by max), so leaving them out loses nothing.
 */
function newestRows(data: ActivityData): ActivityDayRow[] {
  return dataToRows(data)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_ACTIVITY_SYNC_DAYS);
}

/**
 * A full pull is only the newest page of history. Replacing local with it
 * erased every older day this device still held, shrinking the best streak
 * and heatmap; those days stay.
 */
function withOlderLocalDays(remote: ActivityData, rowCount: number): ActivityData {
  if (rowCount < MAX_ACTIVITY_SYNC_DAYS) return remote;
  const oldest = Object.keys(remote.days).sort()[0];
  if (!oldest) return remote;
  const days = { ...remote.days };
  for (const [date, count] of Object.entries(store.get().days)) {
    if (date < oldest && count > 0) days[date] = count;
  }
  return { days };
}

const activitySync = createServerSync<ActivityData>({
  key: KEY,
  hydratePriority: 2,
  empty: EMPTY,
  pull: async () => {
    const result = await pullActivity();
    if (!result.ok) return null;
    const rows = result.data ?? [];
    return withOlderLocalDays(rowsToData(rows), rows.length);
  },
  push: (data, opts) => pushActivity(newestRows(data), opts),
  merge: mergeActivity,
});

const store = createSyncStore<ActivityData>(KEY, load, activitySync.save);
activitySync.attach(store);

/** @internal test-only */
export const activitySyncForTests = activitySync;

export function useActivity(): ActivityData {
  return store.use();
}

export function activitySnapshot(): ActivityData {
  return store.get();
}

export function activityToRows(data: ActivityData): ActivityDayRow[] {
  return newestRows(data);
}

/** Record one study event for today (called from recordAttempt / scheduleReview). */
export function logActivityToday(now: Date = new Date()): void {
  const key = dayKey(now);
  store.update((d) => ({ days: { ...d.days, [key]: (d.days[key] ?? 0) + 1 } }));
}

/** Ensure a calendar day counts toward the streak without double-counting on hydrate. */
export function ensureActivityDay(date: Date): void {
  const key = dayKey(date);
  store.update((d) => {
    if ((d.days[key] ?? 0) > 0) return d;
    return { days: { ...d.days, [key]: 1 } };
  });
}

/** Consecutive days with activity ending today (or yesterday, as a same-day grace), optionally bridging freeze days. */
export function computeDayStreak(
  days: Record<string, number>,
  now: Date = new Date(),
  freezes?: readonly string[],
): number {
  const freezeSet = freezes?.length ? new Set(freezes) : null;
  const isProtected = (key: string) => Boolean(days[key]) || Boolean(freezeSet?.has(key));
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // Grace: an as-yet-inactive today does not break a streak earned through yesterday.
  // Step by CALENDAR date (not a fixed 24h) so DST transitions don't skip/double a day.
  if (!isProtected(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (isProtected(dayKey(cursor))) {
    if (days[dayKey(cursor)]) streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export interface HeatCell {
  date: string;
  count: number;
}

/**
 * `weeks` columns of 7 rows (Sun→Sat), oldest-first, ending on the week containing
 * `now` — ready to render as a calendar heatmap.
 */
export function activityHeatmap(
  days: Record<string, number>,
  weeks = 26,
  now: Date = new Date(),
): HeatCell[][] {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // Walk back to the Sunday that starts the leftmost visible week — by calendar date
  // so DST transitions don't shift the grid.
  const startOffset = (weeks - 1) * 7 + end.getDay();
  const cursor = new Date(end);
  cursor.setDate(cursor.getDate() - startOffset);
  const grid: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const key = dayKey(cursor);
      col.push({ date: key, count: days[key] ?? 0 });
      cursor.setDate(cursor.getDate() + 1);
    }
    grid.push(col);
  }
  return grid;
}

/** Totals over the rendered heatmap window, so captions match the visible cells. */
export function activityTotals(grid: HeatCell[][]): {
  activeDays: number;
  totalEvents: number;
} {
  let activeDays = 0;
  let totalEvents = 0;
  for (const { count } of grid.flat()) {
    if (count > 0) activeDays++;
    totalEvents += count;
  }
  return { activeDays, totalEvents };
}
