import { skipToken, useQuery } from '@tanstack/react-query';
import { queryClient } from '@/platform/api/query/queryClient';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import {
  getProblemSourceAvailability,
  resolveProblemSourceAvailability,
  type ProblemSourceAvailability,
} from '@/lib/run/problemSourceAvailability';

const INITIAL_RETRY_DELAY_MS = 1_000;
const MAX_RETRY_DELAY_MS = 30_000;
/** Probes (about 15s of backoff) before an unconfirmed source stops reading as loading. */
const MAX_PROBE_ATTEMPTS = 5;

/**
 * `failed`: the probe never confirmed either way — a stale chunk after a deploy,
 * or offline — so the studio shows its retry card instead of loading forever.
 */
export type ProblemSourceStatus = ProblemSourceAvailability | 'failed';

/** Bump `retryKey` to probe again after `failed`. */
export function useProblemSourceStatus(itemId: string, retryKey = 0): ProblemSourceStatus {
  const runtime = useAppRuntime();
  const identity = useAccountIdentity();
  const cached = getProblemSourceAvailability(itemId, runtime);
  const shouldProbe = cached === 'unknown' && Boolean(itemId.trim());

  const query = useQuery<ProblemSourceStatus>(
    {
      queryKey: [identity, 'learning', 'problem-source-status', itemId, retryKey],
      queryFn: shouldProbe
        ? async () => {
            await resolveProblemSourceAvailability(itemId, runtime);
            const confirmed = getProblemSourceAvailability(itemId, runtime);
            if (confirmed === 'unknown') {
              throw new Error('problem-source-unknown');
            }
            return confirmed;
          }
        : skipToken,
      retry: MAX_PROBE_ATTEMPTS - 1,
      retryDelay: (attemptIndex) =>
        Math.min(INITIAL_RETRY_DELAY_MS * 2 ** attemptIndex, MAX_RETRY_DELAY_MS),
      staleTime: Infinity,
      gcTime: 0,
    },
    queryClient,
  );

  if (!shouldProbe) return cached;
  if (query.data) return query.data;
  if (query.isError) return 'failed';
  return cached;
}
