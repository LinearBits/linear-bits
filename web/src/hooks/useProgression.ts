import { useEffect, useMemo, useRef } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useActivity } from '@/store/persistence/activity';
import { useEnrollments, type EnrollmentsData } from '@/store/persistence/enrollments';
import { useProgressStats, type ProblemStat } from '@/store/persistence/progress';
import { useSrsData, type SrsData } from '@/store/persistence/srs';
import { badgeStatuses } from '@/store/persistence/achievements';
import type { RewardsRemote } from '@/platform/api/progression';
import { useServerRewards } from './useServerRewards';
import {
  activateXpAudience,
  bestDayStreak,
  reconcileXp,
  serverLevelProgress,
  totalXp,
  useXp,
  xpAudienceIsCurrent,
  xpAudienceWillDiscard,
  xpLevel,
  xpLevelProgress,
  type ProgressionSignals,
  type XpData,
} from '@/store/persistence/xp';
import { useDailyChallenge, type DailyChallengeData } from '@/store/persistence/dailyChallenge';
import {
  resetDailyProgressBoundaryForTests,
  useAccountAudience,
  useDailyChallengeView,
} from './useDailyChallengeView';

export { useDailyChallengeView };

/**
 * The dashboard's progression seam: it turns durable learner state into XP,
 * badges and the daily-challenge streak.
 *
 * Two sources, never mixed. The server derives XP and badges from rows it owns
 * and is the authority whenever it answers; the local ledger is what a signed-out
 * or offline learner sees instead, and `source` says which one is on screen so no
 * surface can present a device-local estimate as a confirmed total.
 *
 * The local ledger is reconciled for guests and for a signed-in audience only
 * after the server has confirmed that audience. Until then it is unowned
 * singleton data and must stay hidden during an account transition.
 */
type ProgressionSource = 'server' | 'local';

export interface ProgressionBadge {
  id: string;
  title: string;
  description: string;
  /** Server catalog icon name (e.g. 'flame'); empty for a local badge. */
  icon: string;
  earned: boolean;
  /** Epoch ms; 0 when locked, or earned on a day neither side recorded. */
  earnedAt: number;
  /**
   * Distance to the badge, and what it costs. Both walls can say: the local
   * ladder knows its own thresholds, and the server sends its own from the same
   * rule table that grants the badge, so neither is a client-side restatement.
   * Absent when the source has no threshold to report for this badge.
   */
  progress?: number;
  threshold?: number;
}

export interface ProgressionView {
  xp: number;
  level: number;
  /** XP earned inside the current level, and what a level costs. */
  levelInto: number;
  levelSpan: number;
  badges: ProgressionBadge[];
  earnedCount: number;
  /** 'local' means these numbers are this device's estimate, not a confirmed total. */
  source: ProgressionSource;
}

function serverBadges(rewards: RewardsRemote): ProgressionBadge[] {
  return rewards.achievements.map((badge) => ({
    id: badge.id,
    title: badge.title,
    description: badge.description,
    icon: badge.icon,
    earned: badge.earnedAt > 0,
    earnedAt: badge.earnedAt,
    // Only when the server sent both — a badge its rule table does not govern
    // has no distance, and exactOptionalPropertyTypes forbids spreading
    // `undefined` into an optional field.
    ...(badge.progress !== undefined && badge.threshold !== undefined
      ? { progress: badge.progress, threshold: badge.threshold }
      : {}),
  }));
}

function localBadges(xp: XpData): ProgressionBadge[] {
  return badgeStatuses(xp).map((badge) => ({
    id: badge.id,
    title: badge.title,
    description: badge.description,
    icon: '',
    earned: badge.earned,
    earnedAt: badge.earnedAt,
    progress: badge.progress,
    threshold: badge.threshold,
  }));
}

type SignalInputs = readonly [
  stats: Record<string, ProblemStat>,
  cards: SrsData['cards'],
  activityDays: Record<string, number>,
  dailyDays: DailyChallengeData['days'],
  byCourse: EnrollmentsData['byCourse'],
];

interface ProgressionRuntimeState {
  lastSignalInputs: SignalInputs | null;
  lastSignals: ProgressionSignals | null;
  evidenceBoundary: ProgressionEvidenceBoundary | null;
  lastAudience: string | null | undefined;
}

const PROGRESSION_RUNTIME_TOKEN =
  createRuntimeToken<ProgressionRuntimeState>('hooks/useProgression');

function progressionState(runtime: AppRuntime): ProgressionRuntimeState {
  return runtime.get(PROGRESSION_RUNTIME_TOKEN, (rt) => {
    const state: ProgressionRuntimeState = {
      lastSignalInputs: null,
      lastSignals: null,
      evidenceBoundary: null,
      lastAudience: undefined,
    };
    rt.onAccountReset(() => {
      state.lastSignalInputs = null;
      state.lastSignals = null;
      state.evidenceBoundary = null;
      state.lastAudience = undefined;
    });
    return state;
  });
}

