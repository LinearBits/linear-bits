import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BACKGROUND_HYDRATE_MAX_ATTEMPTS,
  BACKGROUND_HYDRATE_RETRY_BASE_MS,
  BACKGROUND_HYDRATE_RETRY_MAX_MS,
} from './learningSyncHydrator';

interface RetryNotice {
  notify: () => void;
  immediate?: boolean;
}

export interface HydrateRetryHandle {
  hydrateRetryTick: number;
  hydrateRetryAttempt: number;
  hydrateRetryAttemptRef: React.MutableRefObject<number>;
  scheduleHydrateRetry: (notice?: RetryNotice) => void;
  clearHydrateRetry: () => void;
  resetHydrateRetryAttempts: () => void;
}

/**
 * Manages exponential backoff retries for sync hydration failures,
 * capping attempts at BACKGROUND_HYDRATE_MAX_ATTEMPTS and re-arming
 * on tab visibility or network reconnect.
 */
export function useHydrateRetry(): HydrateRetryHandle {
  const [hydrateRetryTick, setHydrateRetryTick] = useState(0);
  const hydrateRetryAttemptRef = useRef(0);
  const noticeState = useRef<'initial' | 'failed' | 'notified'>('initial');
  const hydrateRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydrateRearmRef = useRef<(() => void) | null>(null);

  const clearHydrateRetry = useCallback((): void => {
    if (hydrateRetryTimerRef.current !== null) clearTimeout(hydrateRetryTimerRef.current);
    hydrateRetryTimerRef.current = null;
    hydrateRearmRef.current?.();
    hydrateRearmRef.current = null;
  }, []);

  const armHydrateRearm = useCallback((): void => {
    if (hydrateRearmRef.current) return;
    const rearm = (): void => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      hydrateRearmRef.current?.();
      hydrateRearmRef.current = null;
      hydrateRetryAttemptRef.current = 0;
      setHydrateRetryTick((tick) => tick + 1);
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', rearm);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', rearm);
    }
    hydrateRearmRef.current = () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', rearm);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', rearm);
      }
    };
  }, []);

  const scheduleHydrateRetry = useCallback(
    (notice?: RetryNotice): void => {
      if (hydrateRetryTimerRef.current !== null || hydrateRearmRef.current) return;
      if (notice && noticeState.current !== 'notified') {
        if (notice.immediate || noticeState.current === 'failed') {
          noticeState.current = 'notified';
          notice.notify();
        } else {
          noticeState.current = 'failed';
        }
      }
      const attempt = hydrateRetryAttemptRef.current;
      if (attempt >= BACKGROUND_HYDRATE_MAX_ATTEMPTS) {
        armHydrateRearm();
        return;
      }
      hydrateRetryAttemptRef.current = attempt + 1;
      hydrateRetryTimerRef.current = setTimeout(
        () => {
          hydrateRetryTimerRef.current = null;
          setHydrateRetryTick((tick) => tick + 1);
        },
        Math.min(BACKGROUND_HYDRATE_RETRY_BASE_MS * 2 ** attempt, BACKGROUND_HYDRATE_RETRY_MAX_MS),
      );
    },
    [armHydrateRearm],
  );

  const resetHydrateRetryAttempts = useCallback((): void => {
    clearHydrateRetry();
    hydrateRetryAttemptRef.current = 0;
    noticeState.current = 'initial';
  }, [clearHydrateRetry]);

  useEffect(() => {
    return () => {
      clearHydrateRetry();
    };
  }, [clearHydrateRetry]);

  return {
    hydrateRetryTick,
    get hydrateRetryAttempt() {
      return hydrateRetryAttemptRef.current;
    },
    hydrateRetryAttemptRef,
    scheduleHydrateRetry,
    clearHydrateRetry,
    resetHydrateRetryAttempts,
  };
}
