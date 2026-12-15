import { reportCrash } from '@/lib/telemetry/crashReporter';
import { CODE_RUNNER_PAUSED_MESSAGE, isCodeRunnerEnabled } from './codeRunnerGate';
import { acquireRunToken, newRunNonce, type RunTokenOutcome } from './runToken';
import type { RunDenial, RunRequest, RunResult } from './runnerTypes';
import { normalizeRunLang } from './runnerTypes';

export const PISTON_DEFAULT_URL = '/__runner/api/v2';

const DEFAULT_PISTON_TIMEOUT_MS = 16000;
const MAX_PISTON_RESPONSE_BYTES = 256 * 1024;
export const PISTON_EXECUTION_LIMITS = Object.freeze({
  compileTimeoutMs: 8000,
  runTimeoutMs: 3000,
  compileMemoryBytes: 512 * 1024 * 1024,
  runMemoryBytes: 128 * 1024 * 1024,
});

function usesSameOriginRunnerProxy(base: string): boolean {
  return base === PISTON_DEFAULT_URL || base.startsWith('/__runner') || base.includes('/__runner/');
}

/**
 * One paid slot on the sandbox.
 *
 * Deliberately NOT cached across runs. The token is what the learner's token
 * costs bought, and one purchase must buy one execution — a cached token
 * reused for five minutes would be five free runs, which is the entire meter.
 *
 * `deniedSoftly` carries a denial we chose not to act on yet: when the metering
 * API is unreachable we still attempt the run, because a local dev proxy does
 * not demand a token and an outage should not look like a paywall. If the proxy
 * then answers 401, that message is what the learner sees instead of a raw
 * status code.
 *
 * `signal` is the run's own: it aborts on the caller's Stop AND on the run's
 * deadline, so the paid request is bounded by the same clock as the execution.
 */
async function acquireRunSlot(
  request: RunRequest,
  signal: AbortSignal,
): Promise<{
  headers: Record<string, string>;
  denied?: RunDenial;
  deniedSoftly?: RunDenial;
  charged?: { cost: number; balance: number; unlimited: boolean };
  quota?: RunResult['quota'];
}> {
  // An externally configured runner (a local sandbox, a dev Piston) is not ours
  // to bill: the cost the meter exists to recover is not being incurred.
  if (!usesSameOriginRunnerProxy(pistonBaseUrl())) return { headers: {} };

  const action = request.meterAction ?? 'run';
  const nonce = request.meterAttempt ?? newRunNonce();
  const outcome: RunTokenOutcome = await acquireRunToken(
    action,
    nonce,
    signal,
    request.meterProblemId,
    request.expectedProfileId,
  );
  if (outcome.ok) {
    return {
      headers: { 'X-Run-Token': outcome.token },
      charged: { cost: outcome.cost, balance: outcome.balance, unlimited: outcome.unlimited },
      ...(outcome.quota ? { quota: outcome.quota } : {}),
    };
  }
  if (outcome.reason === 'unmetered') return { headers: {} };
  if (outcome.reason === 'unavailable') {
    return {
      headers: {},
      deniedSoftly: { reason: 'unavailable', message: outcome.message },
    };
  }
  const { reason, message, ...detail } = outcome;
  return { headers: {}, denied: { reason, message, ...detail } };
}

function isAllowedPistonUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.startsWith('/\\');
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1') {
      return true;
    }
    return Boolean(import.meta.env.DEV);
  } catch {
    return false;
  }
}

let lastRawPistonUrl: unknown = undefined;
let cachedPistonBaseUrl = PISTON_DEFAULT_URL;

/** Piston API base URL: allowlisted VITE_PISTON_URL, else the same-origin proxy. */
export function pistonBaseUrl(): string {
  // Literal access only — a computed env key makes Vite inline the entire
  // build-machine env object into the chunk. Try/catch keeps non-Vite
  // contexts (plain-node tests) from crashing on import.meta.env.
  try {
    const url = import.meta.env.VITE_PISTON_URL as unknown;
    if (url === lastRawPistonUrl) return cachedPistonBaseUrl;
    lastRawPistonUrl = url;
    if (typeof url === 'string' && isAllowedPistonUrl(url)) {
      cachedPistonBaseUrl = url.trim();
      return cachedPistonBaseUrl;
    }
  } catch {
    // ignore
  }
  cachedPistonBaseUrl = PISTON_DEFAULT_URL;
  return cachedPistonBaseUrl;
}

