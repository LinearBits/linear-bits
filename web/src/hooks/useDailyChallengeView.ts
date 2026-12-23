import { useEffect, useMemo, useRef, useState } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useAuthOptional } from '@/platform/session/authContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useProgressStats } from '@/store/persistence/progress';
import { speculateProgressionReads } from '@/platform/api/progression';
import { canSpeculateSignedInSession } from '@/store/auth/signedInHint';
import {
  activateDailyChallengeAudience,
  dailyChallengeAudienceIsCurrent,
  dailyChallengeAudienceWillDiscard,
  dailyChallengeHistory,
  dailyChallengeDayKey,
  dailyChallengeStreak,
  markDailyChallengeComplete,
  refreshDailyChallenge,
  setDailyChallengePick,
  useDailyChallenge,
  type DailyChallengeDay,
} from '@/store/persistence/dailyChallenge';

export interface DailyChallengeView {
  /** Today's challenge — the server's pick when there is one, else the local pick. */
  itemId: string | undefined;
  date: string;
  streak: number;
  completedToday: boolean;
  /**
   * The server checked its own run evidence and did not agree today is done. The
   * local record stands, but nothing may call it confirmed.
   */
  declinedByServer: boolean;
  /** Newest first, one entry per day including days with no challenge. */
  history: DailyChallengeDay[];
}

const HISTORY_SPAN = 14;
const DAILY_REFRESH_RETRY_DELAYS_MS = [250, 1_000, 4_000] as const;

/**
 * Account the progression endpoints will answer for, once auth is resolved.
 *
 * Daily challenge selection is public, but saved streaks and rewards need Pro.
 * Free and guest viewers use the local practice view.
 */
export function useAccountAudience(): {
  accountId: string | null;
  key: string;
  localFallbackAllowed: boolean;
} {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const userId = auth?.userId ?? null;
  const isAnonymous = auth?.isAnonymous ?? true;
  const loading = auth?.loading ?? false;
  const identityEpoch = auth?.identityEpoch ?? 0;
  const authUnavailable = auth?.authUnavailable ?? false;
  const entitlements = useOptionalEntitlements();
  const canSave =
    typeof entitlements?.can === 'function' ? entitlements.can('personalization') : false;
  const speculate = canSave && canSpeculateSignedInSession({ loading, authUnavailable });
  useEffect(() => {
    if (speculate) speculateProgressionReads(runtime);
  }, [runtime, speculate]);
  const kind = loading
    ? 'loading'
    : isAnonymous
      ? 'guest'
      : userId
        ? canSave
          ? 'account'
          : 'free'
        : 'signed-out';
  return {
    accountId: !loading && userId && !isAnonymous && canSave ? userId : null,
    key: JSON.stringify([kind, userId ?? null, identityEpoch]),
    localFallbackAllowed: !loading && (isAnonymous || !userId || !canSave),
  };
}

function useUtcDayKey(): string {
  const [date, setDate] = useState(() => dailyChallengeDayKey(new Date()));

  useEffect(() => {
    const now = new Date();
    const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const timer = setTimeout(
      () => setDate(dailyChallengeDayKey(new Date())),
      Math.max(1, nextMidnight - now.getTime()),
    );
    return () => clearTimeout(timer);
  }, [date]);

  return date;
}

interface ProgressEvidenceBoundary {
  audienceKey: string;
  runPassedAt: Record<string, number>;
  masteredAt: Record<string, number>;
}

interface DailyProgressBoundaryState {
  boundary: ProgressEvidenceBoundary | null;
  lastAudience: string | null | undefined;
}

const DAILY_PROGRESS_BOUNDARY_TOKEN = createRuntimeToken<DailyProgressBoundaryState>(
  'hooks/dailyProgressBoundary',
);

function dailyBoundaryState(runtime: AppRuntime): DailyProgressBoundaryState {
  return runtime.get(DAILY_PROGRESS_BOUNDARY_TOKEN, (rt) => {
    const state: DailyProgressBoundaryState = { boundary: null, lastAudience: undefined };
    rt.onAccountReset(() => {
      state.boundary = null;
      state.lastAudience = undefined;
    });
    return state;
  });
}

export function resetDailyProgressBoundaryForTests(
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = dailyBoundaryState(runtime);
  state.boundary = null;
  state.lastAudience = undefined;
}

