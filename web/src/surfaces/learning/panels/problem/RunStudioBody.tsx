import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { HeaderDensity, PanelNodeHeaderProps } from '@/core/panelNodeBodyTypes';
import {
  DEFAULT_PROGRAMMING_LANGUAGE,
  normalizeProgrammingLanguage,
} from '@/lib/programmingLanguage';
import { canonicalSuiteMatchesContentVersion } from '@/store/study/canonicalRunEvidence';
import { CodeStudioProvider } from '@/surfaces/learning/learn/studio/CodeStudio';
import {
  useCodeStudioContent,
  useCodeStudioContentOptional,
  useCodeStudioPhase,
} from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { AssembleModeProvider } from '@/surfaces/learning/learn/studio/components/assemble/assembleModeContext';
import { SourceEmptyState } from '@/surfaces/learning/learn/studio/components/CodeStudioSourceNotice';
import {
  RUN_PLAN_PENDING,
  RUN_PLAN_UNCONFIRMED,
  useRunMeter,
} from '@/surfaces/learning/learn/studio/components/runner/runMeter';
import {
  buildRunnableProgram,
  formatRunnableInput,
  parseRunnableInput,
  prepareSnippetRun,
  snippetUsesHarness,
  useCodeRunner,
  useRunnableLang,
} from '@/lib/run';
import { coursePracticeStdin } from '@/lib/run/coursePracticeStdin';
import { isPrimaryChainVariant } from '@/domain/learn/codeVariants';
import { useCanvasStatic } from '@/lib/canvas/canvasContext';
import { recordEngagement } from '@/lib/analytics/engagement';
import { getTag } from '@/content/tags';
import { useWorkspaceAppearance } from '@/store/workspace';
import { PanelNodeHeader } from '@/surfaces/learning/panels/PanelNodeHeader';
import { useLiveCatalog } from '@/content/catalogStore';
import { useEditorPrefs } from '@/store/user-prefs';
import {
  useCodeStudioTimer,
  useRecallTimerLabel,
} from '@/surfaces/learning/learn/studio/hooks/useCodeStudioTimer';
import {
  codeVariantApproachLabel,
  codeVariantIdentity,
} from '@/surfaces/learning/learn/problems/codeVariants';
import { attestingCases } from './run-studio/runStudioShared';
import { inferFallbackStarterStub } from './run-studio/starterStub';
import { useRunStudioTestCases } from './run-studio/useRunStudioTestCases';
import { useRunStudioDraft, type RunStudioDraftSideEffects } from './run-studio/useRunStudioDraft';
import { useDebugSession } from './run-studio/useDebugSession';
import { useRunStudioController } from './run-studio/useRunStudioController';
import { useStaleProblemRefresh } from './run-studio/useStaleProblemRefresh';
import { useRunStudioActions } from './run-studio/useRunStudioActions';
import { useRunStudioAccess } from './run-studio/useRunStudioAccess';
import { useRunStudioDerivedState } from './run-studio/useRunStudioDerivedState';
import { RunStudioStageView } from './run-studio/RunStudioStageView';
import {
  lazyPrepared,
  PREPARE_DEBOUNCE_MS,
  type PreparedProgram,
  useRunStudioPremiumResume,
} from './run-studio/runStudioPrepared';

