import type { MutableRefObject } from 'react';
import type { RunResult } from '@/lib/run';
import type { RunTestCase, SuiteReport } from './runStudioShared';

export interface UseRunStudioActionsOptions {
  itemId: string;
  pattern?: string | undefined;
  itemTitle: string;
  active: number;
  lang: string;
  reference: string;
  runnable: boolean;
  /** False for a locked viewer: no run, trace, editor, or drill workspace. */
  practiceAllowed: boolean;
  /**
   * False while entitlements are still in flight. Distinguishes "not allowed"
   * from "not known yet" for the destructive URL rewrite below.
   */
  practiceSettled: boolean;
  debugSupported: boolean;
  canonicalSuiteCurrent: boolean;
  suiteRunning: boolean;
  /** Seconds the runner asked us to wait; Run stays inert until it reaches 0. */
  cooldownSeconds: number;
  result: RunResult | null;
  suiteReport: SuiteReport | null;
  selectedCase: RunTestCase | null;
  selectedInputText: string;
  prepared: { ok: true; program: { source: string; stdin: string } } | { ok: false; error: string };
  draftRef: MutableRefObject<string>;
  independentModeRef: MutableRefObject<boolean>;
  runningRef: MutableRefObject<boolean>;
  expectedProfileId?: string;
  run: (args: {
    code: string;
    lang: string;
    stdin: string;
    meterProblemId?: string;
    expectedProfileId?: string;
  }) => void;
  beginSingleRun: (selectedCase: RunTestCase | null, independent: boolean) => void;
  triggerRunAll: () => void | Promise<void>;
  /**
   * Asked before a single run starts. Returning false cancels it: the host is
   * already showing why (an empty token wallet), and a run nobody can pay for
   * must not reach the sandbox to find that out. ⌘↵ lands here too, which is
   * the whole reason this lives in the hook and not on the toolbar button.
   */
  requestRun?: () => boolean;
  debugRecord: () => void;
  debugReset: () => void;
  debugCurrentStepLine: number | undefined;
  setWarning: (value: string | null) => void;
  /** Any answer-bearing assist permanently invalidates the current recall attempt. */
  onAnswerReveal?: () => void;
  onLockedPractice?: () => void;
}

export function formatRunOutputText(
  result: RunResult | null,
  suiteReport: SuiteReport | null,
): string {
  const perCase = suiteReport?.measurement === 'per-case';
  const suiteText = suiteReport?.cases
    .map(
      ({ testCase, result: suiteResult, passed }) =>
        `${passed ? 'PASS' : 'FAIL'} ${testCase.label}${
          perCase ? ` · ${Math.round(suiteResult.timeMs)}ms` : ''
        }${suiteResult.stdout ? `\n${suiteResult.stdout.trim()}` : ''}${
          suiteResult.stderr ? `\n${suiteResult.stderr.trim()}` : ''
        }`,
    )
    .join('\n\n');
  const singleText = result
    ? [
        result.stdout && `stdout\n${result.stdout.trim()}`,
        result.stderr && `stderr\n${result.stderr.trim()}`,
        result.error && `error\n${result.error}`,
      ]
        .filter(Boolean)
        .join('\n\n')
    : '';
  return suiteText || singleText;
}
