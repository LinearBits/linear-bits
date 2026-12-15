/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';

const { pullActivityMock, pushActivityMock } = vi.hoisted(() => ({
  pullActivityMock: vi.fn(),
  pushActivityMock: vi.fn(),
}));

vi.mock('@/platform', () => ({
  pullActivity: pullActivityMock,
  pushActivity: pushActivityMock,
}));

const OK = { ok: true, retryable: false, status: 200, code: 'synced' };

/** `count` consecutive day keys ending on `last` (UTC calendar), newest first. */
function daysEndingOn(last: string, count: number): string[] {
  const out: string[] = [];
  const cursor = new Date(`${last}T00:00:00Z`);
  for (let i = 0; i < count; i += 1) {
    out.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return out;
}

/** Fresh modules per test: the store reads localStorage once, when it is created. */
async function load() {
  const session = await import('@/store/persistence/sync/syncSession');
  const activity = await import('./activity');
  session.setSyncActive(true);
  return activity;
}

describe('activity sync window', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    pullActivityMock.mockReset();
    pushActivityMock.mockReset();
    pushActivityMock.mockResolvedValue(OK);
  });

  afterEach(async () => {
    (await import('@/store/persistence/sync/syncSession')).setSyncActive(false);
    localStorage.clear();
  });

  it('keeps local days older than a full server page on an account load', async () => {
    const recent = daysEndingOn('2026-11-01', 400);
    const older = daysEndingOn('2025-09-01', 30);
    localStorage.setItem(
      STORAGE_KEYS.ACTIVITY,
      JSON.stringify({ days: Object.fromEntries([...recent, ...older].map((d) => [d, 2])) }),
    );
    pullActivityMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: recent.map((date) => ({ date, count: 3 })),
    });
    const activity = await load();

    await activity.activitySyncForTests.hydrateReplace();

    const days = activity.activitySnapshot().days;
    expect(Object.keys(days)).toHaveLength(430);
    expect(days['2025-09-01']).toBe(2);
    expect(days['2026-11-01']).toBe(3);
  });

  it('still replaces with a short server history (the whole account)', async () => {
    localStorage.setItem(
      STORAGE_KEYS.ACTIVITY,
      JSON.stringify({ days: { '2025-01-01': 4, '2026-11-01': 1 } }),
    );
    pullActivityMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: [{ date: '2026-11-01', count: 2 }],
    });
    const activity = await load();

    await activity.activitySyncForTests.hydrateReplace();

    expect(activity.activitySnapshot().days).toEqual({ '2026-11-01': 2 });
  });

  it('pushes only the newest days the server accepts', () => {
    return import('./activity').then(({ activityToRows, MAX_ACTIVITY_SYNC_DAYS }) => {
      const all = daysEndingOn('2026-11-01', MAX_ACTIVITY_SYNC_DAYS + 50);
      const rows = activityToRows({ days: Object.fromEntries(all.map((d) => [d, 1])) });
      expect(rows).toHaveLength(MAX_ACTIVITY_SYNC_DAYS);
      expect(rows[0]?.date).toBe('2026-11-01');
      expect(rows.some((row) => row.date === all[all.length - 1])).toBe(false);
    });
  });
});