function RunStudioInner({
  headerProps,
  hideHeader,
  headerDensity,
  narrowBody,
}: {
  headerProps: PanelNodeHeaderProps;
  hideHeader: boolean;
  headerDensity: HeaderDensity;
  narrowBody: boolean;
}) {
  const {
    reference,
    code,
    active,
    theme,
    variants,
    proSolutionLanguages,
    setActive,
    timeLabel,
    solutionView,
  } = useCodeStudioContent();
  const { hasReassemble } = useCodeStudioPhase();
  const { item, plugin, inputId, setInputId } = useCanvasStatic();
  const analyticsPattern = item.tags.find((id) => getTag(id).kind === 'pattern');
  const { themePreset } = useWorkspaceAppearance();
  const lang = code?.lang ?? DEFAULT_PROGRAMMING_LANGUAGE;
  const methodKey = code ? codeVariantIdentity(code, active) : `variant-${active}`;
  const methodLabel = code ? codeVariantApproachLabel(code, active) : 'Reference';
  const alternativeMethodSelected = Boolean(code && !isPrimaryChainVariant(code));
  const methodLanguage = normalizeProgrammingLanguage(code?.lang);
  const primaryMethodSource =
    alternativeMethodSelected && methodLanguage
      ? (variants.find(
          (variant) =>
            isPrimaryChainVariant(variant) &&
            normalizeProgrammingLanguage(variant.lang) === methodLanguage,
        )?.text ?? null)
      : null;
  const catalog = useLiveCatalog();
  const { runnable, disabledReason } = useRunnableLang(lang);
  const bundledSuiteVersion = catalog.getItem(item.id)?.contentVersion ?? item.contentVersion;
  const canonicalSuiteCurrent = canonicalSuiteMatchesContentVersion(
    item.contentVersion,
    bundledSuiteVersion,
  );
  const { testCases, gradedCases } = useRunStudioTestCases(item, plugin);
  const completionTracked = attestingCases(gradedCases).length > 0;
  const runMeter = useRunMeter('hosted code execution', 'run-studio', lang);

  const access = useRunStudioAccess({
    itemId: item.id,
    contentVersion: item.contentVersion,
    lang,
    runnable,
    disabledReason,
    meter: runMeter,
    planPendingLabel: RUN_PLAN_PENDING,
    planUnconfirmedLabel: RUN_PLAN_UNCONFIRMED,
  });
  const {
    auth,
    canSavePersonalization,
    canSaveDraft,
    historyOwnerId,
    mockAssessmentAudience,
    activeReview,
    meter,
    completionAccess,
    verificationAudienceKey,
    practiceAllowed,
    isProblemRunLocked,
    openPracticeNotice,
    promptProProblemLock,
    debugSupported,
    handleDebugCharged,
    expectedProfileId,
    handleRunDenied,
  } = access;

  const [warning, setWarning] = useState<string | null>(null);
  const [editorPrefs, setEditorPrefs] = useEditorPrefs(canSaveDraft);
  const { timerRunning, setTimerRunning, setTimerSec, timerStore } = useCodeStudioTimer(
    item.id,
    active,
  );
  const timerLabel = useRecallTimerLabel(timerStore);
  const { running, result, run, clear } = useCodeRunner(verificationAudienceKey);

  const sideEffectsRef = useRef<RunStudioDraftSideEffects>({
    invalidateSuiteEvidence: () => {},
    debugInvalidate: () => {},
    debugReset: () => {},
    clear: () => {},
  });

  const methodKeyResetRef = useRef(() => {});
  const onMethodKeyChange = useCallback(() => methodKeyResetRef.current(), []);
  const answerAssistsCloseRef = useRef(() => {});
  const onFreshAttempt = useCallback(() => answerAssistsCloseRef.current(), []);
  const onDraftActivity = useCallback(() => setWarning(null), []);

  const fallbackStarter = useMemo(
    () =>
      reference.trim() || code?.starterCode?.trim()
        ? ''
        : inferFallbackStarterStub({
            lang,
            itemId: item.id,
            title: item.title,
            pluginCode: plugin?.code?.text,
            sampleInput: testCases[0]?.input,
            sampleExpected: testCases[0]?.expected ?? testCases[0]?.workedOutcome,
          }),
    [code?.starterCode, item.id, item.title, lang, plugin?.code?.text, reference, testCases],
  );

  const {
    draft,
    draftRef,
    starterAvailable,
    independentMode,
    independentModeRef,
    caseId,
    customText,
    selectedCase,
    onCodeChange,
    onCustomChange,
    selectCase,
    onLabPick,
    resetToSolution,
    startIndependentAttempt,
    markReferenceRevealed,
  } = useRunStudioDraft({
    itemId: item.id,
    methodKey,
    reference,
    starterCode: code?.starterCode,
    fallbackStarter,
    lang,
    inputId,
    setInputId,
    testCases,
    sideEffectsRef,
    setTimerRunning,
    setTimerSec,
    onMethodKeyChange,
    onDraftActivity,
    onFreshAttempt,
    canSave: canSaveDraft,
  });

  const trackedResetToSolution = useCallback(() => {
    recordEngagement('editor_action', {
      section: 'problem',
      feature: 'code_editor',
      action: 'reset',
      problemId: item.id,
      pattern: analyticsPattern,
    });
    resetToSolution();
  }, [analyticsPattern, item.id, resetToSolution]);

  const stdin = selectedCase
    ? coursePracticeStdin(item.id, selectedCase.id, selectedCase.input)
    : undefined;
  const selectedInputText =
    stdin ?? (selectedCase ? formatRunnableInput(selectedCase.input) : customText);
  const parsedInput = useMemo(
    () =>
      selectedCase
        ? { ok: true as const, value: selectedCase.input }
        : parseRunnableInput(customText),
    [customText, selectedCase],
  );
  const buildPrepared = useCallback(
    (source: string): PreparedProgram => {
      if (stdin !== undefined && !snippetUsesHarness(source, lang)) {
        const run = prepareSnippetRun(source, lang, stdin);
        if (!run.ok) return run;
        return {
          ok: true,
          program: {
            source: run.code,
            stdin: run.stdin,
            entrypoint: 'program',
            harness: 'The example is passed directly to standard input.',
          },
        };
      }
      return parsedInput.ok
        ? buildRunnableProgram(source, lang, parsedInput.value, item.id)
        : { ok: false as const, error: parsedInput.error };
    },
    [item.id, lang, parsedInput, stdin],
  );

  const [displayDraft, setDisplayDraft] = useState(draft);
  useEffect(() => {
    if (displayDraft === draft) return;
    const timer = window.setTimeout(() => setDisplayDraft(draft), PREPARE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [displayDraft, draft]);
  const prepared = useMemo(() => buildPrepared(displayDraft), [buildPrepared, displayDraft]);
  const preparedForRun = useMemo(
    () => lazyPrepared(() => buildPrepared(draft)),
    [buildPrepared, draft],
  );

  const debug = useDebugSession({
    draft,
    lang,
    input: parsedInput.ok ? parsedInput.value : null,
    inputError: parsedInput.ok ? null : parsedInput.error,
    slug: item.id,
    ...(expectedProfileId ? { expectedProfileId } : {}),
    onCharged: handleDebugCharged,
    onDenied: handleRunDenied,
  });
  const debugInvalidate = debug.invalidate;
  const debugReset = debug.reset;
  const debugSession = useMemo(() => {
    if (!practiceAllowed) {
      return {
        ...debug,
        record: isProblemRunLocked ? promptProProblemLock : openPracticeNotice,
      };
    }
    return {
      ...debug,
      record: () => {
        if (!meter.allowRun('debug_trace', lang)) return;
        debug.record();
      },
    };
  }, [
    debug,
    isProblemRunLocked,
    lang,
    meter,
    openPracticeNotice,
    practiceAllowed,
    promptProProblemLock,
  ]);
  const debugRecord = debugSession.record;

  const runningRef = useRef(running);
  runningRef.current = running;

  const ioOpenBridgeRef = useRef<(open: boolean) => void>(() => {});
  const setIoOpenBridge = useCallback((open: boolean) => ioOpenBridgeRef.current(open), []);

  const {
    passedCaseIds,
    suiteRunning,
    suiteReport,
    suiteSource,
    verificationState,
    history,
    activationFollowup,
    canonicalCases,
    cooldownSeconds,
    onClearHistory,
    invalidateSuiteEvidence,
    clearSuiteReport,
    cancelSuite,
    beginSingleRun,
    triggerRunAll,
    triggerSubmit,
  } = useRunStudioController({
    itemId: item.id,
    contentVersion: item.contentVersion,
    skillIds: item.skillIds,
    methodKey,
    lang,
    reference,
    runnable,
    practiceAllowed,
    verificationAudienceKey,
    mockAssessmentAudience,
    canonicalSuiteCurrent,
    deferReviewScheduling: activeReview?.currentId === item.id,
    completionMode: completionAccess.mode,
    savePersonalization: canSavePersonalization,
    saveLocally: canSaveDraft,
    historyOwnerId,
    ...(expectedProfileId ? { expectedProfileId } : {}),
    verificationUnavailableMessage: completionAccess.unavailableMessage,
    gradedCases,
    selectedCase,
    independentModeRef,
    draftRef,
    runningRef,
    running,
    result,
    clear,
    setIoOpen: setIoOpenBridge,
    setWarning,
    setTimerRunning,
    onSuiteDenied: handleRunDenied,
    onSuiteCharged: meter.noteCharged,
    onContentVersionStale: useStaleProblemRefresh(item),
  });

  sideEffectsRef.current = {
    invalidateSuiteEvidence,
    debugInvalidate,
    debugReset,
    clear,
  };

  const guardedTriggerRunAll = useCallback(() => {
    if (!meter.allowRun('code_run', lang)) return;
    recordEngagement('editor_action', {
      section: 'problem',
      feature: 'code_editor',
      action: 'run',
      problemId: item.id,
      pattern: analyticsPattern,
    });
    void triggerRunAll();
  }, [analyticsPattern, item.id, lang, meter, triggerRunAll]);
  const guardedSubmit = useCallback(() => {
    if (!meter.allowRun('code_run')) return;
    recordEngagement('editor_action', {
      section: 'problem',
      feature: 'code_editor',
      action: 'submit',
      problemId: item.id,
      pattern: analyticsPattern,
    });
    void triggerSubmit();
  }, [analyticsPattern, item.id, meter, triggerSubmit]);
  const requestRun = useCallback(() => meter.allowRun('code_run', lang), [lang, meter]);
  const promptRunLock = useCallback(() => {
    meter.allowRun('code_run', lang);
  }, [lang, meter]);
  const promptDebugLock = useCallback(() => {
    meter.allowRun('debug_trace', lang);
  }, [lang, meter]);

  const actions = useRunStudioActions({
    itemId: item.id,
    pattern: analyticsPattern,
    itemTitle: item.title,
    active,
    lang,
    reference,
    runnable,
    practiceAllowed,
    practiceSettled: access.practiceSettled,
    debugSupported,
    canonicalSuiteCurrent,
    suiteRunning,
    cooldownSeconds,
    result,
    suiteReport,
    selectedCase,
    selectedInputText,
    prepared: preparedForRun,
    draftRef,
    independentModeRef,
    runningRef,
    ...(expectedProfileId ? { expectedProfileId } : {}),
    run,
    beginSingleRun,
    triggerRunAll: guardedTriggerRunAll,
    requestRun,
    debugRecord,
    debugReset,
    debugCurrentStepLine: debug.currentStep?.line,
    setWarning,
    onAnswerReveal: markReferenceRevealed,
    onLockedPractice: isProblemRunLocked ? promptProProblemLock : openPracticeNotice,
  });
  const { enterDebugMode, setReferenceOpen } = actions;
  useRunStudioPremiumResume({
    itemId: item.id,
    practiceAllowed,
    debugSupported,
    runnable,
    running,
    suiteRunning,
    enterDebugMode,
    variants,
    setActive,
    setReferenceOpen,
  });

  methodKeyResetRef.current = actions.onMethodKeyChange;
  answerAssistsCloseRef.current = actions.closeAnswerAssists;
  ioOpenBridgeRef.current = actions.setIoOpen;

  const derived = useRunStudioDerivedState({
    itemId: item.id,
    analyticsPattern,
    lang,
    methodKey,
    reference,
    variants,
    active,
    codeApproachLabel: code?.approachLabel,
    targetTime: plugin?.meta?.timeComplexity,
    draft,
    draftRef,
    displayDraft,
    prepared,
    result,
    running,
    clear,
    selectedCase,
    suiteRunning,
    suiteReport,
    suiteSource,
    canonicalCaseCount: canonicalCases.length,
    passedCaseIds,
    gradedCases,
    practiceAllowed,
    expectedProfileId,
    onLockedPractice: isProblemRunLocked ? promptProProblemLock : openPracticeNotice,
    trackedResetToSolution,
    meter,
    auth,
    actions,
    debug,
    handleRunDenied,
  });

  const header = !hideHeader && <PanelNodeHeader {...headerProps} />;

  return (
    <RunStudioStageView
      header={header}
      headerDensity={headerDensity}
      narrowBody={narrowBody}
      item={item}
      lang={lang}
      theme={theme}
      themePreset={themePreset}
      reference={reference}
      solutionView={solutionView}
      variants={variants}
      proSolutionLanguages={proSolutionLanguages}
      active={active}
      setActive={setActive}
      timeLabel={timeLabel}
      hasReassemble={hasReassemble}
      disabledReason={disabledReason}
      running={running}
      result={result}
      clear={clear}
      access={access}
      draft={draft}
      starterAvailable={starterAvailable}
      independentMode={independentMode}
      onCodeChange={onCodeChange}
      onCustomChange={onCustomChange}
      onLabPick={onLabPick}
      testCases={testCases}
      caseId={caseId}
      customText={customText}
      methodKey={methodKey}
      selectCase={selectCase}
      selectedCase={selectedCase}
      selectedInputText={selectedInputText}
      parsedInput={parsedInput}
      prepared={prepared}
      markReferenceRevealed={markReferenceRevealed}
      trackedResetToSolution={trackedResetToSolution}
      startIndependentAttempt={() => void startIndependentAttempt()}
      editorPrefs={editorPrefs}
      setEditorPrefs={setEditorPrefs}
      timerRunning={timerRunning}
      setTimerRunning={setTimerRunning}
      timerLabel={timerLabel}
      passedCaseIds={passedCaseIds}
      suiteRunning={suiteRunning}
      suiteReport={suiteReport}
      suiteSource={suiteSource}
      verificationState={verificationState}
      history={history}
      activationFollowup={activationFollowup}
      canonicalCases={canonicalCases}
      cooldownSeconds={cooldownSeconds}
      completionTracked={completionTracked}
      onClearHistory={onClearHistory}
      clearSuiteReport={clearSuiteReport}
      cancelSuite={cancelSuite}
      guardedTriggerRunAll={guardedTriggerRunAll}
      guardedSubmit={guardedSubmit}
      promptRunLock={promptRunLock}
      promptDebugLock={promptDebugLock}
      warning={warning}
      setWarning={setWarning}
      actions={actions}
      debugSession={debugSession}
      derived={derived}
      alternativeMethodSelected={alternativeMethodSelected}
      methodLabel={methodLabel}
      primaryMethodSource={primaryMethodSource}
      emptySourceNode={
        <SourceEmptyState title="Nothing to run" hint="This problem has no source to run." />
      }
    />
  );
}

export function RunStudioBody(props: {
  headerProps: PanelNodeHeaderProps;
  hideHeader: boolean;
  headerDensity: HeaderDensity;
  narrowBody: boolean;
}) {
  const sharedContent = useCodeStudioContentOptional();
  if (sharedContent) {
    return (
      <AssembleModeProvider>
        <RunStudioInner {...props} />
      </AssembleModeProvider>
    );
  }
  return (
    <CodeStudioProvider>
      <AssembleModeProvider>
        <RunStudioInner {...props} />
      </AssembleModeProvider>
    </CodeStudioProvider>
  );
}
