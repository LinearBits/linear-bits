import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/platform', () => ({
  guestImportLearnerState: vi.fn(async () => ({ ok: true, status: 200 })),
}));

const importPendingPublicRecall = vi.hoisted(() =>
  vi.fn(async (): Promise<{ ok: boolean; status: number } | null> => null),
);
vi.mock('@/store/acquisition/publicProblemActivation', () => ({ importPendingPublicRecall }));
const pingActivity = vi.hoisted(() => vi.fn(async () => ({ ok: true, status: 204, data: null })));
const replayGuestCheckpointAnswers = vi.hoisted(() =>
  vi.fn(async (): Promise<{ ok: boolean; status: number } | null> => null),
);
vi.mock('@/store/persistence/guestCheckpointAnswers', () => ({ replayGuestCheckpointAnswers }));
vi.mock('@/platform/api/learningActivityApi', () => ({ pingActivity }));

vi.mock('@/store/persistence/progress', () => ({
  progressSnapshot: () => ({
    stats: {
      'two-sum': {
        attempts: 2,
        correct: 1,
        streak: 1,
        bestStreak: 1,
        mastered: false,
      },
    },
    mistakes: [],
  }),
  progressStatsToRows: (stats: Record<string, unknown>) =>
    Object.keys(stats).map((problemId) => ({ problemId, attempts: 2, correct: 1 })),
}));

vi.mock('@/store/persistence/srs', () => ({
  srsSnapshot: () => ({ cards: {} }),
  srsCardsToRows: () => [],
}));

vi.mock('@/store/persistence/notes', () => ({
  SCRATCH_PAD_ITEM_ID: 'my-scratch-pad',
  notesSnapshot: () => ({ notes: {}, edgeCases: {} }),
  notesToRows: () => [],
}));

vi.mock('@/store/persistence/bookmarks', () => ({
  bookmarksSnapshot: () => ({ itemIds: ['lesson-a'] }),
}));

vi.mock('@/store/persistence/problemTags', () => ({
  problemTagsSnapshot: () => ({ version: 1, items: { 'lesson-a': ['tricky'] } }),
  problemTagsToRows: (data: { items: Record<string, string[]> }) =>
    Object.entries(data.items).map(([itemId, tags]) => ({ itemId, tags })),
}));

vi.mock('@/store/persistence/enrollments', () => ({
  enrollmentsSnapshot: () => ({ byCourse: {} }),
  enrollmentsToRows: () => [],
}));

vi.mock('@/store/persistence/reading', () => ({
  readingSnapshot: () => ({ readings: {} }),
  readingToRows: () => [],
}));

vi.mock('@/store/persistence/assessments', () => ({
  assessmentsSnapshot: () => ({ results: {} }),
  assessmentsToRows: () => [],
}));

vi.mock('@/store/persistence/activity', () => ({
  activitySnapshot: () => ({ days: {} }),
  activityToRows: () => [],
}));

vi.mock('@/store/persistence/memoryLanguageGuestProgress', () => ({
  memoryLanguageGuestProgressSnapshot: () => ({
    version: 'v2.1',
    completedQuestionIds: ['gigabyte-ripples', 'badger-deep-tunnel'],
  }),
}));

vi.mock('@/store/persistence/typeAlongProgress', () => ({
  flushTypeAlongProgress: vi.fn(),
  typeAlongProgressSnapshot: () => ({
    byItem: {
      'two-sum': {
        itemId: 'two-sum',
        bestProgress: 0.4,
        required: true,
        updatedAt: 1,
      },
    },
  }),
  typeAlongProgressToRows: (data: {
    byItem: Record<string, { itemId: string; bestProgress: number; required: boolean }>;
  }) => Object.values(data.byItem),
}));

vi.mock('@/store/persistence/problemMemoryCards', () => ({
  problemMemoryCardsSnapshot: () => ({
    version: 1,
    cards: {
      'two-sum': {
        problemId: 'two-sum',
        personal: { title: 'hook', body: 'two pointers', updatedAt: 1 },
      },
    },
  }),
  problemMemoryCardsToRows: (data: { cards: Record<string, { problemId: string }> }) =>
    Object.values(data.cards),
}));

