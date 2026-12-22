import { formatRunnableInput, type RunResult } from '@/lib/run';
import type { RunnerCase } from '@/core/types';
import type { RunVerdict } from '@/lib/run/runVerdict';

export const CUSTOM_CASE_ID = '__custom__';

/**
 * `sample` cases are the published examples: input and expected output are shown.
 * `hidden` cases are graded on a derived input this product never renders.
 * `withheld` cases are published examples this pane simply stops repeating the
 * expectation for — the input is a visible tab and the problem panel still prints
 * the example's outcome, so nothing may call them secret. See lib/run/judgeCases.
 */
type CaseVisibility = 'sample' | 'hidden' | 'withheld';

export interface RunTestCase {
  id: string;
  label: string;
  detail: string;
  input: unknown;
  /** Defaults to `sample`; a hidden case must never carry `expected`. */
  visibility?: CaseVisibility;
  /** Learner-facing visual outcome. Never used as a runner assertion. */
  workedOutcome?: unknown;
  /** Authored executable policy. This is the only source of pass/fail truth. */
  runnerCase?: RunnerCase;
  /** Readable projection of runnerCase for the UI. */
  expected?: unknown;
}

/** True whenever the expected value must not be rendered for this case. */
export function isHiddenCase(testCase: RunTestCase): boolean {
  return testCase.visibility === 'hidden' || testCase.visibility === 'withheld';
}

/** A case whose input — and whose published outcome — the learner can still see. */
export function isWithheldCase(testCase: RunTestCase): boolean {
  return testCase.visibility === 'withheld';
}

/**
 * A `predicate` comparator only asserts the SHAPE of the answer ("any non-empty
 * value"), because the problem admits many correct answers and no expectation can
 * be pinned down. It is sound — a correct solution never fails it — but a wrong
 * answer of the right shape passes it, so it must not stand as evidence that the
 * problem was solved. See generate-runner-cases.mts (MULTI_VALID_SKIP).
 */
export function isShapeOnlyCase(testCase: RunTestCase): boolean {
  return testCase.runnerCase?.comparator.kind === 'predicate';
}

/** A suite containing only predicate checks cannot confirm a correct answer. */
export function suiteHasOnlyShapeChecks(report: SuiteReport | null): boolean {
  return (
    report !== null &&
    report.cases.length > 0 &&
    report.cases.every(
      (suiteCase) =>
        suiteCase.testCase.runnerCase !== undefined && isShapeOnlyCase(suiteCase.testCase),
    )
  );
}

/** Graded cases strong enough to attest completion; a shape check proves too little. */
export function attestingCases(cases: readonly RunTestCase[]): RunTestCase[] {
  return cases.filter(
    (testCase) => testCase.runnerCase !== undefined && !isShapeOnlyCase(testCase),
  );
}

export interface SuiteCaseResult {
  testCase: RunTestCase;
  result: RunResult;
  passed: boolean;
  /** Why it failed — a kill, a crash and a wrong answer are different lessons. */
  verdict: RunVerdict | null;
}

export interface SuiteReport {
  cases: SuiteCaseResult[];
  total: number;
  durationMs: number;
  /**
   * How `durationMs` was obtained. `suite-total` means the whole suite ran as one
   * program and only the combined wall time is real — there is no per-case number
   * to show. `per-case` means each case was measured on its own request.
   */
  measurement: 'per-case' | 'suite-total';
}

/**
 * Did this report earn the word "accepted"? Only a COMPLETE suite that passed
 * every case and contained at least one real expectation. A run the code runner
 * cut short reports zero failures as well, and a suite of nothing but shape checks
 * proves nothing — neither may be treated as a solve or compared with other
 * people's accepted submissions.
 */
export function suiteIsAccepted(report: SuiteReport | null): boolean {
  if (!report || report.cases.length === 0 || report.cases.length !== report.total) return false;
  if (report.cases.some((suiteCase) => !suiteCase.passed)) return false;
  return attestingCases(report.cases.map((suiteCase) => suiteCase.testCase)).length > 0;
}

/**
 * True when a finished suite checked nothing about the output.
 *
 * Nine problems grade entirely with the `any-json` predicate — deliberately, as
 * the weakest sound check for a question with many valid answers. Every case
 * then "passes" for any program that prints valid JSON, so `print(0)` on
 * serialize-and-deserialize reported 2/2 passed in green. Nothing is minted
 * server-side (attestingCases already refuses to attest a predicate-only suite),
 * but the console still told the learner their wrong answer was right.
 */
export function suiteCheckedNothing(report: SuiteReport | null): boolean {
  if (!report || report.cases.length === 0 || report.cases.length !== report.total) return false;
  if (report.cases.some((suiteCase) => !suiteCase.passed)) return false;
  // Deliberately narrower than `attestingCases().length === 0`: a case with no
  // runnerCase at all is an example the suite compared some other way, and it is
  // not this function's business. This is only about a suite where every graded
  // case is a predicate — the comparator that accepts anything.
  return suiteHasOnlyShapeChecks(report);
}

export function displayOutput(value: unknown): string {
  if (typeof value === 'string') return value.trim() || 'Not provided';
  return value === undefined ? 'Not provided' : formatRunnableInput(value);
}

export function runnerCaseDisplayExpected(runnerCase: RunnerCase): unknown {
  switch (runnerCase.comparator.kind) {
    case 'exact':
    case 'unordered':
      return runnerCase.comparator.expected;
    case 'one-of':
      return `One of: ${runnerCase.comparator.options.map(formatRunnableInput).join(' | ')}`;
    case 'topological':
      return 'Any valid topological order';
    case 'predicate':
      if (runnerCase.comparator.predicate === 'non-empty') return 'Any non-empty value';
      if (runnerCase.comparator.predicate === 'any-json') return 'Any value';
      return `A ${runnerCase.comparator.predicate} boolean`;
  }
}

/** The largest visible example of a suite: it scales best, and its shape decides what grows. */
export function largestVisibleInput(report: SuiteReport | null | undefined): unknown {
  let best: { input: unknown; size: number } | null = null;
  for (const suiteCase of report?.cases ?? []) {
    if (isHiddenCase(suiteCase.testCase)) continue;
    const size = JSON.stringify(suiteCase.testCase.input ?? null)?.length ?? 0;
    if (!best || size > best.size) best = { input: suiteCase.testCase.input, size };
  }
  return best?.input;
}

/** JSON on one line; anything else unchanged. */
export function compactJson(text: string): string {
  const trimmed = text.trim();
  try {
    return JSON.stringify(JSON.parse(trimmed));
  } catch {
    return trimmed;
  }
}

/** `[2,4]` over four lines pushes the output it is compared with out of view. */
export function oneLineIfShort(text: string): string {
  const line = compactJson(text);
  return line.length <= 72 ? line : text;
}