/** Java source file name from the declared class (Piston requires it to match), else Main.java. */
export function javaFileName(code: string): string {
  const match =
    /public\s+(?:final\s+|abstract\s+)*class\s+([A-Za-z_$][\w$]*)/.exec(code) ??
    /\bclass\s+([A-Za-z_$][\w$]*)/.exec(code);
  return match?.[1] !== undefined ? `${match[1]}.java` : 'Main.java';
}

/** File name Piston expects for the language; Java derives the name from the class in `code`. */
export function pistonFileName(lang: string, code = ''): string {
  switch (normalizeRunLang(lang)) {
    case 'go':
      return 'main.go';
    case 'python':
      return 'main.py';
    case 'java':
      return javaFileName(code);
    case 'typescript':
      return 'main.ts';
    default:
      return 'main.js';
  }
}

interface PistonPhase {
  stdout: string;
  stderr: string;
  code: number | null;
  signal: string | null;
}

function readPhase(value: unknown): PistonPhase | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  return {
    stdout: typeof record.stdout === 'string' ? record.stdout : '',
    stderr: typeof record.stderr === 'string' ? record.stderr : '',
    code: typeof record.code === 'number' ? record.code : null,
    signal: typeof record.signal === 'string' ? record.signal : null,
  };
}

function errorResult(error: string, timeMs: number): RunResult {
  return { ok: false, stdout: '', stderr: '', exitCode: null, timeMs, engine: 'piston', error };
}

class PistonOutputLimitError extends Error {}

async function readResponseText(response: Response): Promise<string> {
  const declaredLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_PISTON_RESPONSE_BYTES) {
    throw new PistonOutputLimitError('Run service response exceeded the output limit');
  }
  if (!response.body) return '';

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let result = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_PISTON_RESPONSE_BYTES) {
      await reader.cancel('output limit exceeded').catch(() => undefined);
      throw new PistonOutputLimitError('Run service response exceeded the output limit');
    }
    result += decoder.decode(value, { stream: true });
  }
  return result + decoder.decode();
}

function responseDetail(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (typeof parsed === 'object' && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      const detail = record.message ?? record.error;
      if (typeof detail === 'string' && detail.trim()) return detail.trim().slice(0, 200);
    }
  } catch {
    // Plain-text errors from the same-origin proxy are already learner-readable.
  }
  return trimmed.slice(0, 200);
}

/** Parse a Piston /execute payload into a RunResult (compile failures win over the run phase). */
export function parsePistonResponse(data: unknown, timeMs: number): RunResult {
  if (typeof data !== 'object' || data === null) {
    return errorResult('Unexpected response from run service', timeMs);
  }
  const record = data as Record<string, unknown>;

  const compile = 'compile' in record ? readPhase(record.compile) : null;
  if (
    compile !== null &&
    ((compile.code !== null && compile.code !== 0) || compile.signal !== null)
  ) {
    return {
      ok: false,
      stdout: '',
      stderr: compile.stderr || compile.stdout,
      exitCode: compile.code,
      timeMs,
      engine: 'piston',
      ...(compile.signal ? { terminationSignal: compile.signal } : {}),
    };
  }

  const run = readPhase(record.run);
  if (run === null) return errorResult('Unexpected response from run service', timeMs);
  return {
    ok: run.code === 0,
    stdout: run.stdout,
    stderr: run.stderr,
    exitCode: run.code,
    timeMs,
    engine: 'piston',
    ...(run.signal ? { terminationSignal: run.signal } : {}),
  };
}

/**
 * Report a run-service outage. This path has no other signal at all: every
 * failure collapses into a learner-facing string, and the raw fetch below never
 * reaches platformClient's request reporting.
 *
 * Outages only — a cancellation, a timeout, an output-limit trip or an offline
 * browser is the learner's doing, not the proxy's, and the session crash budget
 * is small. Minting the Error here rather than at each call site also gives one
 * fingerprint per message, so a proxy that is down for every Run click reports
 * once instead of on every attempt.
 */
function reportRunOutage(message: string, extra: Record<string, string | number>): void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  reportCrash(new Error(message), { where: 'piston-run', extra });
}

