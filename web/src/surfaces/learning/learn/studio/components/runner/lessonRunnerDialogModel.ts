/**
 * Pure decisions behind the "Edit & Run" dialog chrome — why Run is disabled, what the
 * status pill says and which output is on screen. Kept free of React so these rules are
 * unit-testable on their own.
 */

import type { RunResult } from '@/lib/run';
import { RUN_PLAN_PENDING, RUN_PLAN_UNCONFIRMED } from './runMeter';
import { lessonRunOutputMatches } from '@/lib/run/runnerOutputMatch';
import {
  outcomeLabel,
  outcomeTone,
  runOutcomeOf,
  type RunHistoryEntry,
  type RunOutcome,
} from './lessonRunnerModel';

export interface RunAvailabilityInput {
  runnerAvailable: boolean;
  languageDisabledReason: string;
  /** False for in-browser languages, which never touch the sandbox or the wallet. */
  chargesSandbox: boolean;
  planUnconfirmed: boolean;
  planPending: boolean;
  walletPending: boolean;
  emptyDraft: boolean;
}

/** The reason Run cannot happen right now, most fundamental first; null when it can. */
export function runDisabledReason(input: RunAvailabilityInput): string | null {
  if (!input.runnerAvailable) return input.languageDisabledReason;
  if (input.chargesSandbox) {
    if (input.planUnconfirmed) return RUN_PLAN_UNCONFIRMED;
    if (input.planPending) return RUN_PLAN_PENDING;
    if (input.walletPending) return 'Checking your tokens…';
  }
  if (input.emptyDraft) return 'Add code before running this snippet.';
  return null;
}

/** ⌘⇧D repeats the function last stepped through, as long as it still exists. */
export function pickDefaultTraceable(
  traceable: readonly string[],
  lastTraced: string | null,
): string | null {
  return (lastTraced && traceable.includes(lastTraced) ? lastTraced : traceable[0]) ?? null;
}

export interface ActiveRunView {
  stdout: string;
  stderr: string;
  error: string | undefined;
  ok: boolean;
  timeMs: number;
  engine: string | undefined;
  exitCode: number | null;
}

/** The run whose output fills the pane: a replayed history entry wins over the live result. */
export function activeRunView(
  replay: RunHistoryEntry | null,
  result: RunResult | null,
): ActiveRunView {
  if (replay) {
    return {
      stdout: replay.stdout,
      stderr: replay.stderr,
      error: replay.error,
      ok: replay.outcome === 'pass' || replay.outcome === 'fail',
      timeMs: replay.timeMs,
      engine: replay.engine,
      exitCode: replay.exitCode,
    };
  }
  return {
    stdout: result?.stdout ?? '',
    stderr: result?.stderr ?? '',
    error: result?.error,
    ok: result?.ok ?? false,
    timeMs: result?.timeMs ?? 0,
    engine: result?.engine,
    exitCode: result?.exitCode ?? null,
  };
}

/** Expected-stdout verdict for a settled run; null when there is nothing to compare. */
export function expectedOutputMatch(
  expectedStdout: string | undefined,
  ok: boolean,
  error: string | undefined,
  stdout: string,
): boolean | null {
  if (expectedStdout === undefined || !ok || error) return null;
  return lessonRunOutputMatches(stdout, expectedStdout);
}

/**
 * Status pill text and tone. While a trace is on screen the settled result belongs to the
 * instrumented program, so its expected-output verdict would be nonsense — the tracer owns it.
 */
export function runnerStatus(input: {
  running: boolean;
  debugging: boolean;
  outcome: RunOutcome | null;
  hasExpectation: boolean;
}): { label: string; tone: 'good' | 'bad' | 'neutral' } {
  if (input.running) return { label: 'Running', tone: 'neutral' };
  if (input.debugging) return { label: 'Step trace', tone: 'neutral' };
  if (input.outcome) {
    return {
      label: outcomeLabel(input.outcome, input.hasExpectation),
      tone: outcomeTone(input.outcome),
    };
  }
  return { label: 'Ready', tone: 'neutral' };
}

/** The history row recorded for one finished (non-trace) run. */
export function runHistoryEntryOf(
  result: RunResult,
  context: {
    id: string;
    at: number;
    code: string;
    stdin: string;
    expectedStdout?: string | undefined;
  },
): RunHistoryEntry {
  const match = expectedOutputMatch(context.expectedStdout, result.ok, result.error, result.stdout);
  return {
    id: context.id,
    outcome: runOutcomeOf(result, match),
    timeMs: result.timeMs,
    engine: result.engine,
    exitCode: result.exitCode,
    at: context.at,
    code: context.code,
    stdin: context.stdin,
    stdout: result.stdout,
    stderr: result.stderr,
    ...(result.error ? { error: result.error } : {}),
    ...(context.expectedStdout !== undefined ? { expectedStdout: context.expectedStdout } : {}),
    checked: context.expectedStdout !== undefined,
  };
}
