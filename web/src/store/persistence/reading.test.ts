/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribePlatformEvent } from '@/lib/extensions/events';
import { setSyncActive } from '@/store/persistence/sync/syncSession';
import {
  isRead,
  markRead,
  readFor,
  readingSyncForTests,
  readingSnapshot,
  unmarkRead,
  type ReadingData,
} from './reading';

const { deleteReadMock, pullReadsMock, pushReadsMock } = vi.hoisted(() => ({
  deleteReadMock: vi.fn(),
  pullReadsMock: vi.fn(),
  pushReadsMock: vi.fn(),
}));

vi.mock('@/platform', () => ({
  deleteRead: deleteReadMock,
  pullReads: pullReadsMock,
  pushReads: pushReadsMock,
}));

describe('readFor', () => {
  it('returns false when readings map is missing or malformed', () => {
    expect(readFor({ readings: {} }, 'arrays-two-pointer-sorted')).toBe(false);
    expect(readFor({ readings: {} } as ReadingData, 'arrays-two-pointer-sorted')).toBe(false);
    expect(readFor({} as ReadingData, 'arrays-two-pointer-sorted')).toBe(false);
    expect(readFor([] as unknown as ReadingData, 'arrays-two-pointer-sorted')).toBe(false);
  });

  it('returns true when the lesson id is marked read', () => {
    expect(
      readFor(
        { readings: { 'arrays-two-pointer-sorted': 1_700_000_000_000 } },
        'arrays-two-pointer-sorted',
      ),
    ).toBe(true);
  });
});

/** Every persisted tombstone set, flattened — the scope suffix is an implementation detail. */
function tombstoneBlob(): string {
  const values: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key?.includes(':deletes:')) values.push(localStorage.getItem(key) ?? '');
  }
  return values.join();
}

describe('unmarkRead tombstones', () => {
  const LESSON = 'arrays-two-pointer-sorted';

  beforeEach(() => {
    setSyncActive(false);
    localStorage.clear();
    deleteReadMock.mockReset();
    deleteReadMock.mockResolvedValue({ ok: true, retryable: false, status: 200, code: 'synced' });
    pullReadsMock.mockReset();
    pushReadsMock.mockReset();
    pushReadsMock.mockResolvedValue({ ok: true, retryable: false, status: 200, code: 'synced' });
  });

  afterEach(() => {
    setSyncActive(false);
    readingSyncForTests.reset();
    localStorage.clear();
  });

  it('records a durable tombstone for an unmark made while sync is inactive', () => {
    markRead(LESSON);
    unmarkRead(LESSON);

    // Signed out, so nothing goes to the server — but the tombstone must exist,
    // or the first hydrate after signing in marks the lesson read again.
    expect(deleteReadMock).not.toHaveBeenCalled();
    expect(tombstoneBlob()).toContain(LESSON);
  });

  it('applies an offline tombstone to the pulled readings instead of resurrecting them', async () => {
    markRead(LESSON);
    unmarkRead(LESSON);
    setSyncActive(true);
    pullReadsMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: [{ itemId: LESSON, readAt: new Date().toISOString() }],
    });

    await readingSyncForTests.hydrateReplace();

    expect(isRead(LESSON)).toBe(false);
    expect(readingSnapshot().readings[LESSON]).toBeUndefined();
    expect(deleteReadMock).toHaveBeenCalledWith(LESSON, expect.any(String)); // replayed once sync came up
  });

  it('re-marking a lesson read cancels its pending tombstone', () => {
    markRead(LESSON);
    unmarkRead(LESSON);
    markRead(LESSON);

    expect(tombstoneBlob()).not.toContain(LESSON);
  });

  it('removes a read the server did not acknowledge', async () => {
    readingSyncForTests.reset();
    setSyncActive(true);
    const locked = 'locked-lesson';
    const readAt = new Date().toISOString();
    pushReadsMock.mockResolvedValueOnce({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: [{ itemId: LESSON, readAt }],
    });

    markRead(LESSON);
    markRead(locked);
    expect(await readingSyncForTests.flushAndWait()).toBe(true);
    expect(isRead(LESSON)).toBe(true);
    expect(isRead(locked)).toBe(false);
  });

  // BE-LEARN-001 client half: the lesson was marked unread on another device.
  // A merge (guest → account) unioned this device's older read back in.
  it('a merge drops reads from before a pulled unread, and keeps later ones', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-01T11:00:00.000Z'));
    markRead(LESSON);
    vi.setSystemTime(new Date('2026-11-01T13:00:00.000Z'));
    markRead('read-again-later');
    vi.useRealTimers();
    const unreadAt = '2026-11-01T12:00:00.000Z';
    pullReadsMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        { itemId: LESSON, readAt: unreadAt, deletedAt: unreadAt },
        { itemId: 'read-again-later', readAt: unreadAt, deletedAt: unreadAt },
      ],
    });
    pushReadsMock.mockImplementation(async (rows) => ({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: rows,
    }));
    setSyncActive(true);

    await readingSyncForTests.hydrate();

    expect(isRead(LESSON)).toBe(false);
    expect(isRead('read-again-later')).toBe(true);
  });

  it('hydrates with activity so first-run history is ready before the tour', () => {
    expect((readingSyncForTests as any).hydratePriority).toBe(2);
  });

  it('emits lesson.completed once when a lesson transitions from unread to read', async () => {
    const received: Array<{ lessonId: string; courseId?: string | null | undefined }> = [];
    const stop = subscribePlatformEvent('lesson.completed', (payload) => {
      received.push({ ...payload });
    });
    try {
      unmarkRead('fresh-lesson-event');
      markRead('fresh-lesson-event', 'arrays');
      markRead('fresh-lesson-event', 'arrays');
      // Extension listeners run on a microtask, so let them drain first.
      await Promise.resolve();
      expect(received).toEqual([{ lessonId: 'fresh-lesson-event', courseId: 'arrays' }]);
    } finally {
      stop();
      unmarkRead('fresh-lesson-event');
    }
  });
});
