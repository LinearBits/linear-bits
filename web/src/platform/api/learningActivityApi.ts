import { platformFetchResult, type PlatformResult } from './platformClient';

/**
 * Activity days: the one thing the server keeps for every signed-in learner,
 * Free included — which days they did a thing. The server records a day inside
 * every learning write it accepts, so it owns the streak; it is read back only
 * as an aggregate (a streak, per-day counts), never per item, so the Pro
 * personalization promise holds. Server contract:
 * backend/internal/domains/learning/learning/{activity_days,learning_streak}.go.
 */

/** A run is proved by the run-token mint and never pinged from the client. */
export type ActivityPingKind = 'onboarding_room' | 'recall';

/** Records that the signed-in learner did `kind` today. 401 for a guest. */
export function pingActivity(kind: ActivityPingKind): Promise<PlatformResult<null>> {
  return platformFetchResult<null>('/api/learning/activity/ping', {
    method: 'POST',
    body: JSON.stringify({ kind }),
  });
}

/** The browser's IANA zone, for routes that read `?tz=` (server: `learnerLocation`). */
export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone?.trim() || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** One local day the learner did something, and how many things. */
export interface LearningActivityDay {
  date: string;
  count: number;
}

export interface LearningStreakFreezes {
  /** Days a freeze covers, ascending. A frozen day bridges a gap; it is not counted. */
  dates: string[];
  monthlyAllowance: number;
  usedThisMonth: number;
  tokensAvailable: number;
}

/**
 * `GET /api/learning/streak`: the account's one streak. Every surface (dashboard,
 * habit strip, Analytics, mobile) shows these numbers rather than counting its
 * own days, so they agree with each other and with certificate evidence.
 */
export interface LearningStreak {
  /** The zone the days are counted in: the `?tz=` sent, else the last one saved, else UTC. */
  timeZone: string;
  today: string;
  /** Consecutive active days ending today or yesterday, freezes applied. */
  streak: number;
  bestStreak: number;
  activeToday: boolean;
  activeDays30: number;
  lastActiveDay?: string;
  /** The heatmap: active local days of the last 400, ascending. */
  days: LearningActivityDay[];
  freezes: LearningStreakFreezes;
}

/** Days as the `{ "2026-12-15": 3 }` map the local activity store and heatmaps use. */
export function learningStreakDayMap(streak: LearningStreak): Record<string, number> {
  const days: Record<string, number> = {};
  for (const day of streak.days ?? []) {
    if (day.count > 0) days[day.date] = day.count;
  }
  return days;
}

/** The account streak in the browser's zone, which the server remembers for its own counts. */
export function fetchLearningStreak(signal?: AbortSignal): Promise<PlatformResult<LearningStreak>> {
  const tz = encodeURIComponent(browserTimeZone());
  return platformFetchResult<LearningStreak>(`/api/learning/streak?tz=${tz}`, {
    cache: 'no-store',
    ...(signal ? { signal } : {}),
  });
}
