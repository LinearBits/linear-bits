/**
 * Judge verdicts for a finished run.
 *
 * Piston reports sandbox kills through a termination signal. Older/proxied
 * payloads may omit it, so these helpers retain a conservative shape fallback.
 */
import type { RunResult } from '@/lib/run';

export type RunVerdict =
  | 'accepted'
  | 'wrong-answer'
  | 'compile-error'
  | 'runtime-error'
  | 'time-limit-exceeded'
  | 'internal-error';

export const RUN_VERDICT_LABELS: Record<RunVerdict, string> = {
  accepted: 'Accepted',
  'wrong-answer': 'Wrong answer',
  'compile-error': 'Compile error',
  'runtime-error': 'Runtime error',
  'time-limit-exceeded': 'Time limit exceeded',
  'internal-error': 'Runner error',
};

/** One-line explanation shown when the output panes have nothing else to say. */
export const RUN_VERDICT_HINTS: Record<RunVerdict, string> = {
  accepted: 'Your output matched the expected result.',
  'wrong-answer': 'The program finished, but the output did not match.',
  'compile-error': 'The program never ran — the compiler rejected it.',
  'runtime-error': 'The program crashed before it finished.',
  'time-limit-exceeded':
    'The sandbox stopped your program for running too long. Look for a loop that never ends, or a slower-than-required algorithm.',
  'internal-error': 'The code runner could not complete this run. Your code is saved.',
};

/**
 * Crash signatures, checked before compiler diagnostics: a Go panic trace and a
 * Python traceback both quote `main.go:20` / `main.py`, so the file:line pattern
 * alone would read a crash as a compile failure.
 */
const RUNTIME_CRASH_MARKERS = [
  'panic:',
  'Traceback (most recent call last)',
  'Exception in thread',
  'Segmentation fault',
  'fatal error:',
];

