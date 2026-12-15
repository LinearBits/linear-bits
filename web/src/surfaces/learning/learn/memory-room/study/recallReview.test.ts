/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { Rating } from 'ts-fsrs';
import { afterEach, describe, expect, it, vi } from 'vitest';

const srs = vi.hoisted(() => ({
  cards: {} as Record<string, { due: number }>,
  canPost: true,
  gradeDueReviewRating: vi.fn(async () => ({ ok: true })),
  scheduleReviewRating: vi.fn(),
}));

vi.mock('@/store/persistence/srs', () => ({
  canPostReviewGrade: () => srs.canPost,
  gradeDueReviewRating: srs.gradeDueReviewRating,
  scheduleReviewRating: srs.scheduleReviewRating,
  srsSnapshot: () => ({ cards: srs.cards }),
  useSrsCards: () => srs.cards,
}));

import {
  memoryRoomRecallRating,
  reviewMemoryRoomRecall as reviewWith,
  useMemoryRoomRecallReview,
} from './recallReview';

const NOW = Date.UTC(2026, 11, 14, 12);
const clean = ['got', 'got', 'got', 'got'] as const;
let sessions = new Set<string>();
const reviewMemoryRoomRecall = (
  itemId: string,
  attempt: Parameters<typeof reviewWith>[1],
  now: number,
  onRefused?: (message: string) => void,
) => reviewWith(itemId, attempt, sessions, now, onRefused);

afterEach(() => {
  sessions = new Set();
  srs.cards = {};
  srs.canPost = true;
  vi.clearAllMocks();
});

describe('room recall as an FSRS review', () => {
  it('rates only a fully graded rebuild', () => {
    expect(memoryRoomRecallRating(['got', 'got', 'got', null])).toBeNull();
    expect(memoryRoomRecallRating(clean)).toBe(Rating.Good);
    expect(memoryRoomRecallRating(['got', 'missed', 'got', 'got'])).toBe(Rating.Hard);
    expect(memoryRoomRecallRating(['missed', 'missed', 'got', 'got'])).toBe(Rating.Again);
  });

  it('grades the room item on the server once per session, under its canonical id', () => {
    expect(reviewMemoryRoomRecall('imp-26-subsets', { at: 1, grades: clean }, NOW)).toBe(
      Rating.Good,
    );
    expect(
      reviewMemoryRoomRecall('subsets', { at: 1, grades: ['got', 'missed', 'got', 'got'] }, NOW),
    ).toBeNull();
    expect(srs.gradeDueReviewRating).toHaveBeenCalledTimes(1);
    expect(srs.gradeDueReviewRating).toHaveBeenCalledWith('subsets', Rating.Good);
    expect(srs.scheduleReviewRating).not.toHaveBeenCalled();
  });

  it('leaves a card that is not due yet, and schedules locally without a grading account', () => {
    srs.cards = { 'two-sum': { due: NOW + 60_000 } };
    expect(reviewMemoryRoomRecall('two-sum', { at: 2, grades: clean }, NOW)).toBeNull();
    expect(srs.gradeDueReviewRating).not.toHaveBeenCalled();

    srs.canPost = false;
    srs.cards = { 'two-sum': { due: NOW - 1 } };
    expect(reviewMemoryRoomRecall('two-sum', { at: 3, grades: clean }, NOW)).toBe(Rating.Good);
    expect(srs.scheduleReviewRating).toHaveBeenCalledWith('two-sum', Rating.Good);
    expect(srs.gradeDueReviewRating).not.toHaveBeenCalled();
  });

  it('tells the room when the daily new-card cap refused its grade, and lets it grade again', async () => {
    srs.gradeDueReviewRating.mockResolvedValueOnce({
      ok: false,
      status: 429,
      error: 'limit for new review cards',
    } as never);
    const onRefused = vi.fn();
    expect(reviewMemoryRoomRecall('two-sum', { at: 5, grades: clean }, NOW, onRefused)).toBe(
      Rating.Good,
    );
    await vi.waitFor(() => expect(onRefused).toHaveBeenCalledWith('limit for new review cards'));
    expect(reviewMemoryRoomRecall('two-sum', { at: 5, grades: clean }, NOW)).toBe(Rating.Good);
    expect(srs.gradeDueReviewRating).toHaveBeenCalledTimes(2);
  });

  it('keeps the sessions it graded per room session, and shows a refusal until it grades again', async () => {
    srs.gradeDueReviewRating.mockResolvedValueOnce({
      ok: false,
      status: 429,
      error: 'You have reached today’s limit for new review cards.',
    } as never);
    const { result, rerender } = renderHook(({ itemId }) => useMemoryRoomRecallReview(itemId), {
      initialProps: { itemId: 'two-sum' },
    });
    act(() => result.current.review({ at: 7, grades: clean }));
    await vi.waitFor(() =>
      expect(result.current.refusal).toBe('You have reached today’s limit for new review cards.'),
    );

    rerender({ itemId: 'three-sum' });
    expect(result.current.refusal).toBeNull();
    rerender({ itemId: 'two-sum' });
    act(() => result.current.review({ at: 7, grades: clean }));
    expect(result.current.refusal).toBeNull();
    act(() => result.current.review({ at: 7, grades: clean }));
    expect(srs.gradeDueReviewRating).toHaveBeenCalledTimes(2);

    const fresh = renderHook(() => useMemoryRoomRecallReview('two-sum'));
    act(() => fresh.result.current.review({ at: 7, grades: clean }));
    expect(srs.gradeDueReviewRating).toHaveBeenCalledTimes(3);
  });

  it('waits while a prompt is still open', () => {
    expect(
      reviewMemoryRoomRecall('two-sum', { at: 4, grades: ['got', null, 'got', 'got'] }, NOW),
    ).toBeNull();
    expect(reviewMemoryRoomRecall('two-sum', { at: 4, grades: clean }, NOW)).toBe(Rating.Good);
  });
});
