/**
 * Pure decisions behind the Scratch run console: which case rows a scratch
 * shows, how the selected row becomes a program, and what state a settled run
 * puts on screen. Kept free of React so identity and preparation are testable.
 */

import {
  buildRunnableProgram,
  parseRunnableInput,
  formatRunnableInput,
} from '@/lib/run/runnerHarness';
import {
  prepareSnippetRun,
  snippetUsesHarness,
  type PreparedSnippetRun,
} from '@/lib/run/snippetRun';
import { normalizeRunLang, type RunResult } from '@/lib/run/runnerTypes';
import type { ScratchExample, ScratchSnippetBinding } from '@/store/persistence/multiScratchStore';
import type {
  RunCaseRowModel,
  RunCaseStatus,
  RunConsoleStateKind,
} from '@/surfaces/learning/panels/problem/run-studio/RunCaseConsole';
import { RUN_VERDICT_LABELS, verdictForRun, type RunVerdict } from '@/lib/run/runVerdict';

export const SCRATCH_CUSTOM_CASE_ID = 'scratch-custom';
const SCRATCH_SAMPLE_CASE_ID = 'scratch-sample';

/** A published example of the scratch's problem — never one of its held-out cases. */
export interface ScratchProblemExample {
  id: string;
  label: string;
  detail?: string | undefined;
  input: unknown;
  /** Course programs consume text directly, including its trailing newline. */
  stdin?: string | undefined;
  /** The worked outcome the problem panel publishes; absent for a withheld sample. */
  workedOutcome?: string | undefined;
  /** The published expected output the Run page checks this example against. */
  expected?: string | undefined;
}

export interface ScratchConsoleCase {
  id: string;
  label: string;
  detail?: string | undefined;
  /** `custom` is the learner's own input; the rest are examples, none of them a judge. */
  source: 'custom' | 'sample' | 'imported' | 'problem';
  /** What the run reads: stdin for a program, JSON arguments for a solution helper. */
  stdin: string;
  /** Structured arguments: the row runs through the Run studio's builder. */
  args?: { value: unknown } | undefined;
  /** The authored expected stdout. Only a lesson sample is compared, as the dialog did. */
  expectedStdout?: string | undefined;
  /** Shown beside the output, never graded. */
  outcome?: { label: string; text: string } | undefined;
  /** Why no outcome is shown, when the row has one to withhold. */
  outcomeNote?: string | undefined;
}

/**
 * Imports saved before the parameter parser learned Java/C-style lists keyed
 * arguments by the whole declaration (`"int[] nums"`); the harness matches bare
 * names, so the type prefix is dropped.
 */
function bareArgumentKeys(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const entries = Object.entries(value as Record<string, unknown>);
  if (!entries.some(([key]) => /\s/.test(key.trim()))) return value;
  return Object.fromEntries(
    entries.map(([key, entry]) => [
      key
        .trim()
        .split(/[\s\]>]+/)
        .pop() || key,
      entry,
    ]),
  );
}

/**
 * Case rows for one scratch, in Run-page order: the lesson's own sample, the
 * imported examples, the problem's published examples, then the learner's input.
 */
export function scratchConsoleCases(input: {
  snippet?: ScratchSnippetBinding | undefined;
  examples?: readonly ScratchExample[] | undefined;
  problemExamples?: readonly ScratchProblemExample[] | undefined;
  customStdin: string;
}): ScratchConsoleCase[] {
  const cases: ScratchConsoleCase[] = [];
  const { snippet } = input;
  if (snippet && (snippet.stdin !== undefined || snippet.expectedStdout !== undefined)) {
    cases.push({
      id: SCRATCH_SAMPLE_CASE_ID,
      label: 'Sample',
      detail: 'From the lesson',
      source: 'sample',
      stdin: snippet.stdin ?? '',
      ...(snippet.expectedStdout !== undefined
        ? {
            expectedStdout: snippet.expectedStdout,
            outcome: { label: 'Expected stdout', text: snippet.expectedStdout || 'No output' },
          }
        : {}),
    });
  }
  for (const example of input.examples ?? []) {
    const parsed = parseRunnableInput(example.input);
    const value = parsed.ok ? bareArgumentKeys(parsed.value) : undefined;
    cases.push({
      id: `imported-${example.id}`,
      label: example.label,
      detail: 'Imported example',
      source: 'imported',
      stdin: parsed.ok && value !== parsed.value ? JSON.stringify(value) : example.input,
      ...(parsed.ok && example.input.trim() !== '' ? { args: { value } } : {}),
      ...(example.expected
        ? { outcome: { label: 'Expected (from your import)', text: example.expected } }
        : {}),
    });
  }
  for (const example of input.problemExamples ?? []) {
    cases.push({
      id: `problem-${example.id}`,
      label: example.label,
      detail: example.detail,
      source: 'problem',
      stdin: example.stdin ?? formatRunnableInput(example.input),
      ...(example.stdin === undefined ? { args: { value: example.input } } : {}),
      ...(example.workedOutcome !== undefined
        ? { outcome: { label: 'Worked outcome', text: example.workedOutcome } }
        : example.expected !== undefined
          ? { outcome: { label: 'Expected output', text: example.expected } }
          : {
              outcomeNote:
                'This example’s expected result is checked on the Run page, so Scratch does not repeat it.',
            }),
    });
  }
  cases.push({
    id: SCRATCH_CUSTOM_CASE_ID,
    label: 'Your input',
    detail: 'Not an official case',
    source: 'custom',
    stdin: input.customStdin,
  });
  return cases;
}

