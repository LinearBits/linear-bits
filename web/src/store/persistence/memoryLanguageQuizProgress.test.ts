/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setSyncActive } from '@/store/persistence/sync';
import { setPlatformFetchAudience } from '@/platform/api/platformClient';
import {
  MEMORY_LANGUAGE_PROGRESS_VERSION,
  memoryLanguageGuestProgressSnapshot,
} from '@/store/persistence/memoryLanguageGuestProgress';
import { MEMORY_LANGUAGE_QUIZ_QUESTION_IDS } from '@/lib/memory/memoryLanguageQuizQuestionIds';

const mocks = vi.hoisted(() => ({
  pull: vi.fn(),
  push: vi.fn(),
}));

vi.mock('@/platform', () => ({
  pullMemoryLanguageProgress: mocks.pull,
  pushMemoryLanguageProgress: mocks.push,
}));

import {
  MEMORY_LANGUAGE_QUIZ_PROGRESS_KEY,
  hydrateMemoryLanguageQuizProgress,
  markMemoryLanguageQuizMastered,
  readMemoryLanguageQuizProgress,
  resetMemoryLanguageQuizProgressForTests,
  syncMemoryLanguageQuizProgress,
  subscribeMemoryLanguageQuizProgress,
} from './memoryLanguageQuizProgress';

const VERSION = MEMORY_LANGUAGE_PROGRESS_VERSION;
const [first, second, third] = MEMORY_LANGUAGE_QUIZ_QUESTION_IDS.map((id) => ({ id }));

function response(completedQuestionIds: string[], revision: number) {
  return {
    ok: true as const,
    status: 200,
    data: { progress: { version: VERSION, completedQuestionIds, revision } },
  };
}

