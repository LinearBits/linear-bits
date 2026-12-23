import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { platformFetchResult } from '@/platform';
import {
  setProblemVerifications,
  type ProblemVerificationMark,
} from '@/lib/problem/problemVerificationStore';

type VerificationsResponse = { verifications: ProblemVerificationMark[] };

type LoadState = 'idle' | 'loading' | 'loaded';

interface ProblemVerificationsLoaderState {
  state: LoadState;
  retryAt: number;
}

const PROBLEM_VERIFICATIONS_TOKEN = createRuntimeToken<ProblemVerificationsLoaderState>(
  'shell/problemVerificationsLoader',
);

const RETRY_AFTER_MS = 30_000;

function loaderState(runtime: AppRuntime): ProblemVerificationsLoaderState {
  return runtime.get(PROBLEM_VERIFICATIONS_TOKEN, () => ({ state: 'idle', retryAt: 0 }));
}

/**
 * Fetch the public verification mirror the first time a badge mounts. Every
 * failure leaves the map as it was: a missing badge is the safe default, and a
 * backend that predates the endpoint must never break a problem page. A failed
 * fetch is tried again by a later mount, at most every 30 seconds.
 */
export function ensureProblemVerificationsLoaded(runtime: AppRuntime = currentAppRuntime()): void {
  const tracker: ProblemVerificationsLoaderState = loaderState(runtime);
  if (tracker.state !== 'idle' || Date.now() < tracker.retryAt) return;
  tracker.state = 'loading';
  const failed = () => {
    tracker.state = 'idle';
    tracker.retryAt = Date.now() + RETRY_AFTER_MS;
  };
  void platformFetchResult<VerificationsResponse>('/api/problem-verifications').then((res) => {
    if (!res.ok || !res.data) {
      failed();
      return;
    }
    tracker.state = 'loaded';
    setProblemVerifications(
      Array.isArray(res.data.verifications) ? res.data.verifications : [],
      runtime,
    );
  }, failed);
}

/** Allow the next mount to fetch again. Test utility. */
export function resetProblemVerificationsLoaderForTests(
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const tracker = loaderState(runtime);
  tracker.state = 'idle';
  tracker.retryAt = 0;
}
