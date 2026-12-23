import { useCallback, useEffect, useRef, useState } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { fetchRewards, recomputeRewards, type RewardsRemote } from '@/platform/api/progression';
import { useAuth } from '@/platform/session/authContext';
import { useEntitlements } from './useEntitlements';

const REWARD_READ_RETRY_DELAYS_MS = [500, 2_000, 6_000] as const;

interface RewardRequestRun {
  token: number;
  accountId: string;
  identityEpoch: number;
  latestEvidenceKey: string;
  completedEvidenceKey: string | null;
  /** Consecutive failed reads while no standing has ever been confirmed. */
  readFailures: number;
  standing: boolean;
  pending: RewardRequestPending | null;
}

type RewardRequestKind = 'read' | 'write';

interface SharedRewardRequest {
  settled: boolean;
  result: RewardsRemote | null;
  waiters: Set<() => void>;
}

interface RewardRequestPending {
  evidenceKey: string;
  entry: SharedRewardRequest;
  owner: boolean;
}

interface ConfirmedRewards {
  runToken: number;
  accountId: string;
  value: RewardsRemote;
}

export interface ServerRewardsView {
  rewards: RewardsRemote | null;
  localFallbackAllowed: boolean;
}

const ACTIVE_REWARD_REQUESTS_TOKEN = createRuntimeToken<Map<string, SharedRewardRequest>>(
  'hooks/serverRewards/activeRequests',
);

function activeRewardRequestsOf(runtime: AppRuntime): Map<string, SharedRewardRequest> {
  return runtime.get(ACTIVE_REWARD_REQUESTS_TOKEN, (rt) => {
    const map = new Map<string, SharedRewardRequest>();
    rt.onAccountReset(() => {
      map.clear();
    });
    return map;
  });
}

const UNSET_REWARD_AUDIENCE = Symbol('unset-reward-audience');

interface RewardAudience {
  accountId: string | null;
  identityEpoch: number;
}

/**
 * The one process-wide request gate. Hooks may overlap during a real route
 * remount, but a fresh read must wait for an older write so it cannot observe the
 * pre-write standing and then discard the old session's authoritative result.
 * A waiter never consumes somebody else's result: that flight may predate a
 * logout/cookie replacement. Settlement only wakes React; the current committed
 * account effect decides whether its own request is still needed.
 */
function acquireRewardRequest(
  runtime: AppRuntime,
  accountId: string,
  identityEpoch: number,
  kind: RewardRequestKind,
  wake: () => void,
): RewardRequestPending {
  const activeRewardRequests = activeRewardRequestsOf(runtime);
  const audienceKey = JSON.stringify([accountId, identityEpoch]);
  const active = activeRewardRequests.get(audienceKey);
  if (active) {
    active.waiters.add(wake);
    return { evidenceKey: '', entry: active, owner: false };
  }

  const entry: SharedRewardRequest = {
    settled: false,
    result: null,
    waiters: new Set([wake]),
  };
  activeRewardRequests.set(audienceKey, entry);

  let request: Promise<RewardsRemote | null>;
  try {
    request = kind === 'write' ? recomputeRewards(runtime) : fetchRewards(runtime);
  } catch {
    request = Promise.resolve(null);
  }
  void request
    .then(
      (next) => {
        entry.result = next;
      },
      () => {
        entry.result = null;
      },
    )
    .then(() => {
      entry.settled = true;
      if (activeRewardRequests.get(audienceKey) === entry) {
        activeRewardRequests.delete(audienceKey);
      }
      const waiters = [...entry.waiters];
      entry.waiters.clear();
      for (const notify of waiters) notify();
    });

  return { evidenceKey: '', entry, owner: true };
}

function detachRewardRun(run: RewardRequestRun | null, wake: () => void): void {
  run?.pending?.entry.waiters.delete(wake);
}

/**
 * The server's standing for this learner, or `null` while there is none — signed
 * out, offline, or a backend without the learning rewards routes. Never an error
 * state: a null answer leaves the caller on its local estimate.
 *
 * The first look is a plain read. Only once the learner's own evidence has moved
 * during the session is a recompute worth it — that is a write, and the server
 * grants nothing a read could not already see.
 *
 * A recompute is also reserved for an account the server has actually answered
 * for. Signed-out and offline learners still move their local counters constantly
 * (hydration alone moves them once), and escalating that to a POST only bought a
 * 401 per move; a plain read is the right retry when there is no standing yet,
 * and it costs nothing if the learner has since signed in.
 */
