/**
 * @vitest-environment happy-dom
 *
 * The PUT answers 200 but sets locked-problem cards aside under `rejected`.
 * Treating that as a full ack cleared the unpushed marker, and the next
 * replace-hydrate (whose GET hides locked problems) deleted the card.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  pullProblemMemoryCards: vi.fn(),
  pushProblemMemoryCards: vi.fn(),
}));
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  ...api,
}));

async function writeAndPush(rejected: unknown[]) {
  api.pushProblemMemoryCards.mockResolvedValue({
    ok: true,
    retryable: false,
    status: 200,
    code: 'synced',
    value: { cards: [], rejected },
  });
  const cards = await import('./problemMemoryCards');
  const session = await import('@/store/persistence/sync/syncSession');
  session.setSyncActive(true);
  cards.writePersonalProblemMemoryCard('two-sum', { title: 'Map', body: 'complement lookup' });
  await vi.advanceTimersByTimeAsync(2_000);
  expect(api.pushProblemMemoryCards).toHaveBeenCalled();
  const unpushed: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key?.endsWith(':unpushed')) unpushed.push(key);
  }
  return unpushed;
}

describe('memory card push with locked rejections', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    vi.resetModules();
    api.pushProblemMemoryCards.mockReset();
  });
  afterEach(async () => {
    const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
    setSyncActive(false);
    vi.useRealTimers();
  });

  it('keeps the unpushed marker when a card was set aside as locked', async () => {
    const unpushed = await writeAndPush([
      { problemId: 'two-sum', reason: 'this problem is locked' },
    ]);
    expect(unpushed).toHaveLength(1);
  });

  it('clears it when every card landed or was rejected as invalid', async () => {
    expect(await writeAndPush([])).toHaveLength(0);
    vi.resetModules();
    localStorage.clear();
    expect(await writeAndPush([{ problemId: 'x', reason: 'duplicate problemId' }])).toHaveLength(0);
  });
});