/**
 * One-entry memo shared by every mounted reader on the runtime. The dashboard
 * mounts two (its progression and the certificate vault), and both read the
 * same five stores, so the second walk is a lookup that also hands back the
 * same object.
 */
function progressionSignalsFor(
  state: ProgressionRuntimeState,
  ...inputs: SignalInputs
): ProgressionSignals {
  const previous = state.lastSignalInputs;
  if (state.lastSignals && previous && inputs.every((input, index) => input === previous[index])) {
    return state.lastSignals;
  }
  const [stats, cards, activityDays, dailyDays, byCourse] = inputs;
  const reviewReps: Record<string, number> = {};
  for (const [id, card] of Object.entries(cards)) {
    if (card.reps > 0) reviewReps[id] = card.reps;
  }
  state.lastSignalInputs = inputs;
  state.lastSignals = {
    solvedIds: Object.entries(stats)
      .filter(([, stat]) => stat.runPassed === true || stat.mastered)
      .map(([id]) => id),
    reviewReps,
    bestDayStreak: bestDayStreak(activityDays),
    completedDailyDates: Object.values(dailyDays)
      .filter((day) => day.completed)
      .map((day) => day.date),
    completedCourseIds: Object.values(byCourse)
      .filter((record) => record.completedAt != null && record.progress >= 1)
      .map((record) => record.courseId),
  };
  return state.lastSignals;
}

/**
 * The learner's durable evidence, assembled from the same stores the XP ledger
 * reconciles against. Shared by the dashboard progression and the
 * certifications page so every rule surface counts the same solves.
 */
export function useProgressionSignals(): ProgressionSignals {
  const runtime = useAppRuntime();
  const state = progressionState(runtime);
  const stats = useProgressStats();
  const { cards } = useSrsData();
  const { days: activityDays } = useActivity();
  const { byCourse } = useEnrollments();
  const { days: dailyDays } = useDailyChallenge();

  return useMemo(
    () => progressionSignalsFor(state, stats, cards, activityDays, dailyDays, byCourse),
    [state, stats, cards, activityDays, dailyDays, byCourse],
  );
}

interface ProgressionEvidenceBoundary {
  audienceKey: string;
  signals: ProgressionSignals;
}

/** @internal test-only */
export function resetProgressionAudienceBoundariesForTests(
  runtime: AppRuntime = currentAppRuntime(),
): void {
  resetDailyProgressBoundaryForTests(runtime);
  const state = progressionState(runtime);
  state.evidenceBoundary = null;
  state.lastAudience = undefined;
  state.lastSignalInputs = null;
  state.lastSignals = null;
}

function copyProgressionSignals(signals: ProgressionSignals): ProgressionSignals {
  return {
    solvedIds: [...signals.solvedIds],
    reviewReps: { ...signals.reviewReps },
    bestDayStreak: signals.bestDayStreak,
    completedDailyDates: [...signals.completedDailyDates],
    completedCourseIds: [...signals.completedCourseIds],
  };
}

/** Evidence observed before an audience switch may never be awarded to its successor. */
function progressionSignalsAfterBoundary(
  signals: ProgressionSignals,
  boundary: ProgressionSignals,
): ProgressionSignals {
  const solvedNow = new Set(signals.solvedIds);
  const dailyNow = new Set(signals.completedDailyDates);
  const coursesNow = new Set(signals.completedCourseIds);
  // Shared sync resets arrive store-by-store. Retain only prior evidence still
  // present; once one fact disappears (or a counter falls), its old audience no
  // longer owns a later reappearance, while unrelated old facts stay quarantined.
  boundary.solvedIds = boundary.solvedIds.filter((id) => solvedNow.has(id));
  boundary.completedDailyDates = boundary.completedDailyDates.filter((date) => dailyNow.has(date));
  boundary.completedCourseIds = boundary.completedCourseIds.filter((id) => coursesNow.has(id));
  for (const [id, reps] of Object.entries(boundary.reviewReps)) {
    if ((signals.reviewReps[id] ?? 0) < reps) delete boundary.reviewReps[id];
  }
  if (signals.bestDayStreak < boundary.bestDayStreak) boundary.bestDayStreak = 0;

  const solvedBefore = new Set(boundary.solvedIds);
  const dailyBefore = new Set(boundary.completedDailyDates);
  const coursesBefore = new Set(boundary.completedCourseIds);
  const reviewReps: Record<string, number> = {};
  for (const [id, reps] of Object.entries(signals.reviewReps)) {
    const added = Math.max(0, reps - (boundary.reviewReps[id] ?? 0));
    if (added > 0) reviewReps[id] = added;
  }
  return {
    solvedIds: signals.solvedIds.filter((id) => !solvedBefore.has(id)),
    reviewReps,
    bestDayStreak: Math.max(0, signals.bestDayStreak - boundary.bestDayStreak),
    completedDailyDates: signals.completedDailyDates.filter((date) => !dailyBefore.has(date)),
    completedCourseIds: signals.completedCourseIds.filter((id) => !coursesBefore.has(id)),
  };
}