export function useServerRewards(evidenceKey: string): ServerRewardsView {
  const runtime = useAppRuntime();
  const [confirmed, setConfirmed] = useState<ConfirmedRewards | null>(null);
  const [revision, setRevision] = useState(0);
  const { userId, isAnonymous, loading, identityEpoch } = useAuth();
  // Same audience as useAccountAudience: rewards are a Pro route, so a Free
  // account reads local XP. Without this gate it fetched, got 403, never
  // gained standing, and the dashboard pinned it at Level 1 · 0 XP.
  const canSave = useEntitlements().can('personalization');
  const accountId = !loading && userId && !isAnonymous && canSave ? userId : null;
  const mounted = useRef(true);
  const committedAudience = useRef<RewardAudience | typeof UNSET_REWARD_AUDIENCE>(
    UNSET_REWARD_AUDIENCE,
  );
  const nextRunToken = useRef(0);
  const runRef = useRef<RewardRequestRun | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const wake = useCallback(() => {
    if (mounted.current) setRevision((current) => current + 1);
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (retryTimerRef.current != null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      detachRewardRun(runRef.current, wake);
    };
  }, [wake]);

  useEffect(() => {
    // Account id plus the provider's session epoch define the auth audience.
    // Crossing through any other audience (including signed-out `null`)
    // invalidates the run, so returning to the same id reads the new cookie.
    const previousAudience = committedAudience.current;
    if (
      previousAudience === UNSET_REWARD_AUDIENCE ||
      previousAudience.accountId !== accountId ||
      previousAudience.identityEpoch !== identityEpoch
    ) {
      if (retryTimerRef.current != null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      detachRewardRun(runRef.current, wake);
      runRef.current = null;
      committedAudience.current = { accountId, identityEpoch };
      setConfirmed(null);
    }
    if (!accountId) return;

    let run = runRef.current;
    if (!run) {
      run = {
        token: ++nextRunToken.current,
        accountId,
        identityEpoch,
        latestEvidenceKey: evidenceKey,
        completedEvidenceKey: null,
        readFailures: 0,
        standing: false,
        pending: null,
      };
      runRef.current = run;
    } else {
      run.latestEvidenceKey = evidenceKey;
    }

    const pending = run.pending;
    if (pending) {
      if (!pending.entry.settled) {
        pending.entry.waiters.add(wake);
        return;
      }
      pending.entry.waiters.delete(wake);
      run.pending = null;
      if (pending.owner) {
        // Keep the last confirmed standing rather than blanking it: a dropped
        // connection is not evidence that the learner's XP went away.
        if (pending.entry.result) {
          run.completedEvidenceKey = pending.evidenceKey;
          run.standing = true;
          run.readFailures = 0;
          setConfirmed({ runToken: run.token, accountId, value: pending.entry.result });
        } else if (!run.standing && run.readFailures < REWARD_READ_RETRY_DELAYS_MS.length) {
          // No standing yet and the first read failed: without a retry one 5xx
          // left the dashboard on "Level 1 · 0 XP" for the rest of the visit.
          const delay = REWARD_READ_RETRY_DELAYS_MS[run.readFailures] ?? 0;
          run.readFailures += 1;
          if (retryTimerRef.current != null) window.clearTimeout(retryTimerRef.current);
          retryTimerRef.current = window.setTimeout(() => {
            retryTimerRef.current = null;
            wake();
          }, delay);
          return;
        } else {
          run.completedEvidenceKey = pending.evidenceKey;
        }
      }
    }

    if (run.latestEvidenceKey === run.completedEvidenceKey) return;
    const requestedEvidenceKey = run.latestEvidenceKey;
    const request = acquireRewardRequest(
      runtime,
      accountId,
      identityEpoch,
      run.standing ? 'write' : 'read',
      wake,
    );
    request.evidenceKey = requestedEvidenceKey;
    run.pending = request;
  }, [accountId, evidenceKey, revision, identityEpoch, wake, runtime]);

  // Never expose a result from an old account, cookie audience, or discarded run.
  const run = runRef.current;
  const rewards =
    accountId &&
    run?.accountId === accountId &&
    run.identityEpoch === identityEpoch &&
    confirmed?.accountId === accountId &&
    confirmed.runToken === run.token
      ? confirmed.value
      : null;
  return {
    rewards,
    localFallbackAllowed:
      (!loading && (isAnonymous || !userId || !canSave)) ||
      Boolean(
        accountId &&
        run?.accountId === accountId &&
        run.identityEpoch === identityEpoch &&
        run.standing,
      ),
  };
}
