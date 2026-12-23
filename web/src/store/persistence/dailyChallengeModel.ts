import type { DailyChallengeRemote } from '@/platform/api/progression';
import { canonicalItemId } from '@/lib/content/itemAliases';

export interface DailyChallengeDay {
  /** 'YYYY-MM-DD'. */
  date: string;
  itemId: string;
  completed: boolean;
  reported?: boolean;
  declined?: boolean;
  declineCount?: number;
}

export interface DailyChallengeData {
  /** date → the challenge assigned that day. */
  days: Record<string, DailyChallengeDay>;
  serverStreak: number;
  /** Latest completed UTC day that substantiated `serverStreak`. */
  serverStreakDate?: string;
}

export const EMPTY_DAILY_CHALLENGE: DailyChallengeData = { days: {}, serverStreak: 0 };

function lastValue<T>(values: readonly T[]): T | undefined {
  return values[values.length - 1];
}

export const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Days kept on the device — the strip needs a fortnight and the streak a year of
 * context, so anything older is pruned rather than grown one row per day forever.
 */
const MAX_DAYS = 400;

export const MAX_DECLINE_ATTEMPTS = 3;

/** The server owns daily-challenge identity and always uses a UTC calendar day. */
export function dailyChallengeDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isDailyChallengeData(value: unknown): value is DailyChallengeData {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<DailyChallengeData>;
  if (!data.days || typeof data.days !== 'object') return false;
  return Object.values(data.days).every((day) => {
    if (!day || typeof day !== 'object') return false;
    const entry = day as DailyChallengeDay;
    return typeof entry.date === 'string' && typeof entry.itemId === 'string';
  });
}

/** Optional-property helper: a zero count is the default and is never stored. */
export function declineCountOf(value: unknown): { declineCount?: number } {
  const count =
    typeof value === 'number' && Number.isFinite(value)
      ? Math.min(MAX_DECLINE_ATTEMPTS, Math.max(0, Math.round(value)))
      : 0;
  return count > 0 ? { declineCount: count } : {};
}

export function normalizeDailyChallenge(raw: DailyChallengeData): DailyChallengeData {
  const days: Record<string, DailyChallengeDay> = {};
  const keys = Object.keys(raw.days ?? {})
    .sort()
    .slice(-MAX_DAYS);
  for (const date of keys) {
    const entry = raw.days[date];
    if (!DATE_KEY_RE.test(date) || !entry?.itemId) continue;
    days[date] = {
      date,
      itemId: canonicalItemId(entry.itemId),
      completed: entry.completed === true,
      ...(entry.reported === true ? { reported: true } : {}),
      ...(entry.declined === true ? { declined: true } : {}),
      ...declineCountOf(entry.declineCount),
    };
  }
  const serverStreak =
    typeof raw.serverStreak === 'number' && Number.isFinite(raw.serverStreak)
      ? Math.max(0, Math.round(raw.serverStreak))
      : 0;
  const explicitAnchor =
    typeof raw.serverStreakDate === 'string' &&
    DATE_KEY_RE.test(raw.serverStreakDate) &&
    days[raw.serverStreakDate]?.completed &&
    days[raw.serverStreakDate]?.reported
      ? raw.serverStreakDate
      : undefined;
  const inferredAnchor = lastValue(
    Object.values(days)
      .filter((day) => day.completed && day.reported)
      .map((day) => day.date)
      .sort(),
  );
  const serverStreakDate = explicitAnchor ?? inferredAnchor;
  return {
    days,
    serverStreak,
    ...(serverStreak > 0 && serverStreakDate ? { serverStreakDate } : {}),
  };
}

/**
 * The calendar day before `date`, computed on the key itself (UTC) so a learner
 * who travels across timezones cannot skip or double a day in their streak.
 */
function previousDateKey(date: string): string {
  const parsed = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return '';
  return new Date(parsed - 86_400_000).toISOString().slice(0, 10);
}

/**
 * Union: a day completed anywhere is completed everywhere, and a remote pick
 * never overwrites a local one for a day the learner has already finished.
 */
