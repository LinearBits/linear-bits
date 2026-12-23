import { useEffect, useState } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { pullRecommendations } from '@/platform/api/learningApi';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  canSpeculateSignedInSession,
  SIGNED_IN_HINT_AUDIENCE,
  subscribeSignedInHintCleared,
} from '@/store/auth/signedInHint';
import type { LearningRecommendation } from '@linearbits/shared';

type ServerRecommendationStatus = 'loading' | 'ready' | 'unavailable' | 'guest';

export interface ServerRecommendationsResult {
  /** `undefined` while the first signed-in fetch is in flight. */
  recommendations: LearningRecommendation[] | undefined;
  /**
   * `unavailable` means the account endpoint failed (Pad ML / API soft-fail).
   * Callers should keep local deterministic next-up and surface that
   * personalization is offline — never block the dashboard.
   */
  status: ServerRecommendationStatus;
}

/** Same floor as entitlements focus revalidate — tab flips must not hammer Pad ML. */
const RECOMMENDATIONS_FOCUS_MIN_INTERVAL_MS = 60_000;

type CachedRecommendations = {
  userId: string;
  recommendations: LearningRecommendation[];
  status: Extract<ServerRecommendationStatus, 'ready' | 'unavailable'>;
  fetchedAt: number;
};

/**
 * The one GET in flight, owned by the audience it was sent for. It outlives the
 * effect that started it: when `/api/auth/me` settles mid-request the effect
 * re-runs, and a result that only reached the cancelled effect never landed in
 * `cached`, so the re-run asked Pad ML a second time.
 */
type Flight = { userId: string; promise: Promise<void>; discarded?: boolean };

interface ServerRecommendationsState {
  cached: CachedRecommendations | null;
  flight: Flight | null;
}

const SERVER_RECOMMENDATIONS_TOKEN = createRuntimeToken<ServerRecommendationsState>(
  'hooks/serverRecommendations',
);

function discardHintAudience(state: ServerRecommendationsState): void {
  if (state.cached?.userId === SIGNED_IN_HINT_AUDIENCE) state.cached = null;
  if (state.flight?.userId === SIGNED_IN_HINT_AUDIENCE) {
    state.flight.discarded = true;
    state.flight = null;
  }
}

function recommendationsState(runtime: AppRuntime): ServerRecommendationsState {
  return runtime.get(SERVER_RECOMMENDATIONS_TOKEN, (rt) => {
    const state: ServerRecommendationsState = { cached: null, flight: null };
    subscribeSignedInHintCleared(() => discardHintAudience(state));
    rt.onAccountReset(() => {
      state.cached = null;
      if (state.flight) state.flight.discarded = true;
      state.flight = null;
    });
    return state;
  });
}

function adoptHintCache(state: ServerRecommendationsState, userId: string): void {
  if (state.cached?.userId === SIGNED_IN_HINT_AUDIENCE) {
    state.cached = { ...state.cached, userId };
  }
  // The speculative GET carried this account's cookie; its answer is theirs.
  if (state.flight?.userId === SIGNED_IN_HINT_AUDIENCE) state.flight.userId = userId;
}

function fetchRecommendations(
  state: ServerRecommendationsState,
  userId: string,
  retried = false,
): Promise<void> {
  if (state.flight?.userId === userId) return state.flight.promise;
  const fetchedAt = Date.now();
  const mine: Flight = { userId, promise: Promise.resolve() };
  const settle = (recommendations: LearningRecommendation[], ok: boolean) => {
    if (mine.discarded) return;
    if (state.flight === mine) state.flight = null;
    // A newer answer for a different account (a switch mid-request) stays put.
    if (state.cached && state.cached.userId !== mine.userId && state.cached.fetchedAt >= fetchedAt)
      return;
    // Keyed by the flight's audience at settle time, so a hint answer adopted
    // mid-request lands under the resolved account, never another one.
    state.cached = {
      userId: mine.userId,
      recommendations,
      status: ok ? 'ready' : 'unavailable',
      fetchedAt,
    };
  };
  mine.promise = pullRecommendations().then(
    (result) => {
      if (mine.discarded) return undefined;
      // Aborted by the audience flip that follows `/api/auth/me`, not answered.
      // Caching it as "unavailable" kept recommendations off for a minute.
      if (!result.ok && result.reason === 'audience-changed') {
        if (state.flight === mine) state.flight = null;
        // The flip aborts every GET even when the account is unchanged, and
        // then nothing re-runs the hook. Ask once more under the new audience.
        if (!retried && state.flight === null)
          return fetchRecommendations(state, mine.userId, true);
        return undefined;
      }
      settle(result.ok ? (result.data ?? []) : [], result.ok);
      return undefined;
    },
    () => settle([], false),
  );
  state.flight = mine;
  return mine.promise;
}

