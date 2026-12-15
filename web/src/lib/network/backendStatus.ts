import {
  apiServerHttpBase,
  apiUrl,
  isServerFailureStatus,
  requestSignal,
  timeoutSignal,
} from '@linearbits/shared/api';

/**
 * Dedicated API hosts expose pad liveness at `/healthz`. When the SPA and the
 * API share an origin (Learn reverse-proxies pad), `/healthz` is Learn's own
 * probe, so the client asks `/api/healthz` instead.
 */
export function backendHealthProbePath(): string {
  if (typeof location === 'undefined') return '/healthz';
  try {
    if (new URL(apiServerHttpBase()).origin === location.origin) return '/api/healthz';
  } catch {
    // Invalid VITE_API_SERVER_URL still uses the dedicated-host probe path.
  }
  return '/healthz';
}

/**
 * One place that knows whether the Go backend is answering, so an outage is
 * *visible* instead of showing up as a page that silently renders empty.
 *
 * Every platform request reports its outcome here. A single failure is not an
 * outage — one flaky call is normal — so the first failure only arms a `/healthz`
 * probe; the status flips to `down` when that probe also fails. While down, the
 * probe repeats on a backoff, which is also what clears the banner automatically
 * once the backend comes back.
 */

type BackendHealth =
  /** Requests are landing (or nothing has failed yet). */
  | 'ok'
  /** The browser itself reports no network — not the server's fault. */
  | 'offline'
  /** We have a network but the API is not answering (or answers 5xx). */
  | 'down';

export interface BackendStatus {
  health: BackendHealth;
  /** Epoch ms the current outage was first confirmed; 0 while healthy. */
  since: number;
  /** Consecutive failed confirmation probes — drives the retry backoff. */
  failedProbes: number;
  /** True while a `/healthz` probe is in flight (the banner shows "Checking…"). */
  checking: boolean;
  /** Last failing path/status, for the dev console and error reports. */
  lastError: { path: string; status: number } | null;
}

const HEALTHY: BackendStatus = {
  health: 'ok',
  since: 0,
  failedProbes: 0,
  checking: false,
  lastError: null,
};

/** Recovery poll backoff: 3s, 6s, 12s, 24s, then every 30s. */
const PROBE_BACKOFF_MS = [3_000, 6_000, 12_000, 24_000];
const PROBE_MAX_BACKOFF_MS = 30_000;

/** A probe of its own must not hang for the full 15s request deadline. */
const PROBE_TIMEOUT_MS = 6_000;

let status: BackendStatus = HEALTHY;
const listeners = new Set<() => void>();
let probeTimer: ReturnType<typeof setTimeout> | null = null;
let probeInFlight: Promise<boolean> | null = null;
/** Bumped by `resetBackendStatus` so a probe that outlives a reset cannot revive it. */
let generation = 0;
/** Bumped when a real answer clears the status, so an older failing probe cannot re-mark it down. */
let reachableSeq = 0;

function emit(): void {
  for (const listener of [...listeners]) listener();
}

function setStatus(next: Partial<BackendStatus>): void {
  const merged = { ...status, ...next };
  if (
    merged.health === status.health &&
    merged.since === status.since &&
    merged.failedProbes === status.failedProbes &&
    merged.checking === status.checking &&
    merged.lastError === status.lastError
  ) {
    return;
  }
  status = merged;
  emit();
}

export function getBackendStatus(): BackendStatus {
  return status;
}

export function subscribeBackendStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True when the browser is sure it has no network at all. */
function browserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function clearProbeTimer(): void {
  if (probeTimer !== null) {
    clearTimeout(probeTimer);
    probeTimer = null;
  }
}

function scheduleProbe(): void {
  clearProbeTimer();
  if (typeof setTimeout !== 'function') return;
  // A hidden tab must not keep polling a dead backend for hours; the
  // visibilitychange listener re-probes the moment the learner comes back.
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  const index = Math.max(0, status.failedProbes - 1);
  const delay = PROBE_BACKOFF_MS[index] ?? PROBE_MAX_BACKOFF_MS;
  probeTimer = setTimeout(() => {
    probeTimer = null;
    void probeBackend();
  }, delay);
  // Never hold a Node process (or a test run) open just to re-check health.
  (probeTimer as unknown as { unref?: () => void }).unref?.();
}

/**
 * Ask `/healthz` directly. Deliberately unauthenticated and cache-busted: a 401
 * or a stale 200 from the service worker would both lie about the backend.
 */
