// @vitest-environment happy-dom

import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Topic } from '@/content/types';
import type { MobileDeck } from './deckModel';

// Entitled by default (RunStudioBody.test precedent); flipped per test.
const memorizationState = { allowed: true, resolved: true, planUnavailable: false };
vi.mock('@/surfaces/learning/learn/premium/useMemorizationEntitlement', () => ({
  useMemorizationEntitlement: () => ({
    allowed: memorizationState.allowed,
    resolved: memorizationState.resolved,
    planUnavailable: memorizationState.planUnavailable,
  }),
}));

const practiceState = vi.hoisted(() => ({ blocked: new Set<string>() }));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => ({
  // Keeps pure helpers (withheldLockReason) real; only the hooks are stubbed.
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>()),
  useIsPracticeBlocked: () => (itemId: string) => practiceState.blocked.has(itemId),
  useCatalogItemVerdict: () => (itemId: string) =>
    practiceState.blocked.has(itemId)
      ? { locked: true, read: false, practice: false, reason: 'plan' as const }
      : { locked: false, read: true, practice: true },
}));

vi.mock('@/store/user-prefs', () => ({
  useProgrammingLanguage: () => ['go', vi.fn()],
}));

// 'beta' is overdue; 'alpha'/'gamma' are unseen. SRS order: beta, alpha, gamma.
const srsCards = {
  beta: { problemId: 'beta', due: Date.now() - 1000, intervalDays: 1, reps: 2 },
};
vi.mock('@/store/persistence/srs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/persistence/srs')>();
  return { ...actual, useSrsData: () => ({ cards: srsCards }) };
});

function block(id: string, title: string, phase: 'learn' | 'assembly' = 'learn') {
  const cards =
    phase === 'assembly'
      ? [{ key: `${id}-r`, kind: 'reassemble' }]
      : [
          { key: `${id}-read`, kind: 'read' },
          { key: `${id}-mem`, kind: 'memorize' },
        ];
  return { item: { id, title }, plugin: {}, tags: [], cards, quizCount: 0, phase };
}

// Built (catalog) order: gamma, alpha, beta.
const buildDeckMock = vi.hoisted(() =>
  vi.fn(async (topic: unknown) => ({
    topic,
    blocks: [block('gamma', 'Gamma'), block('alpha', 'Alpha'), block('beta', 'Beta')],
    assembly: [
      block('gamma', 'Gamma', 'assembly'),
      block('alpha', 'Alpha', 'assembly'),
      block('beta', 'Beta', 'assembly'),
    ],
    totalQuiz: 0,
  })),
);
vi.mock('./deckModel', () => ({ buildDeck: buildDeckMock }));

import { useSpacedRepetitionDeck } from './useSpacedRepetitionDeck';

const topic = { id: 'sorting', title: 'Sorting', items: [] } as unknown as Topic;

async function renderDeck() {
  const rendered = renderHook(() => useSpacedRepetitionDeck(topic));
  await waitFor(() => expect(rendered.result.current.loading).toBe(false));
  return rendered.result.current.deck as MobileDeck;
}

