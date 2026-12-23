import { describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { getOfflineSnapshotSync, loadOfflineSnapshot } from './loadOfflineSnapshot';

const snapshot = {
  generatedAt: '2026-01-01T00:00:00.000Z',
  source: 'static',
  courses: [{ id: 'arrays', title: 'Arrays', topics: [] }],
  lessons: {},
  checkpoints: {},
};

let attempt = 0;
vi.mock('./_generated/offlineSnapshot', () => {
  attempt += 1;
  // First import fails the way a missing chunk does — the snapshot bundle is
  // runtime-cached, not precached.
  if (attempt === 1) throw new Error('Failed to fetch dynamically imported module');
  return { hasOfflineSnapshot: true, offlineSnapshot: snapshot };
});

describe('loadOfflineSnapshot', () => {
  it('retries after a failed chunk load instead of memoizing null for the tab', async () => {
    const runtime = createTestRuntime();
    expect(await loadOfflineSnapshot(runtime)).toBeNull();
    expect(getOfflineSnapshotSync(runtime)).toBeNull();

    expect(await loadOfflineSnapshot(runtime)).toMatchObject({ source: 'static' });
    expect(getOfflineSnapshotSync(runtime)).toMatchObject({ source: 'static' });
    expect(attempt).toBe(2);
  });
});
