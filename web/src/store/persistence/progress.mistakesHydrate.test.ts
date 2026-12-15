/**
 * @vitest-environment happy-dom
 *
 * The mistake log is local-only (stats are what push), so the server's
 * mistake list is normally empty. A replace-hydrate applied that empty list
 * and wiped the log on every reload.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';

const api = vi.hoisted(() => ({
  pullProgress: vi.fn(),
  pullMistakes: vi.fn(),
  pushProgress: vi.fn(),
}));
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  ...api,
}));

const mistake = (id: string) => ({
  id,
  problemId: 'two-sum',
  problemTitle: 'Two Sum',
  prompt: 'Which map?',
  picked: 'array',
  answer: 'hash map',
});

describe('progress replace-hydrate', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
    api.pullProgress.mockResolvedValue({ ok: true, status: 200, data: [] });
    api.pullMistakes.mockResolvedValue({ ok: true, status: 200, data: [] });
  });
  afterEach(async () => {
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(false);
  });

  it('keeps the local mistake log when the server has none', async () => {
    localStorage.setItem(
      STORAGE_KEYS.PROGRESS,
      JSON.stringify({ stats: {}, mistakes: [mistake('m1')] }),
    );
    const progress = await import('./progress');
    const session = await import('@/store/persistence/sync/syncSession');
    session.setSyncActive(true);

    // Progress hydrates first (priority 0); the rest are unrelated stores.
    const [engine] = session.allSyncs();
    expect(await engine!.hydrateReplace()).toBe(true);
    expect(api.pullMistakes).toHaveBeenCalled();
    expect(progress.progressSnapshot().mistakes.map((m) => m.id)).toEqual(['m1']);
  });
});
