import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { setCatalogFreeSet } from '@/content/catalogLock';
import { DEFAULT_SITE_CONFIG, mergeSiteConfig } from '@/lib/siteConfig';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { platformFetchResult } from '@/platform/api/platformClient';
import { SiteConfigContext } from '@/platform/config/siteConfigContext';
import { publishFlagMirrors } from './flagMirrors';
import { useBackendStatus } from '@/lib/network/useBackendStatus';

/**
 * Mirror config into the module stores read outside React. The navigation
 * layer resolves lock verdicts outside React and reads the catalog free set
 * from there, so this keeps the two paths from disagreeing about whether a
 * problem is open.
 */
function publishConfigMirrors(
  config: SiteConfig,
  configTrusted: boolean,
  runtime: AppRuntime,
): void {
  setCatalogFreeSet(
    {
      enabled: Boolean(config.freeAccess?.enabled),
      itemIds: config.freeAccess?.itemIds ?? [],
      guestTasteCount: config.freeAccess?.guestTasteCount ?? 0,
      ...(config.freeAccess?.rules ? { rules: config.freeAccess.rules } : {}),
      keepStarterProblems: config.freeAccess?.keepStarterProblems !== false,
    },
    runtime,
  );
  publishFlagMirrors(config, configTrusted, runtime);
}

