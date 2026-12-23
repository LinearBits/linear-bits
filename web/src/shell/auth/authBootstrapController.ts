import type { MutableRefObject } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { AuthProviderCapabilities } from '@/platform/session/authContext';
import { BOOTSTRAP_RETRY_DELAYS_MS, runAuthBootstrapAttempt, type Me } from './authSessionHelpers';

export interface AuthBootstrapControllerOptions {
  runtime?: AppRuntime;
  backendHealth: string;
  configuredRef: MutableRefObject<boolean>;
  authCallbackRef: MutableRefObject<{
    success: boolean;
    created: boolean;
    error: string | null;
  } | null>;
  initialMeBootRef: MutableRefObject<Promise<void> | null>;
  identityVersionRef: MutableRefObject<number>;
  identityRef: MutableRefObject<{
    id: string | null;
    anonymous: boolean;
    standing: string | null;
  }>;
  entryReportedRef: MutableRefObject<boolean>;
  definitiveLossRef: MutableRefObject<(suspended: boolean) => void>;
  applyMe: (me: Me, opts?: { sessionReplaced?: boolean }) => void;
  markSessionUnverified: () => void;
  setConfigured: (configured: boolean) => void;
  setAuthUnavailable: (unavailable: boolean) => void;
  setAuthCallbackError: (error: string | null) => void;
  setLoading: (loading: boolean) => void;
  setProviders: (providers: AuthProviderCapabilities) => void;
  setProvidersError: (error: boolean) => void;
  setProvidersLoading: (loading: boolean) => void;
}

/**
 * Coordinates auth bootstrap retries across backend health, online events, and
 * tab visibility without pulling TanStack Query onto the boot path.
 */
export function startAuthBootstrapController(opts: AuthBootstrapControllerOptions): () => void {
  let alive = true;
  let running = false;
  let needsRetry = false;
  let retryStep = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const clearRetryTimer = (): void => {
    if (retryTimer !== null) clearTimeout(retryTimer);
    retryTimer = null;
  };

  const bootstrap = async (): Promise<void> => {
    if (!alive || running) return;
    running = true;
    clearRetryTimer();
    try {
      needsRetry = await runAuthBootstrapAttempt({
        ...(opts.runtime ? { runtime: opts.runtime } : {}),
        isAlive: () => alive,
        authCallbackRef: opts.authCallbackRef,
        initialMeBootRef: opts.initialMeBootRef,
        identityVersionRef: opts.identityVersionRef,
        identityRef: opts.identityRef,
        entryReportedRef: opts.entryReportedRef,
        definitiveLossRef: opts.definitiveLossRef,
        applyMe: opts.applyMe,
        markSessionUnverified: opts.markSessionUnverified,
        setConfigured: opts.setConfigured,
        setAuthUnavailable: opts.setAuthUnavailable,
        setAuthCallbackError: opts.setAuthCallbackError,
        setLoading: opts.setLoading,
        setProviders: opts.setProviders,
        setProvidersError: opts.setProvidersError,
        setProvidersLoading: opts.setProvidersLoading,
      });
    } finally {
      running = false;
      scheduleRetry();
    }
  };

  const scheduleRetry = (): void => {
    clearRetryTimer();
    if (!alive || !needsRetry) {
      retryStep = 0;
      return;
    }
    const delay = BOOTSTRAP_RETRY_DELAYS_MS[retryStep];
    if (delay === undefined || document.visibilityState !== 'visible') return;
    retryStep += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      retryNow();
    }, delay);
  };

  const retryNow = (): void => {
    if (alive && needsRetry) void bootstrap();
  };
  const onVisible = (): void => {
    if (document.visibilityState === 'visible') retryNow();
  };

  if (opts.backendHealth === 'ok') void bootstrap();
  else {
    needsRetry = true;
    if (opts.configuredRef.current) opts.markSessionUnverified();
    else {
      opts.setConfigured(false);
      opts.setProvidersError(true);
    }
    opts.setProvidersLoading(false);
    opts.setLoading(false);
  }
  window.addEventListener('online', retryNow);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    alive = false;
    clearRetryTimer();
    window.removeEventListener('online', retryNow);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
