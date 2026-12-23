import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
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
import { getPlatformFetchAudience } from '@/platform/api/platformClient';
import { recordLearningEvent } from '@/store/persistence/learningEventQueue';
import { isSyncActive } from '@/store/persistence/sync/syncSession';
import {
  correctIndex,
  drawQuestions,
  scoreCheckpointAttempt,
  type CheckpointResult,
} from '@/lib/quiz/checkpoint';
import { useToast } from '@/shell/ToastProvider';
import {
  assessmentFor,
  assessmentsSnapshot,
  isCheckpointUnverified,
  recordCheckpoint,
  useAssessments,
} from '@/store/persistence';
import { keepGuestCheckpointAnswers } from '@/store/persistence/guestCheckpointAnswers';
import { useWorkspaceNavigation } from '@/store/workspace';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  buildCheckpointAnswerMap,
  buildCheckpointResultBreakdowns,
  buildReviewQuestions,
  hasInvalidQuestions,
} from './checkpointGrading';
import { createCheckpointGradeSubmitter, createPatternQuestSubmitter } from './checkpointSubmit';
import {
  CheckpointGuideAside,
  CheckpointLoadGuard,
  CheckpointQuestionForm,
  CheckpointResultPanel,
  CheckpointStageStatus,
  useCheckpointKeyNav,
} from './CheckpointViews';
import './checkpoint-surface.css';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';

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

  if (
    checkpoint === undefined ||
    loadError ||
    !checkpoint ||
    !questions.length ||
    hasInvalidQuestions(questions)
  ) {
    return (
      <CheckpointLoadGuard
        loading={checkpoint === undefined}
        loadError={loadError}
        hasCheckpoint={Boolean(checkpoint)}
        hasQuestions={questions.length > 0}
        invalidQuestions={hasInvalidQuestions(questions)}
        onDone={backToBrowse}
        onRetry={reloadCheckpoint}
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
  useCheckpointKeyNav({
    attemptOpen,
    questionStage,
    index,
    questionCount,
    completedCount,
    setIndex,
  });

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
      const postPracticeGrade = createPatternQuestSubmitter({
        checkpoint,
        questions,
        answerMap,
        contentVersion: checkpoint.contentVersion ?? item.contentVersion,
        attempt,
        gradeAudience,
        canSaveProgress,
        superseded,
        recordAttemptEvent,
        restart,
        onContentChanged,
        setGradeFailed,
        setGradingPending,
        setGradeUnavailableReason,
        setGradeUnavailable,
        setPracticeVerdicts,
        setCorrectQuestionIds,
        setHasExactBreakdown,
        setResult,
        resubmitGradeRef,
      });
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
    const postGrade = createCheckpointGradeSubmitter({
      item,
      checkpoint,
      questions,
      answerMap,
      scored,
      hasCompleteAnswerKey,
      attempt,
      gradeAudience,
      canSaveProgress,
      superseded,
      verifiedAttemptRef,
      verifiedRecordRef,
      latestSubmittedAttemptRef,
      resubmitGradeRef,
      recordAttemptEvent,
      keepForSignIn,
      restart,
      onContentChanged,
      pushToast,
      setGradeFailed,
      setGradeRefusal,
      setGradingPending,
      setGradeUnavailableReason,
      setGradeUnavailable,
      setHasExactBreakdown,
      setCorrectQuestionIds,
      setResult,
    });
    resubmitGradeRef.current = postGrade;
    postGrade();
  };

  return (
    <div className="checkpoint-surface">
      <div className="ws-scroll checkpoint-surface__scroll">
        <div className="checkpoint-layout">
          <CheckpointGuideAside
            checkpoint={checkpoint}
            courseTitle={courseTitle}
            activeQuestions={activeQuestions}
            totalQuestions={questions.length}
            completedCount={completedCount}
            answers={answers}
            index={index}
            result={result}
            resultUnrecorded={resultUnrecorded}
            gradingPending={gradingPending}
            questionStage={questionStage}
            flaggedQuestionIds={flaggedQuestionIds}
            unverifiedRecord={unverifiedRecord}
            onGoTo={goTo}
            onJumpToNextFlagged={jumpToNextFlagged}
          />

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
            {gradeUnavailable || gradingPending || (gradeFailed && !result) ? (
              <CheckpointStageStatus
                gradeUnavailable={gradeUnavailable}
                gradeUnavailableReason={gradeUnavailableReason}
                gradingPending={gradingPending}
                gradeFailed={gradeFailed}
                gradeRefusal={gradeRefusal}
                isPatternQuest={checkpoint.questKind === 'pattern'}
                onRetryGrading={() => {
                  submittedRef.current = false;
                  setGradeUnavailable(false);
                  setGradeUnavailableReason(null);
                  submit();
                }}
                onResubmitGrade={() => resubmitGradeRef.current?.()}
              />
            ) : result ? (
              <CheckpointResultPanel
                item={item}
                result={result}
                resultUnsaved={resultUnsaved}
                missedPractice={missedPractice}
                courseTitle={courseTitle}
                checkpointTitle={checkpoint.title}
                isPatternQuest={checkpoint.questKind === 'pattern'}
                missedQuestions={resultMissedQuestions}
                allQuestions={resultAllQuestions}
                gradeFailed={gradeFailed}
                coachResultReady={coachResultReady}
                onRetry={() => restart(false)}
                onRetryMissed={() => restart(true)}
                onDone={onDone}
                onResubmit={() => resubmitGradeRef.current?.()}
              />
            ) : (
              <CheckpointQuestionForm
                promptId={promptId}
                groupName={groupName}
                questionRef={questionRef}
                question={question}
                index={index}
                total={activeQuestions.length}
                answers={answers}
                completedCount={completedCount}
                flagged={flaggedQuestionIds.has(question.id)}
                onToggleFlag={() => toggleFlag(question.id)}
                onPick={pick}
                onGoTo={goTo}
                onSubmit={submit}
              />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