/** `main.go:12:2:`, `./main.go:12:`, `Main.java:4:`, `main.ts(9,5)`, `File "main.py", line 3`. */
const COMPILE_DIAGNOSTIC =
  /(?:^|\n)(?:#[^\n]*\n)?\s*\.{0,2}\/?[\w$.-]+\.(?:go|java|py|ts)[:(]\d+|File "[^"]+\.py", line \d+/;

function looksLikeCompileError(result: RunResult): boolean {
  // The JS engine has no separate compile phase; a syntax error is thrown at run time.
  if (result.engine !== 'piston') return false;
  const stderr = result.stderr;
  if (!stderr.trim()) return false;
  if (RUNTIME_CRASH_MARKERS.some((marker) => stderr.includes(marker))) return false;
  return COMPILE_DIAGNOSTIC.test(stderr);
}

const WORKER_DEADLINE = /^Timed out after \d+ms$/;

function looksLikeTimeLimit(result: RunResult): boolean {
  if (result.engine === 'worker') {
    // The worker enforces the run deadline itself, so its timeout IS the algorithm's.
    return WORKER_DEADLINE.test(result.error ?? '');
  }
  if (result.terminationSignal === 'SIGKILL' || result.terminationSignal === 'SIGXCPU') {
    return true;
  }
  // Compatibility fallback for a runner/proxy that omits `signal`.
  // (`error` is set only for infrastructure failures, never for a killed program.)
  // A missing code with stdout is not a timeout — the output still has to be judged.
  return (
    !result.error &&
    result.exitCode === null &&
    result.stderr.trim() === '' &&
    result.stdout.trim() === ''
  );
}

/** Both spellings of "your program printed more than the runner will carry". */
const OUTPUT_LIMIT = /exceeded the output limit/i;

/**
 * True when a `RunResult.error` describes something the learner's own program
 * did, not a failure of the runner.
 *
 * `error` is otherwise the infrastructure channel, and the suite path treats it
 * that way — it abandons the run and tells the learner "this isn't a problem
 * with your code". But two conditions arrive on that channel and *are* the
 * learner's code: the JS worker's own deadline (an infinite loop) and the
 * output cap (a stray print inside a hot loop), which the proxy re-raises as an
 * HTTP 502 so it reads as a server fault. Both deserve a real verdict.
 */
export function isLearnerCausedRunError(result: RunResult): boolean {
  if (looksLikeTimeLimit(result)) return true;
  return OUTPUT_LIMIT.test(result.error ?? '');
}

/**
 * Verdict for a finished run. `outputMatches` is the canonical-case comparison
 * (null when this run has nothing authoritative to check against); a null return
 * means "the program ran, but there is no verdict to award".
 */
export function verdictForRun(result: RunResult, outputMatches: boolean | null): RunVerdict | null {
  if (looksLikeTimeLimit(result)) return 'time-limit-exceeded';
  // A runner that omits the exit code but still returned stdout is judged on
  // that output. Treating the missing code as a time limit hid a correct run.
  if (result.exitCode === null && !result.error && result.stdout.trim() !== '') {
    if (outputMatches === true) return 'accepted';
    if (outputMatches === false) return 'wrong-answer';
  }
  // Blowing the output cap is the program misbehaving, not the runner failing.
  if (result.error) {
    return OUTPUT_LIMIT.test(result.error) ? 'runtime-error' : 'internal-error';
  }
  if (!result.ok) return looksLikeCompileError(result) ? 'compile-error' : 'runtime-error';
  if (outputMatches === true) return 'accepted';
  if (outputMatches === false) return 'wrong-answer';
  return null;
}

type RunnerOutageKind = 'rate-limited' | 'unavailable' | 'timeout';

interface RunnerOutage {
  kind: RunnerOutageKind;
  /** Learner-facing sentence; the proxy's own detail is appended when it has one. */
  message: string;
  /** How long to hold Run back before offering a retry. */
  cooldownMs: number;
}

/**
 * Cooldown after a rate-limit rejection. The proxy's window is 60s/15 requests
 * and it does send `Retry-After`, but the runner client discards the headers —
 * so back off long enough to fall out of the window instead of letting the
 * learner hammer Run and stay limited.
 */
const RATE_LIMIT_COOLDOWN_MS = 20_000;
const OUTAGE_COOLDOWN_MS = 8_000;

const HTTP_STATUS = /\bHTTP (\d{3})\b/;
/** `Run service error (HTTP 429): <proxy detail>` — keep the proxy's own sentence. */
const ERROR_DETAIL = /\)\s*:\s*(.+)$/s;

function outageDetail(error: string): string {
  const detail = ERROR_DETAIL.exec(error)?.[1]?.trim();
  return detail ? ` ${detail}` : '';
}

/**
 * Classify an infrastructure failure so the UI can pause runs and explain itself
 * instead of printing a raw HTTP status. Returns null for failures that are not
 * worth a cooldown (a cancelled run, an unrecognised message).
 */
export function classifyRunnerOutage(error: string | undefined): RunnerOutage | null {
  if (!error || error === 'Run canceled') return null;
  const status = Number(HTTP_STATUS.exec(error)?.[1] ?? NaN);
  if (status === 429) {
    return {
      kind: 'rate-limited',
      message: `Too many runs in a row — the code runner paused you.${outageDetail(error)}`,
      cooldownMs: RATE_LIMIT_COOLDOWN_MS,
    };
  }
  if (status >= 500 || error.startsWith('Run service unreachable')) {
    return {
      kind: 'unavailable',
      message: `The code runner is unavailable right now — ${error}. Your code is saved.`,
      cooldownMs: OUTAGE_COOLDOWN_MS,
    };
  }
  if (error.startsWith('Timed out after')) {
    return {
      kind: 'timeout',
      message: `The code runner didn't answer in time — ${error}. Check your connection and try again.`,
      cooldownMs: 0,
    };
  }
  return {
    kind: 'unavailable',
    message: `Couldn't reach the code runner — ${error}. This isn't a problem with your code.`,
    cooldownMs: 0,
  };
}

/** Warning copy for an outage; the countdown is only promised when Run is actually held. */
export function runnerOutageWarning(outage: RunnerOutage): string {
  return outage.cooldownMs > 0 ? `${outage.message} Runs resume in a few seconds.` : outage.message;
}
