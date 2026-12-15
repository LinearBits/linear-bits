import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { safeSessionStorage } from '@/lib/persistence/safeStorage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import type {
  LearningGoal,
  PrepWindow,
} from '@/surfaces/learning/learn/dashboard/learningInsights';
import type { LearningReminderPreferences } from '@/platform/api/learningRemindersApi';

/**
 * The `/start` walk survives a reload in this tab. Only Pro stores the walk
 * across visits; the timeline answer syncs to the learner profile when chosen.
 */

export type GoalId = Exclude<LearningGoal, ''>;
export type WhenId = Exclude<PrepWindow, ''>;

const PATTERN_IDS = [
  'two-pointers',
  'sliding-window',
  'bfs',
  'hash-map',
  'binary-search',
  'dp',
] as const;
type PatternId = (typeof PATTERN_IDS)[number];

interface RoomAnswer {
  patternId: PatternId;
  correct: boolean;
  /** Index of the option the visitor chose. */
  choice: number;
  /** When the scheduled first review is due (ms since epoch), from the SRS card. */
  due: number;
  answeredAt: number;
}

export interface OnboardingState {
  goal: GoalId | '';
  when: WhenId | '';
  patternId: PatternId | '';
  roomAnswer: RoomAnswer | null;
  completedAt: number | null;
}

export const EMPTY_ONBOARDING_STATE: OnboardingState = {
  goal: '',
  when: '',
  patternId: '',
  roomAnswer: null,
  completedAt: null,
};

const GOAL_IDS: readonly GoalId[] = ['loop', 'first', 'sharp', 'curious'];

/**
 * The goal one timeline answer implies, for a profile that has none yet: a
 * dated interview is a loop to prepare for, no date is staying sharp.
 */
export function goalForWhen(when: WhenId): GoalId {
  return when === 'open' ? 'sharp' : 'loop';
}

export interface WhenOption {
  id: WhenId;
  title: string;
  detail: string;
  /** Daily study budget written to the learner profile (`dailyMinutes`). */
  dailyMinutes: number;
}

/**
 * Minutes one room takes, as the CATALOG itself estimates it: the median
 * `estimatedMinutes` across authored items (mean 9.1, p25 7, p75 9).
 *
 * `roomsPerDay` used to be a hardcoded number per option — 14 rooms in 50
 * minutes, or 3.6 minutes a room, less than half the shortest item the product
 * actually ships. The onboarding promised a pace its own content cannot hold.
 * Pinned by `onboardingState.test.ts` so it cannot drift from the catalog.
 */
export const TYPICAL_ROOM_MINUTES = 8;

/**
 * Rooms a budget really buys, at the catalog's own pace.
 *
 * FLOOR, not round: rounding 2.5 up advertised 3 rooms on a 20-minute budget —
 * 6.7 minutes each — which is the same over-promise in miniature. Round down and
 * the advertised pace is always one the content can actually hold.
 */
export function roomsPerDay(dailyMinutes: number): number {
  return Math.max(1, Math.floor(dailyMinutes / TYPICAL_ROOM_MINUTES));
}

export const WHEN_OPTIONS: readonly WhenOption[] = [
  {
    id: 'sprint',
    title: 'Under 3 weeks',
    detail: 'Sprint pace — the heaviest daily budget.',
    dailyMinutes: 50,
  },
  {
    id: 'month',
    title: 'About a month',
    detail: 'The default. Steady coverage with room to breathe.',
    dailyMinutes: 35,
  },
  {
    id: 'quarter',
    title: '2–3 months',
    detail: 'Long runway — spaced reviews do most of the work.',
    dailyMinutes: 20,
  },
  {
    id: 'open',
    title: 'No date yet',
    detail: 'Maintenance mode. A light daily budget, no pressure.',
    dailyMinutes: 15,
  },
];

/** "~6 rooms/day · 50 min" — the daily-load line for a timeline choice. */
export function dailyLoadLabel(option: WhenOption): string {
  const rooms = roomsPerDay(option.dailyMinutes);
  return `~${rooms} ${rooms === 1 ? 'room' : 'rooms'}/day · ${option.dailyMinutes} min`;
}

export function whenOption(id: string): WhenOption | undefined {
  return WHEN_OPTIONS.find((option) => option.id === id);
}

function isPatternId(value: unknown): value is PatternId {
  return typeof value === 'string' && (PATTERN_IDS as readonly string[]).includes(value);
}

function isGoalId(value: unknown): value is GoalId {
  return typeof value === 'string' && (GOAL_IDS as readonly string[]).includes(value);
}

