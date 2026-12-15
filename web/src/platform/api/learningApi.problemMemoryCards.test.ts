import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SYNC_OK } from '@/lib/network/syncResult';

const platformFetch = vi.hoisted(() => vi.fn());
const platformFetchResult = vi.hoisted(() => vi.fn());
const platformSyncRequest = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({
  platformFetch,
  platformFetchResult,
  platformSyncRequest,
}));

import {
  pullProblemMemoryCards,
  pushProblemMemoryCards,
  type ProblemMemoryCardRow,
} from './learningApi';

const cards: ProblemMemoryCardRow[] = [
  {
    problemId: 'prep-arrays-merge-two-sorted-arrays',
    personal: {
      title: 'Back shelf rule',
      body: 'Compare the tails and fill from right to left.',
      updatedAt: '2026-07-27T18:00:00.000Z',
    },
    // Must be a payload the Go validator accepts — see the contract test in
    // src/store/persistence/problemMemoryCards.contract.test.ts. A fixture with
    // `shapes: []` and no background/templateId (as this once had) is rejected
    // server-side, so asserting on it proved nothing about the real request.
    scene: {
      version: 1,
      title: 'Rear-loading crane',
      note: '',
      background: 'grid',
      templateId: 'rear-loader',
      shapes: [
        { id: 'crane-1', kind: 'crane', x: 200, y: 160, scale: 1, rotation: 0, color: 'mint' },
      ],
      updatedAt: '2026-07-27T18:01:00.000Z',
    },
  },
];

describe('problem memory card transport', () => {
  beforeEach(() => {
    platformFetch.mockReset();
    platformFetchResult.mockReset();
    platformSyncRequest.mockReset();
  });

  it('GETs and unwraps problem memory cards', async () => {
    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { cards },
    });

    await expect(pullProblemMemoryCards()).resolves.toEqual({
      ok: true,
      status: 200,
      data: cards,
    });
    expect(platformFetchResult).toHaveBeenCalledWith('/api/problem-memory-cards');
  });

  it('preserves a failed pull instead of treating it as an empty account', async () => {
    const failure = { ok: false as const, status: 503, error: 'unavailable' };
    platformFetchResult.mockResolvedValue(failure);

    await expect(pullProblemMemoryCards()).resolves.toEqual(failure);
  });

  it('PUTs the card payload and forwards keepalive', async () => {
    platformSyncRequest.mockResolvedValue(SYNC_OK);

    await expect(pushProblemMemoryCards(cards, { keepalive: true })).resolves.toEqual(SYNC_OK);
    expect(platformSyncRequest).toHaveBeenCalledWith('/api/problem-memory-cards', {
      method: 'PUT',
      body: JSON.stringify({ cards }),
      keepalive: true,
    });
  });
});
