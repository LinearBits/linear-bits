import { useEffect, useState } from 'react';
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
  const [resolved, setResolved] = useState<{ itemId: string; status: ProblemSourceStatus }>(() => ({
    itemId,
    status: getProblemSourceAvailability(itemId),
  }));
  const status =
    resolved.itemId === itemId ? resolved.status : getProblemSourceAvailability(itemId);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelay = INITIAL_RETRY_DELAY_MS;
    let attempts = 0;
    const cached = getProblemSourceAvailability(itemId);
    setResolved((current) =>
      current.itemId === itemId && current.status === cached ? current : { itemId, status: cached },
    );
    if (cached !== 'unknown' || !itemId.trim()) return;

    const resolve = async () => {
      attempts += 1;
      await resolveProblemSourceAvailability(itemId);
      if (cancelled) return;

      const confirmed = getProblemSourceAvailability(itemId);
      const next: ProblemSourceStatus =
        confirmed === 'unknown' && attempts >= MAX_PROBE_ATTEMPTS ? 'failed' : confirmed;
      setResolved((current) =>
        current.itemId === itemId && current.status === next ? current : { itemId, status: next },
      );
      if (next !== 'unknown') return;

      retryTimer = setTimeout(() => {
        retryTimer = null;
        retryDelay = Math.min(retryDelay * 2, MAX_RETRY_DELAY_MS);
        void resolve();
      }, retryDelay);
    };

    void resolve();
    return () => {
      cancelled = true;
      if (retryTimer !== null) clearTimeout(retryTimer);
    };
  }, [itemId, retryKey]);

  return status;
}