export function isWhenId(value: unknown): value is WhenId {
  return typeof value === 'string' && WHEN_OPTIONS.some((option) => option.id === value);
}

function isRoomAnswer(value: unknown): value is RoomAnswer {
  if (!value || typeof value !== 'object') return false;
  const answer = value as Partial<RoomAnswer>;
  return (
    isPatternId(answer.patternId) &&
    typeof answer.correct === 'boolean' &&
    typeof answer.choice === 'number' &&
    typeof answer.due === 'number' &&
    typeof answer.answeredAt === 'number'
  );
}

/** Tolerant reader: anything malformed falls back field by field to empty. */
export function normalizeOnboardingState(value: unknown): OnboardingState {
  if (!value || typeof value !== 'object') return { ...EMPTY_ONBOARDING_STATE };
  const raw = value as Partial<OnboardingState>;
  const completedAt =
    typeof raw.completedAt === 'number' && Number.isFinite(raw.completedAt)
      ? raw.completedAt
      : null;
  return {
    goal: isGoalId(raw.goal) ? raw.goal : '',
    when: isWhenId(raw.when) ? raw.when : '',
    patternId: isPatternId(raw.patternId) ? raw.patternId : '',
    roomAnswer: isRoomAnswer(raw.roomAnswer) ? raw.roomAnswer : null,
    completedAt,
  };
}

function sessionOnboardingState(): unknown {
  try {
    const raw = safeSessionStorage()?.getItem(STORAGE_KEYS.LEARN_ONBOARDING);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function readOnboardingState(persist = false): OnboardingState {
  const session = sessionOnboardingState();
  if (session !== null) return normalizeOnboardingState(session);
  return persist
    ? normalizeOnboardingState(readStorageJson<unknown>(STORAGE_KEYS.LEARN_ONBOARDING, null))
    : { ...EMPTY_ONBOARDING_STATE };
}

export function writeOnboardingState(state: OnboardingState, persist = false): void {
  if (persist) {
    writeStorageJson(STORAGE_KEYS.LEARN_ONBOARDING, state);
    try {
      safeSessionStorage()?.removeItem(STORAGE_KEYS.LEARN_ONBOARDING);
    } catch {
      // Local Pro save succeeded; a blocked session store has nothing to clear.
    }
    return;
  }
  try {
    safeSessionStorage()?.setItem(STORAGE_KEYS.LEARN_ONBOARDING, JSON.stringify(state));
  } catch {
    // State still lives in React for the current visit.
  }
}

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/**
 * "2 days" / "1 day" / "today" / "now" — how far off the first review is.
 * Read from the SRS card's due time, never assumed: FSRS decides the interval,
 * and a wrong answer schedules the card back within the hour.
 */
export function reviewDueLabel(due: number, now: number = Date.now()): string {
  const delta = due - now;
  if (delta <= 0) return 'now';
  if (delta < 12 * HOUR_MS) return 'today';
  const days = Math.max(1, Math.round(delta / DAY_MS));
  return days === 1 ? '1 day' : `${days} days`;
}

/**
 * The preferences onboarding's "Remind me by email" saves. The save replaces
 * every field, so it keeps what the learner already chose (weekly cadence,
 * zone, quiet hours) and only turns reminders on; the browser zone fills in
 * only when none is saved.
 */
export function reminderOptInPreferences(
  saved: LearningReminderPreferences | null | undefined,
  browserTimezone: string,
): LearningReminderPreferences {
  return {
    optedIn: true,
    cadence: saved?.cadence ?? 'daily',
    timezone: saved?.timezone?.trim() || browserTimezone,
    quietHoursStart: saved?.quietHoursStart ?? '',
    quietHoursEnd: saved?.quietHoursEnd ?? '',
  };
}

/** Check if onboarding was marked complete across sessions or durable profile storage. */
export function isOnboardingCompleted({ durableOnly = false } = {}): boolean {
  const local = readStorageJson<OnboardingState | null>(STORAGE_KEYS.LEARN_ONBOARDING, null);
  if (local?.completedAt != null && local.completedAt > 0) return true;
  if (durableOnly) return false;
  const session = readOnboardingState(false);
  return Boolean(session?.completedAt && session.completedAt > 0);
}

/** Mark onboarding complete in storage so it is not shown on subsequent logins. */
export function markOnboardingCompleted(persist = true): OnboardingState {
  const current = readOnboardingState(persist);
  const updated: OnboardingState = {
    ...current,
    completedAt: current.completedAt ?? Date.now(),
  };
  writeOnboardingState(updated, persist);
  return updated;
}
