import { useEffect, useState } from 'react';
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

let cached: CachedRecommendations | null = null;

/**
 * The one GET in flight, owned by the audience it was sent for. It outlives the
 * effect that started it: when `/api/auth/me` settles mid-request the effect
 * re-runs, and a result that only reached the cancelled effect never landed in
 * `cached`, so the re-run asked Pad ML a second time.
 */
type Flight = { userId: string; promise: Promise<void>; discarded?: boolean };
let flight: Flight | null = null;

function discardHintAudience(): void {
  if (cached?.userId === SIGNED_IN_HINT_AUDIENCE) cached = null;
  if (flight?.userId === SIGNED_IN_HINT_AUDIENCE) {
    flight.discarded = true;
    flight = null;
  }
}

subscribeSignedInHintCleared(discardHintAudience);

function adoptHintCache(userId: string): void {
  if (cached?.userId === SIGNED_IN_HINT_AUDIENCE) {
    cached = { ...cached, userId };
  }
  // The speculative GET carried this account's cookie; its answer is theirs.
  if (flight?.userId === SIGNED_IN_HINT_AUDIENCE) flight.userId = userId;
}

function fetchRecommendations(userId: string, retried = false): Promise<void> {
  if (flight?.userId === userId) return flight.promise;
  const fetchedAt = Date.now();
  const mine: Flight = { userId, promise: Promise.resolve() };
  const settle = (recommendations: LearningRecommendation[], ok: boolean) => {
    if (mine.discarded) return;
    if (flight === mine) flight = null;
    // A newer answer for a different account (a switch mid-request) stays put.
    if (cached && cached.userId !== mine.userId && cached.fetchedAt >= fetchedAt) return;
    // Keyed by the flight's audience at settle time, so a hint answer adopted
    // mid-request lands under the resolved account, never another one.
    cached = {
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
        if (flight === mine) flight = null;
        // The flip aborts every GET even when the account is unchanged, and
        // then nothing re-runs the hook. Ask once more under the new audience.
        if (!retried && flight === null) return fetchRecommendations(mine.userId, true);
        return undefined;
      }
      settle(result.ok ? (result.data ?? []) : [], result.ok);
      return undefined;
    },
    () => settle([], false),
  );
  flight = mine;
  return mine.promise;
}

function startRecommendationsSync({
  cacheUserId,
  speculate,
  onUpdate,
}: {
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
    if (cached?.userId !== cacheUserId) return false;
    if (!cancelled) onUpdate(cached.recommendations, cached.status);
    return true;
  };
  const load = (opts?: { force?: boolean }) => {
    if (
      !opts?.force &&
      cached?.userId === cacheUserId &&
      Date.now() - cached.fetchedAt < RECOMMENDATIONS_FOCUS_MIN_INTERVAL_MS
    ) {
      showCached();
      return;
    }
    const mine = ++generation;
    void fetchRecommendations(cacheUserId).then(() => {
      if (cancelled || mine !== generation) return;
      showCached();
    });
  };
  let idleHandle = 0;
  // Speculative cold-open reads overlap `/api/auth/me`. Remounts of a
  // settled session still reuse the module cache on idle so tab flips
  // do not hammer Pad ML.
  // Joining a GET already in flight for this audience costs nothing.
  if (speculate || flight?.userId === cacheUserId) {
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
  const auth = useAuthOptional();
  const userId = auth?.userId ?? null;
  const isAnonymous = auth?.isAnonymous ?? true;
  const loading = auth?.loading === true;
  const speculate = canSpeculateSignedInSession({
    loading,
    authUnavailable: auth?.authUnavailable === true,
  });
  const signedIn = Boolean(userId && !isAnonymous);
  if (signedIn && userId) adoptHintCache(userId);
  const cacheUserId = signedIn && userId ? userId : speculate ? SIGNED_IN_HINT_AUDIENCE : null;
  const warm = cacheUserId && cached?.userId === cacheUserId ? cached : null;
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
      if (!loading) discardHintAudience();
      setRecommendations(loading ? undefined : []);
      setStatus(loading ? 'loading' : 'guest');
      return;
    }
    if (signedIn && userId) adoptHintCache(userId);
    if (!(cached?.userId === cacheUserId)) {
      setRecommendations(undefined);
      setStatus('loading');
    }
    return startRecommendationsSync({
      cacheUserId,
      speculate,
      onUpdate: (nextRecommendations, nextStatus) => {
        setRecommendations(nextRecommendations);
        setStatus(nextStatus);
      },
    });
  }, [cacheUserId, loading, signedIn, speculate, userId]);

  if (stateAudience !== cacheUserId) {
    return {
      recommendations: undefined,
      status: cacheUserId || loading ? 'loading' : 'guest',
    };
  }
  return { recommendations, status };
}

/** @internal test-only */
export function resetServerRecommendationsCacheForTests(): void {
  cached = null;
  flight = null;
}
