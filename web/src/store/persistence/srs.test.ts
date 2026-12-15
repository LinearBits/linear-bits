import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyCard, Rating } from 'ts-fsrs';
import { STORAGE_KEYS } from '@/store/storageKeys';

const KEY = STORAGE_KEYS.SRS_DECK;

const gradeReview = vi.hoisted(() =>
  vi.fn(async (): Promise<{ ok: boolean; status: number; data?: unknown; error?: string }> => ({
    ok: true,
    status: 200,
  })),
);
const pushReviews = vi.hoisted(() => vi.fn());

vi.mock('@/platform/api/learningApi', () => ({
  gradeReview,
  pushReviews,
}));

/** Re-import SRS + its gate modules so they share one module graph after reset. */
// Every module instance a test loads keeps its engine. One left signed in
// still owns a real-time debounced push, which lands in a later test's
// `pushReviews` mock; each test's sync is switched off when it ends.
const loadedSyncSessions: { setSyncActive: (active: boolean) => void }[] = [];

afterEach(() => {
  for (const session of loadedSyncSessions.splice(0)) session.setSyncActive(false);
});

async function freshSrs() {
  vi.resetModules();
  const [
    { setSyncActive, allSyncs },
    { resetMemorizationGateForTests, setMemorizationAllowed },
    { pushCanonicalReviews, canPostReviewGrade, ...srs },
  ] = await Promise.all([
    import('@/store/persistence/sync/syncSession'),
    import('@/store/study/memorizationGate'),
    import('./srs'),
  ]);
  setSyncActive(false);
  loadedSyncSessions.push({ setSyncActive });
  resetMemorizationGateForTests();
  return {
    ...srs,
    pushCanonicalReviews,
    canPostReviewGrade,
    allSyncs,
    setSyncActive,
    setMemorizationAllowed,
  };
}

function seedCard(fsrs: unknown, reps: number): void {
  localStorage.setItem(
    KEY,
    JSON.stringify({
      cards: { p1: { problemId: 'p1', due: Date.now(), intervalDays: 1, reps, fsrs } },
    }),
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
  gradeReview.mockClear();
  pushReviews.mockClear();
});

describe('srs card validation (item 7)', () => {
  it('falls back to a fresh card when a stored fsrs field is non-finite', async () => {
    // JSON turns a NaN into null; the old guard (state/stability only) let this through
    // and fed ts-fsrs a card that produces NaN intervals / can crash repeat().
    const corrupt = { ...createEmptyCard(new Date('2026-01-01')), state: 2, difficulty: null };
    seedCard(corrupt, 3);

    const srs = await freshSrs();
    let card!: ReturnType<typeof srs.scheduleReview>;
    expect(() => {
      card = srs.scheduleReview('p1', true);
    }).not.toThrow();
    expect(Number.isFinite(card.fsrs?.difficulty)).toBe(true);
    expect(Number.isFinite(card.fsrs?.stability)).toBe(true);
    expect(card.reps).toBe(4);
    expect(card.fsrs?.reps).toBe(4);
  });

  it('treats a stored fsrs card missing a numeric field as absent', async () => {
    const partial = {
      ...createEmptyCard(new Date('2026-01-01')),
      state: 2,
      stability: 10,
      reps: 4,
    };
    delete (partial as Record<string, unknown>).learning_steps;
    seedCard(partial, 4);

    const srs = await freshSrs();
    const card = srs.scheduleReview('p1', true);
    expect(card.reps).toBe(5);
    expect(card.fsrs?.reps).toBe(5);
  });

  it('preserves a fully valid stored fsrs card (scheduling continuity)', async () => {
    const valid = {
      ...createEmptyCard(new Date('2026-01-01')),
      state: 2,
      reps: 5,
      stability: 10,
      difficulty: 5,
    };
    seedCard(valid, 5);

    const srs = await freshSrs();
    const card = srs.scheduleReview('p1', true);
    expect(card.reps).toBe(6); // continued from the stored reps:5, not reset
  });

  it('recovers reps from the fsrs blob when the top-level count is stale', async () => {
    // Rows written before `reps` was mirrored to the top level carry a real recall
    // history inside the blob alongside `reps: 0`, which read as "never reviewed"
    // and capped derived proficiency despite the schedule saying otherwise.
    const valid = {
      ...createEmptyCard(new Date('2026-01-01')),
      state: 2,
      reps: 7,
      stability: 10,
      difficulty: 5,
    };
    seedCard(valid, 0);

    const srs = await freshSrs();
    expect(srs.srsSnapshot().cards.p1?.reps).toBe(7);
  });

  it('drops cards with corrupt due instead of coercing them to now', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        cards: {
          bad: { problemId: 'bad', due: 'not-a-date', intervalDays: 1, reps: 2 },
          good: { problemId: 'good', due: Date.now() + 86_400_000, intervalDays: 1, reps: 1 },
        },
      }),
    );
    const srs = await freshSrs();
    const deck = srs.srsSnapshot();
    expect(deck.cards.bad).toBeUndefined();
    expect(deck.cards.good?.problemId).toBe('good');
  });
});

