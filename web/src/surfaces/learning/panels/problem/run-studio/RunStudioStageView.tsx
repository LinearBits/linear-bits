import { PanelBody as PanelBodyShell } from '@/components/shared/nodeui';
import type { HeaderDensity } from '@/core/panelNodeBodyTypes';
import { cn } from '@/lib/utils/cn';
import type { Item } from '@/content';
import type { CodeVariant } from '@/domain/learn/codeVariants';
import { PracticeAccessContext } from '@/surfaces/learning/learn/premium/practiceAccess';
import { LockedDrillStage } from '@/surfaces/learning/learn/premium/lockedDrillStage';
import { StudioStageAdjacentFooter } from '../StudioStageFooterNav';
import { RunProblemInfo } from './RunProblemInfo';
import {
  isShapeOnlyCase,
  largestVisibleInput,
  suiteIsAccepted,
  type RunTestCase,
  type SuiteReport,
} from './runStudioShared';
import type { RunHistoryEntry } from '@/store/persistence/runHistory';
import type { EditorPrefs } from '@/store/user-prefs';
import type { ReactNode } from 'react';
import { DueReviewBar } from './DueReviewBar';
import { PostSolveProvider } from './PostSolveTools';
import { RunActivationFollowupBanner, RunStudioAccessBanners } from './RunStudioBanners';
import { RunStudyRail } from './RunStudyRail';
import { RunStudioToolbar } from './RunStudioToolbar';
import { RunStudioWorkspace } from './RunStudioWorkspace';
import { SolutionViewConsent } from './ReferencePeek';
import { gatedReveals, useSolutionViewGate, type SolutionViewGate } from './useSolutionViewGate';
import { HostedLabContext } from './hostedLab';
import { RunEditorTools } from '../RunEditorTools';
import { debugUnsupportedReason } from '@/lib/run/debugTrace';
import type { RunResult } from '@/lib/run';
import type { DebugSessionState } from './useDebugSession';
import type { ParsedInputState, PreparedProgramState } from './RunStudioContext';
import type { useRunStudioActions } from './useRunStudioActions';
import type { useRunStudioDerivedState } from './useRunStudioDerivedState';
import type { useRunStudioAccess } from './useRunStudioAccess';
import type { PublicActivationFollowup, TrustedVerificationState } from './useRunStudioController';