function shouldRetryConfigFetch(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

/**
 * Does this 200 actually carry a site-config document?
 *
 * `platformFetchResult` resolves `data: null` for an empty body and swallows a
 * `JSON.parse` throw, so an SPA fallback answering `/api/config/site` with
 * index.html — or any edge proxy returning an HTML error page with status 200 —
 * arrives here as a *success*. Merging that yields `DEFAULT_SITE_CONFIG`
 * published as TRUSTED: every operator override is discarded and the
 * fail-closed flags (`billing`, `run_attestation`, `experiments`) resolve to
 * their shipped defaults instead of off. Requiring `featureFlags` is safe —
 * the handler always publishes the block with every flag a learner build
 * reads (internal/domains/admin/admin/site_config_flags_test.go).
 *
 * Deliberately NOT a type predicate: it checks the envelope, not the field
 * types, so narrowing `unknown` to `SiteConfig` here would be a promise it
 * cannot keep for anything downstream that reused it. The call site does not
 * need one — `platformFetchResult<SiteConfig>` already types `result.data`, and
 * `mergeSiteConfig` re-validates section by section.
 */
function isSiteConfigPayload(data: unknown): boolean {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return false;
  const flags = (data as { featureFlags?: unknown }).featureFlags;
  return typeof flags === 'object' && flags !== null && !Array.isArray(flags);
}

type BootConfigStore = typeof globalThis & { __linearBitsConfigData__?: unknown };

function takeBootSiteConfig(): SiteConfig | null {
  const store = globalThis as BootConfigStore;
  const data = store.__linearBitsConfigData__;
  delete store.__linearBitsConfigData__;
  if (!isSiteConfigPayload(data)) return null;
  try {
    return mergeSiteConfig(data as SiteConfig);
  } catch {
    return null;
  }
}

/**
 * Adopt the boot payload and mirror it at once. The refresh would publish it
 * too, but only on success: a failed first refresh after a boot payload keeps
 * the last good document (this one) and publishes nothing, which left the
 * non-React readers (code runner, extension switches) on defaults all session.
 */
function adoptBootSiteConfig(runtime: AppRuntime): SiteConfig | null {
  const config = takeBootSiteConfig();
  if (config) publishConfigMirrors(config, true, runtime);
  return config;
}

/**
 * How stale a successful read may be before a returning tab re-reads it, and
 * how often a foreground tab re-reads on its own. Together these are the
 * worst-case propagation window an operator can rely on for a flag flip: for
 * client-enforced flags the open tab is the ONLY enforcement point, so without
 * them a kill switch never reaches a session that booted before the flip.
 *
 * Cheap by construction: `refresh()` de-dupes concurrent calls and the handler
 * sends `no-cache, must-revalidate` + an ETag, so steady state is a 304.
 */
const CONFIG_STALE_AFTER_MS = 60_000;
const CONFIG_POLL_MS = 5 * 60_000;

/**
 * How many SCHEDULED backoff retries a failed read gets before the ladder goes
 * terminal.
 *
 * Six exhausts the ladder (1s, 2s, 4s, 8s, 16s, 30s) — roughly a minute of
 * trying — and then stops. Without a cap, a failure mode that never clears on
 * its own (a proxy answering `/api/config/site` with a 200 HTML page, a merge
 * that throws on every payload) has every open tab re-requesting every 30s for
 * the life of the session, which is self-inflicted load during exactly the
 * incident that caused it.
 *
 * The budget is wall-clock, so only the rung timer may spend it: a failure
 * ARMS the ladder (`failureStreak` 0 → 1) but never advances it, and the rung
 * that comes back failing is what steps to the next one. Counting the
 * event-driven immediate retries too meant six tab switches burned the whole
 * budget in zero elapsed time and retired the ladder before it had waited a
 * single second.
 *
 * Stopping is safe because it is not the only way back: a `failureStreak`
 * above the cap only silences the backoff timer, while the revalidation effect
 * still re-reads a stale config on `online`/`visibilitychange` and on its own
 * poll, and a backend-health recovery still forces one. Those paths cannot
 * restart the ladder either — they never advance the streak, and it saturates
 * at the terminal value, so a failing poll leaves it unchanged.
 */
const MAX_CONFIG_RETRY_ATTEMPTS = 6;

/**
 * Floor on the gap between two attempts, applied to every event-driven one.
 *
 * `online` and `visibilitychange` fire as often as the person switches tabs or
 * a flaky link flaps, and while a read is failing there is no fresh success to
 * make `revalidateIfStale` say no. Without a floor, that is one request per
 * event with nothing damping it; with it, the backoff ladder stays the thing
 * pacing a failing session and the event only shortens the wait it is already
 * serving.
 */
const CONFIG_MIN_ATTEMPT_GAP_MS = 1_000;

/** Re-sends after an identity change cancels the read; sign-in/out settle in a few. */
const AUDIENCE_CHANGE_REISSUES = 3;

/** What the last settled attempt resolved to; drives the ladder. */
type ConfigAttemptOutcome = 'ok' | 'retryable' | 'final';

function scheduleConfigRetry({
  failureStreak,
  refresh,
  lastOutcomeRef,
  lastAttemptAtRef,
  onStep,
}: {
  failureStreak: number;
  refresh: () => Promise<void>;
  lastOutcomeRef: { current: ConfigAttemptOutcome };
  lastAttemptAtRef: { current: number };
  onStep: () => void;
}): () => void {
  let cancelled = false;
  // The scheduled rung, and the ONLY thing that steps the ladder: whatever
  // this attempt resolves to is what the streak becomes. A success has
  // already zeroed it by the time this runs, and a final answer has already
  // cleared it, so only a still-retryable failure moves it on.
  const timer = window.setTimeout(
    () => {
      void refresh().then(() => {
        if (cancelled || lastOutcomeRef.current !== 'retryable') return;
        onStep();
      });
    },
    Math.min(1_000 * 2 ** Math.min(failureStreak - 1, 5), 30_000),
  );

  // An immediate attempt for the case the wait was about — the network came
  // back, or someone returned to the tab. It leaves the pending rung armed
  // rather than consuming it: a tab switch spends no wall clock, and burning
  // the budget on one used to retire the ladder before it had waited a
  // second. `refresh` de-dupes, so an overlapping rung joins this request and
  // steps the ladder on its outcome.
  const retryNow = () => {
    if (Date.now() - lastAttemptAtRef.current < CONFIG_MIN_ATTEMPT_GAP_MS) return;
    void refresh();
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') retryNow();
  };
  window.addEventListener('online', retryNow);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    cancelled = true;
    window.clearTimeout(timer);
    window.removeEventListener('online', retryNow);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const runtime = useAppRuntime();
  const [bootConfig] = useState(() => adoptBootSiteConfig(runtime));
  const [config, setConfig] = useState<SiteConfig>(bootConfig ?? DEFAULT_SITE_CONFIG);
  const [settled, setSettled] = useState(bootConfig !== null);
  const [error, setError] = useState<string | null>(null);
  const [fromRemote, setFromRemote] = useState(bootConfig !== null);
  const backendHealth = useBackendStatus().health;
  // Consecutive failures the BACKOFF LADDER has served: 0 is healthy, 1..cap is
  // a pending rung, above the cap is "given up on scheduling retries". Only a
  // scheduled rung advances it; see MAX_CONFIG_RETRY_ATTEMPTS.
  const [failureStreak, setFailureStreak] = useState(0);
  const fromRemoteRef = useRef(bootConfig !== null);
  const refreshInFlightRef = useRef<Promise<void> | null>(null);
  const previousBackendHealthRef = useRef(backendHealth);
  // Both failure reports are latched to their first occurrence rather than
  // re-fired on every backoff tick. They latch SEPARATELY: sharing one ref let
  // an invalid payload silence a later genuine merge/publish crash, which is
  // the blindness the catch's report exists to prevent.
  const invalidPayloadReportedRef = useRef(false);
  const refreshCrashReportedRef = useRef(false);
  // Seeded at mount so a visibility flip during the very first fetch does not
  // stack a second one; failures leave it alone and are re-driven by the
  // backoff effect below instead.
  const lastFetchedAtRef = useRef(Date.now());
  // When the last attempt STARTED, successful or not — the floor an
  // event-driven retry is measured against.
  const lastAttemptAtRef = useRef(0);
  const lastOutcomeRef = useRef<ConfigAttemptOutcome>('ok');
  // Fingerprint of the last document published to state and mirrors. Steady
  // state is a 304 carrying the same body, and republishing it swapped the
  // provider value — every gate, the nav registry and the catalog audience
  // re-rendered for a document nothing had changed in.
  const publishedFingerprintRef = useRef<string | null>(
    bootConfig ? JSON.stringify(bootConfig) : null,
  );

  /**
   * Record a failed attempt and ARM the ladder if it is not already running.
   *
   * Deliberately not a step up the ladder: any path may land here — boot, a
   * poll, a tab switch, a backend-health recovery — and only the scheduled rung
   * in the backoff effect below is allowed to spend the wall-clock budget. A
   * non-retryable status is a final answer, so it clears the ladder instead.
   */
  const noteFailedAttempt = useCallback((retryable: boolean) => {
    lastOutcomeRef.current = retryable ? 'retryable' : 'final';
    setFailureStreak((streak) => (retryable ? streak || 1 : 0));
  }, []);

  const refresh = useCallback((): Promise<void> => {
    if (refreshInFlightRef.current) return refreshInFlightRef.current;

    const request = (async () => {
      lastAttemptAtRef.current = Date.now();
      try {
        let result = await platformFetchResult<SiteConfig>('/api/config/site');
        // Boot adopts the session's identity while this read is in flight, and
        // the client cancels it as "audience changed". That is not an outage:
        // settling on the untrusted defaults bounced fail-closed deep links.
        for (
          let reissued = 0;
          reissued < AUDIENCE_CHANGE_REISSUES && !result.ok && result.reason === 'audience-changed';
          reissued++
        ) {
          result = await platformFetchResult<SiteConfig>('/api/config/site');
        }
        if (!result.ok) {
          setError(result.error ?? 'Site configuration could not be loaded.');
          if (!fromRemoteRef.current) {
            setConfig(DEFAULT_SITE_CONFIG);
            publishConfigMirrors(DEFAULT_SITE_CONFIG, false, runtime);
          }
          noteFailedAttempt(shouldRetryConfigFetch(result.status));
          return;
        }
        if (!isSiteConfigPayload(result.data)) {
          if (!invalidPayloadReportedRef.current) {
            invalidPayloadReportedRef.current = true;
            reportCrash(
              new Error(`Site config payload was not a config document (${result.status})`),
              {
                where: 'site-config-invalid-payload',
                extra: { fromRemote: fromRemoteRef.current, status: result.status },
              },
            );
          }
          setError('Site configuration could not be loaded.');
          if (!fromRemoteRef.current) {
            setConfig(DEFAULT_SITE_CONFIG);
            publishConfigMirrors(DEFAULT_SITE_CONFIG, false, runtime);
          }
          // Retried unlike the branch above, which reads a non-retryable status
          // as a final answer: the status here is 2xx, but a proxy serving HTML
          // at 200 is exactly the transient case worth retrying. Bounded by the
          // same cap as every other failure — a bad body that never gets better
          // must not have the tab asking about it for the rest of the session.
          noteFailedAttempt(true);
          return;
        }
        const merged = mergeSiteConfig(result.data);
        const fingerprint = JSON.stringify(merged);
        if (!fromRemoteRef.current || fingerprint !== publishedFingerprintRef.current) {
          publishedFingerprintRef.current = fingerprint;
          setConfig(merged);
          publishConfigMirrors(merged, true, runtime);
        }
        fromRemoteRef.current = true;
        setFromRemote(true);
        setError(null);
        // A success is the only thing that clears the streak, and it clears it
        // whichever path asked — so the ladder a later failure starts always
        // begins at its first rung.
        lastOutcomeRef.current = 'ok';
        setFailureStreak(0);
        lastFetchedAtRef.current = Date.now();
      } catch (cause) {
        // platformFetchResult resolves its HTTP and network failures instead of
        // throwing, so a throw here is mergeSiteConfig or publishConfigMirrors
        // choking on a changed payload shape: every visitor then runs on
        // DEFAULT_SITE_CONFIG — wrong flags, wrong free set — while the retry
        // below spins forever with nothing in the console to show for it.
        if (!refreshCrashReportedRef.current) {
          refreshCrashReportedRef.current = true;
          reportCrash(cause, {
            where: 'site-config-refresh-crash',
            extra: { fromRemote: fromRemoteRef.current },
          });
        }
        setError(
          cause instanceof Error ? cause.message : 'Site configuration could not be loaded.',
        );
        if (!fromRemoteRef.current) {
          setConfig(DEFAULT_SITE_CONFIG);
          publishConfigMirrors(DEFAULT_SITE_CONFIG, false, runtime);
        }
        noteFailedAttempt(true);
      } finally {
        setSettled(true);
      }
    })();

    refreshInFlightRef.current = request;
    void request.finally(() => {
      if (refreshInFlightRef.current === request) refreshInFlightRef.current = null;
    });
    return request;
  }, [noteFailedAttempt, runtime]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Fire-and-forget site config only. Memory-room mirrors load when those
  // surfaces mount (see ensureMemoryRoomMirrorsLoaded).
  // from the backoff effect below: that one exists only after a failure and is
  // the only place allowed to spend a rung of the retry budget. Everything
  // there early-returns on `failureStreak === 0` — which every success resets —
  // so before this effect an open tab never re-read the config at all.
  useEffect(() => {
    const revalidateIfStale = () => {
      // Two floors: one on how often an event may ask at all, one on how stale
      // the last GOOD read has to be. The first matters while a read is
      // failing, when the second stops saying no.
      if (Date.now() - lastAttemptAtRef.current < CONFIG_MIN_ATTEMPT_GAP_MS) return;
      if (Date.now() - lastFetchedAtRef.current < CONFIG_STALE_AFTER_MS) return;
      void refresh();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') revalidateIfStale();
    };
    const poll = window.setInterval(() => {
      // A hidden tab has no one to serve and re-reads on the way back anyway,
      // so polling it only burns a request per background tab per interval.
      if (document.hidden) return;
      revalidateIfStale();
    }, CONFIG_POLL_MS);
    window.addEventListener('online', revalidateIfStale);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener('online', revalidateIfStale);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  useEffect(() => {
    // 0 is "nothing has failed"; above the cap is "it kept failing and this
    // ladder has given up". Both mean no timer and no listeners — the
    // revalidation effect above remains the way back in the second case.
    if (failureStreak === 0 || failureStreak > MAX_CONFIG_RETRY_ATTEMPTS) return;
    return scheduleConfigRetry({
      failureStreak,
      refresh,
      lastOutcomeRef,
      lastAttemptAtRef,
      onStep: () =>
        setFailureStreak((streak) => Math.min(streak + 1, MAX_CONFIG_RETRY_ATTEMPTS + 1)),
    });
  }, [refresh, failureStreak]);

  useEffect(() => {
    const previous = previousBackendHealthRef.current;
    previousBackendHealthRef.current = backendHealth;
    if (failureStreak === 0 || previous === 'ok' || backendHealth !== 'ok') return;
    void refresh();
  }, [backendHealth, refresh, failureStreak]);

  // Untrusted only after a settled failure with nothing good behind it: a
  // failed refresh that follows a success keeps serving the last good document.
  const configTrusted = fromRemote || !settled || error === null;

  const value = useMemo(
    () => ({ config, loading: !settled, settled, error, fromRemote, configTrusted, refresh }),
    [config, settled, error, fromRemote, configTrusted, refresh],
  );

  return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
}