describe('scheduleReviewRating server grade gate', () => {
  it('reports canPostReviewGrade only when sync and memorization are both on', async () => {
    const srs = await freshSrs();
    expect(srs.canPostReviewGrade()).toBe(false);
    srs.setSyncActive(true);
    expect(srs.canPostReviewGrade()).toBe(false);
    srs.setMemorizationAllowed(true);
    expect(srs.canPostReviewGrade()).toBe(true);
  });

  it('does not POST /api/reviews/grade while signed out', async () => {
    const srs = await freshSrs();
    srs.setSyncActive(false);
    srs.setMemorizationAllowed(true);
    srs.scheduleReviewRating('two-sum', Rating.Good);
    await Promise.resolve();
    expect(gradeReview).not.toHaveBeenCalled();
  });

  it('does not POST /api/reviews/grade without memorization', async () => {
    const srs = await freshSrs();
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(false);
    srs.scheduleReviewRating('two-sum', Rating.Good);
    await Promise.resolve();
    expect(gradeReview).not.toHaveBeenCalled();
  });

  it('POSTs /api/reviews/grade when sync is active and memorization is allowed', async () => {
    const srs = await freshSrs();
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(true);
    srs.scheduleReviewRating('two-sum', Rating.Good);
    await vi.waitFor(() => expect(gradeReview).toHaveBeenCalledTimes(1));
    expect(gradeReview).toHaveBeenCalledWith(
      expect.objectContaining({ problemId: 'two-sum', rating: Rating.Good }),
    );
  });

  it('does not POST when auth is revoked before the lazy API import resolves', async () => {
    const srs = await freshSrs();
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(true);
    srs.scheduleReviewRating('two-sum', Rating.Good);
    srs.setSyncActive(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(gradeReview).not.toHaveBeenCalled();
  });

  it('does not send the previous account grade under a new account', async () => {
    const srs = await freshSrs();
    const { setLearningEventQueueScope } = await import('./learningEventQueue');
    setLearningEventQueueScope('user-a');
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(true);
    srs.scheduleReviewRating('p1', Rating.Good);

    setLearningEventQueueScope('user-b');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(gradeReview).not.toHaveBeenCalled();
    setLearningEventQueueScope(null);
  });

  it('gates scheduleReview (correct/wrong) the same way', async () => {
    const srs = await freshSrs();
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(false);
    srs.scheduleReview('two-sum', true);
    await Promise.resolve();
    expect(gradeReview).not.toHaveBeenCalled();

    srs.setMemorizationAllowed(true);
    srs.scheduleReview('two-sum', false);
    await vi.waitFor(() => expect(gradeReview).toHaveBeenCalledTimes(1));
    expect(gradeReview).toHaveBeenCalledWith(
      expect.objectContaining({ problemId: 'two-sum', rating: Rating.Again }),
    );
  });

  it('gates scheduleReflectionReview the same way', async () => {
    const srs = await freshSrs();
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(true);
    srs.scheduleReflectionReview('two-sum', 5);
    await vi.waitFor(() => expect(gradeReview).toHaveBeenCalledTimes(1));
    expect(gradeReview).toHaveBeenCalledWith(
      expect.objectContaining({ problemId: 'two-sum', rating: Rating.Easy }),
    );
  });
});

describe('isReviewDue and the local scheduling seam', () => {
  it('reports due only for an existing card at or past its due time', async () => {
    const past = { ...createEmptyCard(new Date('2026-01-01')), due: new Date('2026-01-02') };
    localStorage.setItem(
      KEY,
      JSON.stringify({
        cards: {
          p1: {
            problemId: 'p1',
            due: Date.parse('2026-01-02'),
            intervalDays: 1,
            reps: 3,
            fsrs: past,
          },
        },
      }),
    );
    const srs = await freshSrs();
    expect(srs.isReviewDue('p1')).toBe(true);
    expect(srs.isReviewDue('p1', Date.parse('2026-01-01'))).toBe(false);
    expect(srs.isReviewDue('never-seen')).toBe(false);
  });

  it('grading a due card locally pushes it out of the due queue', async () => {
    const past = { ...createEmptyCard(new Date('2026-01-01')), due: new Date('2026-01-02') };
    localStorage.setItem(
      KEY,
      JSON.stringify({
        cards: {
          p1: {
            problemId: 'p1',
            due: Date.parse('2026-01-02'),
            intervalDays: 1,
            reps: 3,
            fsrs: past,
          },
        },
      }),
    );
    const srs = await freshSrs();
    expect(srs.isReviewDue('p1')).toBe(true);
    const next = srs.scheduleReview('p1', true);
    expect(srs.isReviewDue('p1')).toBe(false);
    expect(next.reps).toBe(4);
  });
});

describe('gradeDueReviewRating authoritative reconciliation', () => {
  it('applies the card returned by the server', async () => {
    seedCard(undefined, 2);
    const srs = await freshSrs();
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(true);
    const due = new Date(Date.now() + 7 * 86_400_000).toISOString();
    gradeReview.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        ok: true,
        rating: Rating.Good,
        card: { problemId: 'p1', due, intervalDays: 7, reps: 3, updatedAt: due },
      },
    });

    const result = await srs.gradeDueReviewRating('p1', Rating.Good);

    expect(result.ok).toBe(true);
    expect(gradeReview).toHaveBeenCalledWith(expect.objectContaining({ reps: 3 }));
    expect(srs.srsSnapshot().cards.p1).toMatchObject({ intervalDays: 7, reps: 3 });
    expect(srs.srsSnapshot().cards.p1?.due).toBe(Date.parse(due));
  });

  it('keeps the current card intact when the authoritative grade fails', async () => {
    seedCard(undefined, 2);
    const srs = await freshSrs();
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(true);
    const before = srs.srsSnapshot().cards.p1;
    gradeReview.mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' });

    const result = await srs.gradeDueReviewRating('p1', Rating.Hard);

    expect(result).toMatchObject({ ok: false, status: 503 });
    expect(srs.srsSnapshot().cards.p1).toEqual(before);
  });

  it('names the daily new-card cap when the server answers 429', async () => {
    seedCard(undefined, 0);
    const srs = await freshSrs();
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(true);
    gradeReview.mockResolvedValueOnce({
      ok: false,
      status: 429,
      error: 'daily limit for new review cards reached',
    });

    await expect(srs.gradeDueReviewRating('p1', Rating.Good)).resolves.toEqual({
      ok: false,
      status: 429,
      error: srs.REVIEW_NEW_CARD_LIMIT_COPY,
    });
  });
});