function captureProgressEvidence(
  audienceKey: string,
  stats: Record<string, { runPassedAt?: number; lastAttemptAt?: number }>,
): ProgressEvidenceBoundary {
  const runPassedAt: Record<string, number> = {};
  const masteredAt: Record<string, number> = {};
  for (const [id, stat] of Object.entries(stats)) {
    if (typeof stat.runPassedAt === 'number') runPassedAt[id] = stat.runPassedAt;
    if (typeof stat.lastAttemptAt === 'number') masteredAt[id] = stat.lastAttemptAt;
  }
  return { audienceKey, runPassedAt, masteredAt };
}

function fellOn(timestamps: Array<number | undefined>, date: string): boolean {
  return timestamps.some(
    (at) => typeof at === 'number' && at > 0 && dailyChallengeDayKey(new Date(at)) === date,
  );
}

interface RefreshRun {
  audienceKey: string;
  failures: number;
  promise: Promise<boolean> | null;
}

function startDailyChallengeRefreshLoop({
  accountId,
  authAudienceKey,
  refreshKey,
  currentAudience,
  refreshRun,
  onConfirmed,
}: {
  accountId: string;
  authAudienceKey: string;
  refreshKey: string;
  currentAudience: { current: string };
  refreshRun: { current: RefreshRun | null };
  onConfirmed: (audienceKey: string) => void;
}): () => void {
  let live = true;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const start = (): void => {
    if (!live || currentAudience.current !== refreshKey) return;
    activateDailyChallengeAudience(accountId, authAudienceKey);
    let run = refreshRun.current;
    if (!run || run.audienceKey !== refreshKey) {
      run = { audienceKey: refreshKey, failures: 0, promise: null };
      refreshRun.current = run;
    }
    const promise =
      run.promise ??
      refreshDailyChallenge(() => currentAudience.current === refreshKey, authAudienceKey);
    run.promise = promise;
    void promise.then(
      (applied) => {
        if (refreshRun.current === run && run.promise === promise) run.promise = null;
        if (!live || currentAudience.current !== refreshKey) return;
        if (applied) {
          run.failures = 0;
          onConfirmed(authAudienceKey);
          return;
        }
        const delay = DAILY_REFRESH_RETRY_DELAYS_MS[run.failures];
        if (delay === undefined) return;
        run.failures += 1;
        retryTimer = setTimeout(start, delay);
      },
      () => {
        if (refreshRun.current === run && run.promise === promise) run.promise = null;
        if (!live || currentAudience.current !== refreshKey) return;
        const delay = DAILY_REFRESH_RETRY_DELAYS_MS[run.failures];
        if (delay === undefined) return;
        run.failures += 1;
        retryTimer = setTimeout(start, delay);
      },
    );
  };

  start();
  return () => {
    live = false;
    if (retryTimer !== undefined) clearTimeout(retryTimer);
  };
}

/**
 * Today's daily challenge, its streak and a short history.
 *
 * `fallbackItemId` is the existing per-device deterministic pick; it is used only
 * until (and unless) the server names one, so a signed-out or offline learner
 * still gets a stable challenge for the day.
 */
