import { CORE_75_ITEM_IDS, INTERVIEW_150_ITEM_IDS } from '@/content/flagshipSheets';
import type { Difficulty } from '@/content/types';

export type ScheduleGroupBy = 'week' | 'topic';

export interface MultiWeekScheduleCandidate {
  readonly id: string;
  readonly title: string;
  readonly difficulty: Difficulty;
  readonly categoryId: string;
  readonly estimatedMinutes: number;
  readonly companyCount: number;
  readonly solved: boolean;
  readonly locked: boolean;
}

export interface MultiWeekScheduleConfig {
  readonly weeks: number;
  readonly hoursPerWeek: number;
  readonly difficulties: readonly Difficulty[];
  readonly focusCategories: readonly string[];
  readonly groupBy: ScheduleGroupBy;
  readonly skipSolved: boolean;
  readonly onlyUnlocked: boolean;
  readonly targetDate?: string;
}

export interface ScheduleWeekBucket {
  readonly week: number;
  readonly label: string;
  readonly totalMinutes: number;
  readonly itemIds: readonly string[];
  readonly categories: readonly string[];
}

export interface MultiWeekScheduleResult {
  readonly config: MultiWeekScheduleConfig;
  readonly totalMinutes: number;
  readonly totalProblems: number;
  readonly difficultyCounts: Readonly<Record<Difficulty, number>>;
  readonly itemIds: readonly string[];
  readonly weekBuckets: readonly ScheduleWeekBucket[];
}

export interface StoredMultiWeekParams {
  readonly scheduleKind: 'multi-week';
  readonly weeks: number;
  readonly hoursPerWeek: number;
  readonly groupBy: ScheduleGroupBy;
  readonly targetDate?: string;
  readonly weekBuckets: readonly ScheduleWeekBucket[];
}

const CORE_75_RANK = new Map<string, number>(CORE_75_ITEM_IDS.map((id, i) => [id, i]));
const INTERVIEW_150_RANK = new Map<string, number>(INTERVIEW_150_ITEM_IDS.map((id, i) => [id, i]));

const DEFAULT_MINUTES_BY_DIFF: Record<Difficulty, number> = {
  Easy: 20,
  Medium: 35,
  Hard: 50,
};

const DIFF_ORDER: Record<Difficulty, number> = {
  Easy: 0,
  Medium: 1,
  Hard: 2,
};

const MAX_SCHEDULE_ITEMS = 160;

/**
 * Grind-75-style multi-week interview schedule generator.
 *
 * Selects the highest-yield problems (prioritizing Core 75 → Interview 150 →
 * company breadth), balances topic diversity across weeks, and ramps difficulty
 * cleanly from foundational Easy/Medium sets into Medium/Hard peaks.
 */