describe('gradeDueReviewRating account guard', () => {
  it('drops the server card when the account changed while the grade was in flight', async () => {
    seedCard(undefined, 2);
    const srs = await freshSrs();
    const { setLearningEventQueueScope } = await import('./learningEventQueue');
    setLearningEventQueueScope('user-a');
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(true);
    const before = srs.srsSnapshot().cards.p1;
    const due = new Date(Date.now() + 7 * 86_400_000).toISOString();
    let respond: (value: Awaited<ReturnType<typeof gradeReview>>) => void = () => {};
    gradeReview.mockImplementationOnce(() => new Promise((resolve) => (respond = resolve)));

    const pending = srs.gradeDueReviewRating('p1', Rating.Good);
    setLearningEventQueueScope('user-b');
    respond({
      ok: true,
      status: 200,
      data: {
        ok: true,
        rating: Rating.Good,
        card: { problemId: 'p1', due, intervalDays: 7, reps: 3, updatedAt: due },
      },
    });

    expect(await pending).toMatchObject({ ok: false, status: 409 });
    expect(srs.srsSnapshot().cards.p1).toEqual(before);
    setLearningEventQueueScope(null);
  });
});

describe('a failed grade POST must not destroy the review', () => {
  // The bug: `result.ok` is false for ANY failure, including status 0 — an
  // offline blip. The handler deleted the card outright, so a learner's first
  // review of a problem on a flaky connection put the item back to "New" and
  // erased the fact that a review had ever happened. The deck's own push has
  // retry and unpushed-marking; this per-grade POST is an extra event log and
  // its failure is not a reason to throw the card away.
  //
  // Fake timers matter here. The old code guarded its delete with an identity
  // check (`cards[id] === next`) that stops matching once the deck's debounced
  // save rehydrates cards into fresh objects — so letting real timers run hides
  // the bug behind the save. An offline request fails in microtasks, long before
  // that debounce, which is exactly the window the delete fired in.
  async function gradedWithFailure(status: number, error = '') {
    const srs = await freshSrs();
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(true);
    gradeReview.mockResolvedValueOnce({ ok: false, status, error });

    const card = srs.scheduleReviewRating('p1', Rating.Good);
    expect(card.reps).toBeGreaterThan(0);
    // Drain the dynamic import and the POST's own promise chain, without
    // advancing any timer.
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    expect(gradeReview).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    return srs;
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps a first review when the network drops (status 0)', async () => {
    const srs = await gradedWithFailure(0, 'network error');
    expect(srs.srsSnapshot().cards.p1).toBeDefined();
    expect(srs.srsSnapshot().cards.p1?.reps).toBeGreaterThan(0);
  });

  it('keeps a first review when the server is down (503)', async () => {
    const srs = await gradedWithFailure(503);
    expect(srs.srsSnapshot().cards.p1).toBeDefined();
  });

  it('keeps a first review even when the server rejects the grade permanently', async () => {
    // The review still happened. The deck push carries the card up on its own
    // schedule, so deleting it here would only lose the learner's work.
    const srs = await gradedWithFailure(400, 'bad request');
    expect(srs.srsSnapshot().cards.p1).toBeDefined();
  });

  it('restores the previous card when the server rejects the grade permanently', async () => {
    seedCard(Object.assign(createEmptyCard(new Date('2026-01-01')), { reps: 4 }), 4);
    const srs = await freshSrs();
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(true);
    const before = srs.srsSnapshot().cards.p1;
    gradeReview.mockResolvedValueOnce({ ok: false, status: 400, error: 'bad request' });

    srs.scheduleReviewRating('p1', Rating.Good);
    for (let i = 0; i < 40; i += 1) await Promise.resolve();

    expect(srs.srsSnapshot().cards.p1?.reps).toBe(before?.reps);
  });

  it('does not roll back the next account card when an old grade fails', async () => {
    seedCard(Object.assign(createEmptyCard(new Date('2026-01-01')), { reps: 4 }), 4);
    const srs = await freshSrs();
    const { setLearningEventQueueScope } = await import('./learningEventQueue');
    setLearningEventQueueScope('user-a');
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(true);
    let rejectGrade!: (value: { ok: boolean; status: number; error: string }) => void;
    gradeReview.mockImplementationOnce(() => new Promise((resolve) => (rejectGrade = resolve)));

    const oldNext = srs.scheduleReviewRating('p1', Rating.Good);
    await vi.waitFor(() => expect(gradeReview).toHaveBeenCalledTimes(1));
    srs.setSyncActive(false);
    const reviewEngine = srs.allSyncs().find((engine) => engine.hydratePriority === 1);
    expect(reviewEngine).toBeDefined();
    reviewEngine!.reset();
    setLearningEventQueueScope('user-b');
    srs.applyAuthoritativeReviewRows(srs.srsCardsToRows({ cards: { p1: oldNext } }));
    expect(srs.srsSnapshot().cards.p1?.reps).toBe(oldNext.reps);

    rejectGrade({ ok: false, status: 400, error: 'bad request' });
    for (let i = 0; i < 40; i += 1) await Promise.resolve();
    expect(srs.srsSnapshot().cards.p1?.reps).toBe(oldNext.reps);
    expect(srs.srsSnapshot().cards.p1?.due).toBe(oldNext.due);
    setLearningEventQueueScope(null);
  });

  it.each([401, 402, 403])(
    'keeps an existing local review when saved grading returns %i',
    async (status) => {
      seedCard(Object.assign(createEmptyCard(new Date('2026-01-01')), { reps: 4 }), 4);
      const srs = await freshSrs();
      srs.setSyncActive(true);
      srs.setMemorizationAllowed(true);
      gradeReview.mockResolvedValueOnce({ ok: false, status, error: 'Access unavailable' });

      const next = srs.scheduleReviewRating('p1', Rating.Good);
      for (let i = 0; i < 40; i += 1) await Promise.resolve();

      expect(srs.srsSnapshot().cards.p1?.reps).toBe(next.reps);
      expect(srs.srsSnapshot().cards.p1?.due).toBe(next.due);
    },
  );

  it('does not roll back a retryable failure on an existing card', async () => {
    seedCard(Object.assign(createEmptyCard(new Date('2026-01-01')), { reps: 4 }), 4);
    const srs = await freshSrs();
    srs.setSyncActive(true);
    srs.setMemorizationAllowed(true);
    const before = srs.srsSnapshot().cards.p1!;
    gradeReview.mockResolvedValueOnce({ ok: false, status: 0, error: 'network error' });

    srs.scheduleReviewRating('p1', Rating.Good);
    for (let i = 0; i < 40; i += 1) await Promise.resolve();

    expect(srs.srsSnapshot().cards.p1?.reps).toBeGreaterThan(before.reps);
  });
});