describe('useSpacedRepetitionDeck memorization gate', () => {
  beforeEach(() => {
    memorizationState.allowed = true;
    memorizationState.resolved = true;
    memorizationState.planUnavailable = false;
    practiceState.blocked.clear();
    buildDeckMock.mockClear();
  });

  it('orders blocks by SRS due dates when entitled', async () => {
    const deck = await renderDeck();
    expect(deck.blocks.map((b) => b.item.id)).toEqual(['beta', 'alpha', 'gamma']);
    // The final assembly phase mirrors the dealt learn order.
    expect(deck.assembly.map((b) => b.item.id)).toEqual(['beta', 'alpha', 'gamma']);
    expect(deck.assembly.every((b) => b.phase === 'assembly')).toBe(true);
  });

  it('reports the withheld count and reason from the same build moment', async () => {
    practiceState.blocked.add('alpha');
    practiceState.blocked.add('beta');
    const rendered = renderHook(() => useSpacedRepetitionDeck(topic));
    await waitFor(() => expect(rendered.result.current.loading).toBe(false));

    expect(rendered.result.current.deck.blocks.map((b) => b.item.id)).toEqual(['gamma']);
    expect(rendered.result.current.withheldCount).toBe(2);
    expect(rendered.result.current.withheldReason).toBe('plan');
  });

  it('never loads items already locked at build time, and counts them as withheld', async () => {
    practiceState.blocked.add('delta');
    const withItems = {
      ...topic,
      items: [
        { id: 'delta', title: 'Delta' },
        { id: 'gamma', title: 'Gamma' },
      ],
    } as unknown as Topic;
    const rendered = renderHook(() => useSpacedRepetitionDeck(withItems));
    await waitFor(() => expect(rendered.result.current.loading).toBe(false));

    const options = (buildDeckMock.mock.calls[0] as unknown[])[2] as {
      skipItem: (item: { id: string }) => boolean;
    };
    expect(options.skipItem({ id: 'delta' })).toBe(true);
    expect(options.skipItem({ id: 'gamma' })).toBe(false);
    expect(rendered.result.current.withheldCount).toBe(1);
    expect(rendered.result.current.withheldReason).toBe('plan');
  });

  it('keeps catalog order when locked — the deck itself stays open', async () => {
    memorizationState.allowed = false;
    const deck = await renderDeck();
    expect(deck.blocks.map((b) => b.item.id)).toEqual(['gamma', 'alpha', 'beta']);
    expect(deck.totalQuiz).toBe(0);
  });

  it('drops every card for a locked problem', async () => {
    practiceState.blocked.add('alpha');
    const deck = await renderDeck();

    expect(deck.blocks.map((b) => b.item.id)).toEqual(['beta', 'gamma']);
    expect(deck.totalQuiz).toBe(0);
    expect(deck.assembly.map((b) => b.item.id)).toEqual(['beta', 'gamma']);
  });

  it('drops a locked block even when it contains no drills', async () => {
    buildDeckMock.mockImplementationOnce(async (topic: unknown) => ({
      topic,
      blocks: [
        { ...block('alpha', 'Alpha'), cards: [{ key: 'a-mem', kind: 'memorize' }] },
        block('beta', 'Beta'),
      ],
      assembly: [block('alpha', 'Alpha', 'assembly'), block('beta', 'Beta', 'assembly')],
      totalQuiz: 0,
    }));
    practiceState.blocked.add('alpha');
    const deck = await renderDeck();

    expect(deck.blocks.map((b) => b.item.id)).toEqual(['beta']);
    expect(deck.assembly.map((b) => b.item.id)).toEqual(['beta']);
  });

  it('waits for the saved-memory entitlement before choosing the deck order', async () => {
    // A cold boot must not freeze the wrong order for the session.
    memorizationState.allowed = false;
    memorizationState.resolved = false;

    const rendered = renderHook(() => useSpacedRepetitionDeck(topic));
    await Promise.resolve();
    expect(rendered.result.current.loading).toBe(true);
    expect(buildDeckMock).not.toHaveBeenCalled();

    // Billing answers: this user has saved-memory access after all.
    memorizationState.allowed = true;
    memorizationState.resolved = true;
    rendered.rerender();

    await waitFor(() => expect(rendered.result.current.loading).toBe(false));
    expect(buildDeckMock).toHaveBeenCalledTimes(1);
    expect(buildDeckMock).toHaveBeenCalledWith(
      topic,
      'go',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect((rendered.result.current.deck as MobileDeck).blocks.map((b) => b.item.id)).toEqual([
      'beta',
      'alpha',
      'gamma',
    ]);
  });

  it('deals the deck in learn order when the plan read failed instead of spinning', async () => {
    memorizationState.allowed = false;
    memorizationState.resolved = false;
    memorizationState.planUnavailable = true;

    const rendered = renderHook(() => useSpacedRepetitionDeck(topic));

    await waitFor(() => expect(rendered.result.current.loading).toBe(false));
    expect(buildDeckMock).toHaveBeenCalledTimes(1);
    expect(rendered.result.current.deck.blocks.length).toBeGreaterThan(0);
  });

  it('rebuilds once the plan is known after a failed plan read dealt the Free deck', async () => {
    memorizationState.allowed = false;
    memorizationState.resolved = false;
    memorizationState.planUnavailable = true;
    practiceState.blocked.add('alpha');

    const rendered = renderHook(() => useSpacedRepetitionDeck(topic));
    await waitFor(() => expect(rendered.result.current.loading).toBe(false));
    expect(rendered.result.current.deck.blocks.map((b) => b.item.id)).toEqual(['gamma', 'beta']);
    expect(rendered.result.current.withheldCount).toBe(1);

    // The retry answers: a Pro learner after all.
    memorizationState.allowed = true;
    memorizationState.resolved = true;
    memorizationState.planUnavailable = false;
    practiceState.blocked.clear();
    rendered.rerender();
    // The Free deck stays on screen while the rebuild loads.
    expect(rendered.result.current.loading).toBe(false);

    await waitFor(() =>
      expect(rendered.result.current.deck.blocks.map((b) => b.item.id)).toEqual([
        'beta',
        'alpha',
        'gamma',
      ]),
    );
    expect(buildDeckMock).toHaveBeenCalledTimes(2);
    expect(rendered.result.current.withheldCount).toBe(0);

    // Only that one rebuild: later flips keep the dealt order.
    memorizationState.resolved = false;
    memorizationState.planUnavailable = true;
    rendered.rerender();
    memorizationState.resolved = true;
    memorizationState.planUnavailable = false;
    rendered.rerender();
    expect(buildDeckMock).toHaveBeenCalledTimes(2);
  });

  it('never rebuilds when entitlements flip after the first build (no mid-session reshuffle)', async () => {
    const rendered = renderHook(() => useSpacedRepetitionDeck(topic));
    await waitFor(() => expect(rendered.result.current.loading).toBe(false));
    expect(buildDeckMock).toHaveBeenCalledTimes(1);
    const dealt = (rendered.result.current.deck as MobileDeck).blocks.map((b) => b.item.id);

    // Revalidation mid-session must not reshuffle the dealt cards.
    memorizationState.resolved = false;
    rendered.rerender();
    memorizationState.allowed = false;
    memorizationState.resolved = true;
    rendered.rerender();

    expect(buildDeckMock).toHaveBeenCalledTimes(1);
    expect(rendered.result.current.loading).toBe(false);
    expect((rendered.result.current.deck as MobileDeck).blocks.map((b) => b.item.id)).toEqual(
      dealt,
    );
  });

  it('pins the cabin image-quiz block ahead of SRS-ordered problem blocks', async () => {
    buildDeckMock.mockImplementationOnce(async (topic: unknown) => ({
      topic,
      blocks: [
        block('gamma', 'Gamma'),
        {
          item: { id: 'ds-image-quiz:strings', title: 'Strings memory scenes' },
          plugin: {},
          tags: [],
          cards: [
            { key: 'iq-1', kind: 'image-quiz' },
            { key: 'iq-2', kind: 'image-quiz' },
          ],
          quizCount: 2,
          phase: 'learn',
        },
        block('alpha', 'Alpha'),
        block('beta', 'Beta'),
      ],
      assembly: [
        block('gamma', 'Gamma', 'assembly'),
        block('alpha', 'Alpha', 'assembly'),
        block('beta', 'Beta', 'assembly'),
      ],
      totalQuiz: 2,
    }));

    const deck = await renderDeck();
    expect(deck.blocks.map((b) => b.item.id)).toEqual([
      'ds-image-quiz:strings',
      'beta',
      'alpha',
      'gamma',
    ]);
    expect(deck.assembly.map((b) => b.item.id)).toEqual(['beta', 'alpha', 'gamma']);
    expect(deck.totalQuiz).toBe(2);
  });

  it('drops every block when all real topic items are locked', async () => {
    buildDeckMock.mockImplementationOnce(async (topic: unknown) => ({
      topic,
      blocks: [
        {
          item: { id: 'ds-image-quiz:strings', title: 'Strings memory scenes' },
          plugin: {},
          tags: [],
          cards: [{ key: 'iq-1', kind: 'image-quiz' }],
          quizCount: 1,
          phase: 'learn',
        },
        block('alpha', 'Alpha'),
        block('beta', 'Beta'),
      ],
      assembly: [block('alpha', 'Alpha', 'assembly'), block('beta', 'Beta', 'assembly')],
      totalQuiz: 1,
    }));
    practiceState.blocked.add('alpha');
    practiceState.blocked.add('beta');

    const deck = await renderDeck();
    expect(deck.blocks).toEqual([]);
    expect(deck.assembly).toEqual([]);
    expect(deck.totalQuiz).toBe(0);
  });

  it('builds the deck again when the learner comes back to the topic', async () => {
    const first = renderHook(() => useSpacedRepetitionDeck(topic));
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    first.unmount();
    await new Promise((resolve) => setTimeout(resolve, 5));
    buildDeckMock.mockClear();
    await renderDeck();
    expect(buildDeckMock).toHaveBeenCalledTimes(1);
  });
});
