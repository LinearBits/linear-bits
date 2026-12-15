import { memo, useCallback, useMemo } from 'react';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { Check, Copy, EyeOff, Loader2, TriangleAlert, X } from 'lucide-react';
import type { RunResult } from '@/lib/run';
import type { SolutionReviewSectionProps } from '@/surfaces/learning/learn/review';
import type { Item } from '@/content';
import { exactMismatchSides } from '@/lib/run/runnerOutputMatch';
import { firstMismatch } from './outputDiff';
import { OutputMismatchCard } from './OutputMismatchCard';
import {
  RUN_CASE_KIND_LABEL,
  RunCaseTrio,
  RunConsoleState,
  RunSuiteScore,
  type RunConsoleStateKind,
  type RunTrioOutcome,
} from './RunCaseConsole';
import { suitePerformanceNote } from './suitePerformance';
import {
  displayOutput,
  isHiddenCase,
  isShapeOnlyCase,
  isWithheldCase,
  suiteHasOnlyShapeChecks,
  suiteIsAccepted,
  type RunTestCase,
  type SuiteReport,
} from './runStudioShared';
import { cn, CTRL_BTN, nodeText } from './runStudioStyles';
import { firstDiagnosticLine, remapCompilerLines } from './compilerLines';
import { useRuntimePercentile } from './useRuntimePercentile';
import { RunSolutionInsight } from './RunSolutionInsight';
import { PostSolveBar } from './PostSolveTools';
import { QuickLogMistakeButton } from '@/components/shared/QuickLogMistakeButton';
import { createMistakeJournalEntry } from '@/platform/api/learningMistakeApi';
import { RUN_VERDICT_HINTS, RUN_VERDICT_LABELS, type RunVerdict } from '@/lib/run/runVerdict';
import type { TrustedVerificationState } from './useRunStudioController';

/**
 * How this submission's runtime compares with everyone else's.
 *
 * The number is the server's, never this client's: with no server tier the note
 * renders nothing rather than inventing a ranking. When the server has too few
 * accepted submissions to rank against it says so out loud — hiding the panel
 * would leave the learner to assume the comparison was simply unflattering.
 */
function RuntimePercentileNote({
  accepted,
  itemId,
  language,
  runtimeMs,
}: {
  accepted: boolean;
  itemId: string;
  language: string;
  runtimeMs: number;
}) {
  const state = useRuntimePercentile({ accepted, itemId, language, runtimeMs });
  if (state.kind === 'idle' || state.kind === 'unavailable') return null;

  const message =
    state.kind === 'loading'
      ? 'Comparing this runtime with learner-reported accepted submissions…'
      : state.kind === 'ranked'
        ? // The note above reports the slowest single case when the suite was
          // measured per case, so it is not always the number that was ranked.
          // Naming the ranked quantity is the only wording true in both modes.
          `At least as fast as ${state.percentile}% of ${state.sampleSize.toLocaleString('en-US')} learner-reported accepted submissions. Ranked on the whole suite's end-to-end wall time, so it includes compile and network.`
        : `Not enough learner-reported accepted submissions yet to rank this runtime${
            state.sampleSize > 0
              ? ` — ${state.sampleSize.toLocaleString('en-US')} accepted so far${
                  state.required > 0 ? ` of the ${state.required} needed` : ''
                }`
              : ''
          }.`;

  return (
    // The suite has already been read by the time the server answers, so this
    // line arrives after the fact — announce it instead of letting it appear
    // silently below a report the learner has finished reading.
    <p className="tal-run__suite-perf" data-level="measured" aria-live="polite">
      {message}
    </p>
  );
}

/**
 * The right half of the testcase drawer: warnings, live suite progress, suite results,
 * or the latest single-run output with an expected-vs-actual mismatch pinpoint.
 */