describe('server review rows merge into the deck instead of replacing it', () => {
  // The bug: a plain spread let a stale server row overwrite a locally-advanced
  // card. A learner who graded while the paid grade POST was unavailable (guest,
  // or a free account getting 402) kept that grade only locally; the server still
  // considered the card due, returned it, and the regression was written to
  // localStorage — putting the card straight back in the due queue.
  it('keeps the locally-advanced card when the server row is behind', async () => {
    const srs = await freshSrs();
    srs.setSyncActive(false);
    srs.setMemorizationAllowed(true);
    // Grade locally three times with no server round trip.
    srs.scheduleReviewRating('p1', Rating.Good);
    srs.scheduleReviewRating('p1', Rating.Good);
    const local = srs.scheduleReviewRating('p1', Rating.Good);
    expect(local.reps).toBe(3);

    const merged = srs.applyAuthoritativeReviewRows([
      {
        problemId: 'p1',
        due: new Date(Date.now() - 1000).toISOString(),
        intervalDays: 0,
        reps: 1,
        fsrs: null,
      },
    ] as never);

    expect(merged.p1?.reps).toBe(3);
    expect(srs.srsSnapshot().cards.p1?.reps).toBe(3);
  });

  it('still adopts a server row the deck has never seen', async () => {
    const srs = await freshSrs();
    const merged = srs.applyAuthoritativeReviewRows([
      {
        problemId: 'p2',
        due: new Date(Date.now() - 1000).toISOString(),
        intervalDays: 2,
        reps: 5,
        fsrs: null,
      },
    ] as never);
    expect(merged.p2?.reps).toBe(5);
  });
});