export function generateMultiWeekSchedule(
  candidates: readonly MultiWeekScheduleCandidate[],
  rawConfig: MultiWeekScheduleConfig,
): MultiWeekScheduleResult {
  const weeks = Math.min(16, Math.max(1, Math.round(rawConfig.weeks)));
  const hoursPerWeek = Math.min(35, Math.max(1, Math.round(rawConfig.hoursPerWeek)));
  const allowedDiffs = new Set<Difficulty>(
    rawConfig.difficulties.length > 0 ? rawConfig.difficulties : ['Easy', 'Medium', 'Hard'],
  );
  const focusSet = new Set(rawConfig.focusCategories);
  const config: MultiWeekScheduleConfig = {
    ...rawConfig,
    weeks,
    hoursPerWeek,
    difficulties: [...allowedDiffs],
  };

  const weeklyBudget = hoursPerWeek * 60;
  const totalBudget = weeks * weeklyBudget;

  // 1. Filter & score candidates by interview yield
  const eligible = candidates
    .filter((c) => {
      if (!allowedDiffs.has(c.difficulty)) return false;
      if (focusSet.size > 0 && !focusSet.has(c.categoryId)) return false;
      if (config.skipSolved && c.solved) return false;
      if (config.onlyUnlocked && c.locked) return false;
      return true;
    })
    .map((c) => {
      const minutes =
        c.estimatedMinutes > 0 ? c.estimatedMinutes : DEFAULT_MINUTES_BY_DIFF[c.difficulty];
      const coreBonus = CORE_75_RANK.has(c.id) ? 1000 - CORE_75_RANK.get(c.id)! : 0;
      const i150Bonus = INTERVIEW_150_RANK.has(c.id) ? 500 - INTERVIEW_150_RANK.get(c.id)! : 0;
      const yieldScore = coreBonus + i150Bonus + c.companyCount * 22;
      return { ...c, estimatedMinutes: minutes, yieldScore };
    })
    .sort(
      (a, b) =>
        b.yieldScore - a.yieldScore ||
        DIFF_ORDER[a.difficulty] - DIFF_ORDER[b.difficulty] ||
        a.title.localeCompare(b.title),
    );

  // 2. Round-robin pick across categories up to totalBudget so every topic is represented
  const byCategory = new Map<string, typeof eligible>();
  for (const item of eligible) {
    const list = byCategory.get(item.categoryId) ?? [];
    list.push(item);
    byCategory.set(item.categoryId, list);
  }
  const catOrder = [...byCategory.keys()].sort((a, b) => {
    const topA = byCategory.get(a)?.[0]?.yieldScore ?? 0;
    const topB = byCategory.get(b)?.[0]?.yieldScore ?? 0;
    return topB - topA;
  });

  const selected: typeof eligible = [];
  let usedMinutes = 0;
  let round = 0;
  while (selected.length < MAX_SCHEDULE_ITEMS && usedMinutes < totalBudget) {
    let addedInRound = false;
    for (const cat of catOrder) {
      const queue = byCategory.get(cat);
      const next = queue?.[round];
      if (!next) continue;
      if (
        usedMinutes + next.estimatedMinutes > totalBudget &&
        selected.length >= Math.min(weeks, 3)
      ) {
        continue;
      }
      selected.push(next);
      usedMinutes += next.estimatedMinutes;
      addedInRound = true;
      if (selected.length >= MAX_SCHEDULE_ITEMS || usedMinutes >= totalBudget) break;
    }
    if (!addedInRound) break;
    round += 1;
  }

  // 3. Order selected items for smooth progression
  const ordered =
    config.groupBy === 'topic'
      ? [...selected].sort(
          (a, b) =>
            a.categoryId.localeCompare(b.categoryId) ||
            DIFF_ORDER[a.difficulty] - DIFF_ORDER[b.difficulty] ||
            b.yieldScore - a.yieldScore,
        )
      : [...selected].sort((a, b) => {
          // Spiral progression: Easy foundations first, then Medium/Hard interleaved
          const diffDelta = DIFF_ORDER[a.difficulty] - DIFF_ORDER[b.difficulty];
          if (diffDelta !== 0) return diffDelta;
          return (
            (CORE_75_RANK.get(a.id) ?? 999) - (CORE_75_RANK.get(b.id) ?? 999) ||
            b.yieldScore - a.yieldScore
          );
        });

  // 4. Partition ordered problems into `weeks` balanced buckets
  const buckets: { itemIds: string[]; totalMinutes: number; categories: Set<string> }[] =
    Array.from({ length: weeks }, () => ({
      itemIds: [],
      totalMinutes: 0,
      categories: new Set<string>(),
    }));

  if (ordered.length > 0) {
    const targetPerWeek = Math.max(20, Math.ceil(usedMinutes / weeks));
    let weekIdx = 0;
    for (const item of ordered) {
      while (
        weekIdx < weeks - 1 &&
        buckets[weekIdx]!.itemIds.length > 0 &&
        buckets[weekIdx]!.totalMinutes + item.estimatedMinutes > targetPerWeek * 1.15
      ) {
        weekIdx += 1;
      }
      const bucket = buckets[weekIdx]!;
      bucket.itemIds.push(item.id);
      bucket.totalMinutes += item.estimatedMinutes;
      bucket.categories.add(item.categoryId);
    }
  }

  const weekBuckets: ScheduleWeekBucket[] = buckets
    .map((b, idx) => ({
      week: idx + 1,
      label: `Week ${idx + 1}`,
      totalMinutes: b.totalMinutes,
      itemIds: b.itemIds,
      categories: [...b.categories],
    }))
    .filter((b) => b.itemIds.length > 0);

  const difficultyCounts: Record<Difficulty, number> = { Easy: 0, Medium: 0, Hard: 0 };
  for (const item of ordered) difficultyCounts[item.difficulty] += 1;

  return {
    config,
    totalMinutes: usedMinutes,
    totalProblems: ordered.length,
    difficultyCounts,
    itemIds: ordered.map((i) => i.id),
    weekBuckets,
  };
}

export function buildMultiWeekGenerationParams(
  result: MultiWeekScheduleResult,
): StoredMultiWeekParams {
  return {
    scheduleKind: 'multi-week',
    weeks: result.config.weeks,
    hoursPerWeek: result.config.hoursPerWeek,
    groupBy: result.config.groupBy,
    ...(result.config.targetDate ? { targetDate: result.config.targetDate } : {}),
    weekBuckets: result.weekBuckets,
  };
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

export function weeksUntilDate(
  isoDate: string | null | undefined,
  now = new Date(),
): number | null {
  if (!isoDate) return null;
  const parsed = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return null;
  const diffDays = Math.ceil((parsed - now.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays <= 0) return 1;
  return Math.min(16, Math.max(1, Math.ceil(diffDays / 7)));
}
