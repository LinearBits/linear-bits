import { KeyboardIcon, SparklesIcon } from 'lucide-react';
import type { EditorView } from '@codemirror/view';
import {
  Suspense,
  useCallback,
  useMemo,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { cn } from '@/lib/utils/cn';
import type { RunResult } from '@/lib/run';
import { EmptyState } from '@/surfaces/collaboration/canvas';
import {
  TypeAlongSessionCanvas,
  TypeAlongHudRail,
} from '@/surfaces/learning/learn/studio/components/typealong';
import { ensureTypeAlongCssLoaded } from '@/styles/ensureWorkspaceCss';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { preloadableLazy } from '@/shell/preloadableLazy';
import { ProblemSaveButton } from '@/surfaces/learning/learn/marks/ProblemSaveButton';
import { ProblemTagsButton } from '@/surfaces/learning/learn/marks/ProblemTagsButton';
import { RunHarnessPanel } from './RunHarnessPanel';
import { RunSplitHandle } from './RunSplitHandle';
import { RunStudioFooter } from './RunStudioFooter';
import { diagnosticsForRun } from './runDiagnostics';
import {
  RUN_SPLIT_LIMITS,
  runSplitGeometry,
  useRunStackedLayout,
  type RunConsolePlacement,
} from './runWorkspaceLayout';
import type { RunWorkbench } from './useRunWorkbench';

// This module is the first to render .tal-* markup (guided typing HUD/canvas below) —
// warm the stylesheet split out of learn-studio.css as soon as it's actually needed,
// same pattern as ensureCanvasFlowCssLoaded/ensureAssembleCssLoaded.
void ensureTypeAlongCssLoaded();

const CodeMirrorEditor = preloadableLazy(() =>
  import('@/components/code/CodeMirrorEditor').then((module) => module.CodeMirrorEditor),
);
// Whoever loads this workspace, hover warm-up included, needs its editor next.
if (import.meta.env.MODE !== 'test') void CodeMirrorEditor.preload();
import type { AiCoachTestEvidence } from '@/surfaces/learning/learn/ai/AiCoachPanel';
import { useAiCoachAvailable } from '@/surfaces/learning/learn/ai/useAiCoachAvailable';
import type { SolutionReviewSectionProps } from '@/surfaces/learning/learn/review';
import type { EditorPrefs } from '@/store/user-prefs';
import type { Item } from '@/content/types';
import { ReferencePeek, type ReferencePeekTab } from './ReferencePeek';
import type { SolutionViewGate } from './useSolutionViewGate';
import { useRunInspectorPanes } from './useRunInspectorPanes';
import { RunIoSection, type RunConsoleTab, type RunConsoleTone } from './RunIoSection';
import { RunProblemInfo } from './RunProblemInfo';
import { InterviewQuestionsButton } from './PostSolveTools';
import { RunPuzzleStage } from './RunPuzzleStage';
import { RunResultsPane } from './RunResultsPane';
import type { RunPuzzleDrill } from './runPuzzleDrills';
import type { DebugSessionState } from './useDebugSession';
import type { RunTestCase, SuiteReport } from './runStudioShared';
import type { RunVerdict } from '@/lib/run/runVerdict';
import type { diffLines } from './lineDiff';
import type { TrustedVerificationState } from './useRunStudioController';

export function RunStudioWorkspace({
  toolbar,
  rail,
  workbench,
  narrowBody,
  focusMode,
  guidedTyping,
  debugMode,
  puzzleMode,
  puzzleDrill,
  setPuzzleDrill,
  typeAlongSessionId,
  setGuidedTypingMode,
  showHarness,
  prepared,
  lang,
  draft,
  starterAvailable,
  onCodeChange,
  theme,
  themePreset,
  vimEnabled,
  editorPrefs,
  languageAutocompleteEnabled,
  ghostEnabled,
  reference,
  solutionView,
  methodLabel,
  alternativeMethodSelected,
  primaryMethodSource,
  lineDecorations,
  editorViewRef,
  referenceOpen,
  referenceTab,
  setReferenceTab,
  diffIgnoreSpaces,
  setDiffIgnoreSpaces,
  diffIgnoreNewlines,
  setDiffIgnoreNewlines,
  referenceDiff,
  revealConsent,
  setReferenceOpen,
  debug,
  debugSupported,
  debugLocked = false,
  draftLines,
  testCases,
  completionTracked,
  caseId,
  selectCase,
  exitDebugMode,
  ioOpen,
  ioExpanded,
  setIoExpanded,
  inputOpen,
  setInputOpen,
  consoleTab,
  setConsoleTab,
  resultStatus,
  consoleTone,
  passedCaseIds,
  suiteReport,
  verificationState,
  selectedCase,
  selectedInputText,
  onCustomChange,
  parsedInput,
  onLabPick,
  result,
  outputCopied,
  copyOutput,
  markdownCopied,
  copyMarkdown,
  clear,
  clearSuiteReport,
  setWarning,
  warning,
  suiteRunning,
  canonicalCaseCount,
  running,
  runUnavailableReason,
  outputMatches,
  actualOutput,
  verdict,
  compileLineOffset,
  onJumpToLine,
  item,
  testEvidence,
  solutionReview,
  referenceTime,
}: {
  /** Launch bar — sits above the editor in the code column. */
  toolbar?: ReactNode;
  /** Tool rail on the editor's trailing edge. */
  rail?: ReactNode;
  workbench: RunWorkbench;
  narrowBody: boolean;
  focusMode: boolean;
  guidedTyping: boolean;
  debugMode: boolean;
  puzzleMode: boolean;
  puzzleDrill: RunPuzzleDrill;
  setPuzzleDrill: (drill: RunPuzzleDrill) => void;
  typeAlongSessionId: string;
  setGuidedTypingMode: (enabled: boolean) => void;
  showHarness: boolean;
  prepared:
    { ok: true; program: { entrypoint: string; harness: string } } | { ok: false; error: string };
  lang: string;
  draft: string;
  starterAvailable: boolean;
  onCodeChange: (value: string) => void;
  theme: 'dark' | 'light' | undefined;
  themePreset: string;
  vimEnabled: boolean;
  editorPrefs: EditorPrefs;
  languageAutocompleteEnabled: boolean;
  ghostEnabled: boolean;
  reference: string;
  solutionView?: SolutionViewGate | undefined;
  methodLabel: string;
  alternativeMethodSelected: boolean;
  primaryMethodSource: string | null;
  lineDecorations?: Map<number, string> | undefined;
  editorViewRef: MutableRefObject<EditorView | null>;
  referenceOpen: boolean;
  referenceTab: ReferencePeekTab;
  setReferenceTab: (tab: ReferencePeekTab) => void;
  diffIgnoreSpaces: boolean;
  setDiffIgnoreSpaces: (ignoreSpaces: boolean) => void;
  diffIgnoreNewlines: boolean;
  setDiffIgnoreNewlines: (ignoreNewlines: boolean) => void;
  referenceDiff: ReturnType<typeof diffLines> | null;
  /** Asks a signed-in learner to record the view before the ghost or type-along shows. */
  revealConsent?: ReactNode;
  setReferenceOpen: (open: boolean) => void;
  debug: DebugSessionState;
  /** False on languages this runner cannot trace — the Debug tab hides itself. */
  debugSupported: boolean;
  /** Recording a trace is plan-held (resolved): Record trace wears the Pro lock. */
  debugLocked?: boolean;
  draftLines: string[];
  testCases: RunTestCase[];
  /** From the completion latch's graded set — drives the practice-only note. */
  completionTracked: boolean;
  caseId: string;
  selectCase: (id: string) => void;
  exitDebugMode: () => void;
  ioOpen: boolean;
  ioExpanded: boolean;
  setIoExpanded: Dispatch<SetStateAction<boolean>>;
  inputOpen: boolean;
  setInputOpen: Dispatch<SetStateAction<boolean>>;
  consoleTab: RunConsoleTab;
  setConsoleTab: (tab: RunConsoleTab) => void;
  resultStatus: string;
  consoleTone: RunConsoleTone;
  passedCaseIds: ReadonlySet<string>;
  suiteReport: SuiteReport | null;
  verificationState: TrustedVerificationState;
  selectedCase: RunTestCase | null;
  selectedInputText: string;
  onCustomChange: (value: string) => void;
  parsedInput: { ok: true; value: unknown } | { ok: false; error: string };
  onLabPick: (value: unknown) => void;
  result: RunResult | null;
  outputCopied: boolean;
  copyOutput: () => void | Promise<void>;
  markdownCopied: boolean;
  copyMarkdown: () => void | Promise<void>;
  clear: () => void;
  clearSuiteReport: () => void;
  setWarning: (value: string | null) => void;
  warning: string | null;
  suiteRunning: boolean;
  canonicalCaseCount: number;
  running: boolean;
  runUnavailableReason: string | null;
  outputMatches: boolean | null;
  actualOutput: string;
  verdict: RunVerdict | null;
  compileLineOffset: number;
  onJumpToLine: (line: number) => void;
  item: Item;
  testEvidence: AiCoachTestEvidence;
  solutionReview: SolutionReviewSectionProps;
  /** Published time bound for the method being solved (method guide, else the problem's). */
  referenceTime?: string | undefined;
}) {
  const coachAvailable = useAiCoachAvailable();
  const workspaceRef = useRef<HTMLDivElement>(null);
  const stackedLayout = useRunStackedLayout(workspaceRef, narrowBody);
  const codeMode = !guidedTyping && !debugMode && !puzzleMode;
  // The console is the one surface that survives every workspace: a trace, a
  // puzzle and a plain edit all still answer to the same testcases.
  const consoleVisible = !focusMode && !guidedTyping;
  const { layout, patchLayout, problemOpen, setProblemOpen, savedCases, cursor } = workbench;
  const consoleRight = consoleVisible && ioOpen && !stackedLayout && layout.placement === 'right';
  // Kept to what a drag or a dock change alters; RunSplitHandle moves the live value.
  const split = useMemo(
    () => runSplitGeometry(layout, { consoleRight, problemOpen }),
    [consoleRight, layout, problemOpen],
  );
  const placeConsole = useCallback(
    (placement: RunConsolePlacement) => patchLayout({ placement }),
    [patchLayout],
  );
  const lineMessages = useMemo(
    () =>
      diagnosticsForRun({
        result,
        suiteReport: suiteRunning ? null : suiteReport,
        compileLineOffset,
        draftLineCount: draftLines.length,
      }),
    [compileLineOffset, draftLines.length, result, suiteReport, suiteRunning],
  );

  // Stable references for RunIoSection (memoized below) — inline arrow functions here
  // would give it a "changed" prop on every RunStudioWorkspace render regardless of
  // whether copyOutput/copyMarkdown/clear/clearSuiteReport/setWarning themselves did.
  const handleCopyOutput = useCallback(() => void copyOutput(), [copyOutput]);
  const handleCopyMarkdown = useCallback(() => void copyMarkdown(), [copyMarkdown]);
  const handleClearOutput = useCallback(() => {
    clear();
    clearSuiteReport();
    setWarning(null);
  }, [clear, clearSuiteReport, setWarning]);

  // The panes are props of memo(RunIoSection) too: built inline they were new
  // elements on every render (timer ticks included) and the memo never held.
  const parseError = parsedInput.ok ? null : parsedInput.error;
  const entrypoint = prepared.ok ? prepared.program.entrypoint : 'solution';
  const ownExpected = savedCases.active?.expected ?? '';
  const resultsPane = useMemo(
    () => (
      <RunResultsPane
        warning={warning}
        parseError={parseError}
        suiteRunning={suiteRunning}
        suiteReport={suiteReport}
        verificationState={verificationState}
        canonicalCaseCount={canonicalCaseCount}
        running={running}
        runUnavailableReason={runUnavailableReason}
        entrypoint={entrypoint}
        result={result}
        verdict={verdict}
        outputMatches={outputMatches}
        actualOutput={actualOutput}
        selectedCase={selectedCase}
        selectedInputText={selectedInputText}
        ownExpected={ownExpected}
        omitInputCell={inputOpen && consoleTab === 'result'}
        onSelectCase={savedCases.select}
        compileLineOffset={compileLineOffset}
        onJumpToLine={onJumpToLine}
        item={item}
        language={lang}
        solutionReview={solutionReview}
        referenceTime={referenceTime}
      />
    ),
    [
      actualOutput,
      canonicalCaseCount,
      compileLineOffset,
      consoleTab,
      entrypoint,
      inputOpen,
      item,
      lang,
      onJumpToLine,
      outputMatches,
      ownExpected,
      parseError,
      referenceTime,
      result,
      running,
      runUnavailableReason,
      savedCases.select,
      selectedCase,
      selectedInputText,
      solutionReview,
      suiteReport,
      suiteRunning,
      verdict,
      verificationState,
      warning,
    ],
  );
  const { debugPane, coachPane } = useRunInspectorPanes({
    consoleTab,
    debug,
    debugLocked,
    draftLines,
    testCases,
    caseId,
    // Not the raw setter: leaving a kept case has to hand its buffer back.
    selectCase: savedCases.select,
    exitDebugMode,
    item,
    testEvidence,
  });

  return (
    <>
      {guidedTyping ? (
        <div className="tal-run__guidebar">
          <span className="tal-run__guide-label">
            <KeyboardIcon className="h-3.5 w-3.5" aria-hidden />
            <span>
              Guided typing
              <small>Build rhythm, recall, and pattern recognition</small>
            </span>
          </span>
          <TypeAlongHudRail sessionId={typeAlongSessionId} />
        </div>
      ) : null}

      <div
        ref={workspaceRef}
        className="tal-run__workspace"
        data-layout={stackedLayout ? 'stacked' : 'rows'}
        data-problem={focusMode ? 'hidden' : problemOpen ? 'open' : 'collapsed'}
        data-console={
          !consoleVisible ? 'hidden' : !ioOpen ? 'collapsed' : consoleRight ? 'right' : 'bottom'
        }
        data-console-expanded={ioExpanded}
        style={split.style}
        aria-busy={running || suiteRunning}
      >
        {!focusMode ? (
          <RunProblemInfo
            open={problemOpen}
            onOpenChange={setProblemOpen}
            actions={
              <>
                {(!consoleVisible || !ioOpen || stackedLayout) && <InterviewQuestionsButton />}
                <ProblemTagsButton itemId={item.id} />
                <ProblemSaveButton itemId={item.id} />
              </>
            }
          />
        ) : null}
        {!focusMode && !stackedLayout && problemOpen ? (
          <RunSplitHandle
            workspaceRef={workspaceRef}
            split="problem"
            direction="horizontal"
            label="Resize problem column"
            pct={layout.problemPct}
            limits={RUN_SPLIT_LIMITS.problem}
            onCommit={(problemPct) => patchLayout({ problemPct })}
          />
        ) : null}

        <section className="tal-run__code-column" aria-label="Solution workspace">
          {toolbar}
          {showHarness && codeMode ? <RunHarnessPanel prepared={prepared} lang={lang} /> : null}

          <div className="tal-run__stage">
            {puzzleMode ? (
              <RunPuzzleStage drill={puzzleDrill} setDrill={setPuzzleDrill} />
            ) : (
              <div
                className={cn(
                  'tal-run__editor relative min-h-0 flex-1 overflow-hidden',
                  guidedTyping && 'tal-run__editor--guide',
                )}
              >
                {guidedTyping ? (
                  <ErrorBoundary
                    label="run-typealong"
                    fallback={
                      <div className="grid min-h-0 flex-1 place-items-center p-6">
                        <EmptyState
                          title="Guided typing hit a snag"
                          hint="Switch back to Code, then try Guide again."
                        />
                      </div>
                    }
                  >
                    <TypeAlongSessionCanvas
                      key={typeAlongSessionId}
                      sessionId={typeAlongSessionId}
                      className="tal-run__typealong"
                      onNext={() => setGuidedTypingMode(false)}
                      nextLabel="Return to code"
                    />
                  </ErrorBoundary>
                ) : (
                  <>
                    <Suspense fallback={null}>
                      <CodeMirrorEditor
                        value={draft}
                        onChange={onCodeChange}
                        lang={lang}
                        dark={theme === 'dark'}
                        themeKey={themePreset}
                        minHeight="100%"
                        className="tal-run__cm"
                        vim={vimEnabled}
                        wrap={editorPrefs.wrap}
                        autoFormat={editorPrefs.autoFormat}
                        fontSize={editorPrefs.fontSize}
                        lineHeight={editorPrefs.lineHeight}
                        languageAutocomplete={languageAutocompleteEnabled}
                        solutionGhost={ghostEnabled}
                        solutionCode={reference}
                        {...(lineDecorations ? { lineDecorations } : {})}
                        lineMessages={lineMessages}
                        onSelectionLine={cursor.set}
                        onView={(view) => {
                          editorViewRef.current = view;
                        }}
                      />
                    </Suspense>
                    {referenceOpen ? (
                      <ReferencePeek
                        item={item}
                        solutionView={solutionView}
                        reference={reference}
                        methodLabel={methodLabel}
                        alternativeMethodSelected={alternativeMethodSelected}
                        primaryMethodSource={primaryMethodSource}
                        lang={lang}
                        tab={referenceTab}
                        setTab={setReferenceTab}
                        diff={referenceDiff}
                        ignoreSpaces={diffIgnoreSpaces}
                        setIgnoreSpaces={setDiffIgnoreSpaces}
                        ignoreNewlines={diffIgnoreNewlines}
                        setIgnoreNewlines={setDiffIgnoreNewlines}
                        onClose={() => setReferenceOpen(false)}
                      />
                    ) : null}
                    {revealConsent}
                    {!starterAvailable && !draft.trim() ? (
                      <div className="tal-run__empty" aria-hidden>
                        <SparklesIcon className="h-4 w-4" />
                        <span>Starter unavailable</span>
                        <span>The published answer was not loaded</span>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            )}
            {!guidedTyping ? rail : null}
          </div>
        </section>

        {consoleVisible && ioOpen && !stackedLayout && !ioExpanded ? (
          <RunSplitHandle
            key={consoleRight ? 'right' : 'bottom'}
            workspaceRef={workspaceRef}
            split="console"
            direction={consoleRight ? 'horizontal' : 'vertical'}
            label="Resize testcase console"
            pct={split.consolePct}
            limits={split.consoleLimits}
            onCommit={(pct) => patchLayout(consoleRight ? { besidePct: pct } : { belowPct: pct })}
          />
        ) : null}

        {consoleVisible ? (
          <RunIoSection
            problemId={item.id}
            variant="sidebar"
            ioOpen={ioOpen}
            setIoOpen={workbench.setConsoleOpen}
            ioExpanded={ioExpanded}
            setIoExpanded={setIoExpanded}
            inputOpen={inputOpen}
            setInputOpen={setInputOpen}
            tab={consoleTab}
            setTab={setConsoleTab}
            debugAvailable={debugSupported}
            resultStatus={resultStatus}
            tone={consoleTone}
            testCases={testCases}
            completionTracked={completionTracked}
            caseId={caseId}
            selectCase={selectCase}
            passedCaseIds={passedCaseIds}
            suiteReport={suiteReport}
            selectedCase={selectedCase}
            selectedInputText={selectedInputText}
            onCustomChange={onCustomChange}
            labInput={selectedCase ? selectedCase.input : parsedInput.ok ? parsedInput.value : null}
            onLabPick={onLabPick}
            hasOutput={Boolean(result || suiteReport)}
            outputCopied={outputCopied}
            onCopyOutput={handleCopyOutput}
            markdownCopied={markdownCopied}
            onCopyMarkdown={handleCopyMarkdown}
            onClearOutput={handleClearOutput}
            resultsPane={resultsPane}
            debugPane={debugPane}
            // Mirrors AiCoachPanel's ai_coach flag: keep the Coach tab hidden
            // while the surface is dark rather than opening an empty pane.
            coachAvailable={coachAvailable}
            coachPane={coachPane}
            savedCases={savedCases}
            runOutput={result?.ok ? result.stdout : null}
            placement={layout.placement}
            onPlacementChange={stackedLayout ? undefined : placeConsole}
          />
        ) : null}
      </div>
      {!guidedTyping ? (
        <RunStudioFooter
          cursor={puzzleMode ? null : cursor}
          lang={lang}
          vimEnabled={vimEnabled}
          verdict={focusMode && (result || suiteReport) ? resultStatus : null}
          tone={consoleTone}
          onOpenCommands={workbench.openPalette}
        />
      ) : null}
    </>
  );
}
