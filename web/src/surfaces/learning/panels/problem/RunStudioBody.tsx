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
  useCodeRunner,
  useRunnableLang,
} from '@/lib/run';
import { isPrimaryChainVariant } from '@/domain/learn/codeVariants';
import { useCanvasStatic } from '@/lib/canvas/canvasContext';
import { recordEngagement } from '@/lib/analytics/engagement';
import { getTag } from '@/content/tags';
import { useWorkspaceAppearance } from '@/store/workspace';
import { PanelNodeHeader } from '@/surfaces/learning/panels/PanelNodeHeader';
import { catalog } from '@/content/catalogStore';
import { useEditorPrefs } from '@/store/user-prefs';
import {
  useCodeStudioTimer,
  useRecallTimerLabel,
} from '@/surfaces/learning/learn/studio/hooks/useCodeStudioTimer';
import {
  codeVariantApproachLabel,
  codeVariantIdentity,
} from '@/surfaces/learning/panels/shared/codeVariants';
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
import { usePremiumActionIntentHandler } from '@/surfaces/commerce/billing/checkout/premiumActionResume';
import type { PremiumActionIntent } from '@/store/billing/premiumActionIntent';

type PreparedProgram = ReturnType<typeof buildRunnableProgram>;

const PREPARE_DEBOUNCE_MS = 150;

/**
 * A `prepared` view that builds on first read instead of on render. The run path
 * needs the live draft, but building it eagerly re-ran the whole program assembly
 * (several regex scans over the source) on every keystroke.
 */
function lazyPrepared(build: () => PreparedProgram): PreparedProgram {
  let resolved: PreparedProgram | null = null;
  const resolve = () => (resolved ??= build());
  return {
    get ok() {
      return resolve().ok;
    },
    get error() {
      const current = resolve();
      return current.ok ? '' : current.error;
    },
    get program() {
      const current = resolve();
      return current.ok ? current.program : undefined;
    },
  } as unknown as PreparedProgram;
}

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
  const { reference, code, active, theme, variants, proSolutionLanguages, setActive, timeLabel } =
    useCodeStudioContent();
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
      reference.trim()
        ? ''
        : inferFallbackStarterStub({
            lang,
            itemId: item.id,
            title: item.title,
            pluginCode: plugin?.code?.text,
            sampleInput: testCases[0]?.input,
            sampleExpected: testCases[0]?.expected ?? testCases[0]?.workedOutcome,
          }),
    [item.id, item.title, lang, plugin?.code?.text, reference, testCases],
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

  const selectedInputText = selectedCase ? formatRunnableInput(selectedCase.input) : customText;
  const parsedInput = useMemo(
    () =>
      selectedCase
        ? { ok: true as const, value: selectedCase.input }
        : parseRunnableInput(customText),
    [customText, selectedCase],
  );
  const buildPrepared = useCallback(
    (source: string): PreparedProgram =>
      parsedInput.ok
        ? buildRunnableProgram(source, lang, parsedInput.value, item.id)
        : { ok: false as const, error: parsedInput.error },
    [item.id, lang, parsedInput],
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
  const resumePremiumAction = useCallback(
    (intent: PremiumActionIntent): boolean => {
      if ('itemId' in intent && intent.itemId !== item.id) return false;
      if (intent.kind === 'start-debug-trace') {
        if (!practiceAllowed || !debugSupported || !runnable || running || suiteRunning) {
          return false;
        }
        enterDebugMode();
        return true;
      }
      if (intent.kind === 'open-alternative-solution') {
        if (!practiceAllowed) return false;
        const alternativeIndex = variants.findIndex((variant) => !isPrimaryChainVariant(variant));
        if (alternativeIndex < 0) return false;
        setActive(alternativeIndex);
        setReferenceOpen(true);
        return true;
      }
      return false;
    },
    [
      debugSupported,
      enterDebugMode,
      item.id,
      practiceAllowed,
      runnable,
      running,
      setActive,
      setReferenceOpen,
      suiteRunning,
      variants,
    ],
  );
  usePremiumActionIntentHandler(resumePremiumAction);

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
      selectCase={selectCase}
      selectedCase={selectedCase}
      selectedInputText={selectedInputText}
      parsedInput={parsedInput}
      prepared={prepared}
      markReferenceRevealed={markReferenceRevealed}
      trackedResetToSolution={trackedResetToSolution}
      startIndependentAttempt={startIndependentAttempt}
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
