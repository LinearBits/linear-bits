import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import type { RunDenial, RunResult } from '@/lib/run';
import { attestingCases, type RunTestCase, type SuiteReport } from './runStudioShared';
import { bundledJudge, type Judge } from './judge';
import type { MockAssessmentAudience } from '@/store/interview/mockAssessmentStore';
import { keepEmptyCaseIds, type SuiteChargeListener } from './runSuiteExecution';
import { useRunStudioHistory } from './useRunStudioHistory';
import { useSingleCaseOutcome, type SingleRunAttempt } from './useSingleCaseOutcome';
import { useRunSuiteTrigger } from './useRunSuiteTrigger';
import {
  useTrustedRunVerification,
  type TrustedVerificationState,
} from './useTrustedRunVerification';

export type { TrustedVerificationState };

export interface UseRunStudioControllerArgs {
  itemId: string;
  contentVersion: string;
  skillIds: string[];
  methodKey: string;
  lang: string;
  reference: string;
  runnable: boolean;
  /**
   * False for a viewer who may read this problem but not practise it. Required,
   * not defaulted: the run entry points below are the enforcement point, and a
   * caller that forgets to answer must not silently get "yes".
   */
  practiceAllowed: boolean;
  verificationAudienceKey: string;
  mockAssessmentAudience: MockAssessmentAudience | null;
  canonicalSuiteCurrent: boolean;
  /** A due-review attempt is graded explicitly by DueReviewBar after reveal. */
  deferReviewScheduling?: boolean;
  /** Guest continuity stays local; account evidence requires the trusted v2 chain. */
  completionMode: 'guest' | 'trusted' | 'unavailable';
  savePersonalization?: boolean;
  saveLocally?: boolean;
  /** Stable account id for the persisted run ring; absent keeps history transient. */
  historyOwnerId?: string | null;
  /** Expected authenticated profile ID for cross-tab account-switch protection. */
  expectedProfileId?: string;
  verificationUnavailableMessage?: string;
  /** Everything the judge grades: visible canonical cases plus held-out ones. */
  gradedCases: RunTestCase[];
  selectedCase: RunTestCase | null;
  /** Swapped in tests, and the seam a server-side judge lands on. */
  judge?: Judge;
  independentModeRef: MutableRefObject<boolean>;
  draftRef: MutableRefObject<string>;
  runningRef: MutableRefObject<boolean>;
  onSuiteDenied?: (denial: RunDenial) => void;
  onSuiteCharged?: SuiteChargeListener;
  running: boolean;
  result: RunResult | null;
  clear: () => void;
  setIoOpen: (open: boolean) => void;
  setWarning: (warning: string | null) => void;
  setTimerRunning: (running: boolean) => void;
  /** Challenge issuance said the problem changed: reload it. */
  onContentVersionStale?: () => void;
}

export interface PublicActivationFollowup {
  nextItemId: string;
  nextTitle: string;
  reviewScheduled: boolean;
  /** A verified pass latched this solve into My Learning. Only then may copy say it is saved. */
  solveSaved: boolean;
}

/**
 * Owns run-history persistence and canonical suite status for Run Studio.
 * Single-run triggering stays in the body; this hook records history + suite passes.
 */
