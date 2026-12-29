import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import { isMeaningfullyIndependentSource } from '@/store/study/canonicalRunEvidence';
import { recordRunPassed } from '@/store/persistence/progress';
import { track } from '@/lib/analytics/track';
import { emitPlatformEvent } from '@/lib/extensions/events';
import { isReviewDue, scheduleReview } from '@/store/persistence/srs';
import { recordLearningEvent } from '@/store/persistence/learningEventQueue';
import {
  createRunChallenge,
  judgeTrustedRun,
  releaseRunChallenge,
  trustedJudgeAvailability,
  trustedJudgeRejectionMessage,
  verifyTrustedRunResult,
  type RunChallengeResponse,
  type TrustedJudgeRejection,
  type VerifyTrustedRunResponse,
} from '@/platform/api/learningApi';
import { releasableJudgeCode } from '@/platform/api/trustedRunModels';
import { newRunNonce } from '@/lib/run';
import {
  beginMockAssessmentVerification,
  recordMockAssessmentOutcome,
  resolveMockAssessmentVerification,
  type MockAssessmentAudience,
} from '@/store/interview/mockAssessmentStore';
import {
  sourceSha256,
  unavailableVerificationStatus,
  type SuiteChargeListener,
} from './runSuiteExecution';
import type { PublicActivationFollowup } from './useRunStudioController';
import {
  CONTENT_VERSION_STALE_COPY,
  judgeRefusalMessage,
  verifiedSolveMessage,
} from './trustedRunCopy';

export type TrustedVerificationState =
  | { status: 'idle' }
  | { status: 'verifying'; message: string }
  | { status: 'verified'; message: string; replayed: boolean; freshSolve?: true }
  | { status: 'unavailable'; message: string }
  | { status: 'rejected'; message: string };

const IDLE_VERIFICATION_STATE: TrustedVerificationState = { status: 'idle' };

interface UseTrustedRunVerificationArgs {
  itemId: string;
  contentVersion: string;
  skillIds: string[];
  methodKey: string;
  lang: string;
  reference: string;
  practiceAllowed: boolean;
  suiteRunning: boolean;
  cooldownSeconds: number;
  verificationAudienceKey: string;
  mockAssessmentAudience: MockAssessmentAudience | null;
  deferReviewScheduling: boolean;
  completionMode: 'guest' | 'trusted' | 'unavailable';
  savePersonalization: boolean;
  saveLocally: boolean;
  expectedProfileId: string | undefined;
  verificationUnavailableMessage: string;
  independentModeRef: MutableRefObject<boolean>;
  draftRef: MutableRefObject<string>;
  runningRef: MutableRefObject<boolean>;
  practiceAllowedRef: MutableRefObject<boolean>;
  verificationContextRef: MutableRefObject<{
    itemId: string;
    contentVersion: string;
    language: string;
    audienceKey: string;
  }>;
  setActivationFollowup: Dispatch<SetStateAction<PublicActivationFollowup | null>>;
  setWarning: (warning: string | null) => void;
  setTimerRunning: (running: boolean) => void;
  onSuiteCharged: SuiteChargeListener | undefined;
  /** The server no longer serves this content version: reload the problem. */
  onContentVersionStale?: (() => void) | undefined;
}