/**
 * The program for one row. Structured example arguments go through the same
 * builder the Run studio uses for a case; everything else is `prepareSnippetRun`
 * (a complete program runs as written, a Go/Java helper gets the shared harness).
 * A complete Go/Java program reads its example on stdin instead of being wrapped.
 */
export function prepareScratchRun(
  draft: string,
  lang: string,
  kase: Pick<ScratchConsoleCase, 'args' | 'stdin'>,
): PreparedSnippetRun {
  const normalized = normalizeRunLang(lang);
  const compiledEntrypoint = normalized === 'go' || normalized === 'java';
  if (kase.args && (!compiledEntrypoint || snippetUsesHarness(draft, lang))) {
    const built = buildRunnableProgram(draft, lang, kase.args.value);
    if (!built.ok) return { ok: false, error: built.error };
    return {
      ok: true,
      code: built.program.source,
      stdin: built.program.stdin,
      harnessed: true,
      entrypoint: built.program.entrypoint,
    };
  }
  return prepareSnippetRun(draft, lang, kase.stdin);
}

/** Row status after a settled run: only a compared sample earns pass or fail. */
export function scratchCaseStatus(result: RunResult, expectedMatch: boolean | null): RunCaseStatus {
  if (result.error || !result.ok) return 'failed';
  if (expectedMatch === true) return 'passed';
  if (expectedMatch === false) return 'failed';
  return 'ran';
}

export function scratchCaseRows(
  cases: readonly ScratchConsoleCase[],
  statuses: Readonly<Record<string, RunCaseStatus>>,
  running: { caseId: string | null },
): RunCaseRowModel[] {
  return cases.map((kase) => ({
    id: kase.id,
    label: kase.label,
    detail: kase.detail,
    kind: kase.source === 'custom' ? 'custom' : 'example',
    status: running.caseId === kase.id ? 'running' : (statuses[kase.id] ?? 'idle'),
  }));
}

export interface ScratchConsoleStateView {
  kind: RunConsoleStateKind;
  title: string;
  verdict: RunVerdict | null;
}

/** The quiet state line for a settled run, using the Run stage's verdict names. */
export function scratchSettledState(
  result: RunResult,
  expectedMatch: boolean | null,
): ScratchConsoleStateView {
  const verdict = verdictForRun(result, expectedMatch);
  switch (verdict) {
    case 'accepted':
      return { kind: 'passed', title: 'Output matched the expected stdout', verdict };
    case 'wrong-answer':
      return { kind: 'wrong-answer', title: 'Output differs from the expected stdout', verdict };
    case 'compile-error':
      return { kind: 'compile-error', title: RUN_VERDICT_LABELS[verdict], verdict };
    case 'runtime-error':
    case 'time-limit-exceeded':
      return { kind: 'runtime-error', title: RUN_VERDICT_LABELS[verdict], verdict };
    case 'internal-error':
      return { kind: 'unavailable', title: RUN_VERDICT_LABELS[verdict], verdict };
    default:
      // Ran cleanly with nothing to compare against: practice, not a pass.
      return { kind: 'ran', title: 'Ran — nothing to check this output against', verdict };
  }
}