describe('Memory Language quiz progress sync', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setSyncActive(false);
    window.localStorage.clear();
    mocks.pull.mockReset();
    mocks.push.mockReset();
    setPlatformFetchAudience('anon');
    resetMemoryLanguageQuizProgressForTests();
  });

  it('validates against the id allowlist, not the question bank', () => {
    // Every signed-in learning sync loads this store; the chapters carry every
    // prompt, hint and explanation, which that path has no use for.
    const source = readFileSync('src/store/persistence/memoryLanguageQuizProgress.ts', 'utf8');
    expect(source).not.toMatch(/memoryLanguageQuizData/);
  });

  it('keeps existing passports while admitting every published question', () => {
    // memoryLanguageQuizData.test.ts keeps the id list identical to the chapters,
    // so this covers the inference chapter (read-between-the-clues) too.
    expect(MEMORY_LANGUAGE_PROGRESS_VERSION).toBe('v2.2');
    expect(
      hydrateMemoryLanguageQuizProgress({
        version: 'v2.2',
        completed: [...MEMORY_LANGUAGE_QUIZ_QUESTION_IDS],
      }).completed,
    ).toEqual([...MEMORY_LANGUAGE_QUIZ_QUESTION_IDS]);
  });

  it('keeps legacy guest passports local and filters retired questions', () => {
    const hydrated = hydrateMemoryLanguageQuizProgress({
      version: VERSION,
      completed: [first!.id, 'retired-question', first!.id],
    });
    expect(hydrated).toEqual({ version: VERSION, completed: [first!.id], revision: 0 });

    markMemoryLanguageQuizMastered(first!.id);
    expect(readMemoryLanguageQuizProgress().completed).toEqual([first!.id]);
    expect(
      JSON.parse(window.localStorage.getItem(MEMORY_LANGUAGE_QUIZ_PROGRESS_KEY) ?? '{}'),
    ).toMatchObject({ version: VERSION, completed: [first!.id] });
    expect(mocks.pull).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it('unions remote progress and advances offline completions one revision at a time', async () => {
    mocks.pull.mockResolvedValue(response([first!.id], 4));
    mocks.push
      .mockResolvedValueOnce(response([first!.id, second!.id], 5))
      .mockResolvedValueOnce(response([first!.id, second!.id, third!.id], 6));

    const result = await syncMemoryLanguageQuizProgress({
      version: VERSION,
      completed: [first!.id, second!.id, third!.id],
      revision: 0,
    });

    expect(result.ok).toBe(true);
    expect(mocks.push).toHaveBeenNthCalledWith(
      1,
      {
        version: VERSION,
        completedQuestionIds: [first!.id, second!.id],
        revision: 4,
      },
      {},
    );
    expect(mocks.push).toHaveBeenNthCalledWith(
      2,
      {
        version: VERSION,
        completedQuestionIds: [first!.id, second!.id, third!.id],
        revision: 5,
      },
      {},
    );
  });

  it('refreshes a conflicting revision and preserves the other device completion', async () => {
    mocks.pull
      .mockResolvedValueOnce(response([first!.id], 2))
      .mockResolvedValueOnce(response([first!.id, second!.id], 3));
    mocks.push
      .mockResolvedValueOnce({ ok: false, status: 409, error: 'revision conflict' })
      .mockResolvedValueOnce(response([first!.id, second!.id, third!.id], 4));

    const result = await syncMemoryLanguageQuizProgress({
      version: VERSION,
      completed: [first!.id, second!.id, third!.id],
      revision: 2,
    });

    expect(result.ok).toBe(true);
    expect(mocks.pull).toHaveBeenCalledTimes(2);
    expect(mocks.push).toHaveBeenLastCalledWith(
      {
        version: VERSION,
        completedQuestionIds: [first!.id, second!.id, third!.id],
        revision: 3,
      },
      {},
    );
  });

  it('stops an offline batch when the signed-in account changes', async () => {
    setPlatformFetchAudience('user:first-learner');
    mocks.pull.mockResolvedValue(response([], 0));
    mocks.push
      .mockImplementationOnce(async () => {
        setPlatformFetchAudience('user:second-learner');
        return response([first!.id], 1);
      })
      .mockResolvedValueOnce(response([first!.id, second!.id], 2));

    const result = await syncMemoryLanguageQuizProgress({
      version: VERSION,
      completed: [first!.id, second!.id],
      revision: 0,
    });

    expect(result.ok).toBe(false);
    expect(mocks.push).toHaveBeenCalledOnce();
  });

  it.each([
    response([first!.id], 5),
    response([second!.id], 5),
    response([first!.id, second!.id], 4),
  ])('rejects a non-advancing or incomplete acknowledgement without looping', async (ack) => {
    mocks.pull.mockResolvedValue(response([first!.id], 4));
    mocks.push.mockResolvedValue(ack);
    const result = await syncMemoryLanguageQuizProgress({
      version: VERSION,
      completed: [first!.id, second!.id],
      revision: 4,
    });
    expect(result).toMatchObject({ ok: false, status: 502, retryable: true });
    expect(mocks.push).toHaveBeenCalledTimes(1);
  });

  it('keeps in-memory completions when reading storage works but writing hits quota', () => {
    const write = window.localStorage.setItem.bind(window.localStorage);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation((key, value) => {
      if (key === MEMORY_LANGUAGE_QUIZ_PROGRESS_KEY)
        throw new DOMException('Full', 'QuotaExceededError');
      write(key, value);
    });
    markMemoryLanguageQuizMastered(first!.id);
    markMemoryLanguageQuizMastered(second!.id);
    expect(readMemoryLanguageQuizProgress().completed).toEqual([first!.id, second!.id]);
    expect(memoryLanguageGuestProgressSnapshot()?.completedQuestionIds).toEqual([
      first!.id,
      second!.id,
    ]);
  });

  it('preserves another tab’s latest answer before the storage event reaches a mounted quiz', () => {
    const unsubscribe = subscribeMemoryLanguageQuizProgress(() => {});
    try {
      window.localStorage.setItem(
        MEMORY_LANGUAGE_QUIZ_PROGRESS_KEY,
        JSON.stringify({ version: VERSION, completed: [first!.id], revision: 0 }),
      );
      markMemoryLanguageQuizMastered(second!.id);
      expect(readMemoryLanguageQuizProgress().completed).toEqual([first!.id, second!.id]);
    } finally {
      unsubscribe();
    }
  });

  it('reads fresh stored progress for signup after the quiz has unmounted', () => {
    markMemoryLanguageQuizMastered(first!.id);
    window.localStorage.setItem(
      MEMORY_LANGUAGE_QUIZ_PROGRESS_KEY,
      JSON.stringify({ version: VERSION, completed: [first!.id, second!.id], revision: 0 }),
    );
    expect(memoryLanguageGuestProgressSnapshot()?.completedQuestionIds).toEqual([
      first!.id,
      second!.id,
    ]);
  });
});