function startRecommendationsSync({
  state,
  cacheUserId,
  speculate,
  onUpdate,
}: {
  state: ServerRecommendationsState;
  cacheUserId: string;
  speculate: boolean;
  onUpdate: (
    recommendations: LearningRecommendation[],
    status: Extract<ServerRecommendationStatus, 'ready' | 'unavailable'>,
  ) => void;
}): () => void {
  let cancelled = false;
  let generation = 0;
  const showCached = (): boolean => {
    if (state.cached?.userId !== cacheUserId) return false;
    if (!cancelled) onUpdate(state.cached.recommendations, state.cached.status);
    return true;
  };
  const load = (opts?: { force?: boolean }) => {
    if (
      !opts?.force &&
      state.cached?.userId === cacheUserId &&
      Date.now() - state.cached.fetchedAt < RECOMMENDATIONS_FOCUS_MIN_INTERVAL_MS
    ) {
      showCached();
      return;
    }
    const mine = ++generation;
    void fetchRecommendations(state, cacheUserId).then(() => {
      if (cancelled || mine !== generation) return;
      showCached();
    });
  };
  let idleHandle = 0;
  // Speculative cold-open reads overlap `/api/auth/me`. Remounts of a
  // settled session still reuse the runtime cache on idle so tab flips
  // do not hammer Pad ML.
  // Joining a GET already in flight for this audience costs nothing.
  if (speculate || state.flight?.userId === cacheUserId) {
    load();
  } else if (typeof window.requestIdleCallback === 'function') {
    idleHandle = window.requestIdleCallback(() => load(), { timeout: 2500 });
  } else {
    idleHandle = window.setTimeout(() => load(), 500) as unknown as number;
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') load();
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    cancelled = true;
    document.removeEventListener('visibilitychange', onVisible);
    if (typeof window.cancelIdleCallback === 'function') {
      window.cancelIdleCallback(idleHandle);
    } else {
      window.clearTimeout(idleHandle);
    }
  };
}

/**
 * Soft-fail personalization: fetch Pad ML / server recommendations when the
 * account endpoint is up. Guests skip; failures mark `unavailable` with an
 * empty list so dashboards fall back to local ranking without pretending the
 * server answered.
 *
 * A returning account (signed-in hint) starts the GET while `/api/auth/me` is
 * still in flight so the dashboard does not wait a full RTT to arm Pad ML.
 */
export function useServerRecommendations(): ServerRecommendationsResult {
  const runtime = useAppRuntime();
  const state = recommendationsState(runtime);
  const auth = useAuthOptional();
  const userId = auth?.userId ?? null;
  const isAnonymous = auth?.isAnonymous ?? true;
  const loading = auth?.loading === true;
  const speculate = canSpeculateSignedInSession({
    loading,
    authUnavailable: auth?.authUnavailable === true,
  });
  const signedIn = Boolean(userId && !isAnonymous);
  if (signedIn && userId) adoptHintCache(state, userId);
  const cacheUserId = signedIn && userId ? userId : speculate ? SIGNED_IN_HINT_AUDIENCE : null;
  const warm = cacheUserId && state.cached?.userId === cacheUserId ? state.cached : null;
  const [stateAudience, setStateAudience] = useState(cacheUserId);
  const [recommendations, setRecommendations] = useState<LearningRecommendation[] | undefined>(
    warm ? warm.recommendations : undefined,
  );
  const [status, setStatus] = useState<ServerRecommendationStatus>(() => {
    if (!cacheUserId) return loading ? 'loading' : 'guest';
    return warm ? warm.status : 'loading';
  });

  useEffect(() => {
    setStateAudience(cacheUserId);
    if (!cacheUserId) {
      if (!loading) discardHintAudience(state);
      setRecommendations(loading ? undefined : []);
      setStatus(loading ? 'loading' : 'guest');
      return;
    }
    if (signedIn && userId) adoptHintCache(state, userId);
    if (!(state.cached?.userId === cacheUserId)) {
      setRecommendations(undefined);
      setStatus('loading');
    }
    return startRecommendationsSync({
      state,
      cacheUserId,
      speculate,
      onUpdate: (nextRecommendations, nextStatus) => {
        setRecommendations(nextRecommendations);
        setStatus(nextStatus);
      },
    });
  }, [cacheUserId, loading, signedIn, speculate, state, userId]);

  if (stateAudience !== cacheUserId) {
    return {
      recommendations: undefined,
      status: cacheUserId || loading ? 'loading' : 'guest',
    };
  }
  return { recommendations, status };
}

/** @internal test-only */
export function resetServerRecommendationsCacheForTests(
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = recommendationsState(runtime);
  state.cached = null;
  state.flight = null;
}