/** Execute a snippet on the Piston API; always resolves (never rejects). */
export async function runOnPiston(request: RunRequest): Promise<RunResult> {
  // Board code cards call this directly rather than through `runCode`, so the
  // release switch is checked here as well, before any token is spent.
  if (!isCodeRunnerEnabled()) return errorResult(CODE_RUNNER_PAUSED_MESSAGE, 0);
  const start = performance.now();
  const lang = normalizeRunLang(request.lang);
  const timeoutMs = request.timeoutMs ?? DEFAULT_PISTON_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onCallerAbort = () => controller.abort();
  if (request.signal) {
    if (request.signal.aborted) {
      clearTimeout(timer);
      return errorResult('Run canceled', 0);
    }
    request.signal.addEventListener('abort', onCallerAbort, { once: true });
  }
  const elapsed = () => Math.round(performance.now() - start);
  // The debit lands when the token is minted, before execute. Every result
  // after that — a program failure, a 5xx, a timeout — still has to carry the
  // post-debit balance, or the header keeps the pre-run number. Declared out
  // here so the catch, which is where a timeout lands, can see it too.
  let charged: RunResult['charged'];
  let quota: RunResult['quota'];
  const paid = <T extends RunResult>(result: T): T => ({
    ...result,
    ...(charged ? { charged } : {}),
    ...(quota ? { quota } : {}),
  });

  try {
    const slot = await acquireRunSlot(request, controller.signal);
    charged = slot.charged;
    quota = slot.quota;
    if (request.signal?.aborted) {
      return paid(errorResult('Run canceled', elapsed()));
    }
    if (slot.denied) {
      // Never reached the sandbox, so this is not a run that failed — it is a
      // run that was not bought. `denied` is what the caller raises a dialog on.
      return { ...errorResult(slot.denied.message, elapsed()), denied: slot.denied };
    }
    if (slot.deniedSoftly && controller.signal.aborted) {
      // The deadline ran out inside the token request: the API never answered,
      // and there is no time left to execute in. Say so, rather than starting an
      // execute that is already aborted and reporting a timeout for a run that
      // never began. The attempt keeps its nonce, so the retry is not billed twice.
      return { ...errorResult(slot.deniedSoftly.message, elapsed()), denied: slot.deniedSoftly };
    }
    const response = await fetch(`${pistonBaseUrl()}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...slot.headers },
      body: JSON.stringify({
        language: lang,
        version: '*',
        files: [{ name: pistonFileName(lang, request.code), content: request.code }],
        stdin: request.stdin ?? '',
        args: [],
        compile_timeout: PISTON_EXECUTION_LIMITS.compileTimeoutMs,
        compile_cpu_time: PISTON_EXECUTION_LIMITS.compileTimeoutMs,
        run_timeout: PISTON_EXECUTION_LIMITS.runTimeoutMs,
        run_cpu_time: PISTON_EXECUTION_LIMITS.runTimeoutMs,
        compile_memory_limit: PISTON_EXECUTION_LIMITS.compileMemoryBytes,
        run_memory_limit: PISTON_EXECUTION_LIMITS.runMemoryBytes,
      }),
      signal: controller.signal,
    });
    const text = await readResponseText(response);
    if (!response.ok) {
      // The proxy demanded a token we could not buy because the metering API
      // was unreachable. Report the outage we actually hit, not "HTTP 401",
      // which reads as a sign-in problem the learner cannot act on.
      if (response.status === 401 && slot.deniedSoftly) {
        return paid({
          ...errorResult(slot.deniedSoftly.message, elapsed()),
          denied: slot.deniedSoftly,
        });
      }
      const message = responseDetail(text);
      const detail = message ? `: ${message}` : '';
      // 5xx, or a 404 that means the proxy route is not mounted at all. Other
      // 4xx (unsupported runtime, oversized payload, rate limit) is this
      // request's own problem and the learner already sees why. The body detail
      // never travels: it can quote the submitted source back at us.
      if (response.status >= 500 || response.status === 404) {
        reportRunOutage(`Run service error (HTTP ${response.status})`, {
          lang,
          status: response.status,
        });
      }
      return paid(errorResult(`Run service error (HTTP ${response.status})${detail}`, elapsed()));
    }
    let data: unknown = null;
    try {
      data = JSON.parse(text);
    } catch {
      // A 2xx that is not JSON means the hop is misrouted — an HTML error page
      // or the SPA shell — which the learner-facing string cannot distinguish
      // from a genuine bad response.
      reportRunOutage('Run service returned a non-JSON body', { lang, status: response.status });
      data = null;
    }
    // The charge rides out with the result so the balance repaints from the
    // server's own figure, on every path that reached the sandbox — including
    // the suite, which never touches the single-run hook the header watched.
    return paid(parsePistonResponse(data, elapsed()));
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      if (request.signal?.aborted) return paid(errorResult('Run canceled', elapsed()));
      return paid(errorResult(`Timed out after ${timeoutMs}ms`, elapsed()));
    }
    if (err instanceof PistonOutputLimitError) {
      return paid(errorResult(err.message, elapsed()));
    }
    reportRunOutage('Run service unreachable', { lang });
    return paid(errorResult('Run service unreachable', elapsed()));
  } finally {
    clearTimeout(timer);
    request.signal?.removeEventListener('abort', onCallerAbort);
  }
}