export const RunResultsPane = memo(function RunResultsPane({
  warning,
  parseError,
  suiteRunning,
  suiteReport,
  verificationState = { status: 'idle' },
  canonicalCaseCount,
  running,
  runUnavailableReason,
  entrypoint,
  result,
  verdict,
  outputMatches,
  actualOutput,
  selectedCase,
  selectedInputText = '',
  omitInputCell = false,
  onSelectCase,
  compileLineOffset,
  onJumpToLine,
  item,
  language,
  solutionReview,
  referenceTime,
}: {
  warning: string | null;
  parseError: string | null;
  suiteRunning: boolean;
  suiteReport: SuiteReport | null;
  verificationState?: TrustedVerificationState;
  canonicalCaseCount: number;
  running: boolean;
  runUnavailableReason: string | null;
  entrypoint: string;
  result: RunResult | null;
  verdict: RunVerdict | null;
  outputMatches: boolean | null;
  actualOutput: string;
  selectedCase: RunTestCase | null;
  /** The JSON the next run uses for the selected case (or the custom input). */
  selectedInputText?: string;
  /** Omit the duplicate Input cell when the Input JSON editor pane is open beside Results. */
  omitInputCell?: boolean;
  /** Choosing a visible suite row selects that case in the console. */
  onSelectCase?: (id: string) => void;
  /** Lines the assembled program sits ahead of the editor buffer. */
  compileLineOffset: number;
  onJumpToLine: (line: number) => void;
  item: Item;
  /** Language the suite ran in; the server ranks runtimes per language. */
  language: string;
  /** Everything the post-accept review needs beyond the learner's own buffer. */
  solutionReview: SolutionReviewSectionProps;
  /** Published time bound for the method being solved; the accepted-run line compares against it. */
  referenceTime?: string | undefined;
}) {
  const suitePassedCount = suiteReport?.cases.filter((item) => item.passed).length ?? 0;
  const suiteFailedCount = suiteReport?.cases.filter((item) => !item.passed).length ?? 0;
  const performanceNote = useMemo(() => suitePerformanceNote(suiteReport), [suiteReport]);
  const shapeOnlyCount =
    suiteReport?.cases.filter((suiteCase) => isShapeOnlyCase(suiteCase.testCase)).length ?? 0;
  const onlyShapeChecks = suiteHasOnlyShapeChecks(suiteReport);
  // "Suite passed" is the one sentence here a learner reads as "solved", so it is
  // spent only on a report that earned it. A suite that was cut short (a Stop, or
  // a runner outage mid-way) reports zero failures too, and a suite of nothing but
  // shape checks reports all green while verifying nothing — neither is a pass.
  const accepted = suiteIsAccepted(suiteReport);
  const suiteSummary = !suiteReport
    ? null
    : suiteFailedCount > 0
      ? { label: 'Suite needs attention', result: 'bad' as const }
      : suiteReport.cases.length !== suiteReport.total
        ? { label: 'Suite stopped early', result: undefined }
        : accepted
          ? { label: 'Suite passed', result: 'ok' as const }
          : { label: 'Suite ran', result: undefined };

  const { copied: copiedTrace, copy: copyTrace } = useCopyFeedback(1500);
  const handleCopyTrace = useCallback(
    (text: string) => {
      void copyTrace(text);
    },
    [copyTrace],
  );

  const mismatch = useMemo(
    () =>
      outputMatches === false && selectedCase?.runnerCase?.comparator.kind === 'exact'
        ? (() => {
            const sides = exactMismatchSides(actualOutput, selectedCase.runnerCase.comparator);
            return firstMismatch(sides.actual, sides.expected);
          })()
        : null,
    [actualOutput, outputMatches, selectedCase],
  );

  // The runner compiles a harnessed program, so its line numbers are ahead of the
  // editor's. Remap them before the learner goes hunting for a line that isn't there.
  const stderrText = result?.stderr.trim() ?? '';
  const remappedStderr = useMemo(
    () => remapCompilerLines(stderrText, compileLineOffset),
    [compileLineOffset, stderrText],
  );
  const diagnosticLine = useMemo(
    () => (remappedStderr === stderrText ? null : firstDiagnosticLine(remappedStderr)),
    [remappedStderr, stderrText],
  );
  // The state line names the verdict once, so the cards below are labelled by
  // what they hold — stdout, stderr, the runner's own message — never again by
  // the verdict, which used to appear twice for a compile error.
  const resultState = result ? singleRunState(verdict, outputMatches) : null;
  const selectedTrio = useMemo(() => trioFor(selectedCase), [selectedCase]);
  const caseLabel = selectedCase?.label ?? 'Your input';
  const trioInput = useMemo(() => compactInput(selectedInputText), [selectedInputText]);

  return (
    <div className="tal-run__result-grid ws-scroll min-h-0 flex-1 overflow-auto p-2">
      {/* First, so the next steps after a solve are in view without scrolling. */}
      <PostSolveBar />
      {verificationState.status !== 'idle' ? (
        <p
          className={cn(
            'tal-run__message',
            (verificationState.status === 'unavailable' ||
              verificationState.status === 'rejected') &&
              'tal-run__message--warn',
          )}
          data-verification-state={verificationState.status}
          role="status"
          aria-live="polite"
        >
          {verificationState.status === 'verifying' ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : verificationState.status === 'verified' ? (
            <Check className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
          )}
          {verificationState.message}
        </p>
      ) : null}
      {warning ? (
        <p className="tal-run__message tal-run__message--warn">
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
          {warning}
        </p>
      ) : null}
      {!warning && parseError ? (
        <p className="tal-run__message tal-run__message--warn">
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
          {parseError}
        </p>
      ) : null}
      {suiteRunning ? (
        <RunConsoleState
          kind="running"
          // "example" was accurate when every graded case was a published one;
          // the count now includes held-out cases, which are not examples.
          // The fast path posts every case at once while this is still on
          // screen, so clamp: "case 6 of 5" is not a thing.
          title={`Running case ${Math.min(
            (suiteReport?.cases.length ?? 0) + 1,
            Math.max(canonicalCaseCount, 1),
          )} of ${canonicalCaseCount}…`}
        />
      ) : suiteReport && suiteSummary ? (
        <div className="tal-run__suite-results" role="group" aria-label="Test suite results">
          <div className="tal-run__suite-summary" data-result={suiteSummary.result}>
            <span>
              {suiteSummary.result === 'ok' ? (
                <Check className="h-4 w-4" />
              ) : (
                <TriangleAlert className="h-4 w-4" />
              )}
              {suiteSummary.label}
            </span>
            <strong>
              {suitePassedCount}/{suiteReport.total}
              {onlyShapeChecks ? ' returned' : null}
            </strong>
          </div>
          <RunSuiteScore
            passed={suitePassedCount}
            failed={suiteFailedCount}
            notRun={Math.max(suiteReport.total - suiteReport.cases.length, 0)}
            graded={!onlyShapeChecks}
          />
          {suiteFailedCount > 0 ? (
            <div className="my-1.5 flex items-center justify-end">
              <QuickLogMistakeButton
                sourceKind="problem"
                itemId={item.id}
                defaultTitle={item.title || item.id}
                defaultRootCause="logic_bug"
                promptExcerpt={`${suiteFailedCount} failing test cases out of ${suiteReport.total}`}
                className={cn(CTRL_BTN, nodeText['2xs'])}
                label="Log failed run to Mistake Journal"
                onSubmit={createMistakeJournalEntry}
              />
            </div>
          ) : null}
          {/* The count alone does not say why it is short of the total. */}
          {suiteReport.cases.length !== suiteReport.total ? (
            <RunConsoleState
              kind="stopped"
              title="Stopped early"
              detail={`${suiteReport.cases.length} of ${suiteReport.total} cases ran before the suite stopped. The rest were never attempted, so this tells you nothing about them.`}
            />
          ) : null}
          <ol>
            {suiteReport.cases.map((suiteCase) => {
              const hidden = isHiddenCase(suiteCase.testCase);
              const secret = suiteCase.testCase.visibility === 'hidden';
              const shapeAccepted = suiteCase.passed && isShapeOnlyCase(suiteCase.testCase);
              const kind = hidden ? 'held-out' : 'check';
              const rowLabel = (
                <>
                  {suiteCase.passed ? (
                    <Check className="h-3 w-3" aria-hidden />
                  ) : (
                    <X className="h-3 w-3" aria-hidden />
                  )}
                  {hidden ? <EyeOff className="h-3 w-3" aria-hidden /> : null}
                  {/* A tick, a cross and a colour are not the only thing
                      saying whether this case passed. */}
                  <span className="sr-only">
                    {shapeAccepted ? 'Returned: ' : suiteCase.passed ? 'Passed: ' : 'Failed: '}
                    {hidden ? 'held-out case, ' : ''}
                  </span>
                  {suiteCase.testCase.label}
                  <em className="tal-run__case-kind" data-kind={kind}>
                    {RUN_CASE_KIND_LABEL[kind]}
                  </em>
                </>
              );
              // A derived held-out case is never a selectable tab: its row can
              // be read, but there is no input of it anywhere to select.
              const selectable = !secret && onSelectCase !== undefined;
              return (
                <li
                  key={suiteCase.testCase.id}
                  data-result={shapeAccepted ? undefined : suiteCase.passed ? 'ok' : 'bad'}
                  aria-current={selectedCase?.id === suiteCase.testCase.id ? 'true' : undefined}
                >
                  <div className="tal-run__suite-case-row">
                    {selectable ? (
                      <button
                        type="button"
                        className="tal-run__suite-case-select"
                        onClick={() => onSelectCase(suiteCase.testCase.id)}
                      >
                        {rowLabel}
                      </button>
                    ) : (
                      <span>{rowLabel}</span>
                    )}
                    {/* One combined run has one honest number; a per-case figure
                        would be that total divided by the case count. A held-out
                        case always carries its size class — that much it may say,
                        and it is the only text saying the case is held out. */}
                    <span>
                      {[
                        hidden ? suiteCase.testCase.detail : null,
                        suiteReport.measurement === 'per-case'
                          ? `${Math.round(suiteCase.result.timeMs)}ms`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || null}
                    </span>
                  </div>
                  {!suiteCase.passed ? (
                    <div className="tal-run__suite-failure">
                      {suiteCase.verdict ? (
                        <span className="col-span-2 text-bad">
                          {RUN_VERDICT_LABELS[suiteCase.verdict]}
                        </span>
                      ) : null}
                      {hidden ? (
                        <span className="col-span-2">
                          {suiteCase.testCase.detail} —{' '}
                          {isWithheldCase(suiteCase.testCase)
                            ? 'the input is the example above, and the problem panel still lists what it should produce; this pane just does not repeat it.'
                            : 'the input and the expected output stay hidden.'}{' '}
                          Fix it with the visible examples and your own cases.
                        </span>
                      ) : (
                        <>
                          <span>
                            Actual
                            <code>
                              {suiteCase.result.stdout ||
                                // Same remap the single-run pane applies: the
                                // runner compiles a harnessed program, so a raw
                                // diagnostic points at a line the editor does
                                // not have.
                                remapCompilerLines(
                                  suiteCase.result.stderr,
                                  compileLineOffset,
                                ).trim() ||
                                suiteCase.result.error ||
                                'No output'}
                            </code>
                          </span>
                          <span>
                            Expected
                            <code>{displayOutput(suiteCase.testCase.expected)}</code>
                          </span>
                        </>
                      )}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
          {/* Saying "Suite passed" for a check this weak, without saying what it
              checked, would be the dishonest half of grading a multi-valid
              problem. It runs, it reports, and it never marks the problem solved. */}
          {shapeOnlyCount > 0 ? (
            <p className="tal-run__suite-perf" data-level="near-limit">
              {shapeOnlyCount === suiteReport.cases.length
                ? 'These checks can only confirm output shape when they pass. They cannot verify a correct answer or mark the problem solved.'
                : shapeOnlyCount === 1
                  ? `1 of these ${suiteReport.cases.length} checks only confirms output shape. It cannot verify that answer is right.`
                  : `${shapeOnlyCount} of these ${suiteReport.cases.length} checks only confirm output shape. They cannot verify those answers are right.`}
            </p>
          ) : null}
          {performanceNote ? (
            <p className="tal-run__suite-perf" data-level={performanceNote.level}>
              {performanceNote.message}
            </p>
          ) : null}
          <RuntimePercentileNote
            accepted={accepted}
            itemId={item.id}
            language={language}
            runtimeMs={suiteReport.durationMs}
          />
          {/* The moment of acceptance is when a learner will actually read a
              review of their own code. Renders nothing when the buffer is empty
              or still holds the untouched reference, so it never pads a pass. */}
          {/* The model's reading of the exact source this suite graded — asked
              once per passing snapshot, never while the learner types. Opening
              the reference retires the suite's evidence, so the link waits until
              secure verification of this pass has settled rather than abort it. */}
          {accepted ? (
            <RunSolutionInsight
              code={solutionReview.verifiedCode}
              lang={language}
              referenceTime={referenceTime}
            />
          ) : null}
        </div>
      ) : running ? (
        <RunConsoleState kind="running" title={`Executing ${entrypoint}…`} />
      ) : result && resultState ? (
        <>
          <RunConsoleState
            kind={resultState.kind}
            title={resultState.title}
            detail={resultState.detail}
          />
          {outputMatches === false || !result.ok || Boolean(result.error) ? (
            <div className="my-1 flex items-center justify-end">
              <QuickLogMistakeButton
                sourceKind="problem"
                itemId={item.id}
                defaultTitle={item.title || item.id}
                defaultRootCause="edge_case"
                promptExcerpt={(result.error || stderrText).slice(0, 200)}
                className={cn(CTRL_BTN, nodeText['2xs'])}
                label="Log mistake"
                onSubmit={createMistakeJournalEntry}
              />
            </div>
          ) : null}
          <RunCaseTrio
            caseLabel={caseLabel}
            input={
              omitInputCell
                ? null
                : { label: selectedCase ? 'Input' : 'Your input', text: trioInput }
            }
            outcome={selectedTrio}
            actual={{
              label: 'Your output',
              text:
                result.stdout.trim() ||
                (stderrText || result.error
                  ? 'No stdout — see below.'
                  : result.ok
                    ? 'No output'
                    : 'Nothing printed before it stopped.'),
              tone:
                outputMatches === true
                  ? 'good'
                  : outputMatches === false || !result.ok || Boolean(result.error)
                    ? 'bad'
                    : 'neutral',
            }}
            diff={mismatch ? <OutputMismatchCard mismatch={mismatch} /> : null}
          />
          {stderrText ? (
            <div className="tal-run__result-card" data-result="bad">
              <div className="flex items-center justify-between">
                <span className="tal-run__result-label">stderr</span>
                <button
                  type="button"
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors px-1.5 py-0.5 rounded hover:bg-hover"
                  onClick={() => handleCopyTrace(stderrText)}
                  title="Copy stack trace"
                >
                  {copiedTrace ? (
                    <Check className="h-3 w-3 text-good" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedTrace ? 'Copied' : 'Copy trace'}</span>
                </button>
              </div>
              <pre className="tal-run__result-value text-bad max-h-60 overflow-y-auto whitespace-pre-wrap break-all ws-scroll">
                {remappedStderr}
              </pre>
              {diagnosticLine ? (
                <>
                  <button
                    type="button"
                    className={cn(
                      CTRL_BTN,
                      nodeText['2xs'],
                      'justify-self-start font-semibold underline underline-offset-2',
                    )}
                    onClick={() => onJumpToLine(diagnosticLine)}
                  >
                    Go to line {diagnosticLine}
                  </button>
                  {/* Keep the runner's own numbering reachable: a bad alignment must
                      not leave the learner unable to see what was actually reported. */}
                  <details className={nodeText['2xs']}>
                    <summary className="cursor-pointer">Runner output as reported</summary>
                    <pre className="tal-run__result-value text-bad max-h-48 overflow-y-auto whitespace-pre-wrap break-all ws-scroll">
                      {stderrText}
                    </pre>
                  </details>
                </>
              ) : null}
            </div>
          ) : null}
          {result.error ? (
            <div className="tal-run__result-card" data-result="bad">
              <div className="flex items-center justify-between">
                <span className="tal-run__result-label">Runner message</span>
                <button
                  type="button"
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors px-1.5 py-0.5 rounded hover:bg-hover"
                  onClick={() => handleCopyTrace(result.error ?? '')}
                  title="Copy error message"
                >
                  {copiedTrace ? (
                    <Check className="h-3 w-3 text-good" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedTrace ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="tal-run__result-value text-bad max-h-60 overflow-y-auto whitespace-pre-wrap break-all ws-scroll">
                {result.error}
              </pre>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <RunCaseTrio
            caseLabel={caseLabel}
            input={
              omitInputCell
                ? null
                : { label: selectedCase ? 'Input' : 'Your input', text: trioInput }
            }
            outcome={selectedTrio}
            actual={null}
          />
          {runUnavailableReason ? (
            <RunConsoleState kind="unavailable" title={runUnavailableReason} />
          ) : canonicalCaseCount > 0 ? (
            <RunConsoleState
              kind="ready"
              title="Run this case with ⌘ Enter, or run the full suite with ⌘⇧ Enter."
            />
          ) : (
            <RunConsoleState
              kind="ready"
              title="Run this example with ⌘ Enter."
              detail="Automatic checks are unavailable for this problem."
            />
          )}
        </>
      )}
    </div>
  );
});

/**
 * The input pane beside this one already shows the JSON laid out; the trio
 * repeats it on one line so the outcome and your output stay in view.
 */
function compactInput(text: string): string {
  const trimmed = text.trim();
  try {
    return JSON.stringify(JSON.parse(trimmed));
  } catch {
    return trimmed;
  }
}

/** The state line for one settled single run: the verdict, said once. */
function singleRunState(
  verdict: RunVerdict | null,
  outputMatches: boolean | null,
): { kind: RunConsoleStateKind; title: string; detail?: string } {
  if (!verdict) {
    return {
      kind: 'ran',
      title: 'Run completed',
      detail: 'No automatic check can verify this answer.',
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
function trioFor(selectedCase: RunTestCase | null): RunTrioOutcome {
  if (!selectedCase) {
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
    return { kind: 'value', label: 'Expected result', text: displayOutput(selectedCase.expected) };
  }
  if (selectedCase.workedOutcome !== undefined) {
    return {
      kind: 'value',
      label: 'Worked-example outcome',
      text: displayOutput(selectedCase.workedOutcome),
    };
  }
  return { kind: 'none', text: 'No automatic check is available for this example.' };
}