export function RunStudioStageView({
  header,
  headerDensity,
  narrowBody,
  item,
  lang,
  theme,
  themePreset,
  reference,
  solutionView: sharedSolutionView,
  variants,
  proSolutionLanguages,
  active,
  setActive,
  timeLabel,
  hasReassemble,
  disabledReason,
  running,
  result,
  clear,
  access,
  draft,
  starterAvailable,
  independentMode,
  onCodeChange,
  onCustomChange,
  onLabPick,
  testCases,
  caseId,
  selectCase,
  selectedCase,
  selectedInputText,
  parsedInput,
  prepared,
  markReferenceRevealed,
  trackedResetToSolution,
  startIndependentAttempt,
  editorPrefs,
  setEditorPrefs,
  timerRunning,
  setTimerRunning,
  timerLabel,
  passedCaseIds,
  suiteRunning,
  suiteReport,
  suiteSource,
  verificationState,
  history,
  activationFollowup,
  canonicalCases,
  cooldownSeconds,
  completionTracked,
  onClearHistory,
  clearSuiteReport,
  cancelSuite,
  guardedTriggerRunAll,
  guardedSubmit,
  promptRunLock,
  promptDebugLock,
  warning,
  setWarning,
  actions,
  debugSession,
  derived,
  alternativeMethodSelected,
  methodLabel,
  primaryMethodSource,
  emptySourceNode,
}: {
  header: ReactNode;
  headerDensity: HeaderDensity;
  narrowBody: boolean;
  item: Item;
  lang: string;
  theme: 'dark' | 'light' | undefined;
  themePreset: string;
  reference: string;
  solutionView?: SolutionViewGate | undefined;
  variants: CodeVariant[];
  proSolutionLanguages: readonly string[] | undefined;
  active: number;
  setActive: (index: number) => void;
  timeLabel: string | undefined;
  hasReassemble: boolean;
  disabledReason: string | null;
  running: boolean;
  result: RunResult | null;
  clear: () => void;
  access: ReturnType<typeof useRunStudioAccess>;
  draft: string;
  starterAvailable: boolean;
  independentMode: boolean;
  onCodeChange: (next: string) => void;
  onCustomChange: (next: string) => void;
  onLabPick: (value: unknown) => void;
  testCases: RunTestCase[];
  caseId: string;
  selectCase: (id: string) => void;
  selectedCase: RunTestCase | null;
  selectedInputText: string;
  parsedInput: ParsedInputState;
  prepared: PreparedProgramState;
  markReferenceRevealed: () => void;
  trackedResetToSolution: () => void;
  startIndependentAttempt: () => void;
  editorPrefs: EditorPrefs;
  setEditorPrefs: (patch: Partial<EditorPrefs>) => void;
  timerRunning: boolean;
  setTimerRunning: (running: boolean) => void;
  timerLabel: string;
  passedCaseIds: ReadonlySet<string>;
  suiteRunning: boolean;
  suiteReport: SuiteReport | null;
  suiteSource: string | null;
  verificationState: TrustedVerificationState;
  history: RunHistoryEntry[];
  activationFollowup: PublicActivationFollowup | null;
  canonicalCases: RunTestCase[];
  cooldownSeconds: number;
  completionTracked: boolean;
  onClearHistory: () => void;
  clearSuiteReport: () => void;
  cancelSuite: () => void;
  guardedTriggerRunAll: () => void;
  guardedSubmit: () => void;
  promptRunLock: () => void;
  promptDebugLock: () => void;
  warning: string | null;
  setWarning: (warning: string | null) => void;
  actions: ReturnType<typeof useRunStudioActions>;
  debugSession: DebugSessionState;
  derived: ReturnType<typeof useRunStudioDerivedState>;
  alternativeMethodSelected: boolean;
  methodLabel: string;
  primaryMethodSource: string | null;
  emptySourceNode: ReactNode;
}) {
  const {
    practiceAccess,
    practiceAllowed,
    practiceReadable,
    isProblemRunLocked,
    practiceNoticeOpen,
    openPracticeNotice,
    promptProProblemLock,
    debugTraceFlag,
    debugSupported,
    effectiveRunLocked,
    effectiveRunNeedsSignIn,
    sandboxMeterHeld,
    runActionReady,
    runUnavailableReason,
    meter,
    runAttestationEnabled,
    trustedPairSupported,
  } = access;
  const {
    actualOutput,
    outputMatches,
    verdict,
    compileLineOffset,
    referenceDiff,
    lineDecorations,
    draftLines,
    confirmedDockReset,
    resultStatus,
    consoleTone,
    solutionReview,
    testEvidence,
    hostedLab,
    quickCodeActions,
  } = derived;
  const canonicalCaseCount = canonicalCases.length;
  const onLockedPractice = isProblemRunLocked ? promptProProblemLock : openPracticeNotice;
  // The inline ghost, type-along and diff highlights reveal the reference like
  // the peek does: a signed-in learner's view is recorded (assisted) first.
  const localSolutionView = useSolutionViewGate(sharedSolutionView ? null : item);
  const solutionView = sharedSolutionView ?? localSolutionView;
  const reveals = gatedReveals(solutionView.needsConsent, {
    ghost: actions.ghostEnabled,
    typeAlong: actions.guidedTyping,
    diff: referenceDiff,
    ...(lineDecorations ? { decorations: lineDecorations } : {}),
  });
  if (!practiceAllowed && !practiceReadable) {
    return (
      <PracticeAccessContext.Provider value={practiceAccess}>
        {header}
        <PanelBodyShell density={headerDensity} fill flush narrow={narrowBody}>
          <LockedDrillStage
            drill="Run"
            shape="editor"
            className="run-studio-locked flex"
            testId="run-studio-locked"
          />
        </PanelBodyShell>
      </PracticeAccessContext.Provider>
    );
  }
  const hasRunSource = Boolean(
    reference.trim() ||
    (solutionView.signedIn && variants.some((v) => v.starterCode !== undefined)),
  );
  if (!hasRunSource && !practiceReadable) {
    return (
      <>
        {header}
        <PanelBodyShell density={headerDensity} fill flush narrow={narrowBody}>
          <div className="tal-run flex min-h-0 flex-1 flex-col overflow-hidden">
            <RunProblemInfo />
            <div className="grid min-h-0 flex-1 place-items-center p-6">{emptySourceNode}</div>
            <StudioStageAdjacentFooter />
          </div>
        </PanelBodyShell>
      </>
    );
  }
  const codeMode = !actions.guidedTyping && !actions.debugMode && !actions.puzzleMode;
  const studyTools = !actions.guidedTyping ? (
    <RunStudyRail
      draft={draft}
      lang={lang}
      onJump={actions.jumpToLine}
      history={history}
      shapeOnlyCases={canonicalCases.length > 0 && canonicalCases.every(isShapeOnlyCase)}
      onClearHistory={onClearHistory}
      itemId={item.id}
      onRestoreSubmission={onCodeChange}
      showFocus={codeMode && !actions.focusMode}
      focusMode={actions.focusMode}
      onToggleFocusMode={actions.onToggleFocusMode}
    />
  ) : null;
  // The editor's gear rides the bar in every workspace that shows the editor —
  // code and debug, focus mode included. Guided typing and the puzzles replace
  // the editor, so its settings would have nothing to act on there.
  const editorTools =
    !actions.guidedTyping && !actions.puzzleMode ? (
      <RunEditorTools
        editorViewRef={actions.editorViewRef}
        editorPrefs={editorPrefs}
        setEditorPrefs={setEditorPrefs}
        vimEnabled={actions.vimEnabled}
        setVimEnabled={actions.setVim}
        lang={lang}
        lineCount={draftLines.length}
        autocompleteEnabled={actions.languageAutocompleteEnabled}
        setAutocompleteEnabled={actions.setAutocomplete}
        ghostEnabled={actions.ghostEnabled}
        setGhostEnabled={actions.setGhost}
        referenceOpen={actions.referenceOpen}
        setReferenceOpen={practiceAllowed ? actions.setReferenceOpen : onLockedPractice}
        referenceLocked={isProblemRunLocked}
        alternativeMethodSelected={alternativeMethodSelected}
        harnessOpen={actions.showHarness}
        setHarnessOpen={actions.setShowHarness}
        onReset={trackedResetToSolution}
        {...(!independentMode ? { onStartFresh: startIndependentAttempt } : {})}
        onCopy={() => void actions.copyCode()}
        copied={actions.copied}
      />
    ) : null;

  return (
    // The item-keyed verdict, published so every drill below reads the same
    // answer — including on mounts the gate never wrapped, where the ambient
    // context would default to open.
    <PracticeAccessContext.Provider value={practiceAccess}>
      {header}
      <PanelBodyShell density={headerDensity} fill flush narrow={narrowBody}>
        <div
          data-practice-access={practiceAccess.state}
          className={cn(
            'tal-run flex min-h-0 flex-1 flex-col overflow-hidden',
            actions.focusMode && 'tal-run--focus',
            actions.guidedTyping && 'tal-run--guide',
            actions.debugMode && 'tal-run--debug',
            actions.puzzleMode && 'tal-run--puzzle',
          )}
          onKeyDownCapture={actions.onKeyDownCapture}
        >
          <DueReviewBar
            itemId={item.id}
            onRevealAnswer={() => {
              markReferenceRevealed();
              actions.setReferenceOpen(true);
            }}
          />

          <RunActivationFollowupBanner activationFollowup={activationFollowup} />

          <RunStudioAccessBanners
            practiceNoticeOpen={practiceNoticeOpen}
            runLocked={meter.runLocked || meter.hostedRunCapReached}
            denial={meter.denial}
            planUnconfirmed={meter.planUnconfirmed}
            planPending={meter.planPending}
            walletPending={meter.walletPending}
            onDismissDenial={meter.dismiss}
            lang={lang}
          />

          <HostedLabContext.Provider value={hostedLab}>
            <PostSolveProvider
              item={item}
              language={lang}
              accepted={suiteIsAccepted(suiteReport)}
              verified={verificationState.status === 'verified'}
              suiteSource={suiteSource}
              readDraft={hostedLab.readDraft}
              exampleInput={largestVisibleInput(suiteReport) ?? selectedCase?.input}
              referenceTime={timeLabel}
              solutionReview={solutionReview}
            >
              <RunStudioWorkspace
                toolbar={
                  <RunStudioToolbar
                    key={item.id}
                    guidedTyping={actions.guidedTyping}
                    debugMode={actions.debugMode}
                    puzzleMode={actions.puzzleMode}
                    runnable={runActionReady || effectiveRunLocked}
                    {...((runUnavailableReason ?? disabledReason)
                      ? { runDisabledReason: (runUnavailableReason ?? disabledReason)! }
                      : {})}
                    running={running}
                    suiteRunning={suiteRunning}
                    cooldownSeconds={cooldownSeconds}
                    canonicalCaseCount={canonicalCaseCount}
                    suiteReport={suiteReport}
                    verificationState={verificationState}
                    debugOffered={debugTraceFlag}
                    debugSupported={debugSupported}
                    runLocked={effectiveRunLocked}
                    runNeedsSignIn={effectiveRunNeedsSignIn}
                    debugLocked={meter.debugLocked}
                    problemLocked={isProblemRunLocked}
                    runQuotaLabel={isProblemRunLocked ? null : meter.quotaLabel}
                    runTokenCost={sandboxMeterHeld ? null : meter.runCost}
                    debugTokenCost={sandboxMeterHeld ? null : meter.debugCost}
                    debugUnsupportedReason={debugUnsupportedReason(lang)}
                    independentMode={independentMode}
                    timerRunning={timerRunning}
                    setTimerRunning={setTimerRunning}
                    timerLabel={timerLabel}
                    variants={variants}
                    proSolutionLanguages={proSolutionLanguages ?? []}
                    active={active}
                    setActive={setActive}
                    lang={lang}
                    narrowBody={narrowBody}
                    focusMode={actions.focusMode}
                    puzzleSupported={
                      hasReassemble ||
                      (!reference.trim() &&
                        solutionView.needsConsent &&
                        variants.some((v) => v.starterCode !== undefined))
                    }
                    puzzleDrill={actions.puzzleDrill}
                    setPuzzleDrill={actions.setPuzzleDrill}
                    onEnterPuzzleMode={
                      practiceAllowed
                        ? actions.enterPuzzleMode
                        : isProblemRunLocked
                          ? promptProProblemLock
                          : openPracticeNotice
                    }
                    onTriggerRun={
                      isProblemRunLocked
                        ? promptProProblemLock
                        : meter.runLocked
                          ? promptRunLock
                          : actions.triggerRun
                    }
                    onTriggerRunAll={
                      isProblemRunLocked
                        ? promptProProblemLock
                        : meter.runLocked
                          ? promptRunLock
                          : guardedTriggerRunAll
                    }
                    {...(runAttestationEnabled && trustedPairSupported && practiceAllowed
                      ? {
                          onSubmit: guardedSubmit,
                          submitLocked: !meter.hostedPlanAllowed,
                          submitLimitReached: meter.hostedRunCapReached,
                        }
                      : {})}
                    onCancelSuite={cancelSuite}
                    onEnterCodeMode={actions.onEnterCodeMode}
                    onEnterDebugMode={
                      practiceAllowed
                        ? meter.debugLocked
                          ? promptDebugLock
                          : actions.enterDebugMode
                        : isProblemRunLocked
                          ? promptProProblemLock
                          : openPracticeNotice
                    }
                    onEnterGuidedTyping={
                      practiceAllowed
                        ? actions.onEnterGuidedTyping
                        : isProblemRunLocked
                          ? promptProProblemLock
                          : openPracticeNotice
                    }
                    onToggleFocusMode={actions.onToggleFocusMode}
                    onResetDraft={trackedResetToSolution}
                    {...(!independentMode ? { onStartFresh: startIndependentAttempt } : {})}
                  />
                }
                narrowBody={narrowBody}
                focusMode={actions.focusMode}
                guidedTyping={reveals.typeAlong}
                debugMode={actions.debugMode}
                puzzleMode={actions.puzzleMode}
                puzzleDrill={actions.puzzleDrill}
                setPuzzleDrill={actions.setPuzzleDrill}
                typeAlongSessionId={actions.typeAlongSessionId}
                setGuidedTypingMode={actions.setGuidedTypingMode}
                showHarness={actions.showHarness}
                prepared={prepared}
                lang={lang}
                draft={draft}
                starterAvailable={starterAvailable}
                onCodeChange={onCodeChange}
                theme={theme}
                themePreset={themePreset}
                vimEnabled={actions.vimEnabled}
                editorPrefs={editorPrefs}
                languageAutocompleteEnabled={actions.languageAutocompleteEnabled}
                ghostEnabled={reveals.ghost}
                reference={reference}
                solutionView={solutionView}
                methodLabel={methodLabel}
                alternativeMethodSelected={alternativeMethodSelected}
                primaryMethodSource={primaryMethodSource}
                lineDecorations={reveals.decorations}
                editorViewRef={actions.editorViewRef}
                referenceOpen={actions.referenceOpen}
                referenceTab={actions.referenceTab}
                setReferenceTab={actions.setReferenceTab}
                diffIgnoreSpaces={actions.diffIgnoreSpaces}
                setDiffIgnoreSpaces={actions.setDiffIgnoreSpaces}
                diffIgnoreNewlines={actions.diffIgnoreNewlines}
                setDiffIgnoreNewlines={actions.setDiffIgnoreNewlines}
                referenceDiff={reveals.diff}
                revealConsent={
                  reveals.asking ? (
                    <SolutionViewConsent
                      gate={solutionView}
                      title={actions.guidedTyping ? 'Type-along' : 'Inline ghost'}
                      onClose={() => {
                        actions.setGhost(false);
                        actions.setGuidedTypingMode(false);
                      }}
                    />
                  ) : null
                }
                setReferenceOpen={actions.setReferenceOpen}
                debug={debugSession}
                debugSupported={debugSupported}
                debugLocked={meter.debugLocked || isProblemRunLocked}
                referenceLocked={isProblemRunLocked}
                draftLines={draftLines}
                testCases={testCases}
                completionTracked={completionTracked}
                caseId={caseId}
                selectCase={selectCase}
                exitDebugMode={actions.exitDebugMode}
                ioOpen={actions.ioOpen}
                setIoOpen={actions.setIoOpen}
                ioExpanded={actions.ioExpanded}
                setIoExpanded={actions.setIoExpanded}
                inputOpen={actions.inputOpen}
                setInputOpen={actions.setInputOpen}
                consoleTab={actions.consoleTab}
                setConsoleTab={actions.setConsoleTab}
                resultStatus={resultStatus}
                consoleTone={consoleTone}
                passedCaseIds={passedCaseIds}
                suiteReport={suiteReport}
                verificationState={verificationState}
                selectedCase={selectedCase}
                selectedInputText={selectedInputText}
                onCustomChange={onCustomChange}
                parsedInput={parsedInput}
                onLabPick={onLabPick}
                result={result}
                outputCopied={actions.outputCopied}
                copyOutput={actions.copyOutput}
                markdownCopied={actions.markdownCopied}
                copyMarkdown={actions.copyMarkdown}
                clear={clear}
                clearSuiteReport={clearSuiteReport}
                setWarning={setWarning}
                warning={warning}
                suiteRunning={suiteRunning}
                canonicalCaseCount={canonicalCaseCount}
                running={running}
                runUnavailableReason={runUnavailableReason}
                outputMatches={outputMatches}
                actualOutput={actualOutput}
                verdict={verdict}
                compileLineOffset={compileLineOffset}
                onJumpToLine={actions.jumpToLine}
                item={item}
                testEvidence={testEvidence}
                solutionReview={solutionReview}
                referenceTime={timeLabel}
                editorTools={editorTools}
                studyTools={studyTools}
                onFormat={quickCodeActions.onFormat}
                onSmartIndent={quickCodeActions.onSmartIndent}
                onFoldToggle={quickCodeActions.onFoldToggle}
                onResetSkeleton={confirmedDockReset}
                onToggleCompletions={quickCodeActions.onToggleCompletions}
                onToggleGhost={quickCodeActions.onToggleGhost}
                onToggleReference={quickCodeActions.onToggleReference}
                onToggleHarness={quickCodeActions.onToggleHarness}
                onCopyCode={quickCodeActions.onCopyCode}
                copied={actions.copied}
              />
            </PostSolveProvider>
          </HostedLabContext.Provider>
        </div>
      </PanelBodyShell>
    </PracticeAccessContext.Provider>
  );
}
