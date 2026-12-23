import type { MutableRefObject } from 'react';
import type { CheckpointDef } from '@/content/checkpoints/types';
import type { Item } from '@/content/types';
import { gradeCheckpoint } from '@/platform/api/learningApi';
import { getPlatformFetchAudience } from '@/platform/api/platformClient';
import {
  assessmentFor,
  assessmentsSnapshot,
  recordCheckpoint,
  restoreCheckpoint,
} from '@/store/persistence';
import type { CheckpointResult, drawQuestions } from '@/lib/quiz/checkpoint';
import { gradePatternQuestPractice } from './gradePatternQuestPractice';
import { acceptedCheckpointGrade, gradeRefusalNote } from './checkpointGrading';

type CheckpointQuestions = ReturnType<typeof drawQuestions>;
type ToastFn = (msg: string, tone: 'bad' | 'info' | 'good') => void;

export function createPatternQuestSubmitter(params: {
  checkpoint: CheckpointDef;
  questions: CheckpointQuestions;
  answerMap: Record<string, string>;
  contentVersion: string;
  attempt: number;
  gradeAudience: string;
  canSaveProgress: boolean;
  superseded: () => boolean;
  recordAttemptEvent: (attempt: Pick<CheckpointResult, 'passed' | 'pct'>) => void;
  restart: (missedOnly: boolean) => void;
  onContentChanged: () => void;
  setGradeFailed: (failed: boolean) => void;
  setGradingPending: (pending: boolean) => void;
  setGradeUnavailableReason: (reason: 'sign-in' | 'plan' | null) => void;
  setGradeUnavailable: (unavailable: boolean) => void;
  setPracticeVerdicts: (
    verdicts: Record<string, { correctChoiceId: string; explain: string }>,
  ) => void;
  setCorrectQuestionIds: (ids: Set<string>) => void;
  setHasExactBreakdown: (exact: boolean) => void;
  setResult: (result: CheckpointResult) => void;
  resubmitGradeRef: MutableRefObject<(() => void) | null>;
}) {
  return () => {
    if (getPlatformFetchAudience() !== params.gradeAudience) {
      params.restart(false);
      return;
    }
    params.setGradeFailed(false);
    params.setGradingPending(true);
    void gradePatternQuestPractice({
      checkpointId: params.checkpoint.id,
      questions: params.questions,
      answers: params.answerMap,
      contentVersion: params.contentVersion,
      passPct: params.checkpoint.passPct,
    })
      .then((outcome) => {
        if (params.superseded()) {
          if (outcome.kind === 'graded' && getPlatformFetchAudience() === params.gradeAudience) {
            if (params.canSaveProgress)
              recordCheckpoint(params.checkpoint.id, outcome.pct, params.checkpoint.passPct);
            params.recordAttemptEvent(outcome);
          }
          return;
        }
        if (getPlatformFetchAudience() !== params.gradeAudience) {
          params.restart(false);
          return;
        }
        if (outcome.kind === 'changed') {
          params.onContentChanged();
          return;
        }
        params.setGradingPending(false);
        if (outcome.kind === 'locked') {
          params.setGradeUnavailableReason(outcome.reason);
          params.setGradeUnavailable(true);
          return;
        }
        if (outcome.kind === 'failed') {
          params.setGradeFailed(true);
          return;
        }
        params.resubmitGradeRef.current = null;
        params.setPracticeVerdicts(outcome.verdicts);
        params.setCorrectQuestionIds(new Set(outcome.correctQuestionIds));
        params.setHasExactBreakdown(true);
        if (params.canSaveProgress)
          recordCheckpoint(params.checkpoint.id, outcome.pct, params.checkpoint.passPct);
        params.recordAttemptEvent(outcome);
        params.setResult(outcome);
      })
      .catch(() => {
        if (params.superseded()) return;
        if (getPlatformFetchAudience() !== params.gradeAudience) {
          params.restart(false);
          return;
        }
        params.setGradingPending(false);
        params.setGradeFailed(true);
      });
  };
}

