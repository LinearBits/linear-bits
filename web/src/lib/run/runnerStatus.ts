import { PISTON_DEFAULT_URL, pistonBaseUrl } from './pistonRunner';
import { runEngineFor, unavailableExecutionReason } from './runnerTypes';

/**
 * What this deployment's same-origin runner proxy reports about itself.
 *
 * The production server and configured Vite runners expose the status route.
 * Preview servers can omit it, in which case the build-time gate stays in charge.
 */
export type RunnerAvailability = 'available' | 'unavailable' | 'unknown';

/** Status route served beside same-origin execution. */
export const RUNNER_STATUS_PATH = '/__runner/status';

/**
 * Short on purpose: nothing waits on this probe, and a deployment that cannot
 * answer in a few seconds is indistinguishable from one with no status route.
 */
const PROBE_TIMEOUT_MS = 4000;

let inFlight: Promise<RunnerAvailability> | null = null;
let resolved: RunnerAvailability | null = null;

/**
 * True when runs travel through the same-origin proxy this probe speaks for.
 *
 * An absolute `VITE_PISTON_URL` bypasses the Node server entirely, so its
 * status route would describe a proxy nothing is using.
 */
function usesSameOriginProxy(): boolean {
  const base = pistonBaseUrl();
  return base === PISTON_DEFAULT_URL || base.startsWith('/');
}

async function readStatus(): Promise<RunnerAvailability> {
  if (!usesSameOriginProxy()) return 'unknown';
  if (typeof fetch !== 'function') return 'unknown';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const response = await fetch(RUNNER_STATUS_PATH, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    // The proxy answers 200 configured / 503 unconfigured. Anything else is a
    // different server talking (a missing route or an edge error page), which is
    // no evidence either way.
    if (response.status !== 200 && response.status !== 503) return 'unknown';
    const body: unknown = await response.json();
    if (typeof body !== 'object' || body === null) return 'unknown';
    const configured = (body as { configured?: unknown }).configured;
    if (typeof configured !== 'boolean') return 'unknown';
    return configured ? 'available' : 'unavailable';
  } catch {
    return 'unknown';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ask the proxy once per page whether this deployment wired a runner.
 *
 * `CODE_RUNNER_URL` cannot change without a redeploy, so the answer is cached
 * rather than refetched behind every Run button, and concurrent callers share
 * one request.
 */
export function probeRunnerStatus(): Promise<RunnerAvailability> {
  if (resolved !== null) return Promise.resolve(resolved);
  inFlight ??= readStatus().then((availability) => {
    resolved = availability;
    inFlight = null;
    return availability;
  });
  return inFlight;
}

/** Test seam: drop the cached answer so the next probe refetches. */
export function resetRunnerStatusProbe(): void {
  inFlight = null;
  resolved = null;
}

/**
 * True when the language needs the sandboxed proxy and this deployment has none.
 *
 * JavaScript runs in a Worker, so a missing runner never blocks it. `unknown`
 * returns false deliberately: with no evidence, the build-time gate decides.
 */
export function runnerBlockedByDeployment(
  availability: RunnerAvailability,
  lang?: string,
): boolean {
  return availability === 'unavailable' && runEngineFor(lang) === 'piston';
}

/** Why Run is off when the execution service is unavailable. */
export function runnerDeploymentDisabledReason(lang?: string): string {
  return unavailableExecutionReason(lang);
}