async function runHealthProbe(): Promise<boolean> {
  try {
    const res = await fetch(apiUrl(backendHealthProbePath()), {
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
      signal: requestSignal(timeoutSignal(PROBE_TIMEOUT_MS)),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Confirm (or clear) an outage. Safe to call from the retry button — a probe
 * already in flight is shared rather than duplicated.
 */
export function probeBackend(): Promise<boolean> {
  if (probeInFlight) return probeInFlight;
  if (browserOffline()) {
    markOffline();
    return Promise.resolve(false);
  }
  clearProbeTimer();
  setStatus({ checking: true });
  const startedAt = generation;
  const reachableAtStart = reachableSeq;
  probeInFlight = runHealthProbe()
    .then((healthy) => {
      // A reset (or a test tearing down) happened while this was in flight.
      if (startedAt !== generation) return healthy;
      if (healthy) {
        reportBackendReachable();
      } else if (reachableSeq === reachableAtStart) {
        const failedProbes = status.failedProbes + 1;
        setStatus({
          health: browserOffline() ? 'offline' : 'down',
          since: status.since || Date.now(),
          failedProbes,
          checking: false,
        });
        scheduleProbe();
      }
      return healthy;
    })
    .finally(() => {
      if (startedAt === generation) probeInFlight = null;
    });
  return probeInFlight;
}

/**
 * A request came back from the server — any status, including 4xx. A 401 or 404
 * still proves the process is up, which is exactly what this tracks.
 */
export function reportBackendReachable(): void {
  clearProbeTimer();
  if (status.health === 'ok' && status.failedProbes === 0 && !status.checking) return;
  reachableSeq += 1;
  status = HEALTHY;
  emit();
}

/**
 * A request failed in a way that implicates the backend: a dead connection
 * (status 0) or a 5xx other than 501, which a handler sends on purpose to say a
 * feature is off. Callers pass everything; the filtering lives here.
 */
export function reportBackendFailure(path: string, httpStatus: number): void {
  if (httpStatus !== 0 && !isServerFailureStatus(httpStatus)) {
    reportBackendReachable();
    return;
  }
  setStatus({ lastError: { path, status: httpStatus } });
  if (browserOffline()) {
    markOffline();
    return;
  }
  // Already confirmed down (or mid-probe): the poller owns recovery from here.
  if (status.health !== 'ok' || status.checking) return;
  void probeBackend();
}

/** Health probes manage the status themselves. */
const UNOBSERVED_API_PATH = /^\/(?:api\/)?healthz$/;
const OBSERVED_FETCH = Symbol.for('linearbits.backendStatus.observedFetch');

/** The pad API path a fetch targets, or null when it goes anywhere else. */
function padApiPath(input: RequestInfo | URL): string | null {
  try {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, location.href);
    if (url.origin !== new URL(apiServerHttpBase(), location.href).origin) return null;
    if (!url.pathname.startsWith('/api/') || UNOBSERVED_API_PATH.test(url.pathname)) return null;
    return url.pathname;
  } catch {
    return null;
  }
}

/**
 * Learn has three API clients plus a dozen direct `fetch` calls (Jobs, resumes,
 * article studio, admin tools). Only one client reported here, so a learner on a
 * Jobs page during an outage saw empty lists and no notice. Observing fetch once
 * covers them all without changing what any caller receives: the response (or
 * rejection) is passed through untouched and only inspected on the side.
 */
export function observeApiFetches(): void {
  if (typeof globalThis.fetch !== 'function' || typeof location === 'undefined') return;
  const original = globalThis.fetch;
  if ((original as unknown as Record<symbol, boolean>)[OBSERVED_FETCH]) return;
  const observed = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const pending = Reflect.apply(original, globalThis, [input, init]) as Promise<Response>;
    const path = padApiPath(input);
    if (path) {
      Promise.resolve(pending).then(
        (res) => {
          // An opaque (no-cors) answer reports status 0 without meaning failure.
          if (res.type === 'opaque' || res.type === 'opaqueredirect') return;
          reportBackendFailure(path, res.status);
        },
        (err: unknown) => {
          // A caller cancelling is not the server failing.
          if ((err as { name?: unknown } | null)?.name === 'AbortError') return;
          reportBackendFailure(path, 0);
        },
      );
    }
    return pending;
  };
  Object.defineProperty(observed, OBSERVED_FETCH, { value: true });
  globalThis.fetch = observed;
}

function markOffline(): void {
  clearProbeTimer();
  setStatus({
    health: 'offline',
    since: status.since || Date.now(),
    checking: false,
  });
}

/** Wire browser connectivity events once, at module load, in the browser only. */
function installConnectivityListeners(): void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  window.addEventListener('offline', () => {
    markOffline();
  });
  window.addEventListener('online', () => {
    // Back on a network, but that says nothing about the server: re-probe rather
    // than clearing the banner on optimism.
    setStatus({ failedProbes: 0 });
    if (status.health !== 'ok') void probeBackend();
  });
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || status.health === 'ok') return;
      // Back in front after a paused poll: check now rather than waiting out a
      // backoff the learner never saw tick.
      void probeBackend();
    });
  }
  if (browserOffline()) markOffline();
  observeApiFetches();
}

installConnectivityListeners();

/** Test-only: drop all state and pending timers. */
export function resetBackendStatus(): void {
  generation += 1;
  clearProbeTimer();
  probeInFlight = null;
  status = HEALTHY;
  emit();
}
