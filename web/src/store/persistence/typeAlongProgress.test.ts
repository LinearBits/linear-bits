import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  reportClampedTypeAlongAsPending,
  clearTypeAlongProgress,
  flushTypeAlongProgress,
  mergeTypeAlongProgress,
  recordTypeAlongProgress,
  resetTypeAlongProgressQueueForTests,
  typeAlongProgressSnapshot,
  typeAlongProgressRowsForTest,
  typeAlongSyncForTests,
  type TypeAlongProgressData,
} from './typeAlongProgress';
import { buildGuestImportPayload } from './guestImportLearning';

afterEach(() => {
  resetTypeAlongProgressQueueForTests();
  vi.useRealTimers();
});

describe('typeAlongProgress sync rows', () => {
  it('clamps a future-dated stamp to now', () => {
    const rows = typeAlongProgressRowsForTest({
      byItem: {
        'copy-dijkstra': {
          itemId: 'copy-dijkstra',
          bestProgress: 0.5,
          required: false,
          updatedAt: Date.now() + 20 * 60_000,
        },
      },
    });
    expect(Date.parse(rows[0]!.updatedAt!)).toBeLessThanOrEqual(Date.now());
  });

  it('canonicalizes surface persistence keys and merges duplicates', () => {
    const data: TypeAlongProgressData = {
      byItem: {
        'aside-dijkstra': {
          itemId: 'aside-dijkstra',
          bestProgress: 0.2,
          required: true,
          updatedAt: 100,
        },
        'copy-dijkstra': {
          itemId: 'copy-dijkstra',
          bestProgress: 0.5,
          required: false,
          updatedAt: 200,
        },
        'mobile-read-two-sum': {
          itemId: 'mobile-read-two-sum',
          bestProgress: 0.1,
          required: true,
          updatedAt: 50,
        },
      },
    };

    const rows = typeAlongProgressRowsForTest(data).sort((a, b) =>
      a.itemId.localeCompare(b.itemId),
    );
    expect(rows).toEqual([
      {
        itemId: 'dijkstra',
        bestProgress: 0.5,
        required: true,
        updatedAt: new Date(200).toISOString(),
      },
      {
        itemId: 'two-sum',
        bestProgress: 0.1,
        required: true,
        updatedAt: new Date(50).toISOString(),
      },
    ]);
  });

  it('merges prefixed local keys onto catalog ids with remote rows', () => {
    const merged = mergeTypeAlongProgress(
      {
        byItem: {
          'aside-dijkstra': {
            itemId: 'aside-dijkstra',
            bestProgress: 0.4,
            required: true,
            updatedAt: 10,
          },
        },
      },
      {
        byItem: {
          dijkstra: {
            itemId: 'dijkstra',
            bestProgress: 0.25,
            required: false,
            updatedAt: 20,
          },
        },
      },
    );
    expect(merged.byItem).toEqual({
      dijkstra: {
        itemId: 'dijkstra',
        bestProgress: 0.4,
        required: true,
        updatedAt: 20,
      },
    });
  });

  it('coalesces advancing-key progress to one write per second and flushes explicitly', () => {
    vi.useFakeTimers();
    clearTypeAlongProgress();
    for (let step = 1; step <= 100; step++) recordTypeAlongProgress('dijkstra', step / 200);
    expect(typeAlongProgressSnapshot().byItem.dijkstra).toBeUndefined();

    vi.advanceTimersByTime(999);
    expect(typeAlongProgressSnapshot().byItem.dijkstra).toBeUndefined();
    vi.advanceTimersByTime(1);
    expect(typeAlongProgressSnapshot().byItem.dijkstra?.bestProgress).toBe(0.5);

    recordTypeAlongProgress('dijkstra', 0.75);
    flushTypeAlongProgress();
    expect(typeAlongProgressSnapshot().byItem.dijkstra?.bestProgress).toBe(0.75);
  });

  it('commits buffered progress during flushPersist, hasPendingWrites, and guest import', () => {
    vi.useFakeTimers();
    clearTypeAlongProgress();

    recordTypeAlongProgress('two-sum', 1);
    expect(typeAlongSyncForTests.hasPendingWrites?.()).toBe(true);

    typeAlongSyncForTests.flushPersist?.();
    expect(typeAlongProgressSnapshot().byItem['two-sum']?.bestProgress).toBe(1);

    recordTypeAlongProgress('lru-cache', 0.9);
    const payload = buildGuestImportPayload() as {
      typeAlong?: Array<{ itemId: string; bestProgress: number }>;
    };
    expect(payload.typeAlong).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ itemId: 'two-sum', bestProgress: 1 }),
        expect.objectContaining({ itemId: 'lru-cache', bestProgress: 0.9 }),
      ]),
    );
  });
});

describe('typeAlongProgress push ack', () => {
  const ok = (progress: unknown[]) => ({
    ok: true,
    retryable: false,
    status: 200,
    code: 'synced',
    value: { progress },
  });

  it('keeps pushing while the server holds a best below what was sent', () => {
    const pushed = [{ itemId: 'two-sum', bestProgress: 1, required: true }];
    expect(
      reportClampedTypeAlongAsPending(pushed, ok([{ ...pushed[0], bestProgress: 0.25 }])),
    ).toEqual({ ok: false, retryable: true, status: 200, code: 'counters_short_pending' });
  });

  it('accepts float4 rounding and rows the server did not return', () => {
    const pushed = [
      { itemId: 'two-sum', bestProgress: 0.7, required: true },
      { itemId: 'locked', bestProgress: 0.9, required: true },
    ];
    const full = ok([{ itemId: 'two-sum', bestProgress: 0.699999988079071, required: true }]);
    expect(reportClampedTypeAlongAsPending(pushed, full)).toBe(full);
  });
});