export function createCheckpointGradeSubmitter(params: {
  item: Item;
  checkpoint: CheckpointDef;
  questions: CheckpointQuestions;
  answerMap: Record<string, string>;
  scored: CheckpointResult & { correctQuestionIds: readonly string[] };
  hasCompleteAnswerKey: boolean;
  attempt: number;
  gradeAudience: string;
  canSaveProgress: boolean;
  superseded: () => boolean;
  verifiedAttemptRef: MutableRefObject<number>;
  verifiedRecordRef: MutableRefObject<ReturnType<typeof assessmentFor> | null | undefined>;
  latestSubmittedAttemptRef: MutableRefObject<number>;
  resubmitGradeRef: MutableRefObject<(() => void) | null>;
  recordAttemptEvent: (attempt: Pick<CheckpointResult, 'passed' | 'pct'>) => void;
  keepForSignIn: (pct: number) => void;
  restart: (missedOnly: boolean) => void;
  onContentChanged: () => void;
  pushToast: ToastFn;
  setGradeFailed: (failed: boolean) => void;
  setGradeRefusal: (note: string | null) => void;
  setGradingPending: (pending: boolean) => void;
  setGradeUnavailableReason: (reason: 'sign-in' | 'plan' | null) => void;
  setGradeUnavailable: (unavailable: boolean) => void;
  setHasExactBreakdown: (exact: boolean) => void;
  setCorrectQuestionIds: (ids: Set<string>) => void;
  setResult: (result: CheckpointResult | null) => void;
}) {
  let posts = 0;
  return () => {
    if (getPlatformFetchAudience() !== params.gradeAudience) {
      params.restart(false);
      return;
    }
    posts += 1;
    const showPending = !params.hasCompleteAnswerKey || posts > 1;
    params.setGradeFailed(false);
    if (showPending) params.setGradingPending(true);
    const rollbackUnconfirmedAttempt = () => {
      if (
        params.canSaveProgress &&
        params.latestSubmittedAttemptRef.current === params.attempt &&
        params.verifiedAttemptRef.current <= params.attempt
      ) {
        restoreCheckpoint(params.checkpoint.id, params.verifiedRecordRef.current ?? null);
      }
    };
    const gradeRefused = (note: string | null = null) => {
      rollbackUnconfirmedAttempt();
      if (params.superseded()) return;
      if (showPending) params.setGradingPending(false);
      params.setGradeRefusal(note);
      params.setGradeFailed(true);
      params.pushToast(note ?? "Couldn't grade this checkpoint. Try submitting again.", 'bad');
    };
    const contentChanged = () => {
      rollbackUnconfirmedAttempt();
      if (params.superseded()) return;
      params.resubmitGradeRef.current = null;
      params.pushToast(
        'This checkpoint was updated, so your answers were not graded. Loading the latest questions.',
        'info',
      );
      params.onContentChanged();
    };
    const viewedVersion = params.checkpoint.contentVersion ?? params.item.contentVersion;
    void gradeCheckpoint({
      checkpointId: params.checkpoint.id,
      answers: params.answerMap,
      ...(viewedVersion ? { expectedContentVersion: viewedVersion } : {}),
    })
      .then((remote) => {
        if (!remote.ok && remote.reason === 'audience-changed') {
          if (!params.superseded()) params.restart(false);
          return;
        }
        if (!remote.ok && remote.status === 409) {
          contentChanged();
          return;
        }
        if (!remote.ok && (remote.status === 401 || remote.status === 402)) {
          rollbackUnconfirmedAttempt();
          if (params.superseded()) return;
          params.resubmitGradeRef.current = null;
          if (showPending) params.setGradingPending(false);
          params.setResult(null);
          params.setGradeUnavailableReason(remote.status === 401 ? 'sign-in' : 'plan');
          params.setGradeUnavailable(true);
          return;
        }
        if (remote.ok && remote.data) {
          const accepted = acceptedCheckpointGrade(
            remote.data,
            params.checkpoint.id,
            params.questions.map((question) => question.id),
            params.checkpoint.passPct,
            viewedVersion,
          );
          if (!accepted) {
            gradeRefused();
            return;
          }
          const nextVerified = {
            bestPct: accepted.bestPct,
            attempts: accepted.attempts,
            ...(accepted.passedAt !== undefined ? { passedAt: accepted.passedAt } : {}),
          };
          if (params.attempt >= params.verifiedAttemptRef.current) {
            params.verifiedAttemptRef.current = params.attempt;
            params.verifiedRecordRef.current = nextVerified;
            const newerOptimistic =
              params.latestSubmittedAttemptRef.current > params.attempt &&
              (assessmentFor(assessmentsSnapshot(), params.checkpoint.id)?.attempts ?? 0) >
                accepted.attempts;
            if (params.canSaveProgress && !newerOptimistic) {
              restoreCheckpoint(params.checkpoint.id, nextVerified);
            }
          }
          if (params.superseded()) {
            params.recordAttemptEvent(accepted);
            return;
          }
          params.resubmitGradeRef.current = null;
          if (showPending) params.setGradingPending(false);
          const passFail = remote.data.scoring === 'pass_fail';
          const localBreakdownMatches =
            params.hasCompleteAnswerKey &&
            (passFail
              ? accepted.passed === params.scored.passed
              : accepted.correct === params.scored.correct);
          params.setHasExactBreakdown(
            accepted.correctQuestionIds !== undefined || localBreakdownMatches,
          );
          params.setCorrectQuestionIds(
            new Set(
              accepted.correctQuestionIds ??
                (localBreakdownMatches ? params.scored.correctQuestionIds : []),
            ),
          );
          params.recordAttemptEvent(accepted);
          if (remote.data.saved === false) params.keepForSignIn(accepted.pct);
          params.setResult({
            correct: accepted.correct,
            total: accepted.total,
            pct: accepted.pct,
            passed: accepted.passed,
            ...(passFail ? { scoring: 'pass_fail' as const } : {}),
          });
          return;
        }
        gradeRefused(remote.ok ? null : gradeRefusalNote(remote.status, remote.retryAfterMs));
      })
      .catch(() => gradeRefused());
  };
}