export function mergeDailyChallenge(
  local: DailyChallengeData,
  remote: DailyChallengeData,
): DailyChallengeData {
  const days: Record<string, DailyChallengeDay> = { ...local.days };
  for (const [date, entry] of Object.entries(remote.days)) {
    const mine = days[date];
    const reported = mine?.reported === true || entry.reported === true;
    const declined = !reported && (mine?.declined === true || entry.declined === true);
    const attempts = reported ? 0 : Math.max(mine?.declineCount ?? 0, entry.declineCount ?? 0);
    days[date] = {
      date,
      itemId: mine?.completed ? mine.itemId : entry.itemId,
      completed: entry.completed || mine?.completed === true,
      ...(reported ? { reported: true } : {}),
      ...(declined ? { declined: true } : {}),
      ...declineCountOf(attempts),
    };
  }
  const serverStreak = Math.max(local.serverStreak, remote.serverStreak);
  const serverStreakDate = lastValue(
    [local, remote]
      .filter((candidate) => candidate.serverStreak === serverStreak)
      .map((candidate) => candidate.serverStreakDate)
      .filter(
        (date): date is string =>
          typeof date === 'string' &&
          DATE_KEY_RE.test(date) &&
          days[date]?.completed === true &&
          days[date]?.reported === true,
      )
      .sort(),
  );
  return {
    days,
    serverStreak,
    ...(serverStreak > 0 && serverStreakDate ? { serverStreakDate } : {}),
  };
}

/**
 * Fold a FRESH server report in. Same union over days, but the streak is adopted
 * verbatim instead of maxed.
 */
export function adoptRemoteDailyChallenge(
  local: DailyChallengeData,
  remote: DailyChallengeData,
): DailyChallengeData {
  const merged = mergeDailyChallenge(local, remote);
  return {
    days: merged.days,
    serverStreak: remote.serverStreak,
    ...(remote.serverStreak > 0 && remote.serverStreakDate
      ? { serverStreakDate: remote.serverStreakDate }
      : {}),
  };
}

export function remoteDailyChallengeToData(remote: DailyChallengeRemote): DailyChallengeData {
  const days: Record<string, DailyChallengeDay> = {};
  for (const entry of remote.history) {
    days[entry.date] = { date: entry.date, itemId: entry.itemId, completed: true, reported: true };
  }
  if (remote.itemId) {
    const completedToday = remote.completedToday || days[remote.date]?.completed === true;
    days[remote.date] = {
      date: remote.date,
      itemId: remote.itemId,
      completed: completedToday,
      ...(completedToday ? { reported: true } : {}),
    };
  }
  const serverStreakDate = lastValue(
    Object.values(days)
      .filter((day) => day.completed)
      .map((day) => day.date)
      .sort(),
  );
  return {
    days,
    serverStreak: remote.streak,
    ...(remote.streak > 0 && serverStreakDate ? { serverStreakDate } : {}),
  };
}

/**
 * Consecutive completed days ending today — with the same grace rule as the
 * study-day streak: an as-yet-unfinished today does not break yesterday's run.
 */
export function dailyChallengeStreak(data: DailyChallengeData, now: Date = new Date()): number {
  let cursor = dailyChallengeDayKey(now);
  if (!data.days[cursor]?.completed) cursor = previousDateKey(cursor);
  let streak = 0;
  let includesServerAnchor = false;
  while (cursor && data.days[cursor]?.completed) {
    streak += 1;
    if (cursor === data.serverStreakDate && data.days[cursor]?.reported) {
      includesServerAnchor = true;
    }
    cursor = previousDateKey(cursor);
  }
  return includesServerAnchor ? Math.max(streak, data.serverStreak) : streak;
}

/** The last `span` days, newest first — one cell per day, present or not. */
export function dailyChallengeHistory(
  data: DailyChallengeData,
  span = 14,
  now: Date = new Date(),
): DailyChallengeDay[] {
  const out: DailyChallengeDay[] = [];
  let cursor = dailyChallengeDayKey(now);
  for (let index = 0; index < span && cursor; index += 1) {
    out.push(data.days[cursor] ?? { date: cursor, itemId: '', completed: false });
    cursor = previousDateKey(cursor);
  }
  return out;
}