export function useRunStudioController({
  itemId,
  contentVersion,
  skillIds,
  methodKey,
  lang,
  reference,
  runnable,
  practiceAllowed,
  verificationAudienceKey,
  mockAssessmentAudience,
  canonicalSuiteCurrent,
  deferReviewScheduling = false,
  completionMode,
  savePersonalization = completionMode === 'trusted',
  saveLocally = savePersonalization,
  historyOwnerId = null,
  expectedProfileId,
  verificationUnavailableMessage = 'Secure verification is unavailable right now. This pass stays local-only and My Learning was not updated.',
  gradedCases,
  selectedCase,
  judge = bundledJudge,
  independentModeRef,
  draftRef,
  runningRef,
  onSuiteDenied,
  onSuiteCharged,
  running,
  result,
  clear,
  setIoOpen,
  setWarning,
  setTimerRunning,
  onContentVersionStale,
}: UseRunStudioControllerArgs) {
  const [passedCaseIds, setPassedCaseIds] = useState<ReadonlySet<string>>(new Set());
  const [suiteRunning, setSuiteRunning] = useState(false);
  const [suiteReport, setSuiteReport] = useState<SuiteReport | null>(null);
  const [suiteSource, setSuiteSource] = useState<string | null>(null);
  const persistentHistoryOwner = saveLocally ? historyOwnerId?.trim() || null : null;
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const suiteRunIdRef = useRef(0);
  const suiteAbortRef = useRef<AbortController | null>(null);
  const retryAttemptRef = useRef<string | null>(null);
  const verificationContextRef = useRef({
    itemId,
    contentVersion,
    language: lang,
    audienceKey: verificationAudienceKey,
  });
  verificationContextRef.current = {
    itemId,
    contentVersion,
    language: lang,
    audienceKey: verificationAudienceKey,
  };
  const runCaseRef = useRef<SingleRunAttempt | null>(null);
  const practiceAllowedRef = useRef(practiceAllowed);
  practiceAllowedRef.current = practiceAllowed;
  const previousPracticeAllowedRef = useRef(practiceAllowed);

  const canonicalCases = useMemo(
    () => gradedCases.filter((testCase) => testCase.runnerCase !== undefined),
    [gradedCases],
  );
  const attesting = useMemo(() => attestingCases(gradedCases), [gradedCases]);
  const verificationTriggerCases = attesting;

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setTimeout(() => setCooldownSeconds((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSeconds]);

  const startCooldown = useCallback((cooldownMs: number) => {
    if (cooldownMs <= 0) return;
    setCooldownSeconds(Math.ceil(cooldownMs / 1000));
  }, []);

  const abortSuiteRun = useCallback(() => {
    suiteAbortRef.current?.abort();
    suiteAbortRef.current = null;
  }, []);

  useEffect(
    () => () => {
      suiteRunIdRef.current += 1;
      suiteAbortRef.current?.abort();
      suiteAbortRef.current = null;
    },
    [],
  );

  const onAudienceSwitchReset = useCallback(() => {
    suiteRunIdRef.current += 1;
    abortSuiteRun();
    runCaseRef.current = null;
    retryAttemptRef.current = null;
    setPassedCaseIds(keepEmptyCaseIds);
    setSuiteRunning(false);
    setSuiteReport(null);
    setSuiteSource(null);
  }, [abortSuiteRun]);

  const {
    history,
    activationFollowup,
    setActivationFollowup,
    recordHistory,
    onClearHistory,
    runHistoryAudienceRef,
  } = useRunStudioHistory({
    itemId,
    methodKey,
    lang,
    persistentHistoryOwner,
    verificationAudienceKey,
    saveLocally,
    deferReviewScheduling,
    running,
    result,
    suiteReport,
    suiteRunning,
    selectedCase,
    judge,
    setWarning,
    startCooldown,
    onAudienceSwitchReset,
  });

  const { verificationState, abortTrustedVerification, clearVerificationAttempt, triggerSubmit } =
    useTrustedRunVerification({
      itemId,
      contentVersion,
      skillIds,
      methodKey,
      lang,
      reference,
      practiceAllowed,
      suiteRunning,
      cooldownSeconds,
      verificationAudienceKey,
      mockAssessmentAudience,
      deferReviewScheduling,
      completionMode,
      savePersonalization,
      saveLocally,
      expectedProfileId,
      verificationUnavailableMessage,
      independentModeRef,
      draftRef,
      runningRef,
      practiceAllowedRef,
      verificationContextRef,
      setActivationFollowup,
      setWarning,
      setTimerRunning,
      onSuiteCharged,
      onContentVersionStale,
    });

  const invalidateSuiteEvidence = useCallback(() => {
    setPassedCaseIds(keepEmptyCaseIds);
    setSuiteReport(null);
    setSuiteRunning(false);
    suiteRunIdRef.current += 1;
    abortSuiteRun();
    abortTrustedVerification();
    clearVerificationAttempt();
    runCaseRef.current = null;
    runHistoryAudienceRef.current = null;
  }, [abortSuiteRun, abortTrustedVerification, clearVerificationAttempt, runHistoryAudienceRef]);

  const cancelSuite = useCallback(() => {
    suiteRunIdRef.current += 1;
    abortSuiteRun();
    abortTrustedVerification();
    setSuiteRunning(false);
  }, [abortSuiteRun, abortTrustedVerification]);

  useEffect(() => {
    const wasAllowed = previousPracticeAllowedRef.current;
    previousPracticeAllowedRef.current = practiceAllowed;
    if (!wasAllowed || practiceAllowed) return;
    runCaseRef.current = null;
    invalidateSuiteEvidence();
    clear();
  }, [clear, invalidateSuiteEvidence, practiceAllowed]);

  const { beginSingleRun, triggerRunAll } = useRunSuiteTrigger({
    itemId,
    contentVersion,
    lang,
    reference,
    runnable,
    practiceAllowed,
    canonicalSuiteCurrent,
    completionMode,
    savePersonalization,
    expectedProfileId,
    verificationAudienceKey,
    mockAssessmentAudience,
    canonicalCases,
    attesting,
    judge,
    cooldownSeconds,
    suiteRunning,
    verificationStatus: verificationState.status,
    suiteRunIdRef,
    suiteAbortRef,
    retryAttemptRef,
    verificationContextRef,
    runHistoryAudienceRef,
    runCaseRef,
    practiceAllowedRef,
    independentModeRef,
    draftRef,
    runningRef,
    abortSuiteRun,
    abortTrustedVerification,
    setSuiteRunning,
    setSuiteReport,
    setSuiteSource,
    setPassedCaseIds,
    setIoOpen,
    clear,
    setWarning,
    setTimerRunning,
    startCooldown,
    recordHistory,
    onSuiteDenied,
    onSuiteCharged,
  });

  useSingleCaseOutcome({
    practiceAllowed,
    running,
    result,
    runCaseRef,
    verificationAudienceKey,
    mockAssessmentAudience,
    itemId,
    canonicalSuiteCurrent,
    judge,
    draftRef,
    verificationTriggerCases,
    passedCaseIds,
    setPassedCaseIds,
    completionMode,
    setTimerRunning,
  });

  const clearSuiteReport = useCallback(() => {
    setSuiteReport(null);
  }, []);

  return {
    passedCaseIds,
    suiteRunning,
    suiteReport,
    suiteSource,
    verificationState,
    history,
    activationFollowup,
    canonicalCases,
    cooldownSeconds,
    suiteRunIdRef,
    onClearHistory,
    invalidateSuiteEvidence,
    clearSuiteReport,
    cancelSuite,
    beginSingleRun,
    triggerRunAll,
    triggerSubmit,
  };
}