export function useDailyChallengeView(
  fallbackItemId?: string,
  isUsable?: (itemId: string) => boolean,
): DailyChallengeView {
  const runtime = useAppRuntime();
  const boundaryState = dailyBoundaryState(runtime);
  const daily = useDailyChallenge();
  const stats = useProgressStats();
  const date = useUtcDayKey();
  const { accountId, key: authAudienceKey, localFallbackAllowed } = useAccountAudience();
  const audienceKey = JSON.stringify([authAudienceKey, date]);
  const storeAudience = accountId;
  const progressAudienceKey = accountId ?? 'local';
  const currentAudience = useRef(audienceKey);
  currentAudience.current = audienceKey;
  const progressStats = useRef(stats);
  progressStats.current = stats;
  const [confirmedAccountAudience, setConfirmedAccountAudience] = useState<string | null>(null);
  const [, bumpBoundaryRevision] = useState(0);
  const refreshRun = useRef<{
    audienceKey: string;
    failures: number;
    promise: Promise<boolean> | null;
  } | null>(null);
  const resolvedAudience = accountId !== null || localFallbackAllowed;
  const crossedFromAnotherAccount =
    resolvedAudience &&
    boundaryState.lastAudience !== undefined &&
    boundaryState.lastAudience !== null &&
    boundaryState.lastAudience !== accountId;

  useEffect(() => {
    if (resolvedAudience) boundaryState.lastAudience = accountId;
    if (crossedFromAnotherAccount) bumpBoundaryRevision((revision) => revision + 1);
    if (!accountId) {
      refreshRun.current = null;
      setConfirmedAccountAudience(null);
      if (localFallbackAllowed) {
        if (crossedFromAnotherAccount || dailyChallengeAudienceWillDiscard(null)) {
          boundaryState.boundary = captureProgressEvidence('local', progressStats.current);
        }
        const transition = activateDailyChallengeAudience(null);
        if (!transition.discardedAccountData && boundaryState.boundary?.audienceKey !== 'local') {
          boundaryState.boundary = null;
        }
      }
      return;
    }
    if (crossedFromAnotherAccount || dailyChallengeAudienceWillDiscard(accountId)) {
      boundaryState.boundary = captureProgressEvidence(accountId, progressStats.current);
    }
    const transition = activateDailyChallengeAudience(accountId, authAudienceKey);
    if (transition.migratedLocalData && boundaryState.boundary?.audienceKey === 'local') {
      boundaryState.boundary = { ...boundaryState.boundary, audienceKey: accountId };
    }
    return startDailyChallengeRefreshLoop({
      accountId,
      authAudienceKey,
      refreshKey: audienceKey,
      currentAudience,
      refreshRun,
      onConfirmed: setConfirmedAccountAudience,
    });
  }, [
    accountId,
    audienceKey,
    authAudienceKey,
    boundaryState,
    crossedFromAnotherAccount,
    localFallbackAllowed,
    resolvedAudience,
  ]);

  const audienceSettled =
    !crossedFromAnotherAccount &&
    dailyChallengeAudienceIsCurrent(storeAudience) &&
    (localFallbackAllowed || (accountId !== null && confirmedAccountAudience === authAudienceKey));
  const recorded = audienceSettled ? daily.days[date]?.itemId : undefined;
  const itemId = recorded && (!isUsable || isUsable(recorded)) ? recorded : fallbackItemId;

  useEffect(() => {
    if (audienceSettled && itemId) {
      setDailyChallengePick(date, itemId, {
        accountAudience: storeAudience,
        requestAudience: accountId ? authAudienceKey : null,
        isCurrent: () =>
          currentAudience.current === audienceKey && dailyChallengeAudienceIsCurrent(storeAudience),
      });
    }
  }, [accountId, audienceKey, audienceSettled, authAudienceKey, date, itemId, storeAudience]);

  const stat = audienceSettled && itemId ? stats[itemId] : undefined;
  const boundary =
    boundaryState.boundary?.audienceKey === progressAudienceKey
      ? boundaryState.boundary
      : undefined;
  const solvedToday = Boolean(
    stat &&
    ((stat.runPassed === true &&
      (stat.runPassedAt ?? 0) > (boundary?.runPassedAt[itemId ?? ''] ?? 0) &&
      fellOn([stat.runPassedAt], date)) ||
      (stat.mastered &&
        (stat.lastAttemptAt ?? 0) > (boundary?.masteredAt[itemId ?? ''] ?? 0) &&
        fellOn([stat.lastAttemptAt], date))),
  );
  const today = audienceSettled ? daily.days[date] : undefined;
  const latched = today?.completed === true;

  useEffect(() => {
    if (audienceSettled && itemId && solvedToday && !latched) {
      markDailyChallengeComplete(date, itemId, {
        accountAudience: storeAudience,
        requestAudience: accountId ? authAudienceKey : null,
        isCurrent: () =>
          currentAudience.current === audienceKey && dailyChallengeAudienceIsCurrent(storeAudience),
      });
    }
  }, [
    accountId,
    audienceKey,
    audienceSettled,
    authAudienceKey,
    date,
    itemId,
    latched,
    solvedToday,
    storeAudience,
  ]);

  const displayDate = useMemo(() => new Date(`${date}T00:00:00.000Z`), [date]);

  return {
    itemId,
    date,
    streak: audienceSettled ? dailyChallengeStreak(daily, displayDate) : 0,
    completedToday: latched || solvedToday,
    declinedByServer: today?.declined === true,
    history: audienceSettled ? dailyChallengeHistory(daily, HISTORY_SPAN, displayDate) : [],
  };
}
