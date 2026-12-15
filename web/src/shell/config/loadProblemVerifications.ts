import { platformFetchResult } from '@/platform';
import {
  setProblemVerifications,
  type ProblemVerificationMark,
} from '@/lib/problem/problemVerificationStore';

type VerificationsResponse = { verifications: ProblemVerificationMark[] };

type LoadState = 'idle' | 'loading' | 'loaded';

const RETRY_AFTER_MS = 30_000;
let state: LoadState = 'idle';
let retryAt = 0;

/**
 * Fetch the public verification mirror the first time a badge mounts. Every
 * failure leaves the map as it was: a missing badge is the safe default, and a
 * backend that predates the endpoint must never break a problem page. A failed
 * fetch is tried again by a later mount, at most every 30 seconds.
 */
export function ensureProblemVerificationsLoaded(): void {
  if (state !== 'idle' || Date.now() < retryAt) return;
  state = 'loading';
  const failed = () => {
    state = 'idle';
    retryAt = Date.now() + RETRY_AFTER_MS;
  };
  void platformFetchResult<VerificationsResponse>('/api/problem-verifications').then((res) => {
    if (!res.ok || !res.data) {
      failed();
      return;
    }
    state = 'loaded';
    setProblemVerifications(Array.isArray(res.data.verifications) ? res.data.verifications : []);
  }, failed);
}

/** Allow the next mount to fetch again. Test utility. */
export function resetProblemVerificationsLoaderForTests(): void {
  state = 'idle';
  retryAt = 0;
}
