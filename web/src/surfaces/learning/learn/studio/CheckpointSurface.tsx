import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  ArrowRightIcon,
  BookmarkIcon,
  CheckCircle2Icon,
  CircleIcon,
  CircleAlertIcon,
  RotateCcwIcon,
  SparklesIcon,
} from 'lucide-react';
import { plural } from '@/lib/utils/plural';
import type { Item } from '@/content/types';
import type { CheckpointDef } from '@/content/checkpoints/types';
import { useLiveCatalog } from '@/content/catalogStore';
import { checkpointFromApi } from '@/content/checkpoints/fromApi';
import {
  getContentBodyCacheEpoch,
  invalidateContentCheckpointResult,
  loadContentCheckpointResult,
  subscribeContentBodyCacheEpoch,
} from '@/platform/api/contentBodyCache';
import { useNeighborPrefetch } from '@/surfaces/learning/learn/studio/prefetchStudioNeighbors';
import { gradeCheckpoint } from '@/platform/api/learningApi';
import { useAuthOptional } from '@/platform/session/authContext';
import { getPlatformFetchAudience } from '@/platform/api/platformClient';
import { recordLearningEvent } from '@/store/persistence/learningEventQueue';
import { isSyncActive } from '@/store/persistence/sync/syncSession';
import {
  correctIndex,
  drawQuestions,
  scoreCheckpointAttempt,
  type CheckpointResult,
} from '@/lib/quiz/checkpoint';
import { QuizChoiceLabel } from '@/components/shared/QuizChoiceLabel';
import { QuizCodeBlock } from '@/components/shared/QuizCodeBlock';
import { useToast } from '@/shell/ToastProvider';
import {
  assessmentFor,
  assessmentsSnapshot,
  isCheckpointUnverified,
  recordCheckpoint,
  restoreCheckpoint,
  useAssessments,
} from '@/store/persistence';
import { keepGuestCheckpointAnswers } from '@/store/persistence/guestCheckpointAnswers';
import { useWorkspaceNavigation } from '@/store/workspace';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import type { AiCoachPanelProps } from '@/surfaces/learning/learn/ai/AiCoachPanel';
import { AiCoachPopover } from '@/surfaces/learning/learn/ai/AiCoachPopover';
import { useAiCoachAvailable } from '@/surfaces/learning/learn/ai/useAiCoachAvailable';
import { cn } from '@/lib/utils/cn';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { Meter } from '@linearbits/design/components';
import { gradePatternQuestPractice } from './gradePatternQuestPractice';
import {
  acceptedCheckpointGrade,
  buildCheckpointAnswerMap,
  buildCheckpointResultBreakdowns,
  buildReviewQuestions,
  gradeRefusalNote,
  hasInvalidQuestions,
} from './checkpointGrading';
import { CheckpointResultCard as ResultCard } from './CheckpointResultCard';
import { CheckpointPagination } from './CheckpointPagination';
import './checkpoint-surface.css';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import { RouteFallback } from '@/shell/RouteFallback';

