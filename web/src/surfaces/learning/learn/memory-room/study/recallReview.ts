/**
 * Room recall is a review of the room's item: a fully graded rebuild becomes
 * one FSRS rating on the item's card, the same card the problem's own reviews
 * and the "Review N due" run grade. So there is one schedule, one due count and
 * one reminder for a room and its problem.
 *
 * Signed-in learners with memorization grade on the server
 * (`/api/reviews/grade`) and keep the card it returns; anyone else schedules
 * the card locally, as every other review surface does for them. A rebuild
 * before the card is due stays in the recall log and does not reschedule.
 */
import { useCallback, useRef, useState } from 'react';
import { Rating } from 'ts-fsrs';
import { canonicalItemId } from '@/lib/content/itemAliases';
import {
  canPostReviewGrade,
  gradeDueReviewRating,
  scheduleReviewRating,
  srsSnapshot,
  useSrsCards,
  type SrsCard,
} from '@/store/persistence/srs';
import type { MemoryRoomRecallAttempt } from './recallGrades';

/** All four prompts recalled: Good; one missed: Hard; more: Again. Null until fully graded. */
export function memoryRoomRecallRating(grades: MemoryRoomRecallAttempt['grades']): Rating | null {
  if (grades.length < 4 || grades.some((grade) => grade === null)) return null;
  const missed = grades.filter((grade) => grade === 'missed').length;
  return missed === 0 ? Rating.Good : missed === 1 ? Rating.Hard : Rating.Again;
}

/**
 * Grade the room's card from a recall session, once per session: the first
 * time every prompt has a verdict. `reviewed` holds the sessions already
 * graded; the room's study session owns it (see `useMemoryRoomRecallReview`).
 * Returns the rating sent, or null. `onRefused` hears the copy when the server
 * will not take the grade today (its daily cap on new review cards); that
 * session may grade again later.
 */
export function reviewMemoryRoomRecall(
  rawItemId: string,
  attempt: MemoryRoomRecallAttempt,
  reviewed: Set<string>,
  now = Date.now(),
  onRefused?: (message: string) => void,
): Rating | null {
  const rating = memoryRoomRecallRating(attempt.grades);
  if (rating === null) return null;
  const itemId = canonicalItemId(rawItemId);
  const session = `${itemId}\u0000${attempt.at}`;
  if (reviewed.has(session)) return null;
  reviewed.add(session);
  const card = srsSnapshot().cards[itemId];
  if (card && card.due > now) return null;
  if (canPostReviewGrade()) {
    void gradeDueReviewRating(itemId, rating).then((result) => {
      if (result.ok || result.status !== 429) return;
      reviewed.delete(session);
      onRefused?.(result.error);
    });
  } else {
    scheduleReviewRating(itemId, rating);
  }
  return rating;
}

/** The FSRS cards by item id: what the house reads to know which rooms are due. */
export function useMemoryRoomReviewCards(): Readonly<Record<string, SrsCard>> {
  return useSrsCards();
}

export type MemoryRoomRecallReview = Readonly<{
  /** Grade a recall session of this room (see `reviewMemoryRoomRecall`). */
  review: (attempt: MemoryRoomRecallAttempt) => void;
  /** Why the server refused the last grade, until the room grades again. */
  refusal: string | null;
}>;

/** A room study session's review hand-off: which sessions it graded, and any refusal. */
export function useMemoryRoomRecallReview(itemId: string): MemoryRoomRecallReview {
  const reviewed = useRef<Set<string> | null>(null);
  // Keyed by room, so a refusal never follows the learner into the next room.
  const [refused, setRefused] = useState<Readonly<{ itemId: string; copy: string }> | null>(null);
  const review = useCallback(
    (attempt: MemoryRoomRecallAttempt) => {
      reviewed.current ??= new Set();
      const sent = reviewMemoryRoomRecall(itemId, attempt, reviewed.current, Date.now(), (copy) =>
        setRefused({ itemId, copy }),
      );
      if (sent !== null) setRefused(null);
    },
    [itemId],
  );
  return { review, refusal: refused?.itemId === itemId ? refused.copy : null };
}
