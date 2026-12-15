import { runnerCaseOutputMatches } from '@/lib/run/runnerOutputMatch';
import type { AiCoachTestEvidence } from '@/surfaces/learning/learn/ai/AiCoachPanel';
import type { RunResult } from '@/lib/run';
import { diffLines } from './lineDiff';
import {
  isShapeOnlyCase,
  suiteCheckedNothing,
  suiteHasOnlyShapeChecks,
  suiteIsAccepted,
  type RunTestCase,
  type SuiteReport,
} from './runStudioShared';
import type { ReferencePeekTab } from './ReferencePeek';
import { RUN_VERDICT_LABELS, type RunVerdict } from '@/lib/run/runVerdict';

export function actualOutputForResult(result: RunResult | null): string {
  return result?.stdout || result?.stderr || result?.error || '';
}

export function matchOutputForResult(result: RunResult | null): string {
  return result?.stdout ?? '';
}

export function outputMatchesForCase(
  result: RunResult | null,
  selectedCase: RunTestCase | null,
): boolean | null {
  const matchOutput = matchOutputForResult(result);
  if (!result?.ok || !selectedCase?.runnerCase) return null;
  const matches = runnerCaseOutputMatches(matchOutput, selectedCase.runnerCase);
  return matches && isShapeOnlyCase(selectedCase) ? null : matches;
}

export function buildLineDecorations(options: {
  draft: string;
  reference: string;
  referenceOpen: boolean;
  referenceTab: ReferencePeekTab;
  /** Missing or extra spaces stay out of the diff. Defaults to on. */
  ignoreSpaces?: boolean;
  /** Missing or extra line breaks stay out of the diff. Defaults to on. */
  ignoreNewlines?: boolean;
  debugMode: boolean;
  debugStatus: string;
  debugLine: number | undefined;
}): { referenceDiff: ReturnType<typeof diffLines> | null; lineDecorations?: Map<number, string> } {
  const referenceDiff =
    options.referenceOpen && options.referenceTab === 'diff'
      ? diffLines(options.draft, options.reference, {
          ignoreSpaces: options.ignoreSpaces !== false,
          ignoreNewlines: options.ignoreNewlines !== false,
        })
      : null;
  const map = new Map<number, string>();
  if (referenceDiff) {
    for (const line of referenceDiff.draftChanged) map.set(line, 'cm-diff-changed');
  }
  if (options.debugMode && options.debugStatus === 'ready' && options.debugLine) {
    map.set(options.debugLine, 'cm-run-debug-line');
  }
  return {
    referenceDiff,
    ...(map.size > 0 ? { lineDecorations: map } : {}),
  };
}

export function buildResultStatus(options: {
  suiteRunning: boolean;
  suiteReport: SuiteReport | null;
  canonicalCaseCount: number;
  running: boolean;
  result: RunResult | null;
  verdict: RunVerdict | null;
}): string {
  const suitePassedCount = options.suiteReport?.cases.filter((item) => item.passed).length ?? 0;
  if (options.suiteRunning) {
    return `Running ${Math.min((options.suiteReport?.cases.length ?? 0) + 1, options.canonicalCaseCount)}/${options.canonicalCaseCount}`;
  }
  if (options.suiteReport) {
    // A suite whose every case accepts any output has not judged anything, so
    // "2/2 passed" is a claim it cannot make. Say what actually happened.
    if (suiteCheckedNothing(options.suiteReport)) return 'Ran — output not checked';
    if (suiteHasOnlyShapeChecks(options.suiteReport)) {
      return `${suitePassedCount}/${options.suiteReport.total} returned`;
    }
    return `${suitePassedCount}/${options.suiteReport.total} passed`;
  }
  if (options.running) return 'Running';
  if (!options.result) return 'Ready';
  if (!options.verdict) return 'Run completed';
  // One example matching is not an acceptance. "Accepted" beside a single green
  // testcase reads as "solved", which is exactly the claim the suite exists to
  // make; the per-case verdict labels are otherwise the right words.
  return options.verdict === 'accepted' ? 'Case passed' : RUN_VERDICT_LABELS[options.verdict];
}

/**
 * Colour of the console's always-visible verdict pill. Only a whole suite that
 * ran clean earns the good tone — a single matching example never does, for the
 * same reason `buildResultStatus` refuses to call it "Accepted".
 */
export function consoleToneFor(options: {
  suiteRunning: boolean;
  running: boolean;
  suiteReport: SuiteReport | null;
  result: RunResult | null;
  verdict: RunVerdict | null;
  outputMatches: boolean | null;
}): 'idle' | 'busy' | 'ok' | 'bad' {
  if (options.suiteRunning || options.running) return 'busy';
  if (options.suiteReport) {
    const failed = options.suiteReport.cases.filter((item) => !item.passed).length;
    if (failed > 0) return 'bad';
    // Neutral, not green: a suite that checked nothing has not earned the tone
    // that means "this is right".
    if (suiteCheckedNothing(options.suiteReport)) return 'idle';
    return options.suiteReport.cases.length === options.suiteReport.total ? 'ok' : 'idle';
  }
  if (!options.result) return 'idle';
  if (options.verdict && options.verdict !== 'accepted') return 'bad';
  if (options.outputMatches === false) return 'bad';
  return options.outputMatches === true ? 'ok' : 'idle';
}

export function buildTestEvidence(options: {
  suiteRunning: boolean;
  running: boolean;
  suiteReport: SuiteReport | null;
  result: RunResult | null;
  selectedCase: RunTestCase | null;
  matchOutput: string;
  passedCaseIds: ReadonlySet<string>;
  /** Everything the judge grades, held-out cases included. */
  gradedCases: RunTestCase[];
  canonicalCaseCount: number;
}): AiCoachTestEvidence {
  const suiteFailedCount = options.suiteReport?.cases.filter((item) => !item.passed).length ?? 0;
  const latest: AiCoachTestEvidence['latest'] =
    options.suiteRunning || options.running
      ? 'idle'
      : options.suiteReport
        ? suiteIsAccepted(options.suiteReport)
          ? 'passed'
          : suiteHasOnlyShapeChecks(options.suiteReport) && suiteFailedCount === 0
            ? 'unverified'
            : 'failed'
        : !options.result
          ? 'idle'
          : !options.selectedCase?.runnerCase
            ? 'unverified'
            : options.result.error
              ? 'error'
              : options.result.ok &&
                  runnerCaseOutputMatches(options.matchOutput, options.selectedCase.runnerCase)
                ? isShapeOnlyCase(options.selectedCase)
                  ? 'unverified'
                  : 'passed'
                : 'failed';

  return {
    passed: [...options.passedCaseIds].filter((id) =>
      options.gradedCases.some(
        (testCase) =>
          testCase.id === id && testCase.runnerCase !== undefined && !isShapeOnlyCase(testCase),
      ),
    ).length,
    total: options.canonicalCaseCount,
    latest,
  };
}
