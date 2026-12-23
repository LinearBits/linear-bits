import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { isMeaningfullyIndependentSource } from '@/store/study/canonicalRunEvidence';
import {
  notifySubmissionHistory,
  submissionsApi,
} from '@/surfaces/learning/learn/submissions/submissionsClient';
import { newSubmissionId } from '@/platform/api/submissions';
import { newRunNonce, type RunDenial } from '@/lib/run';
import {
  isShapeOnlyCase,
  type RunTestCase,
  type SuiteCaseResult,
  type SuiteReport,
} from './runStudioShared';
import type { Judge } from './judge';
import { classifyRunnerOutage, runnerOutageWarning } from '@/lib/run/runVerdict';
import type { RunHistoryEntry } from '@/store/persistence/runHistory';
import {
  recordMockAssessmentOutcome,
  type MockAssessmentAudience,
} from '@/store/interview/mockAssessmentStore';
import {
  runSuiteAsSingleProgram,
  runSuitePerCaseFallback,
  suiteVerdict,
  type SuiteChargeListener,
} from './runSuiteExecution';
import type { SingleRunAttempt } from './useSingleCaseOutcome';
import type { TrustedVerificationState } from './useTrustedRunVerification';

export function useRunSuiteTrigger({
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
  verificationStatus,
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
}: {
  itemId: string;
  contentVersion: string;
  lang: string;
  reference: string;
  runnable: boolean;
  practiceAllowed: boolean;
  canonicalSuiteCurrent: boolean;
  completionMode: 'guest' | 'trusted' | 'unavailable';
  savePersonalization: boolean;
  expectedProfileId: string | undefined;
  verificationAudienceKey: string;
  mockAssessmentAudience: MockAssessmentAudience | null;
  canonicalCases: RunTestCase[];
  attesting: RunTestCase[];
  judge: Judge;
  cooldownSeconds: number;
  suiteRunning: boolean;
  verificationStatus: TrustedVerificationState['status'];
  suiteRunIdRef: MutableRefObject<number>;
  suiteAbortRef: MutableRefObject<AbortController | null>;
  retryAttemptRef: MutableRefObject<string | null>;
  verificationContextRef: MutableRefObject<{ audienceKey: string }>;
  runHistoryAudienceRef: MutableRefObject<string | null>;
  runCaseRef: MutableRefObject<SingleRunAttempt | null>;
  practiceAllowedRef: MutableRefObject<boolean>;
  independentModeRef: MutableRefObject<boolean>;
  draftRef: MutableRefObject<string>;
  runningRef: MutableRefObject<boolean>;
  abortSuiteRun: () => void;
  abortTrustedVerification: () => void;
  setSuiteRunning: Dispatch<SetStateAction<boolean>>;
  setSuiteReport: Dispatch<SetStateAction<SuiteReport | null>>;
  setSuiteSource: Dispatch<SetStateAction<string | null>>;
  setPassedCaseIds: Dispatch<SetStateAction<ReadonlySet<string>>>;
  setIoOpen: (open: boolean) => void;
  clear: () => void;
  setWarning: (warning: string | null) => void;
  setTimerRunning: (running: boolean) => void;
  startCooldown: (ms: number) => void;
  recordHistory: (entry: RunHistoryEntry) => void;
  onSuiteDenied: ((denial: RunDenial) => void) | undefined;
  onSuiteCharged: SuiteChargeListener | undefined;
}) {
  const beginSingleRun = useCallback(
    (testCase: RunTestCase | null, independent: boolean) => {
      if (!practiceAllowed) return;
      suiteRunIdRef.current += 1;
      setSuiteRunning(false);
      abortSuiteRun();
      abortTrustedVerification();
      setSuiteReport(null);
      runHistoryAudienceRef.current = verificationAudienceKey;
      runCaseRef.current = {
        testCase,
        independent,
        source: draftRef.current,
        audienceKey: verificationAudienceKey,
      };
    },
    [
      abortSuiteRun,
      abortTrustedVerification,
      draftRef,
      practiceAllowed,
      runCaseRef,
      runHistoryAudienceRef,
      setSuiteReport,
      setSuiteRunning,
      suiteRunIdRef,
      verificationAudienceKey,
    ],
  );

  const runtime = useAppRuntime();
  const triggerRunAll = useCallback(async () => {
    if (!practiceAllowed) return;
    if (!runnable || runningRef.current || suiteRunning || canonicalCases.length === 0) return;
    if (verificationStatus === 'verifying') return;
    if (cooldownSeconds > 0) return;
    const source = draftRef.current;
    const runAudienceKey = verificationAudienceKey;
    const runId = ++suiteRunIdRef.current;
    const meterAttempt = retryAttemptRef.current ?? newRunNonce();
    retryAttemptRef.current = null;
    abortSuiteRun();
    const abortController = new AbortController();
    suiteAbortRef.current = abortController;
    const independent = isMeaningfullyIndependentSource(
      source,
      reference,
      independentModeRef.current,
    );
    setSuiteRunning(true);
    setSuiteSource(source);
    const releaseSuite = () => {
      if (suiteRunIdRef.current !== runId) return;
      setSuiteRunning(false);
      suiteAbortRef.current = null;
    };
    const isCurrentSuiteRun = () =>
      practiceAllowedRef.current &&
      runId === suiteRunIdRef.current &&
      !abortController.signal.aborted &&
      verificationContextRef.current.audienceKey === runAudienceKey;
    setSuiteReport({
      cases: [],
      total: canonicalCases.length,
      durationMs: 0,
      measurement: 'per-case',
    });
    setIoOpen(true);
    clear();
    setWarning(
      !canonicalSuiteCurrent
        ? 'This problem changed after its bundled tests were published. You can run code, but completion evidence is paused until the canonical test suite is updated.'
        : independent
          ? null
          : independentModeRef.current
            ? 'Exploration suite — this draft still matches the reference solution too closely to count for completion.'
            : 'Reference-assisted suite. Reset recall to the starter before authoring a mastery-eligible solution.',
    );

    const bailOnInfraError = (
      message: string,
      casesSoFar: SuiteCaseResult[],
      reuseNonce: boolean,
    ) => {
      if (reuseNonce) retryAttemptRef.current = meterAttempt;
      setSuiteReport(
        casesSoFar.length
          ? {
              cases: casesSoFar,
              total: canonicalCases.length,
              durationMs: casesSoFar.reduce((total, item) => total + item.result.timeMs, 0),
              measurement: 'per-case',
            }
          : null,
      );
      setSuiteRunning(false);
      suiteAbortRef.current = null;
      const outage = classifyRunnerOutage(message);
      setWarning(
        outage
          ? runnerOutageWarning(outage)
          : `Couldn't reach the code runner — ${message}. Check your connection and try again; this isn't a problem with your code.`,
      );
      if (outage) startCooldown(outage.cooldownMs);
      recordHistory({
        at: Date.now(),
        status: 'error',
        caseLabel: 'Suite',
        ms: casesSoFar.reduce((total, item) => total + item.result.timeMs, 0),
        preview: `Run service unavailable after ${casesSoFar.length}/${canonicalCases.length}`,
        verdict: 'internal-error',
      });
    };

    const cases: SuiteCaseResult[] = [];
    const suiteAttempt = await runSuiteAsSingleProgram(
      source,
      lang,
      canonicalCases,
      judge,
      abortController.signal,
      itemId,
      meterAttempt,
      onSuiteCharged,
      expectedProfileId,
    );
    if (!isCurrentSuiteRun()) {
      releaseSuite();
      return;
    }
    if (suiteAttempt.kind === 'denied') {
      if (suiteAttempt.reuseNonce) retryAttemptRef.current = meterAttempt;
      setSuiteRunning(false);
      suiteAbortRef.current = null;
      setSuiteReport(null);
      onSuiteDenied?.(suiteAttempt.denial);
      return;
    }
    if (suiteAttempt.kind === 'infra-error') {
      bailOnInfraError(suiteAttempt.message, cases, suiteAttempt.reuseNonce);
      return;
    }
    let suiteDurationMs = 0;
    if (suiteAttempt.kind === 'cases') {
      cases.push(...suiteAttempt.cases);
      suiteDurationMs = suiteAttempt.durationMs;
      setSuiteReport({
        cases: [...cases],
        total: canonicalCases.length,
        durationMs: suiteDurationMs,
        measurement: 'suite-total',
      });
    } else {
      if (suiteAttempt.hosted) {
        releaseSuite();
        setWarning(
          'These tests could not be run together. Run a case individually or submit for verified grading.',
        );
        return;
      }
      const fallback = await runSuitePerCaseFallback({
        source,
        lang,
        canonicalCases,
        judge,
        signal: abortController.signal,
        itemId,
        expectedProfileId,
        isCurrentSuiteRun,
        onSuiteCharged,
        onProgress: setSuiteReport,
      });
      if (fallback.kind === 'cancelled') {
        releaseSuite();
        return;
      }
      if (fallback.kind === 'denied') {
        setSuiteRunning(false);
        suiteAbortRef.current = null;
        onSuiteDenied?.(fallback.denial);
        return;
      }
      if (fallback.kind === 'infra-error') {
        bailOnInfraError(fallback.message, fallback.cases, false);
        return;
      }
      cases.push(...fallback.cases);
      suiteDurationMs = fallback.durationMs;
    }

    if (!isCurrentSuiteRun()) {
      releaseSuite();
      return;
    }
    releaseSuite();
    const passedIds = new Set(cases.filter((item) => item.passed).map((item) => item.testCase.id));
    setPassedCaseIds(passedIds);
    const suitePassed =
      cases.length === canonicalCases.length && cases.every((item) => item.passed);
    const shapeOnlySuite = canonicalCases.length > 0 && canonicalCases.every(isShapeOnlyCase);
    const locallyAccepted = suitePassed && attesting.length > 0;
    const verdict = locallyAccepted ? ('accepted' as const) : suiteVerdict(cases);
    const completedAt = Date.now();
    const submissionId = savePersonalization && !shapeOnlySuite ? newSubmissionId() : '';
    recordMockAssessmentOutcome(mockAssessmentAudience, itemId, 'attempted', completedAt);
    recordHistory({
      at: completedAt,
      status: shapeOnlySuite && suitePassed ? 'ran' : suitePassed ? 'passed' : 'failed',
      caseLabel: 'Suite',
      ms: suiteDurationMs,
      preview: `${passedIds.size}/${canonicalCases.length} ${shapeOnlySuite ? 'returned' : 'passed'}`,
      suite: { passed: passedIds.size, total: canonicalCases.length },
      lang,
      code: source,
      ...(submissionId ? { submissionId } : {}),
      ...(verdict ? { verdict } : {}),
    });
    if (savePersonalization && !shapeOnlySuite)
      void submissionsApi
        .record({
          ...(submissionId ? { id: submissionId } : {}),
          itemId,
          language: lang,
          verdict: verdict ?? 'wrong-answer',
          passed: passedIds.size,
          total: canonicalCases.length,
          runtimeMs: Math.round(suiteDurationMs),
          code: source,
          contentVersion,
        })
        .then((saved) => {
          if (saved) notifySubmissionHistory(runtime, itemId);
        });
    if (locallyAccepted) setTimerRunning(false);
    if (locallyAccepted && independent && canonicalSuiteCurrent && completionMode === 'guest') {
      recordMockAssessmentOutcome(mockAssessmentAudience, itemId, 'passed', completedAt);
    }
  }, [
    abortSuiteRun,
    attesting,
    canonicalCases,
    canonicalSuiteCurrent,
    clear,
    completionMode,
    contentVersion,
    cooldownSeconds,
    draftRef,
    expectedProfileId,
    independentModeRef,
    itemId,
    judge,
    lang,
    mockAssessmentAudience,
    onSuiteCharged,
    onSuiteDenied,
    practiceAllowed,
    practiceAllowedRef,
    recordHistory,
    reference,
    retryAttemptRef,
    runnable,
    runningRef,
    runtime,
    savePersonalization,
    setIoOpen,
    setPassedCaseIds,
    setSuiteReport,
    setSuiteRunning,
    setSuiteSource,
    setTimerRunning,
    setWarning,
    startCooldown,
    suiteAbortRef,
    suiteRunIdRef,
    suiteRunning,
    verificationAudienceKey,
    verificationContextRef,
    verificationStatus,
  ]);

  return { beginSingleRun, triggerRunAll };
}