describe('a locked card echoed back on push (item 46)', () => {
  it('puts the server-stored locked card back in the deck instead of dropping the ack', async () => {
    // handlePutReviews drops a locked card before the upsert, then appends
    // that card's existing row onto the wire array `{"cards": [...]}`. This
    // must land back in the local deck, not be ignored as an unrecognized shape.
    const srs = await freshSrs();
    const dueIso = new Date(Date.now() + 3 * 86_400_000).toISOString();
    pushReviews.mockResolvedValueOnce({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: {
        cards: [{ problemId: 'premium-problem', due: dueIso, intervalDays: 3, reps: 4 }],
      },
    });

    const result = await srs.pushCanonicalReviews({ cards: {} });

    expect(result.ok).toBe(true);
    expect(result.value).toMatchObject({
      cards: { 'premium-problem': { reps: 4, intervalDays: 3 } },
    });
  });

  it('stays pending while the server names a locked card it did not store', async () => {
    const srs = await freshSrs();
    pushReviews.mockResolvedValueOnce({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { cards: [], lockedPending: ['premium-problem'] },
    });

    const result = await srs.pushCanonicalReviews({ cards: {} });

    expect(result).toMatchObject({ ok: false, retryable: true, code: 'locked_rows_pending' });
  });

  it('keeps the deck ack empty when nothing came back (no locked cards)', async () => {
    const srs = await freshSrs();
    pushReviews.mockResolvedValueOnce({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { cards: [] },
    });

    const result = await srs.pushCanonicalReviews({ cards: {} });

    expect(result.ok).toBe(true);
    expect(result.value).toMatchObject({ cards: {} });
  });
});

