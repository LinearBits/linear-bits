import {
  buildRunnableProgram,
  buildRunnableSuiteProgram,
  reuseRunChargeNonce,
  runCode,
  runEngineFor,
  splitSuiteOutcomes,
  splitSuiteStdout,
  type RunDenial,
  type RunQuotaInfo,
  type RunResult,
} from '@/lib/run';
import type { RunTestCase, SuiteCaseResult, SuiteReport } from './runStudioShared';
import type { Judge } from './judge';
import { isLearnerCausedRunError, verdictForRun, type RunVerdict } from '@/lib/run/runVerdict';

export async function sourceSha256(source: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  try {
    const digest = await subtle.digest('SHA-256', new TextEncoder().encode(source));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
      '',
    );
  } catch {
    return null;
  }
}

export function unavailableVerificationStatus(status: number): boolean {
  return (
    status === 0 ||
    status === 401 ||
    status === 402 ||
    status === 403 ||
    status === 404 ||
    status === 429 ||
    status >= 500
  );
}

/** Post-run balance (undefined when nothing was debited) and today's allowance. */
export type SuiteChargeListener = (balance: number | undefined, quota?: RunQuotaInfo) => void;

/**
 * Tell the meter about a suite execution: the daily allowance whenever the
 * response carries one, and the post-debit balance whenever tokens were spent.
 */
function reportSuiteCharge(result: RunResult, onCharged: SuiteChargeListener | undefined): void {
  if (result.quota) onCharged?.(result.charged?.balance, result.quota);
  else if (result.charged && !result.charged.unlimited) onCharged?.(result.charged.balance);
}

/**
 * Result of the combined-program suite attempt: either full case results, an
 * infra-level failure the caller should surface immediately (never retried
 * per-case — the sandbox is down/slow, not the learner's code), or a signal
 * to fall back to per-case runs (local build failure or an untrusted combined
 * run, e.g. a panic cut the run short before every marker printed).
 */
type SuiteAttempt =
  | { kind: 'cases'; cases: SuiteCaseResult[]; durationMs: number }
  | { kind: 'infra-error'; message: string; reuseNonce: boolean }
  /**
   * The run never reached the sandbox because the wallet or the session
   * refused it. Distinct from 'infra-error' on purpose: routed there it became
   * "couldn't reach the code runner", which tells a learner with an empty
   * balance that we are broken and starts a cooldown on a run they could have
   * fixed by upgrading. `reuseNonce` is false for the one refusal that is about
   * the key itself — a paid window the API has closed — so the next click buys
   * a new run instead of presenting a key it will refuse again.
   */
  | { kind: 'denied'; denial: RunDenial; reuseNonce: boolean }
  | { kind: 'fallback'; hosted: boolean };

/**
 * Run the whole canonical suite as ONE compiled program (inputs baked in,
 * stdout split by markers).
 */
export async function runSuiteAsSingleProgram(
  code: string,
  lang: string,
  canonicalCases: readonly RunTestCase[],
  judge: Judge,
  signal: AbortSignal,
  slug: string,
  meterAttempt: string,
  onCharged?: SuiteChargeListener,
  expectedProfileId?: string,
): Promise<SuiteAttempt> {
  const onlyCase = canonicalCases.length === 1 ? canonicalCases[0] : undefined;
  const built = onlyCase
    ? buildRunnableProgram(code, lang, onlyCase.input, slug)
    : buildRunnableSuiteProgram(
        code,
        lang,
        canonicalCases.map((testCase) => testCase.input),
        slug,
      );
  if (!built.ok) return { kind: 'fallback', hosted: runEngineFor(lang) === 'piston' };
  const combined = await runCode({
    code: built.program.source,
    lang,
    stdin: built.program.stdin,
    signal,
    meterAttempt,
    meterProblemId: slug,
    ...(expectedProfileId ? { expectedProfileId } : {}),
  });
  reportSuiteCharge(combined, onCharged);
  if (combined.denied) {
    return {
      kind: 'denied',
      denial: combined.denied,
      reuseNonce: reuseRunChargeNonce(combined),
    };
  }
  if (!combined.ok) {
    // `error` marks an infrastructure failure (network/timeout/HTTP 4xx/5xx),
    // never a compile/runtime failure of the learner's own code — with two
    // exceptions that arrive on the same channel and ARE the learner's code
    // (the JS worker deadline, and the output cap the proxy re-raises as a 502).
    // Bailing on those told a learner with an infinite loop that the runner was
    // down and disabled Run for a cooldown, instead of showing them a timeout.
    if (combined.error && !isLearnerCausedRunError(combined)) {
      return {
        kind: 'infra-error',
        message: combined.error,
        reuseNonce: reuseRunChargeNonce(combined),
      };
    }
    if (combined.error || combined.engine === 'piston') {
      // One program carried every case, so its deadline or output cap ended all
      // of them. Re-running the cases individually would only reproduce it N
      // times, each paying the same timeout.
      const verdict = verdictForRun(combined, false);
      return {
        kind: 'cases',
        durationMs: combined.timeMs,
        cases: canonicalCases.map((testCase) => ({
          testCase,
          result: combined,
          passed: false,
          verdict,
        })),
      };
    }
    return { kind: 'fallback', hosted: false };
  }
  const parsedOutcomes =
    typeof splitSuiteOutcomes === 'function'
      ? splitSuiteOutcomes(combined.stdout ?? '', canonicalCases.length)
      : (splitSuiteStdout(combined.stdout ?? '', canonicalCases.length)?.map((stdout) => ({
          stdout,
          crashed: false,
        })) ?? null);
  const outcomes =
    parsedOutcomes ?? (onlyCase ? [{ stdout: combined.stdout ?? '', crashed: false }] : null);
  if (!outcomes) return { kind: 'fallback', hosted: combined.engine === 'piston' };
  const multiCase = canonicalCases.length > 1;
  return {
    kind: 'cases',
    // One request measured once. Dividing it by the case count and stamping the
    // quotient on every case invented a per-case measurement that nothing took.
    durationMs: combined.timeMs,
    cases: canonicalCases.map((testCase, index) => {
      const outcome = outcomes[index] ?? { stdout: '', crashed: false };
      if (outcome.crashed) {
        const crashedResult: RunResult = {
          ...combined,
          ok: false,
          exitCode: 1,
          stdout: '',
          stderr: outcome.stdout || (multiCase ? '' : combined.stderr),
        };
        return {
          testCase,
          result: crashedResult,
          passed: false,
          verdict: verdictForRun(crashedResult, false),
        };
      }
      const stdout = outcome.stdout;
      // Only stdout can be attributed — the markers delimit it. stderr is one
      // undivided stream for the whole program, so carrying it onto each case
      // showed one case's diagnostics on every row as if each had produced them.
      const result: RunResult = multiCase
        ? { ...combined, stdout, stderr: '' }
        : { ...combined, stdout };
      const passed = judge.grade({
        caseId: testCase.id,
        runnerCase: testCase.runnerCase!,
        stdout,
      });
      return { testCase, result, passed, verdict: verdictForRun(result, passed) };
    }),
  };
}

