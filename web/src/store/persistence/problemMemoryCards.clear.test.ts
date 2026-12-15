/**
 * @vitest-environment happy-dom
 *
 * FE-PERSIST-013: clearing a cue or scene was local-only. The PUT is
 * upsert-only, so the next pull put the cleared section back on every device.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  pullProblemMemoryCards: vi.fn(),
  pushProblemMemoryCards: vi.fn(),
  deleteProblemMemoryCardSection: vi.fn(),
}));
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  ...api,
}));

const synced = (value?: unknown) => ({
  ok: true,
  retryable: false,
  status: 200,
  code: 'synced',
  value,
});

describe('memory card section clears', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-01T11:00:00.000Z'));
    localStorage.clear();
    vi.resetModules();
    api.pullProblemMemoryCards.mockReset();
    api.pushProblemMemoryCards.mockReset();
    api.pushProblemMemoryCards.mockResolvedValue(synced({ cards: [], rejected: [] }));
    api.deleteProblemMemoryCardSection.mockReset();
    api.deleteProblemMemoryCardSection.mockResolvedValue({
      ok: false,
      retryable: true,
      status: 0,
      code: 'network',
    });
  });
  afterEach(async () => {
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(false);
    vi.useRealTimers();
  });

  it('sends the clear and keeps the cue cleared across a pull until it is acked', async () => {
    const cards = await import('./problemMemoryCards');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(true);
    cards.writePersonalProblemMemoryCard('two-sum', { title: 'Map', body: 'complement lookup' });
    cards.clearPersonalProblemMemoryCard('two-sum');

    expect(api.deleteProblemMemoryCardSection).toHaveBeenCalledWith(
      'two-sum',
      'personal',
      expect.any(String),
    );
    api.pullProblemMemoryCards.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        {
          problemId: 'two-sum',
          personal: { title: 'Map', body: 'complement lookup', updatedAt: '2026-11-01T10:00:00Z' },
        },
      ],
    });
    await expect(cards.problemMemoryCardsSyncForTests.hydrateReplace()).resolves.toBe(true);
    expect(cards.readProblemMemoryCard('two-sum')).toBeUndefined();
  });

  it('a merge drops a section another device cleared after this copy was written', async () => {
    const cards = await import('./problemMemoryCards');
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    cards.writePersonalProblemMemoryCard('two-sum', { title: 'Map', body: 'old cue' });
    api.pullProblemMemoryCards.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        { problemId: 'two-sum', deletedSection: 'personal', deletedAt: '2026-11-01T12:00:00Z' },
      ],
    });
    setSyncActive(true);

    await cards.problemMemoryCardsSyncForTests.hydrate();

    expect(cards.readProblemMemoryCard('two-sum')).toBeUndefined();
  });
});
