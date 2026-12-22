/**
 * The stored shape of a multi-week schedule. Kept apart from the generator so
 * the guest plan store can read it without loading the flagship sheets.
 */
export type ScheduleGroupBy = 'week' | 'topic';

export interface ScheduleWeekBucket {
  readonly week: number;
  readonly label: string;
  readonly totalMinutes: number;
  readonly itemIds: readonly string[];
  readonly categories: readonly string[];
}

export interface StoredMultiWeekParams {
  readonly scheduleKind: 'multi-week';
  readonly weeks: number;
  readonly hoursPerWeek: number;
  readonly groupBy: ScheduleGroupBy;
  readonly targetDate?: string;
  readonly weekBuckets: readonly ScheduleWeekBucket[];
}

export function readStoredMultiWeekParams(raw: unknown): StoredMultiWeekParams | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.scheduleKind !== 'multi-week' || !Array.isArray(obj.weekBuckets)) return null;
  const weekBuckets: ScheduleWeekBucket[] = [];
  for (const entry of obj.weekBuckets) {
    if (!entry || typeof entry !== 'object') continue;
    const b = entry as Record<string, unknown>;
    if (typeof b.week !== 'number' || !Array.isArray(b.itemIds)) continue;
    weekBuckets.push({
      week: b.week,
      label: typeof b.label === 'string' ? b.label : `Week ${b.week}`,
      totalMinutes: typeof b.totalMinutes === 'number' ? b.totalMinutes : 0,
      itemIds: b.itemIds.filter((id): id is string => typeof id === 'string'),
      categories: Array.isArray(b.categories)
        ? b.categories.filter((c): c is string => typeof c === 'string')
        : [],
    });
  }
  if (weekBuckets.length === 0) return null;
  return {
    scheduleKind: 'multi-week',
    weeks: typeof obj.weeks === 'number' ? obj.weeks : weekBuckets.length,
    hoursPerWeek: typeof obj.hoursPerWeek === 'number' ? obj.hoursPerWeek : 6,
    groupBy: obj.groupBy === 'topic' ? 'topic' : 'week',
    ...(typeof obj.targetDate === 'string' ? { targetDate: obj.targetDate } : {}),
    weekBuckets,
  };
}