export function useTrustedRunVerification({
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
}: UseTrustedRunVerificationArgs) {
  const [verificationState, setVerificationState] =
    useState<TrustedVerificationState>(IDLE_VERIFICATION_STATE);
  const submitAttemptRef = useRef<{
    key: string;
    nonce: string;
    challenge?: string;
    policyVersion?: string;
    result?: string;
  } | null>(null);
  const verificationRunIdRef = useRef(0);
  const verificationAbortRef = useRef<AbortController | null>(null);
  const pendingMockVerificationRef = useRef<{
    audience: MockAssessmentAudience;
    itemId: string;
    completedAt: number;
    token: string;
  } | null>(null);
  const verificationInFlightRef = useRef<{
    source: string;
    itemId: string;
    contentVersion: string;
    language: string;
    audienceKey: string;
    promise: Promise<boolean>;
  } | null>(null);
  const verifiedEvidenceRef = useRef<{
    itemId: string;
    contentVersion: string;
    language: string;
    audienceKey: string;
    sourceSha256: string;
    replayed: boolean;
    assisted: boolean;
  } | null>(null);

  const cancelPendingMockVerification = useCallback(() => {
    const pending = pendingMockVerificationRef.current;
    if (!pending) return;
    pendingMockVerificationRef.current = null;
    resolveMockAssessmentVerification(pending.audience, pending.itemId, pending.token, false);
  }, []);

  const abortTrustedVerification = useCallback(
    (resetState = true, preservePendingMock = false) => {
      verificationRunIdRef.current += 1;
      verificationAbortRef.current?.abort();
      verificationAbortRef.current = null;
      verificationInFlightRef.current = null;
      if (!preservePendingMock) cancelPendingMockVerification();
      if (resetState) setVerificationState(IDLE_VERIFICATION_STATE);
    },
    [cancelPendingMockVerification],
  );

  useEffect(
    () => () => {
      abortTrustedVerification(false);
    },
    [abortTrustedVerification],
  );

  useEffect(() => {
    abortTrustedVerification();
    verifiedEvidenceRef.current = null;
  }, [
    abortTrustedVerification,
    completionMode,
    contentVersion,
    itemId,
    lang,
    methodKey,
    verificationAudienceKey,
  ]);

  const recordCompletion = useCallback(
    (policyVersion: string) => {
      const newlyLatched = saveLocally && recordRunPassed(itemId, contentVersion);
      // A later green run of a card that is already due must leave the queue.
      // recordRunPassed only reports the first latch, so the due check is separate.
      if (saveLocally && !deferReviewScheduling && (newlyLatched || isReviewDue(itemId))) {
        scheduleReview(itemId, true);
      }
      if (newlyLatched) {
        setActivationFollowup((current) =>
          current
            ? { ...current, reviewScheduled: !deferReviewScheduling, solveSaved: true }
            : current,
        );
        track('problem_solved');
        emitPlatformEvent('problem.solved', { problemId: itemId });
      }
      if (savePersonalization) {
        recordLearningEvent({
          itemId,
          skillIds,
          source: 'run',
          contentVersion,
          correct: true,
          scorePct: 100,
          policyVersion,
        });
      }
      return newlyLatched;
    },
    [
      contentVersion,
      deferReviewScheduling,
      itemId,
      saveLocally,
      savePersonalization,
      setActivationFollowup,
      skillIds,
    ],
  );

  const startTrustedVerification = useCallback(
    (source: string): Promise<boolean> => {
      if (completionMode === 'guest') {
        setVerificationState({
          status: 'unavailable',
          message: 'Sign in and get Pro to verify this solve and save it to My Learning.',
        });
        return Promise.resolve(false);
      }
      if (completionMode === 'unavailable') {
        setVerificationState({ status: 'unavailable', message: verificationUnavailableMessage });
        return Promise.resolve(false);
      }

      const currentInFlight = verificationInFlightRef.current;
      if (
        currentInFlight?.source === source &&
        currentInFlight.itemId === itemId &&
        currentInFlight.contentVersion === contentVersion &&
        currentInFlight.language === lang &&
        currentInFlight.audienceKey === verificationAudienceKey
      ) {
        return currentInFlight.promise;
      }

      abortTrustedVerification(false, true);
      const runId = verificationRunIdRef.current;
      const abortController = new AbortController();
      verificationAbortRef.current = abortController;
      setVerificationState({
        status: 'verifying',
        message: 'Verifying this solve securely…',
      });

      const isCurrent = () => {
        const current = verificationContextRef.current;
        return (
          practiceAllowedRef.current &&
          verificationRunIdRef.current === runId &&
          !abortController.signal.aborted &&
          current.itemId === itemId &&
          current.contentVersion === contentVersion &&
          current.language === lang &&
          current.audienceKey === verificationAudienceKey &&
          draftRef.current === source
        );
      };
      const fail = (status: number, rejection?: TrustedJudgeRejection) => {
        if (!isCurrent()) return false;
        if (unavailableVerificationStatus(status)) {
          setVerificationState({
            status: 'unavailable',
            message:
              status === 402
                ? 'Hosted verification needs an available Pro run. Your code is safe.'
                : status === 401 || status === 403
                  ? 'Your session could not be verified. This pass stays local-only and My Learning was not updated.'
                  : status === 429
                    ? // Capacity, not a fault, and not the learner's. judgeTrustedRun
                      // has already waited out the window and retried once, so by the
                      // time this shows the queue is genuinely still full. Saying so —
                      // and that running it again works — beats "unavailable", which
                      // reads as broken and gives no next step.
                      'Secure verification is busy right now. Your solution is correct locally; run it again in a moment to record the pass in My Learning.'
                    : 'Secure verification is unavailable right now. This pass stays local-only and My Learning was not updated.',
          });
        } else {
          setVerificationState({
            status: 'rejected',
            message: trustedJudgeRejectionMessage(rejection),
          });
        }
        return false;
      };

      const promise = (async () => {
        const sourceHash = await sourceSha256(source);
        if (!isCurrent()) return false;
        if (!sourceHash) return fail(503);

        const prior = verifiedEvidenceRef.current;
        if (
          prior?.itemId === itemId &&
          prior.contentVersion === contentVersion &&
          prior.language === lang &&
          prior.audienceKey === verificationAudienceKey &&
          prior.sourceSha256 === sourceHash
        ) {
          setVerificationState({
            status: 'verified',
            message: verifiedSolveMessage(prior.replayed, prior.assisted),
            replayed: prior.replayed,
          });
          return true;
        }

        const attemptKey = JSON.stringify([
          itemId,
          contentVersion,
          lang,
          verificationAudienceKey,
          sourceHash,
        ]);
        let attempt = submitAttemptRef.current;
        if (attempt?.key !== attemptKey) {
          attempt = { key: attemptKey, nonce: newRunNonce() };
          submitAttemptRef.current = attempt;
        }
        const retryableFailure = (status: number, rejection?: TrustedJudgeRejection) => {
          if (status === 409 || status === 422) submitAttemptRef.current = null;
          return fail(status, rejection);
        };
        const noteQuota = (quota: RunChallengeResponse['quota']) => {
          if (
            quota &&
            !quota.unlimited &&
            typeof quota.limit === 'number' &&
            typeof quota.remaining === 'number'
          ) {
            onSuiteCharged?.(undefined, {
              limit: quota.limit,
              remaining: quota.remaining,
              resetsAt: quota.resets_at ?? '',
              ...(quota.period ? { period: quota.period } : {}),
            });
          }
        };
        // The judge refused without judging the source: hand the challenge back
        // so its submit charge is refunded, and say whether it was.
        const releaseRefused = async (nonce: string, code: string, retryAfterSeconds?: number) => {
          const release = await releaseRunChallenge(
            { nonce, code, ...(retryAfterSeconds ? { retryAfterSeconds } : {}) },
            abortController.signal,
          );
          const outcome = release.ok ? release.data : null;
          // A released challenge is revoked: the next submit mints a new one.
          if (outcome?.released || code === 'content-version-uncertified') {
            submitAttemptRef.current = null;
          }
          if (!isCurrent()) return false;
          noteQuota(outcome?.quota);
          setVerificationState({
            status: 'unavailable',
            message: judgeRefusalMessage(code, outcome, retryAfterSeconds),
          });
          return false;
        };
        if (!attempt.challenge || !attempt.policyVersion) {
          // Minting the challenge is the charge, so ask the judge first whether
          // it can certify this problem here at all.
          const availability = await trustedJudgeAvailability(itemId, abortController.signal);
          if (!isCurrent()) return false;
          if (availability === 'unavailable') {
            setVerificationState({
              status: 'unavailable',
              message:
                'Secure verification is not available for this problem on this deployment. Nothing was charged; Run still works.',
            });
            return false;
          }
          const challengeResponse = await createRunChallenge(
            {
              problemId: itemId,
              contentVersion,
              language: lang,
              nonce: attempt.nonce,
              sourceSha256: sourceHash,
              ...(expectedProfileId ? { expectedProfileId } : {}),
            },
            abortController.signal,
          );
          if (!isCurrent()) return false;
          if (!challengeResponse.ok && challengeResponse.code === 'content-version-stale') {
            submitAttemptRef.current = null;
            setVerificationState(IDLE_VERIFICATION_STATE);
            setWarning(CONTENT_VERSION_STALE_COPY);
            onContentVersionStale?.();
            return false;
          }
          if (!challengeResponse.ok || !challengeResponse.data) {
            return retryableFailure(challengeResponse.status);
          }
          attempt.challenge = challengeResponse.data.challenge;
          attempt.policyVersion = challengeResponse.data.policyVersion;
          noteQuota(challengeResponse.data.quota);
        }
        const policyVersion = attempt.policyVersion;
        if (!attempt.result) {
          const judgeResponse = await judgeTrustedRun(
            { challenge: attempt.challenge, source },
            abortController.signal,
          );
          if (!isCurrent()) return false;
          if (!judgeResponse.ok && releasableJudgeCode(judgeResponse.code)) {
            return releaseRefused(
              attempt.nonce,
              judgeResponse.code,
              judgeResponse.retryAfterSeconds,
            );
          }
          if (!judgeResponse.ok || !judgeResponse.data)
            return retryableFailure(judgeResponse.status, judgeResponse.rejection);
          attempt.result = judgeResponse.data.result;
        }
        const verifyResponse = await verifyTrustedRunResult(
          { result: attempt.result },
          abortController.signal,
        );
        if (!isCurrent()) return false;
        if (!verifyResponse.ok || !verifyResponse.data)
          return retryableFailure(verifyResponse.status);
        const verified: VerifyTrustedRunResponse = verifyResponse.data;
        if (
          verified.ok !== true ||
          verified.problemId !== itemId ||
          verified.contentVersion !== contentVersion ||
          verified.policyVersion !== policyVersion ||
          verified.language !== lang ||
          verified.sourceSha256.toLowerCase() !== sourceHash ||
          verified.runPassed !== true
        ) {
          return fail(409);
        }

        verifiedEvidenceRef.current = {
          itemId,
          contentVersion,
          language: lang,
          audienceKey: verificationAudienceKey,
          sourceSha256: sourceHash,
          replayed: verified.replayed,
          assisted: verified.assisted === true,
        };
        submitAttemptRef.current = null;
        const freshSolve =
          recordCompletion(verified.policyVersion) &&
          !verified.replayed &&
          !verified.assisted &&
          !pendingMockVerificationRef.current;
        setVerificationState({
          status: 'verified',
          message: verifiedSolveMessage(verified.replayed, verified.assisted === true),
          replayed: verified.replayed,
          ...(freshSolve ? { freshSolve: true } : {}),
        });
        return true;
      })()
        .catch(() => fail(503))
        .finally(() => {
          if (verificationRunIdRef.current !== runId) return;
          verificationAbortRef.current = null;
          verificationInFlightRef.current = null;
        });

      verificationInFlightRef.current = {
        source,
        itemId,
        contentVersion,
        language: lang,
        audienceKey: verificationAudienceKey,
        promise,
      };
      return promise;
    },
    [
      abortTrustedVerification,
      completionMode,
      contentVersion,
      draftRef,
      expectedProfileId,
      itemId,
      lang,
      onContentVersionStale,
      onSuiteCharged,
      practiceAllowedRef,
      recordCompletion,
      setWarning,
      verificationAudienceKey,
      verificationContextRef,
      verificationUnavailableMessage,
    ],
  );

  const verifyMockAssessmentAttempt = useCallback(
    async (source: string, completedAt: number): Promise<boolean> => {
      cancelPendingMockVerification();
      const token =
        completionMode === 'trusted' &&
        beginMockAssessmentVerification(mockAssessmentAudience, itemId, completedAt);
      const pending =
        token && mockAssessmentAudience
          ? { audience: mockAssessmentAudience, itemId, completedAt, token }
          : null;
      if (pending) pendingMockVerificationRef.current = pending;
      let verified = false;
      try {
        verified = await startTrustedVerification(source);
        return verified;
      } finally {
        if (pending && pendingMockVerificationRef.current === pending) {
          pendingMockVerificationRef.current = null;
          resolveMockAssessmentVerification(pending.audience, itemId, pending.token, verified);
        }
      }
    },
    [
      cancelPendingMockVerification,
      completionMode,
      itemId,
      mockAssessmentAudience,
      startTrustedVerification,
    ],
  );

  const triggerSubmit = useCallback(async () => {
    const source = draftRef.current;
    if (
      !practiceAllowed ||
      !source.trim() ||
      runningRef.current ||
      suiteRunning ||
      cooldownSeconds > 0
    )
      return;
    if (verificationInFlightRef.current?.source === source) return;
    if (completionMode !== 'trusted') {
      await startTrustedVerification(source);
      return;
    }
    if (!isMeaningfullyIndependentSource(source, reference, independentModeRef.current)) {
      setWarning('Start fresh and write your own solution before submitting for verification.');
      return;
    }
    const completedAt = Date.now();
    recordMockAssessmentOutcome(mockAssessmentAudience, itemId, 'attempted', completedAt);
    if (await verifyMockAssessmentAttempt(source, completedAt)) setTimerRunning(false);
  }, [
    completionMode,
    cooldownSeconds,
    draftRef,
    independentModeRef,
    itemId,
    mockAssessmentAudience,
    practiceAllowed,
    reference,
    runningRef,
    setTimerRunning,
    setWarning,
    startTrustedVerification,
    suiteRunning,
    verifyMockAssessmentAttempt,
  ]);

  return {
    verificationState,
    abortTrustedVerification,
    clearVerificationAttempt: () => {
      submitAttemptRef.current = null;
      verifiedEvidenceRef.current = null;
    },
    triggerSubmit,
  };
}