/** Renders a graded `kind:'quiz'` checkpoint — every answer counts, pass → certificate. */
export function CheckpointSurface({ item }: { item: Item }) {
  const { backToBrowse } = useWorkspaceNavigation();
  const scope = JSON.stringify([item.id, item.contentVersion]);
  const [loaded, setLoaded] = useState<{
    scope: string;
    checkpoint: CheckpointDef | null;
    attemptVersion: number;
  }>();
  const checkpoint = loaded?.scope === scope ? loaded.checkpoint : undefined;
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const cacheEpoch = useSyncExternalStore(
    subscribeContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
  );
  const authReady = useAuthOptional()?.loading !== true;
  const neighborPrefetch = useNeighborPrefetch();
  const lastRequestedContentRef = useRef({ id: item.id, contentVersion: item.contentVersion });
  const checkpointRef = useRef(checkpoint);
  checkpointRef.current = checkpoint;

  useEffect(() => {
    if (!authReady) return;
    let current = true;
    const previousRequest = lastRequestedContentRef.current;
    const sameContent =
      previousRequest.id === item.id && previousRequest.contentVersion === item.contentVersion;
    if (previousRequest.id === item.id && !sameContent) {
      invalidateContentCheckpointResult(item.id);
    }
    lastRequestedContentRef.current = { id: item.id, contentVersion: item.contentVersion };
    // A cache-epoch refetch (plan or audience change) of the checkpoint already on
    // screen keeps the open attempt: unmounting it threw every selected answer away.
    const keepOpenAttempt = sameContent && checkpointRef.current != null;
    if (!keepOpenAttempt) {
      setLoaded(undefined);
      setLoadError(null);
    }

    const finishLoad = (next: CheckpointDef | null) => {
      setLoaded((previous) => {
        // The converter supplies a consistent field order. IDs alone do not capture revised choices.
        if (
          keepOpenAttempt &&
          previous?.scope === scope &&
          JSON.stringify(previous.checkpoint) === JSON.stringify(next)
        ) {
          return previous;
        }
        return { scope, checkpoint: next, attemptVersion: (previous?.attemptVersion ?? 0) + 1 };
      });
    };

    void loadContentCheckpointResult(item.id, item.contentVersion)
      .then((result) => {
        if (!current) return;
        if (result.ok && result.data) {
          finishLoad(checkpointFromApi(result.data));
          neighborPrefetch.curriculum(item.id);
        } else if (keepOpenAttempt) {
          // The open attempt still grades on the server, which has the final say.
          return;
        } else if (result.ok) {
          // HTTP 204 and a success with no document used to render as
          // "Checkpoint unavailable" and stay cached. That is a dropped read,
          // so the learner gets the same retry as any other failed load.
          setLoadError('Response was empty — please try again');
          finishLoad(null);
        } else {
          setLoadError(humanizeRequestError(result, 'Could not load this checkpoint.'));
          finishLoad(null);
        }
      })
      .catch(() => {
        if (!current || keepOpenAttempt) return;
        setLoadError('Checkpoint could not be loaded.');
        finishLoad(null);
      });
    return () => {
      current = false;
    };
  }, [authReady, cacheEpoch, item.id, item.contentVersion, loadAttempt, neighborPrefetch, scope]);

  const questions = useMemo(
    () => (checkpoint ? drawQuestions(checkpoint.questions, checkpoint.drawCount) : []),
    [checkpoint],
  );

  // A fresh read of the published questions: drop the cached body and fetch again.
  const reloadCheckpoint = () => {
    invalidateContentCheckpointResult(item.id);
    setLoadAttempt((current) => current + 1);
  };

  if (checkpoint === undefined) {
    // The checkpoint's own shape while its questions load: a text card here
    // was one more layout between the route skeleton and the questions.
    return (
      <div className="checkpoint-surface" aria-busy="true">
        <h1 className="sr-only">Loading checkpoint</h1>
        <RouteFallback variant="checkpoint" label="Loading checkpoint" />
      </div>
    );
  }

  if (loadError) {
    return (
      <CheckpointState
        title="Checkpoint could not be refreshed"
        detail="We could not load this checkpoint's questions. Try again in a moment."
        onDone={backToBrowse}
        retryLabel="Retry checkpoint"
        onRetry={reloadCheckpoint}
      />
    );
  }

  if (!checkpoint) {
    return (
      <CheckpointState
        title="Checkpoint unavailable"
        detail="This checkpoint is not available yet. Return to the course and choose another lesson."
        onDone={backToBrowse}
      />
    );
  }

  if (!questions.length) {
    return (
      <CheckpointState
        title="No questions available"
        detail="This checkpoint has no published questions yet. Your progress has not been changed."
        onDone={backToBrowse}
      />
    );
  }

  if (hasInvalidQuestions(questions)) {
    return (
      <CheckpointState
        title="Checkpoint needs attention"
        detail="One or more questions are incomplete, so this attempt cannot be scored safely. Your progress has not been changed."
        onDone={backToBrowse}
      />
    );
  }

  return (
    <CheckpointQuiz
      key={`${scope}:${loaded?.attemptVersion ?? 0}`}
      item={item}
      checkpoint={checkpoint}
      questions={questions}
      onDone={backToBrowse}
      onContentChanged={() => {
        // Straight to the loading state: the stale quiz must not sit on screen
        // while the new questions are fetched.
        setLoaded(undefined);
        reloadCheckpoint();
      }}
    />
  );
}

