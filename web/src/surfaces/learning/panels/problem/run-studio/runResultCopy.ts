import { RUN_VERDICT_HINTS, RUN_VERDICT_LABELS, type RunVerdict } from '@/lib/run/runVerdict';
import type { RunConsoleStateKind, RunTrioOutcome } from './RunCaseConsole';
import {
  displayOutput,
  isHiddenCase,
  isShapeOnlyCase,
  oneLineIfShort,
  type RunTestCase,
} from './runStudioShared';

/** The state line for one settled single run: the verdict, said once. */
export function singleRunState(
  verdict: RunVerdict | null,
  outputMatches: boolean | null,
  ownExpected = '',
): { kind: RunConsoleStateKind; title: string; detail?: string } {
  if (!verdict) {
    return {
      kind: 'ran',
      title: 'Run completed',
      detail: ownExpected.trim()
        ? 'Compared with the output you expected. Your own testcases are never graded.'
        : 'No automatic check can verify this answer.',
    };
  }
  if (verdict === 'accepted') {
    // One matching example is "Case passed", never "Accepted": the suite makes
    // that claim. An ungraded example ran, and nothing more.
    return outputMatches === true
      ? { kind: 'passed', title: 'Case passed', detail: RUN_VERDICT_HINTS.accepted }
      : {
          kind: 'ran',
          title: 'Ran — not graded',
          detail: 'No automatic check covers this input. Compare your output with the outcome.',
        };
  }
  const kind: RunConsoleStateKind =
    verdict === 'compile-error'
      ? 'compile-error'
      : verdict === 'wrong-answer'
        ? 'wrong-answer'
        : verdict === 'internal-error'
          ? 'unavailable'
          : 'runtime-error';
  return { kind, title: RUN_VERDICT_LABELS[verdict], detail: RUN_VERDICT_HINTS[verdict] };
}

/**
 * What the selected case should produce, or why that is not shown. A withheld
 * example carries no `expected` here by construction, and a derived hidden case
 * is never selectable — so the held-out branch only ever explains.
 */
export function trioFor(selectedCase: RunTestCase | null, ownExpected: string): RunTrioOutcome {
  if (!selectedCase) {
    const text = ownExpected.trim();
    if (text) return { kind: 'value', label: 'You expected', text };
    return {
      kind: 'none',
      text: 'Your own input is run, never graded — there is no expected value to compare.',
    };
  }
  if (isHiddenCase(selectedCase)) {
    return {
      kind: 'held-out',
      reason:
        'Run all grades this example against a hidden expected result, so this pane does not repeat it. The problem panel shows its worked outcome.',
    };
  }
  if (isShapeOnlyCase(selectedCase)) {
    return {
      kind: 'none',
      text: 'This case checks output shape only. It cannot verify a correct answer.',
    };
  }
  if (selectedCase.expected !== undefined) {
    return {
      kind: 'value',
      label: 'Expected result',
      text: oneLineIfShort(displayOutput(selectedCase.expected)),
    };
  }
  if (selectedCase.workedOutcome !== undefined) {
    return {
      kind: 'value',
      label: 'Worked-example outcome',
      text: oneLineIfShort(displayOutput(selectedCase.workedOutcome)),
    };
  }
  return { kind: 'none', text: 'No automatic check is available for this example.' };
}
