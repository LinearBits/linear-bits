import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { currentAccountSession } from '@/lib/session/accountSession';
import {
  gradeTechPrepReview,
  mergeTechPrepReviews,
  TECH_PREP_REVIEW_MERGE_LIMIT,
  type TechPrepRating,
  type TechPrepReview,
} from '@/platform/api/techPrepApi';
import { techPrepStateQuery } from '@/platform/api/queries/techPrepQueries';
import {
  cancelAccountQuery,
  coalesceAccountTask,
  readAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { logActivityToday } from '@/store/persistence/activity';
import {
  createSaveQueue,
  useAccountSave,
  type AccountSaveStatus,
  type SaveQueue,
} from '../accountSaveMode';
import { patchSavedState } from '../techPrepSavedState';
import { useViewerCopy } from '../useViewerCopy';
import {
  gradeTopicCard,
  mergeTopicCards,
  topicCardsFromRows,
  type TopicReviewCard,
  type TopicReviewCards,
} from './topicReviewCards';
import {
  claimGuestTopicReviews,
  readTopicReviewCopy,
  topicReviewCopyKey,
  writeTopicReviewCopy,
} from './topicReviewDeviceCopy';

export interface TopicReviews {
  readonly cards: TopicReviewCards;
  /** False until the account's own schedule is in, so counts are not shown too early. */
  readonly settled: boolean;
  readonly saveStatus: AccountSaveStatus;
  readonly retrySave: () => Promise<void>;
  /** Schedules the question's next review and returns its new card. */
  readonly grade: (
    question: { readonly id: string; readonly skillId: string },
    rating: TechPrepRating,
  ) => TopicReviewCard;
}

const REVIEWS = ':reviews';

const COPY_STORE = {
  key: topicReviewCopyKey,
  read: readTopicReviewCopy,
  write: writeTopicReviewCopy,
};

function putSavedReviews(identity: string, rows: readonly TechPrepReview[]): void {
  const replaced = new Set(rows.map((row) => row.questionId));
  patchSavedState(identity, (state) => ({
    ...state,
    reviews: [...rows, ...(state.reviews ?? []).filter((row) => !replaced.has(row.questionId))],
  }));
}

function without(
  cards: TopicReviewCards,
  sent: readonly TopicReviewCard[],
): Record<string, TopicReviewCard> {
  const next = { ...cards };
  for (const card of sent) {
    const kept = next[card.questionId];
    // A grade made while this one was on its way stays until it is sent too.
    if (kept && kept.reps === card.reps && kept.updatedAt === card.updatedAt) {
      delete next[card.questionId];
    }
  }
  return next;
}

/**
 * The review schedule of encyclopedia questions. A grade is written to this
 * device first and leaves it only once the account has it, so a closed tab or a
 * failed request never loses one. Guests, Free learners and anyone who keeps
 * learning on the device stay on the device copy.
 */
export function useTopicReviews(): TopicReviews {
  const { mode, accountId, viewerKey, viewerScope, sessionReady, canAdopt, recheckPlan } =
    useAccountSave();
  const savesToAccount = mode === 'account';
  const query = useMemo(() => (savesToAccount ? techPrepStateQuery() : null), [savesToAccount]);
  const { data: serverState, isError, refetch } = useAccountQuery(query);
  const ready = savesToAccount && sessionReady && serverState !== undefined;
  const { local, updateLocal, refreshLocal, syncRequest, requestSync } = useViewerCopy(
    viewerKey,
    COPY_STORE,
  );
  const [unsentScope, setUnsentScope] = useState<string | null>(null);
  const hasUnsent = useRef(false);
  const queueRef = useRef<SaveQueue | null>(null);
  queueRef.current ??= createSaveQueue();
  const queue = queueRef.current;

  const savedRows = ready ? serverState?.reviews : undefined;
  const savedCards = useMemo(() => topicCardsFromRows(savedRows), [savedRows]);
  const cards = useMemo(() => mergeTopicCards(savedCards, local), [savedCards, local]);
  const latestCards = useRef(cards);
  latestCards.current = cards;

  const markSent = useCallback(
    (sent: boolean) => {
      hasUnsent.current = !sent;
      setUnsentScope(sent ? null : viewerScope);
    },
    [viewerScope],
  );

  const uploadDeviceCopy = useCallback(async () => {
    const identity = currentAccountSession().identity;
    const departed = () => identity !== currentAccountSession().identity;
    const done = await queue.run(REVIEWS, async () => {
      const waiting = Object.values(readTopicReviewCopy(viewerKey));
      for (let at = 0; at < waiting.length; at += TECH_PREP_REVIEW_MERGE_LIMIT) {
        if (departed() || !readAccountQueryData(techPrepStateQuery())) return;
        const batch = waiting.slice(at, at + TECH_PREP_REVIEW_MERGE_LIMIT);
        const res = await mergeTechPrepReviews(batch);
        if (departed()) return;
        if (!res.ok || !res.data) {
          markSent(false);
          return;
        }
        await cancelAccountQuery(identity, techPrepStateQuery());
        putSavedReviews(identity, res.data.reviews);
        updateLocal((copy) => without(copy, batch));
      }
      markSent(true);
    });
    if (!done && !departed()) markSent(false);
  }, [markSent, queue, updateLocal, viewerKey]);

  useEffect(() => {
    if (!accountId || !canAdopt || (mode !== 'device' && mode !== 'account')) return;
    if (claimGuestTopicReviews(viewerKey)) refreshLocal();
    if (!ready) return;
    coalesceAccountTask(accountId, ['learning', 'topic-reviews-upload'], uploadDeviceCopy, () => {
      refreshLocal();
      requestSync();
    });
  }, [
    accountId,
    canAdopt,
    mode,
    ready,
    refreshLocal,
    requestSync,
    syncRequest,
    uploadDeviceCopy,
    viewerKey,
  ]);

  // Leaving the account plan stops the server from returning the schedule, so
  // what it returned earlier in this session stays usable on the device.
  const lastSaved = useRef<{ viewerKey: string; cards: TopicReviewCards } | null>(null);
  useEffect(() => {
    if (ready) {
      lastSaved.current = { viewerKey, cards: savedCards };
      return;
    }
    const last = lastSaved.current;
    if (last && last.viewerKey !== viewerKey) lastSaved.current = null;
    else if (last && mode === 'device') {
      lastSaved.current = null;
      updateLocal((copy) => mergeTopicCards(last.cards, copy));
    }
  }, [mode, ready, savedCards, updateLocal, viewerKey]);

  const grade = useCallback(
    (question: { readonly id: string; readonly skillId: string }, rating: TechPrepRating) => {
      const previous = latestCards.current[question.id];
      const next = gradeTopicCard(question, previous, rating);
      latestCards.current = { ...latestCards.current, [question.id]: next };
      updateLocal((copy) => ({ ...copy, [question.id]: next }));
      logActivityToday();
      if (!ready) return next;
      const identity = currentAccountSession().identity;
      void queue.run(REVIEWS, async () => {
        if (identity !== currentAccountSession().identity) return;
        const res = await gradeTechPrepReview({
          skillId: question.skillId,
          questionId: question.id,
          rating,
          reps: previous?.reps ?? 0,
        });
        if (identity !== currentAccountSession().identity) return;
        if (!res.ok || !res.data) {
          markSent(false);
          return;
        }
        await cancelAccountQuery(identity, techPrepStateQuery());
        putSavedReviews(identity, [res.data.review]);
        updateLocal((copy) => without(copy, [next]));
        // The connection is back, so earlier grades that failed can go too.
        if (hasUnsent.current) requestSync();
      });
      return next;
    },
    [markSent, queue, ready, requestSync, updateLocal],
  );

  const retrySave = useCallback(async () => {
    if (mode !== 'account') {
      await recheckPlan();
      return;
    }
    const result = await refetch();
    if (result.isSuccess) requestSync();
  }, [mode, recheckPlan, refetch, requestSync]);

  let saveStatus: AccountSaveStatus = 'device';
  if (mode === 'checking') saveStatus = 'loading';
  else if (mode === 'unconfirmed') saveStatus = 'unconfirmed';
  else if (savesToAccount && !ready) saveStatus = isError ? 'error' : 'loading';
  else if (savesToAccount) saveStatus = unsentScope === viewerScope ? 'unsent' : 'saved';

  return { cards, settled: saveStatus !== 'loading', saveStatus, retrySave, grade };
}
