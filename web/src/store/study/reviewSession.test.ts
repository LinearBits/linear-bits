import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Catalog } from '@/content/catalog';
import { applyAuthoritativeReviewRows, srsSnapshot, type SrsCard } from '@/store/persistence/srs';
const pullDueReviews = vi.hoisted(() => vi.fn());
vi.mock('@/platform/api/learningApi', () => ({ pullDueReviews }));
import {
  clearReviewSession,
  continueReviewSession,
  retainReviewSessionForOwner,
  resumeOrStartServerReviewSession,
  startReviewSession,
} from './reviewSession';

function card(problemId: string, due: number): SrsCard {
  return { problemId, due, intervalDays: 1, reps: 1 };
}

function catalog(...ids: string[]): Catalog {
  const items = ids.map((id) => ({ id }));
  return { items, getItem: (id: string) => items.find((item) => item.id === id) } as Catalog;
}

function serverRow(problemId: string, due: number, reps = 1) {
  return {
    problemId,
    due: new Date(due).toISOString(),
    intervalDays: 1,
    reps,
    updatedAt: new Date().toISOString(),
  };
}

describe('reviewSession', () => {
  const ownerId = 'owner-1';
  beforeEach(() => {
    clearReviewSession();
    pullDueReviews.mockReset();
  });

  it('starts at the head of the queue', () => {
    expect(startReviewSession(['a', 'b'], ownerId)).toBe('a');
  });

  it('starts empty as no run at all', () => {
    expect(startReviewSession([], ownerId)).toBeNull();
    expect(continueReviewSession({ a: card('a', 0) }, ownerId)).toBeNull();
  });

  it('advances past cards that are no longer due', () => {
    startReviewSession(['a', 'b', 'c'], ownerId);
    const future = Date.now() + 86_400_000;
    const past = Date.now() - 1_000;
    expect(
      continueReviewSession(
        { a: card('a', future), b: card('b', past), c: card('c', past) },
        ownerId,
      ),
    ).toBe('b');
  });

  it('skips out-of-order completions when they reach the front', () => {
    startReviewSession(['a', 'b', 'c'], ownerId);
    const future = Date.now() + 86_400_000;
    const past = Date.now() - 1_000;
    expect(
      continueReviewSession(
        { a: card('a', future), b: card('b', future), c: card('c', past) },
        ownerId,
      ),
    ).toBe('c');
  });

  it('skips stale ids that are absent from the current review card set', () => {
    startReviewSession(['removed-item', 'current-item'], ownerId);
    expect(
      continueReviewSession(
        {
          'current-item': card('current-item', Date.now() - 1_000),
        },
        ownerId,
      ),
    ).toBe('current-item');
  });

  it('clears the run once every card is reviewed and does not resurrect it', () => {
    startReviewSession(['a'], ownerId);
    expect(continueReviewSession({ a: card('a', Date.now() + 86_400_000) }, ownerId)).toBeNull();
    expect(continueReviewSession({ a: card('a', Date.now() - 1_000) }, ownerId)).toBeNull();
  });

  it("clears another account's persisted run instead of exposing it", () => {
    startReviewSession(['a'], ownerId);
    expect(continueReviewSession({ a: card('a', Date.now() - 1_000) }, 'owner-2')).toBeNull();
    expect(continueReviewSession({ a: card('a', Date.now() - 1_000) }, ownerId)).toBeNull();
  });

  it('keeps the exact card for the same owner and clears it for another owner', () => {
    const due = Date.now() - 1_000;
    startReviewSession(['a', 'b'], ownerId);
    retainReviewSessionForOwner(ownerId);
    expect(continueReviewSession({ a: card('a', due), b: card('b', due) }, ownerId)).toBe('a');

    retainReviewSessionForOwner('owner-2');
    expect(continueReviewSession({ a: card('a', due), b: card('b', due) }, ownerId)).toBeNull();
  });

  it('reconstructs a missing same-owner session from server due cards', async () => {
    const due = Date.now() - 1_000;
    pullDueReviews.mockResolvedValue({
      ok: true,
      status: 200,
      data: [serverRow('a', due)],
    });

    await expect(
      resumeOrStartServerReviewSession({}, ownerId, catalog('a'), () => true),
    ).resolves.toBe('a');
    expect(srsSnapshot().cards.a?.due).toBe(due);
    expect(continueReviewSession(srsSnapshot().cards, ownerId)).toBe('a');
  });

  it('drops a due response after its account stops being current', async () => {
    const due = Date.now() - 1_000;
    const staleItemId = 'stale-owner-review-card';
    let resolveDue!: (value: unknown) => void;
    pullDueReviews.mockReturnValue(
      new Promise((resolve) => {
        resolveDue = resolve;
      }),
    );
    let currentOwner = ownerId;
    const pending = resumeOrStartServerReviewSession(
      {},
      ownerId,
      catalog(staleItemId),
      () => currentOwner === ownerId,
    );

    currentOwner = 'owner-2';
    resolveDue({ ok: true, status: 200, data: [serverRow(staleItemId, due)] });
    await expect(pending).resolves.toBeNull();
    expect(srsSnapshot().cards[staleItemId]).toBeUndefined();
    expect(continueReviewSession(srsSnapshot().cards, ownerId)).toBeNull();
  });

  it('skips server rows that no longer name a Learn item', async () => {
    const due = Date.now() - 1_000;
    pullDueReviews.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        serverRow('retired-item', due),
        serverRow('memory-house:two-pointers', due),
        serverRow('current-item', due),
      ],
    });

    await expect(
      resumeOrStartServerReviewSession({}, ownerId, catalog('current-item'), () => true),
    ).resolves.toBe('current-item');
  });

  it('keeps a locally advanced card out of a stale server due queue', async () => {
    const future = Date.now() + 86_400_000;
    applyAuthoritativeReviewRows([serverRow('advanced-item', future, 3)]);
    pullDueReviews.mockResolvedValue({
      ok: true,
      status: 200,
      data: [serverRow('advanced-item', Date.now() - 1_000)],
    });

    await expect(
      resumeOrStartServerReviewSession({}, ownerId, catalog('advanced-item'), () => true),
    ).resolves.toBeNull();
    expect(srsSnapshot().cards['advanced-item']?.due).toBe(future);
  });
});
