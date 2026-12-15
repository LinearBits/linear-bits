import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { hasPassedCanonicalCases } from '@/store/study/canonicalRunEvidence';
import type { RunResult } from '@/lib/run';
import type { RunTestCase } from './runStudioShared';
import type { Judge } from './judge';
import { isLearnerCausedRunError } from '@/lib/run/runVerdict';
import {
  recordMockAssessmentOutcome,
  type MockAssessmentAudience,
} from '@/store/interview/mockAssessmentStore';

export interface SingleRunAttempt {
  testCase: RunTestCase | null;
  independent: boolean;
  source: string;
  audienceKey: string;
}

export function useSingleCaseOutcome({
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
}: {
  practiceAllowed: boolean;
  running: boolean;
  result: RunResult | null;
  runCaseRef: MutableRefObject<SingleRunAttempt | null>;
  verificationAudienceKey: string;
  mockAssessmentAudience: MockAssessmentAudience | null;
  itemId: string;
  canonicalSuiteCurrent: boolean;
  judge: Judge;
  draftRef: MutableRefObject<string>;
  verificationTriggerCases: readonly RunTestCase[];
  passedCaseIds: ReadonlySet<string>;
  setPassedCaseIds: Dispatch<SetStateAction<ReadonlySet<string>>>;
  completionMode: 'guest' | 'trusted' | 'unavailable';
  setTimerRunning: (running: boolean) => void;
}) {
  useEffect(() => {
    if (!practiceAllowed || running || !result) return;
    const runAttempt = runCaseRef.current;
    runCaseRef.current = null;
    if (!runAttempt) return;
    if (runAttempt.audienceKey !== verificationAudienceKey) return;
    const completedAt = Date.now();
    if (!result.error || isLearnerCausedRunError(result)) {
      recordMockAssessmentOutcome(mockAssessmentAudience, itemId, 'attempted', completedAt);
    } else {
      return;
    }
    if (
      !runAttempt.independent ||
      !canonicalSuiteCurrent ||
      !runAttempt.testCase ||
      !runAttempt.testCase.runnerCase ||
      !result.ok
    ) {
      return;
    }
    const runCase = runAttempt.testCase;
    const runnerCase = runCase.runnerCase;
    if (!runnerCase) return;
    const actual = result.stdout ?? '';
    if (!judge.grade({ caseId: runCase.id, runnerCase, stdout: actual })) return;
    if (draftRef.current !== runAttempt.source) return;
    const wasComplete = hasPassedCanonicalCases(verificationTriggerCases, passedCaseIds);
    const next = new Set(passedCaseIds);
    next.add(runCase.id);
    setPassedCaseIds(next);
    if (
      !wasComplete &&
      completionMode === 'guest' &&
      hasPassedCanonicalCases(verificationTriggerCases, next)
    ) {
      setTimerRunning(false);
      recordMockAssessmentOutcome(mockAssessmentAudience, itemId, 'passed', completedAt);
    }
  }, [
    canonicalSuiteCurrent,
    completionMode,
    draftRef,
    itemId,
    judge,
    mockAssessmentAudience,
    passedCaseIds,
    practiceAllowed,
    result,
    runCaseRef,
    running,
    setPassedCaseIds,
    setTimerRunning,
    verificationAudienceKey,
    verificationTriggerCases,
  ]);
}