/** XP, level and badges for the signed-in (or guest) learner. */
export function useProgression(): ProgressionView {
  const runtime = useAppRuntime();
  const state = progressionState(runtime);
  const xp = useXp();
  const signals = useProgressionSignals();
  const signalsRef = useRef(signals);
  signalsRef.current = signals;
  const {
    accountId,
    key: authAudienceKey,
    localFallbackAllowed: resolvedLocalAudience,
  } = useAccountAudience();
  const currentAuthAudience = useRef(authAudienceKey);
  currentAuthAudience.current = authAudienceKey;
  const xpAccountAudience = accountId;
  const xpAudienceKey = accountId ?? 'local';
  const audienceResolved = accountId !== null || resolvedLocalAudience;
  useEffect(() => {
    if (!audienceResolved) return;
    const crossedFromAnotherAccount =
      state.lastAudience !== undefined &&
      state.lastAudience !== null &&
      state.lastAudience !== xpAccountAudience;
    state.lastAudience = xpAccountAudience;
    if (crossedFromAnotherAccount || xpAudienceWillDiscard(xpAccountAudience)) {
      state.evidenceBoundary = {
        audienceKey: xpAudienceKey,
        signals: copyProgressionSignals(signalsRef.current),
      };
    }
    const transition = activateXpAudience(xpAccountAudience);
    if (transition.migratedLocalData && state.evidenceBoundary?.audienceKey === 'local') {
      state.evidenceBoundary = { ...state.evidenceBoundary, audienceKey: xpAudienceKey };
    }
  }, [audienceResolved, state, xpAccountAudience, xpAudienceKey]);

  // Counts, not contents: the point is "did the learner earn something new this
  // session", and a string of five counters changes exactly when they did.
  const evidenceKey = useMemo(
    () =>
      [
        signals.solvedIds.length,
        signals.completedDailyDates.length,
        signals.completedCourseIds.length,
        signals.bestDayStreak,
        Object.values(signals.reviewReps).reduce((sum, reps) => sum + reps, 0),
      ].join(':'),
    [signals],
  );
  const { rewards, localFallbackAllowed: serverAllowsLocalFallback } =
    useServerRewards(evidenceKey);
  const localFallbackAllowed =
    audienceResolved && xpAudienceIsCurrent(xpAccountAudience) && serverAllowsLocalFallback;
  useEffect(() => {
    if (!audienceResolved || !xpAudienceIsCurrent(xpAccountAudience)) return;
    const boundary =
      state.evidenceBoundary?.audienceKey === xpAudienceKey ? state.evidenceBoundary.signals : null;
    const eligibleSignals = boundary ? progressionSignalsAfterBoundary(signals, boundary) : signals;
    // Observe source-store resets even while this account is quarantined behind
    // its first rewards read. Otherwise an identical solve/course/day restored
    // for the successor remains indistinguishable from the predecessor forever.
    if (localFallbackAllowed) {
      reconcileXp(eligibleSignals, Date.now(), {
        accountAudience: xpAccountAudience,
        isCurrent: () =>
          currentAuthAudience.current === authAudienceKey && xpAudienceIsCurrent(xpAccountAudience),
      });
    }
  }, [
    audienceResolved,
    authAudienceKey,
    localFallbackAllowed,
    signals,
    state,
    xpAccountAudience,
    xpAudienceKey,
  ]);

  // One view object per input change. The consumer forwards this to
  // DashboardAlerts and the progress deck, and a fresh object (with a freshly
  // mapped badge list) on every render kept both from ever bailing out.
  return useMemo<ProgressionView>(() => {
    if (rewards) {
      // The server's numbers replace the estimate outright — they are not added to
      // it. The two economies score the same solves at different rates, so summing
      // them would report XP the learner has not earned on either.
      const { into, span } = serverLevelProgress(rewards.xp, rewards.level);
      const badges = serverBadges(rewards);
      return {
        xp: rewards.xp,
        level: rewards.level,
        levelInto: into,
        levelSpan: span,
        badges,
        earnedCount: badges.filter((badge) => badge.earned).length,
        source: 'server',
      };
    }

    if (!localFallbackAllowed) {
      const { into, span } = xpLevelProgress(0);
      return {
        xp: 0,
        level: xpLevel(0),
        levelInto: into,
        levelSpan: span,
        badges: [],
        earnedCount: 0,
        source: 'local',
      };
    }

    const total = totalXp(xp);
    const { into, span } = xpLevelProgress(total);
    const badges = localBadges(xp);
    return {
      xp: total,
      level: xpLevel(total),
      levelInto: into,
      levelSpan: span,
      badges,
      earnedCount: badges.filter((badge) => badge.earned).length,
      source: 'local',
    };
  }, [rewards, localFallbackAllowed, xp]);
}