/**
 * Verdict for a failed suite, most instructive first: a sandbox kill or a build
 * failure explains every downstream wrong answer, so it outranks them.
 */
const SUITE_VERDICT_ORDER: readonly RunVerdict[] = [
  'internal-error',
  'time-limit-exceeded',
  'compile-error',
  'runtime-error',
  'wrong-answer',
];

export function suiteVerdict(cases: readonly SuiteCaseResult[]): RunVerdict | undefined {
  const seen = new Set(cases.filter((item) => !item.passed).map((item) => item.verdict));
  return SUITE_VERDICT_ORDER.find((verdict) => seen.has(verdict));
}

/**
 * Clears the passed set without minting a new one when it is already empty — the
 * draft invalidates on every keystroke, and a fresh Set each time re-ran the
 * completion effect and broke the console's memo for no change.
 */
export function keepEmptyCaseIds(previous: ReadonlySet<string>): ReadonlySet<string> {
  return previous.size === 0 ? previous : new Set();
}

export type SuiteFallbackOutcome =
  | { kind: 'cancelled' }
  | { kind: 'denied'; denial: RunDenial }
  | { kind: 'infra-error'; message: string; cases: SuiteCaseResult[] }
  | { kind: 'done'; cases: SuiteCaseResult[]; durationMs: number };

/**
 * Fallback per-case runner when the combined suite program cannot build or
 * cannot attribute individual case outputs cleanly.
 */
export async function runSuitePerCaseFallback({
  source,
  lang,
  canonicalCases,
  judge,
  signal,
  itemId,
  expectedProfileId,
  isCurrentSuiteRun,
  onSuiteCharged,
  onProgress,
}: {
  source: string;
  lang: string;
  canonicalCases: readonly RunTestCase[];
  judge: Judge;
  signal: AbortSignal;
  itemId: string;
  expectedProfileId: string | undefined;
  isCurrentSuiteRun: () => boolean;
  onSuiteCharged: SuiteChargeListener | undefined;
  onProgress: (report: SuiteReport) => void;
}): Promise<SuiteFallbackOutcome> {
  const cases: SuiteCaseResult[] = [];
  let suiteDurationMs = 0;
  for (const testCase of canonicalCases) {
    if (!isCurrentSuiteRun()) return { kind: 'cancelled' };
    const program = buildRunnableProgram(source, lang, testCase.input, itemId);
    const suiteResult = program.ok
      ? await runCode({
          code: program.program.source,
          lang,
          stdin: program.program.stdin,
          signal,
          meterProblemId: itemId,
          ...(expectedProfileId ? { expectedProfileId } : {}),
        })
      : ({
          ok: false,
          stdout: '',
          // A local build failure is a problem with the learner's code, not with
          // the sandbox. Reporting it through `error` made the suite bail with
          // "couldn't reach the code runner", so keep the message in stderr and
          // let it record as an ordinary failing case.
          stderr: program.error,
          exitCode: null,
          timeMs: 0,
          engine: runEngineFor(lang) ?? 'worker',
        } satisfies RunResult);
    if (!isCurrentSuiteRun()) return { kind: 'cancelled' };
    reportSuiteCharge(suiteResult, onSuiteCharged);
    if (suiteResult.denied) return { kind: 'denied', denial: suiteResult.denied };
    if (!suiteResult.ok && suiteResult.error && !isLearnerCausedRunError(suiteResult)) {
      return { kind: 'infra-error', message: suiteResult.error, cases };
    }
    const passed =
      suiteResult.ok &&
      judge.grade({
        caseId: testCase.id,
        runnerCase: testCase.runnerCase!,
        stdout: suiteResult.stdout ?? '',
      });
    cases.push({
      testCase,
      result: suiteResult,
      passed,
      verdict: program.ok ? verdictForRun(suiteResult, passed) : 'compile-error',
    });
    suiteDurationMs = cases.reduce((total, item) => total + item.result.timeMs, 0);
    onProgress({
      cases: [...cases],
      total: canonicalCases.length,
      durationMs: suiteDurationMs,
      measurement: 'per-case',
    });
  }
  return { kind: 'done', cases, durationMs: suiteDurationMs };
}