vi.mock('@/store/persistence/memoryRoomChoices', () => ({
  memoryRoomChoicesSnapshot: () => ({
    version: 1,
    choices: { 'two-sum': { roomId: 'problem', chosenAt: 1 } },
  }),
  memoryRoomChoicesToRows: (data: {
    choices: Record<string, { roomId: string; chosenAt: number }>;
  }) =>
    Object.entries(data.choices).map(([itemId, choice]) => ({
      itemId,
      roomId: choice.roomId,
      chosenAt: choice.chosenAt,
    })),
}));

describe('guestImportLearning', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    importPendingPublicRecall.mockResolvedValue(null);
    replayGuestCheckpointAnswers.mockResolvedValue(null);
  });

  it('regrades kept guest checkpoint answers, and retries the migration when the grader was unreachable', async () => {
    const { importGuestLearningState } = await import('./guestImportLearning');
    await expect(importGuestLearningState()).resolves.toMatchObject({ ok: true });
    expect(replayGuestCheckpointAnswers).toHaveBeenCalledOnce();

    replayGuestCheckpointAnswers.mockResolvedValue({ ok: false, status: 503 });
    await expect(importGuestLearningState()).resolves.toMatchObject({ ok: false, status: 503 });
  });

  it('builds a payload with only non-empty sections', async () => {
    const { buildGuestImportPayload } = await import('./guestImportLearning');
    const payload = buildGuestImportPayload();
    expect(payload.progress).toEqual([{ problemId: 'two-sum', attempts: 2, correct: 1 }]);
    expect(payload.bookmarks).toEqual(['lesson-a']);
    expect(payload.problemTags).toEqual([{ itemId: 'lesson-a', tags: ['tricky'] }]);
    expect(payload.memoryLanguage).toEqual({
      version: 'v2.1',
      completedQuestionIds: ['gigabyte-ripples', 'badger-deep-tunnel'],
    });
    expect(payload.typeAlong).toEqual([
      { itemId: 'two-sum', bestProgress: 0.4, required: true, updatedAt: 1 },
    ]);
    expect(payload.memoryCards).toEqual([
      {
        problemId: 'two-sum',
        personal: { title: 'hook', body: 'two pointers', updatedAt: 1 },
      },
    ]);
    expect(payload.memoryRoomChoices).toEqual([
      { itemId: 'two-sum', roomId: 'problem', chosenAt: 1 },
    ]);
    expect(payload.reviews).toBeUndefined();
    expect(payload.notes).toBeUndefined();
  });

  it('imports when payload has entries', async () => {
    const { guestImportLearnerState } = await import('@/platform');
    const { importGuestLearningState } = await import('./guestImportLearning');
    const result = await importGuestLearningState();
    expect(guestImportLearnerState).toHaveBeenCalledOnce();
    expect(result?.ok).toBe(true);
    expect(importPendingPublicRecall).toHaveBeenCalledOnce();
  });

  it('mints its idempotency key on plain http, where crypto.randomUUID is missing', async () => {
    const webCrypto = globalThis.crypto;
    vi.stubGlobal('crypto', { getRandomValues: webCrypto.getRandomValues.bind(webCrypto) });
    try {
      const { guestImportLearnerState } = await import('@/platform');
      const { importGuestLearningState } = await import('./guestImportLearning');
      // No session storage (the catch path), then a working one.
      await expect(importGuestLearningState()).resolves.toMatchObject({ ok: true });
      const setItem = vi.fn();
      vi.stubGlobal('sessionStorage', { getItem: () => null, setItem, removeItem: vi.fn() });
      await expect(importGuestLearningState()).resolves.toMatchObject({ ok: true });
      expect(setItem).toHaveBeenCalledOnce();
      for (const [, key] of vi.mocked(guestImportLearnerState).mock.calls) {
        expect(key).toMatch(/^[\x21-\x7e]{8,128}$/);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('retries once under a fresh key when the server says the key belongs to another body', async () => {
    const keys = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => keys.get(key) ?? null,
      setItem: (key: string, value: string) => keys.set(key, value),
      removeItem: (key: string) => keys.delete(key),
    });
    try {
      const { guestImportLearnerState } = await import('@/platform');
      const post = vi.mocked(guestImportLearnerState);
      post.mockClear();
      post
        .mockResolvedValueOnce({ ok: false, retryable: false, status: 409, code: 'conflict' })
        .mockResolvedValueOnce({ ok: true, retryable: false, status: 200, code: 'synced' });
      const { importGuestLearningState } = await import('./guestImportLearning');
      await expect(importGuestLearningState()).resolves.toMatchObject({ ok: true });
      expect(post).toHaveBeenCalledTimes(2);
      const [first, second] = post.mock.calls.map(([, key]) => key);
      expect(second).toBeTruthy();
      expect(second).not.toBe(first);
      expect(keys.size).toBe(0);

      post.mockClear();
      post.mockResolvedValue({ ok: false, retryable: false, status: 409, code: 'conflict' });
      await expect(importGuestLearningState()).resolves.toMatchObject({ status: 409 });
      expect(post).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
      const { guestImportLearnerState } = await import('@/platform');
      vi.mocked(guestImportLearnerState).mockReset();
      vi.mocked(guestImportLearnerState).mockImplementation(async () => ({
        ok: true,
        retryable: false,
        status: 200,
        code: 'synced',
      }));
    }
  });

  it.each(['guest_import_used', 'guest_import_closed'])(
    'takes a spent import (%s) as final: no retry, no new key, nothing to retry later',
    async (code) => {
      const { guestImportLearnerState } = await import('@/platform');
      const post = vi.mocked(guestImportLearnerState);
      post.mockReset();
      post.mockResolvedValue({ ok: false, retryable: false, status: 409, code });
      try {
        const { importGuestLearningState } = await import('./guestImportLearning');
        await expect(importGuestLearningState()).resolves.toMatchObject({ ok: true, code });
        expect(post).toHaveBeenCalledOnce();
        expect(replayGuestCheckpointAnswers).toHaveBeenCalledOnce();
      } finally {
        post.mockReset();
        post.mockImplementation(async () => ({
          ok: true,
          retryable: false,
          status: 200,
          code: 'synced',
        }));
      }
    },
  );

  it('imports retained public recall evidence even when no additional step is needed', async () => {
    importPendingPublicRecall.mockResolvedValue({ ok: true, status: 200 });
    const { importGuestLearningState } = await import('./guestImportLearning');
    const result = await importGuestLearningState();
    expect(importPendingPublicRecall).toHaveBeenCalledOnce();
    expect(result?.ok).toBe(true);
    // The attempt push is Pro-only; the activation ping (migration 281) is for
    // every account, so a Free signup who walked a public room still counts.
    expect(pingActivity).toHaveBeenCalledWith('recall');
  });

  it('pings no activation when the guest never answered a public recall', async () => {
    importPendingPublicRecall.mockResolvedValue(null);
    pingActivity.mockClear();
    const { importGuestLearningState } = await import('./guestImportLearning');
    await importGuestLearningState();
    expect(pingActivity).not.toHaveBeenCalled();
  });

  /**
   * The import is one POST against the same 2 MiB ceiling as every other route,
   * and 413 is not retryable — an oversized body left the migration reported
   * incomplete on every load forever. Each section has its own sync engine, so
   * dropping the heaviest degrades it to the hydrate converge push instead.
   */
  describe('the request ceiling', () => {
    it('leaves a payload that already fits untouched', async () => {
      const { trimGuestImportPayload } = await import('./guestImportLearning');
      const payload = { progress: [{ problemId: 'two-sum' }], bookmarks: ['a'] };
      expect(trimGuestImportPayload(payload)).toEqual(payload);
    });

    it('drops the heaviest sections until the body fits, keeping the small ones', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { trimGuestImportPayload } = await import('./guestImportLearning');
      const trimmed = trimGuestImportPayload({
        notes: [{ itemId: 'a', body: 'x'.repeat(1_400_000) }],
        reviews: [{ problemId: 'b', body: 'y'.repeat(600_000) }],
        bookmarks: ['keep-me'],
      });

      expect(trimmed.notes).toBeUndefined();
      expect(trimmed.bookmarks).toEqual(['keep-me']);
      expect(JSON.stringify(trimmed).length).toBeLessThan(2 << 20);
      expect(warn.mock.calls[0]![0]).toContain('notes');
      warn.mockRestore();
    });
  });
});