describe('push ack identity', () => {
  const echo = (rows: unknown[]) => ({
    ok: true,
    retryable: false,
    status: 200,
    code: 'synced',
    value: { cards: rows },
  });

  afterEach(() => {
    pushReviews.mockReset();
    vi.useRealTimers();
  });

  it('keeps the deck identity when the ack echoes the push', async () => {
    vi.useFakeTimers();
    const srs = await freshSrs();
    pushReviews.mockImplementation(async (rows: unknown[]) => echo(rows));
    srs.setSyncActive(true);
    srs.scheduleReview('p1', true);
    srs.scheduleReview('p2', false);
    const before = srs.srsSnapshot();

    await vi.advanceTimersByTimeAsync(2500);
    srs.setSyncActive(false);

    expect(pushReviews).toHaveBeenCalledTimes(1);
    expect(srs.srsSnapshot()).toBe(before);
  });

  it('still applies a card the server changed, sharing the rest', async () => {
    vi.useFakeTimers();
    const srs = await freshSrs();
    pushReviews.mockImplementation(async (rows: { problemId: string; reps: number }[]) =>
      echo(rows.map((row) => (row.problemId === 'p2' ? { ...row, reps: row.reps + 5 } : row))),
    );
    srs.setSyncActive(true);
    srs.scheduleReview('p1', true);
    srs.scheduleReview('p2', true);
    const before = srs.srsSnapshot();

    await vi.advanceTimersByTimeAsync(2500);
    srs.setSyncActive(false);

    const after = srs.srsSnapshot();
    expect(after).not.toBe(before);
    expect(after.cards['p1']).toBe(before.cards['p1']);
    expect(after.cards['p2']?.reps).toBe((before.cards['p2']?.reps ?? 0) + 5);
  });
});