function CheckpointQuiz({
  item,
  checkpoint,
  questions,
  onDone,
  onContentChanged,
}: {
  item: Item;
  checkpoint: CheckpointDef;
  questions: ReturnType<typeof drawQuestions>;
  onDone: () => void;
  /** The published checkpoint moved on under this attempt: fetch the new one. */
  onContentChanged: () => void;
}) {
  const promptId = useId();
  const groupName = useId();
  const { push: pushToast } = useToast();
  const { canMark: canSaveProgress, needsSignIn } = usePersonalizationAccess();
  // A configured backend owns passes: a local score alone must never latch one.
  const serverOwnsGrades = useAuthOptional()?.configured === true;
  // A guest's answers wait on this device for the grader to regrade at sign-in.
  const keepsAnswersForSignIn = needsSignIn && serverOwnsGrades;
  const unverifiedRecord = isCheckpointUnverified(useAssessments(), checkpoint.id);
  const [resultUnsaved, setResultUnsaved] = useState(false);
  const submittedRef = useRef(false);
  /**
   * Bumped by every restart. A grade that settles after "Try again" belongs to
   * the attempt that was left: it still lands in the record, but it must not
   * paint its result (or clear the new attempt's resubmit) over fresh answers.
   */
  const attemptRef = useRef(0);
  const hasVerifiedBaselineRef = useRef(false);
  const verifiedRecordRef = useRef<ReturnType<typeof assessmentFor>>(undefined);
  const verifiedAttemptRef = useRef(-1);
  const latestSubmittedAttemptRef = useRef(-1);
  const resubmitGradeRef = useRef<(() => void) | null>(null);
  const [gradeFailed, setGradeFailed] = useState(false);
  const [gradeRefusal, setGradeRefusal] = useState<string | null>(null);
  const [gradeUnavailable, setGradeUnavailable] = useState(false);
  const [gradeUnavailableReason, setGradeUnavailableReason] = useState<'sign-in' | 'plan' | null>(
    null,
  );
  const [gradingPending, setGradingPending] = useState(false);
  const [index, setIndex] = useState(0);
  const [activeQuestions, setActiveQuestions] = useState(questions);
  const [answers, setAnswers] = useState<Array<number | null>>(() =>
    activeQuestions.map(() => null),
  );
  const [correctQuestionIds, setCorrectQuestionIds] = useState<Set<string>>(() => new Set());
  const [practiceVerdicts, setPracticeVerdicts] = useState<
    Record<string, { correctChoiceId: string; explain: string }>
  >({});
  const [answerHistory, setAnswerHistory] = useState<Record<string, number | null>>({});
  const [flaggedQuestionIds, setFlaggedQuestionIds] = useState<Set<string>>(() => new Set());
  const [result, setResult] = useState<CheckpointResult | null>(null);
  /**
   * A missed-only retry after the review showed the best answers. It is practice:
   * scored here and never graded or recorded, or anyone could pass by copying the key.
   */
  const [missedPractice, setMissedPractice] = useState(false);

  const hasCompleteAnswerKey = questions.every((candidate) => correctIndex(candidate) >= 0);
  const courseTitle = useLiveCatalog().getCourse(checkpoint.courseId)?.title ?? 'topic';
  const completedCount = answers.filter((answer) => answer != null).length;
  const allAnswered = completedCount === activeQuestions.length;
  const questionRef = useRef<HTMLLegendElement>(null);
  const focusQuestion = useRef(false);
  useEffect(() => {
    if (!focusQuestion.current) return;
    focusQuestion.current = false;
    questionRef.current?.focus();
  }, [index]);
  const question = activeQuestions[index]!;
  const [hasExactBreakdown, setHasExactBreakdown] = useState(hasCompleteAnswerKey);
  const reviewQuestions = useMemo(
    () => buildReviewQuestions(questions, practiceVerdicts),
    [questions, practiceVerdicts],
  );
  const { missedQuestions, resultMissedQuestions, resultAllQuestions } = useMemo(
    () =>
      buildCheckpointResultBreakdowns(
        hasExactBreakdown,
        questions,
        reviewQuestions,
        correctQuestionIds,
        answerHistory,
      ),
    [hasExactBreakdown, questions, reviewQuestions, correctQuestionIds, answerHistory],
  );

  const toggleFlag = (questionId: string) => {
    setFlaggedQuestionIds((current) => {
      const next = new Set(current);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
  };

  const jumpToNextFlagged = () => {
    if (flaggedQuestionIds.size === 0) return;
    for (let offset = 1; offset <= activeQuestions.length; offset += 1) {
      const candidateIdx = (index + offset) % activeQuestions.length;
      const candidate = activeQuestions[candidateIdx];
      if (candidate && flaggedQuestionIds.has(candidate.id)) {
        goTo(candidateIdx);
        return;
      }
    }
  };

  const restart = (missedOnly = false) => {
    const nextQuestions = missedOnly ? missedQuestions : questions;
    setMissedPractice(missedOnly && missedQuestions.some((missed) => correctIndex(missed) >= 0));
    setActiveQuestions(nextQuestions);
    setAnswers(nextQuestions.map(() => null));
    setFlaggedQuestionIds(new Set());
    if (!missedOnly) {
      setCorrectQuestionIds(new Set());
      setPracticeVerdicts({});
      setAnswerHistory({});
      setHasExactBreakdown(hasCompleteAnswerKey);
    }
    setIndex(0);
    setResult(null);
    setResultUnsaved(false);
    setGradeFailed(false);
    setGradeRefusal(null);
    setGradeUnavailable(false);
    setGradeUnavailableReason(null);
    setGradingPending(false);
    resubmitGradeRef.current = null;
    submittedRef.current = false;
    attemptRef.current += 1;
  };

  const pick = (choiceIdx: number) => {
    setAnswers((current) =>
      current.map((answer, answerIndex) => (answerIndex === index ? choiceIdx : answer)),
    );
  };

  const goTo = (nextIndex: number) => {
    const target = Math.min(activeQuestions.length - 1, Math.max(0, nextIndex));
    if (target === index) {
      questionRef.current?.focus();
      return;
    }
    focusQuestion.current = true;
    setIndex(target);
  };

  // ←/→ (and the pager's [ / ]) page the catalog from anywhere outside a field,
  // so with focus left on Next one key press threw the attempt away. While a
  // question is on screen they step through the questions, and never leave an
  // attempt with answers — including one still grading, or waiting on Retry
  // after a failed grade.
  const questionStage = !result && !gradeUnavailable && !gradingPending && !gradeFailed;
  const attemptOpen = !result || gradeFailed || gradingPending;
  // A local score whose server grade failed (or is being retried) is not a result yet.
  const resultUnrecorded = result !== null && (gradeFailed || gradingPending);
  // A local score can paint before the first server grade returns.
  const coachResultReady = !resultUnrecorded && resubmitGradeRef.current === null;
  const questionCount = activeQuestions.length;
  useEffect(() => {
    if (!attemptOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.shiftKey) return;
      const step =
        event.key === 'ArrowLeft' || event.key === '['
          ? -1
          : event.key === 'ArrowRight' || event.key === ']'
            ? 1
            : 0;
      if (step === 0 || isEditableTarget(event.target)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const next = index + step;
      if (questionStage && next >= 0 && next < questionCount) {
        event.preventDefault();
        setIndex(next);
      } else if (completedCount > 0) {
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [attemptOpen, completedCount, index, questionCount, questionStage]);

  const submit = () => {
    if (!allAnswered || submittedRef.current || !checkpoint) return;
    submittedRef.current = true;
    const attempt = attemptRef.current;
    const superseded = () => attemptRef.current !== attempt;
    const syncActive = isSyncActive();
    const scored = scoreCheckpointAttempt(
      questions,
      activeQuestions,
      answers,
      correctQuestionIds,
      checkpoint.passPct,
    );
    setCorrectQuestionIds(new Set(scored.correctQuestionIds));
    setAnswerHistory((current) => {
      const next = { ...current };
      activeQuestions.forEach((activeQuestion, answerIndex) => {
        next[activeQuestion.id] = answers[answerIndex] ?? null;
      });
      return next;
    });
    if (missedPractice) {
      // activeQuestions carry the revealed key (practice verdicts included).
      setHasExactBreakdown(true);
      setResult(scored);
      return;
    }
    setHasExactBreakdown(hasCompleteAnswerKey);
    if (!hasVerifiedBaselineRef.current) {
      verifiedRecordRef.current = assessmentFor(assessmentsSnapshot(), checkpoint.id);
      hasVerifiedBaselineRef.current = true;
    }
    latestSubmittedAttemptRef.current = attempt;
    if (hasCompleteAnswerKey) {
      if (canSaveProgress) recordCheckpoint(checkpoint.id, scored.pct, checkpoint.passPct);
      setResult(scored);
    } else {
      setGradingPending(true);
    }
    const recordAttemptEvent = (attempt: Pick<CheckpointResult, 'passed' | 'pct'>) => {
      if (canSaveProgress)
        recordLearningEvent({
          itemId: item.id,
          skillIds: item.skillIds,
          source: 'checkpoint',
          contentVersion: checkpoint.contentVersion ?? item.contentVersion,
          correct: attempt.passed,
          scorePct: attempt.pct,
          policyVersion: 'checkpoint-v1',
        });
    };

    // The server grades whole attempts only — a map missing any question is a 400 —
    // so a missed-only retry re-posts the answers the earlier attempt already gave.
    const answerMap = buildCheckpointAnswerMap(
      checkpoint.questions,
      questions,
      activeQuestions,
      answers,
      answerHistory,
    );
    const keepForSignIn = (pct: number) => {
      if (!keepsAnswersForSignIn || checkpoint.questKind === 'pattern') return;
      keepGuestCheckpointAnswers({
        checkpointId: checkpoint.id,
        answers: answerMap,
        contentVersion: checkpoint.contentVersion ?? item.contentVersion,
        pct,
      });
      setResultUnsaved(true);
    };
    if (checkpoint.questKind === 'pattern' && !hasCompleteAnswerKey) {
      const gradeAudience = getPlatformFetchAudience();
      const postPracticeGrade = () => {
        if (getPlatformFetchAudience() !== gradeAudience) {
          restart(false);
          return;
        }
        setGradeFailed(false);
        setGradingPending(true);
        void gradePatternQuestPractice({
          checkpointId: checkpoint.id,
          questions,
          answers: answerMap,
          contentVersion: checkpoint.contentVersion ?? item.contentVersion,
          passPct: checkpoint.passPct,
        })
          .then((outcome) => {
            if (superseded()) {
              if (outcome.kind === 'graded' && getPlatformFetchAudience() === gradeAudience) {
                if (canSaveProgress)
                  recordCheckpoint(checkpoint.id, outcome.pct, checkpoint.passPct);
                recordAttemptEvent(outcome);
              }
              return;
            }
            if (getPlatformFetchAudience() !== gradeAudience) {
              restart(false);
              return;
            }
            if (outcome.kind === 'changed') {
              onContentChanged();
              return;
            }
            setGradingPending(false);
            if (outcome.kind === 'locked') {
              setGradeUnavailableReason(outcome.reason);
              setGradeUnavailable(true);
              return;
            }
            if (outcome.kind === 'failed') {
              setGradeFailed(true);
              return;
            }
            resubmitGradeRef.current = null;
            setPracticeVerdicts(outcome.verdicts);
            setCorrectQuestionIds(new Set(outcome.correctQuestionIds));
            setHasExactBreakdown(true);
            if (canSaveProgress) recordCheckpoint(checkpoint.id, outcome.pct, checkpoint.passPct);
            recordAttemptEvent(outcome);
            setResult(outcome);
          })
          .catch(() => {
            if (superseded()) return;
            if (getPlatformFetchAudience() !== gradeAudience) {
              restart(false);
              return;
            }
            setGradingPending(false);
            setGradeFailed(true);
          });
      };
      resubmitGradeRef.current = postPracticeGrade;
      postPracticeGrade();
      return;
    }
    // A checkpoint with a local answer key can still be scored offline. A redacted
    // graded checkpoint exits above because only the server can grade it truthfully.
    // A saved attempt under a server-backed account still posts: its optimistic pass
    // stays pending (and rolls back on failure) until the server grade is accepted.
    if (!syncActive && hasCompleteAnswerKey && !(canSaveProgress && serverOwnsGrades)) {
      verifiedRecordRef.current = assessmentFor(assessmentsSnapshot(), checkpoint.id);
      verifiedAttemptRef.current = attempt;
      recordAttemptEvent(scored);
      keepForSignIn(scored.pct);
      return;
    }
    const gradeAudience = getPlatformFetchAudience();
    let posts = 0;
    // The answers stay in state on a failed POST, so Resubmit regrades the same
    // attempt instead of forcing a full re-take.
    const postGrade = () => {
      if (getPlatformFetchAudience() !== gradeAudience) {
        restart(false);
        return;
      }
      posts += 1;
      // A resubmit regrades an attempt whose record was rolled back: the local
      // score is not a result until the server records it.
      const showPending = !hasCompleteAnswerKey || posts > 1;
      setGradeFailed(false);
      if (showPending) setGradingPending(true);
      const rollbackUnconfirmedAttempt = () => {
        if (
          canSaveProgress &&
          latestSubmittedAttemptRef.current === attempt &&
          verifiedAttemptRef.current <= attempt
        ) {
          restoreCheckpoint(checkpoint.id, verifiedRecordRef.current ?? null);
        }
      };
      const gradeRefused = (note: string | null = null) => {
        rollbackUnconfirmedAttempt();
        if (superseded()) return;
        if (showPending) setGradingPending(false);
        setGradeRefusal(note);
        setGradeFailed(true);
        pushToast(note ?? "Couldn't grade this checkpoint. Try submitting again.", 'bad');
      };
      // The published checkpoint changed while this attempt was open, and the
      // server refused before it graded or counted anything. These answers
      // belong to questions that are gone, so resubmitting them could only be
      // refused again: take the optimistic local record back and load the new
      // questions instead.
      const contentChanged = () => {
        rollbackUnconfirmedAttempt();
        if (superseded()) return;
        resubmitGradeRef.current = null;
        pushToast(
          'This checkpoint was updated, so your answers were not graded. Loading the latest questions.',
          'info',
        );
        onContentChanged();
      };
      // The version of the questions on screen, which the server grades against
      // only if it is still the published one.
      const viewedVersion = checkpoint.contentVersion ?? item.contentVersion;
      void gradeCheckpoint({
        checkpointId: checkpoint.id,
        answers: answerMap,
        ...(viewedVersion ? { expectedContentVersion: viewedVersion } : {}),
      })
        .then((remote) => {
          if (!remote.ok && remote.reason === 'audience-changed') {
            if (!superseded()) restart(false);
            return;
          }
          if (!remote.ok && remote.status === 409) {
            contentChanged();
            return;
          }
          // A lapsed session (401) or plan (402) refuses every resubmit of this
          // request, so a Resubmit card could only loop. Ask for the sign-in or
          // the plan instead, as Pattern Quests do; Retry grading then posts a
          // fresh attempt under the session the learner comes back with.
          if (!remote.ok && (remote.status === 401 || remote.status === 402)) {
            rollbackUnconfirmedAttempt();
            if (superseded()) return;
            resubmitGradeRef.current = null;
            if (showPending) setGradingPending(false);
            setResult(null);
            setGradeUnavailableReason(remote.status === 401 ? 'sign-in' : 'plan');
            setGradeUnavailable(true);
            return;
          }
          if (remote.ok && remote.data) {
            const accepted = acceptedCheckpointGrade(
              remote.data,
              checkpoint.id,
              questions.map((question) => question.id),
              checkpoint.passPct,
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
            if (attempt >= verifiedAttemptRef.current) {
              verifiedAttemptRef.current = attempt;
              verifiedRecordRef.current = nextVerified;
              // A newer attempt still awaiting its grade already counts this one in its
              // optimistic record; this late grade only becomes that attempt's rollback.
              const newerOptimistic =
                latestSubmittedAttemptRef.current > attempt &&
                (assessmentFor(assessmentsSnapshot(), checkpoint.id)?.attempts ?? 0) >
                  accepted.attempts;
              if (canSaveProgress && !newerOptimistic) {
                restoreCheckpoint(checkpoint.id, nextVerified);
              }
            }
            if (superseded()) {
              recordAttemptEvent(accepted);
              return;
            }
            resubmitGradeRef.current = null;
            if (showPending) setGradingPending(false);
            const passFail = remote.data.scoring === 'pass_fail';
            // A pass/fail grade masks its counts, so only the verdict can agree.
            const localBreakdownMatches =
              hasCompleteAnswerKey &&
              (passFail ? accepted.passed === scored.passed : accepted.correct === scored.correct);
            setHasExactBreakdown(
              accepted.correctQuestionIds !== undefined || localBreakdownMatches,
            );
            setCorrectQuestionIds(
              new Set(
                accepted.correctQuestionIds ??
                  (localBreakdownMatches ? scored.correctQuestionIds : []),
              ),
            );
            recordAttemptEvent(accepted);
            if (remote.data.saved === false) keepForSignIn(accepted.pct);
            setResult({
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
    resubmitGradeRef.current = postGrade;
    postGrade();
  };

  return (
    <div className="checkpoint-surface">
      <div className="ws-scroll checkpoint-surface__scroll">
        <div className="checkpoint-layout">
          <aside className="checkpoint-guide" aria-label="Checkpoint progress">
            <div className="checkpoint-guide__eyebrow">
              <SparklesIcon aria-hidden="true" /> Knowledge check
            </div>
            <h1>{checkpoint.title}</h1>
            <p>
              {courseTitle} · {activeQuestions.length}
              {activeQuestions.length === questions.length ? '' : ' focused'}{' '}
              {plural(activeQuestions.length, 'question')}
            </p>

            <div className="checkpoint-guide__progress">
              <span>Progress</span>
              <strong>
                {completedCount}/{activeQuestions.length}
              </strong>
            </div>
            <Meter
              value={completedCount}
              max={activeQuestions.length}
              tone={result?.passed && !resultUnrecorded ? 'good' : 'accent'}
              height={7}
              label="Checkpoint progress"
            />

            <ol className="checkpoint-guide__steps" aria-label="Question progress">
              {activeQuestions.map((question, questionIndex) => {
                const answered = answers[questionIndex] != null;
                const current = !result && questionIndex === index;
                const flagged = flaggedQuestionIds.has(question.id);
                return (
                  <li
                    key={question.id}
                    data-flagged={flagged ? 'true' : undefined}
                    className={cn(
                      answered && 'checkpoint-guide__step--done',
                      current && 'checkpoint-guide__step--current',
                    )}
                  >
                    <button
                      tabIndex={!questionStage ? -1 : 0}
                      type="button"
                      onClick={() => goTo(questionIndex)}
                      disabled={!questionStage}
                      aria-current={current ? 'step' : undefined}
                      aria-label={`Go to question ${questionIndex + 1}${answered ? ', answered' : ''}${flagged ? ', flagged' : ''}`}
                    >
                      {flagged ? (
                        <BookmarkIcon className="checkpoint-guide__flag" aria-hidden />
                      ) : null}
                      {answered ? (
                        <CheckCircle2Icon aria-hidden="true" />
                      ) : (
                        <CircleIcon aria-hidden="true" />
                      )}
                      <span>{questionIndex + 1}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {questionStage && flaggedQuestionIds.size > 0 ? (
              <button
                tabIndex={0}
                type="button"
                data-testid="checkpoint-jump-flagged"
                onClick={jumpToNextFlagged}
                className="checkpoint-guide__jump"
              >
                <BookmarkIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>Jump to flagged ({flaggedQuestionIds.size})</span>
              </button>
            ) : null}

            {unverifiedRecord && !result ? (
              <p className="checkpoint-guide__unverified" data-testid="checkpoint-unverified">
                <strong>Unverified — retake to save.</strong> This score was kept on this device
                before sign-in and your account could not grade it, so it does not count.
              </p>
            ) : null}

            <div className="checkpoint-guide__tip">
              <strong>
                {result
                  ? resultUnrecorded
                    ? 'Not recorded yet'
                    : 'Checkpoint complete'
                  : 'Trust your reasoning'}
              </strong>
              <span>
                {result
                  ? resultUnrecorded
                    ? gradingPending
                      ? 'Grading this attempt again.'
                      : 'Resubmit to save this attempt.'
                    : 'Use the result to choose your next review.'
                  : 'Pick the strongest explanation and keep moving.'}
              </span>
            </div>
          </aside>

          {/* No aria-live on the stage itself: picking a choice flips `showDetail`
              on every option, so a live region here re-read the whole question and
              all of its choices after each answer. The two things that actually
              change — which question you are on, and the arrival of the result —
              announce themselves below. */}
          <section
            className="checkpoint-stage"
            aria-label={
              result
                ? 'Checkpoint result'
                : gradeUnavailable || gradingPending || gradeFailed
                  ? 'Checkpoint grading'
                  : 'Checkpoint question'
            }
          >
            {gradeUnavailable ? (
              <div className="checkpoint-result" role="alert">
                <CircleAlertIcon aria-hidden="true" />
                <h2>
                  {gradeUnavailableReason === 'plan'
                    ? `Plan access is needed to grade this ${checkpoint.questKind === 'pattern' ? 'quest' : 'checkpoint'}`
                    : 'Connect to grade this checkpoint'}
                </h2>
                <p>
                  {gradeUnavailableReason === 'plan'
                    ? 'Your selected answers are still here. Check your plan, then retry grading.'
                    : 'This checkpoint is graded on the server. Sign in or reconnect, then retry grading. Your selected answers are still here.'}
                </p>
                <button
                  tabIndex={0}
                  type="button"
                  className="checkpoint-result__primary"
                  onClick={() => {
                    submittedRef.current = false;
                    setGradeUnavailable(false);
                    setGradeUnavailableReason(null);
                    submit();
                  }}
                >
                  Retry grading
                </button>
              </div>
            ) : gradingPending ? (
              <div className="checkpoint-result" role="status" aria-busy="true">
                <SparklesIcon aria-hidden="true" />
                <h2>Grading checkpoint</h2>
                <p>Your answers are being checked against the published answer key.</p>
              </div>
            ) : gradeFailed && !result ? (
              <div className="checkpoint-result" role="alert">
                <CircleAlertIcon aria-hidden="true" />
                <h2>
                  {checkpoint.questKind === 'pattern'
                    ? 'Pattern Quest could not be graded'
                    : 'Checkpoint could not be graded'}
                </h2>
                <p>
                  {gradeRefusal ??
                    'Your selected answers are still here. Try grading this attempt again.'}
                </p>
                <button
                  tabIndex={0}
                  type="button"
                  className="checkpoint-result__primary"
                  onClick={() => resubmitGradeRef.current?.()}
                >
                  <RotateCcwIcon aria-hidden="true" />
                  {checkpoint.questKind === 'pattern' ? 'Retry grading' : 'Resubmit grade'}
                </button>
              </div>
            ) : result ? (
              <div className="flex w-full flex-col items-center gap-4">
                <ResultCard
                  result={result}
                  unsaved={resultUnsaved && !missedPractice}
                  courseTitle={courseTitle}
                  title={checkpoint.title}
                  practiceOnly={checkpoint.questKind === 'pattern' || missedPractice}
                  missedPractice={missedPractice}
                  missedQuestions={resultMissedQuestions}
                  allQuestions={resultAllQuestions}
                  onRetry={() => restart(false)}
                  onRetryMissed={() => restart(true)}
                  onDone={onDone}
                  {...(gradeFailed ? { onResubmit: () => resubmitGradeRef.current?.() } : {})}
                />
                {coachResultReady ? (
                  <CheckpointCoachEntry
                    item={item}
                    wrongAnswers={resultMissedQuestions.map(
                      ({ question, selectedIndex, questionNumber }) => ({
                        questionId: question.id,
                        selectedChoiceIndex: selectedIndex,
                        questionNumber,
                      }),
                    )}
                  />
                ) : null}
              </div>
            ) : (
              <div className="checkpoint-question">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    id={`${promptId}-count`}
                    className="checkpoint-question__count"
                    role="status"
                  >
                    Question {index + 1} of {activeQuestions.length}
                  </span>
                  <button
                    tabIndex={0}
                    type="button"
                    data-testid="checkpoint-flag-toggle"
                    aria-pressed={flaggedQuestionIds.has(question.id)}
                    onClick={() => toggleFlag(question.id)}
                    className={cn(
                      'checkpoint-question__flag inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors',
                      flaggedQuestionIds.has(question.id)
                        ? 'border-accent bg-accent/10 text-accent'
                        : 'border-edge bg-panel2 text-ink3 hover:border-accent hover:text-ink',
                    )}
                  >
                    <BookmarkIcon className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {flaggedQuestionIds.has(question.id) ? 'Flagged' : 'Flag for review'}
                    </span>
                  </button>
                </div>
                <fieldset aria-describedby={`${promptId}-count`}>
                  <legend id={promptId} ref={questionRef} tabIndex={-1}>
                    {question.prompt}
                  </legend>
                  {question.promptCode?.trim() ? (
                    <QuizCodeBlock
                      code={question.promptCode}
                      language={question.language}
                      size="prompt"
                    />
                  ) : null}
                  <div className="checkpoint-choices">
                    {question.choices.map((choice, choiceIndex) => {
                      const selected = answers[index] === choiceIndex;
                      return (
                        <label
                          key={choiceIndex}
                          className={cn(
                            'checkpoint-choice',
                            selected && 'checkpoint-choice--selected',
                          )}
                        >
                          <input
                            type="radio"
                            name={groupName}
                            value={choiceIndex}
                            checked={selected}
                            onChange={() => pick(choiceIndex)}
                          />
                          <span className="min-w-0 flex-1">
                            <QuizChoiceLabel
                              label={choice.label}
                              showDetail={answers[index] != null}
                            />
                            {choice.code?.trim() ? (
                              <QuizCodeBlock
                                code={choice.code}
                                language={question.language}
                                size="choice"
                              />
                            ) : null}
                          </span>
                          <ArrowRightIcon aria-hidden="true" />
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <CheckpointPagination
                  index={index}
                  total={activeQuestions.length}
                  answers={answers}
                  completedCount={completedCount}
                  goTo={goTo}
                  submit={submit}
                />
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function CheckpointCoachEntry({
  item,
  wrongAnswers,
}: {
  item: Item;
  wrongAnswers: NonNullable<AiCoachPanelProps['wrongAnswers']>;
}) {
  const coachAvailable = useAiCoachAvailable();
  if (!coachAvailable) return null;
  return (
    <AiCoachPopover item={item} context="checkpoint" wrongAnswers={wrongAnswers} align="center" />
  );
}

function CheckpointState({
  title,
  detail,
  onDone,
  retryLabel,
  onRetry,
}: {
  title: string;
  detail: string;
  onDone: () => void;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="checkpoint-surface">
      <div className="checkpoint-state" role="alert">
        <CircleAlertIcon aria-hidden="true" />
        <h1>{title}</h1>
        <p>{detail}</p>
        {onRetry ? (
          <button tabIndex={0} type="button" onClick={onRetry}>
            <RotateCcwIcon aria-hidden="true" /> {retryLabel ?? 'Retry'}
          </button>
        ) : null}
        <button tabIndex={0} type="button" onClick={onDone}>
          Back to learning
        </button>
      </div>
    </div>
  );
}
