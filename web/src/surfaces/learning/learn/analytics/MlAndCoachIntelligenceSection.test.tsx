// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { staticCatalog } from '@/content/staticCatalog';
import { publishAiCoachHistoryDeletion } from '@/store/study/aiCoachHistoryEvents';
import {
  getMultiScratches,
  resetMultiScratchesForTests,
} from '@/store/persistence/multiScratchStore';
import {
  registerCoachHighlights,
  resetCoachHighlightsForTests,
} from '@/store/user-prefs/coachHighlights';
import { MlAndCoachIntelligenceSection } from './MlAndCoachIntelligenceSection';

const mastery = vi.hoisted(() => ({
  byOwner: {} as Record<string, string>,
}));
const history = vi.hoisted(() => ({
  fail: false,
  entries: [] as { id: string; text: string }[],
  pending: null as Promise<unknown> | null,
}));
const recommendations = vi.hoisted(() => ({ available: false }));

vi.mock('@/platform/api/learningApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/learningApi')>()),
  pullSkillMastery: async (ownerId: string) =>
    mastery.byOwner[ownerId]
      ? {
          ok: true as const,
          status: 200,
          data: [
            {
              skillId: mastery.byOwner[ownerId],
              masteryPct: 70,
              evidenceCount: 3,
              source: 'blended' as const,
            },
          ],
        }
      : { ok: false as const, status: 503, error: 'down' },
  pullFsrsParamsDetail: async () => ({ ok: false as const, status: 503, error: 'down' }),
  pullRecommendations: async () =>
    recommendations.available
      ? { ok: true as const, status: 200, data: [] }
      : { ok: false as const, status: 503, error: 'down' },
}));

vi.mock('@/platform/api/learningAi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/learningAi')>()),
  listLearningAiHistory: async () => {
    if (history.fail) throw new Error('offline');
    const entries = history.entries.map((entry) => ({
      ...entry,
      itemId: 'x',
      mode: 'review_brief',
      citations: [],
      fallback: false,
      policyVersion: 'learning-ai-v1',
      provider: 'gemini',
      createdAt: '2026-10-20T12:00:00Z',
    }));
    await history.pending;
    return entries;
  },
}));

const problem = staticCatalog.items.find((item) => item.kind === 'problem')!;

function section(ownerId: string, canUsePersonalization = true) {
  return (
    <MlAndCoachIntelligenceSection
      ownerId={ownerId}
      catalog={staticCatalog}
      onOpenProblem={() => {}}
      canUsePersonalization={canUsePersonalization}
    />
  );
}

function saveHighlight(accountId: string, historyId: string) {
  registerCoachHighlights({
    accountId,
    item: { ...problem, contentVersion: '1' },
    historyId,
    text: `${problem.title} array sorted pointer map target sum index window`,
  });
}

afterEach(() => {
  mastery.byOwner = {};
  history.fail = false;
  history.entries = [];
  history.pending = null;
  recommendations.available = false;
  resetCoachHighlightsForTests();
  resetMultiScratchesForTests();
});

describe('MlAndCoachIntelligenceSection', () => {
  it('shows successful telemetry during an outage and verifies an empty queue on retry', async () => {
    mastery.byOwner = { alice: 'alice-private-skill' };
    render(section('alice'));
    const nextUp = within(screen.getByTestId('ml-recommendations-card'));
    const fsrs = within(screen.getByTestId('fsrs-optimizer-card'));
    expect(await screen.findByText('alice-private-skill')).toBeTruthy();
    expect(nextUp.getByText('Recommendations could not load.')).toBeTruthy();
    expect(nextUp.queryByText(/caught up/i)).toBeNull();
    expect(fsrs.getByText('Review schedule details could not load.')).toBeTruthy();
    expect(fsrs.queryByText('Default Prior')).toBeNull();

    recommendations.available = true;
    fireEvent.click(screen.getByRole('button', { name: 'Retry telemetry' }));
    expect(await nextUp.findByText(/caught up/i)).toBeTruthy();
    expect(fsrs.getByText('Review schedule details could not load.')).toBeTruthy();
  });

  it('drops the previous account’s ML telemetry on an account switch or sign-out', async () => {
    mastery.byOwner = { alice: 'alice-private-skill' };
    const view = render(section('alice'));
    expect(await screen.findByText('alice-private-skill')).toBeTruthy();

    // Bob's read fails: Alice's rows must not stand in for it.
    view.rerender(section('bob'));
    await act(async () => {});
    expect(screen.queryByText('alice-private-skill')).toBeNull();

    view.rerender(section('alice'));
    expect(await screen.findByText('alice-private-skill')).toBeTruthy();
    view.rerender(section(''));
    expect(screen.queryByText('alice-private-skill')).toBeNull();
  });

  it('withholds ML rows once personalization is no longer allowed', async () => {
    mastery.byOwner = { alice: 'alice-private-skill' };
    const view = render(section('alice'));
    expect(await screen.findByText('alice-private-skill')).toBeTruthy();
    view.rerender(section('alice', false));
    expect(screen.queryByText('alice-private-skill')).toBeNull();
  });

  it('removes a saved answer deleted elsewhere from the cached library list', async () => {
    saveHighlight('alice', 'hist-1');
    history.entries = [
      { id: 'hist-1', text: 'First saved answer' },
      { id: 'hist-2', text: 'Second saved answer' },
    ];
    render(section('alice'));
    fireEvent.click(screen.getByRole('button', { name: 'View saved answers' }));
    expect(await screen.findByText('First saved answer')).toBeTruthy();

    act(() => publishAiCoachHistoryDeletion({ accountId: 'alice', historyId: 'hist-1' }));
    expect(screen.queryByText('First saved answer')).toBeNull();
    expect(screen.getByText('Second saved answer')).toBeTruthy();
  });

  it('keeps a late history response from restoring an answer deleted while it loaded', async () => {
    saveHighlight('alice', 'hist-1');
    history.entries = [
      { id: 'hist-1', text: 'Deleted answer' },
      { id: 'hist-2', text: 'Remaining answer' },
    ];
    let resolve = () => {};
    history.pending = new Promise<void>((done) => {
      resolve = done;
    });
    render(section('alice'));
    fireEvent.click(screen.getByRole('button', { name: 'View saved answers' }));

    act(() => publishAiCoachHistoryDeletion({ accountId: 'alice', historyId: 'hist-1' }));
    await act(async () => resolve());
    expect(await screen.findByText('Remaining answer')).toBeTruthy();
    expect(screen.queryByText('Deleted answer')).toBeNull();
  });

  it('fetches new saved answers when an item is reopened', async () => {
    saveHighlight('alice', 'hist-1');
    history.entries = [{ id: 'hist-1', text: 'First answer' }];
    render(section('alice'));
    fireEvent.click(screen.getByRole('button', { name: 'View saved answers' }));
    await screen.findByText('First answer');
    fireEvent.click(screen.getByRole('button', { name: 'Hide answers' }));

    history.entries.push({ id: 'hist-2', text: 'New answer' });
    fireEvent.click(screen.getByRole('button', { name: 'View saved answers' }));
    expect(await screen.findByText('New answer')).toBeTruthy();
  });

  it('reports a failed saved-answer read with a retry instead of an empty list', async () => {
    saveHighlight('alice', 'hist-1');
    history.fail = true;
    render(section('alice'));
    fireEvent.click(screen.getByRole('button', { name: 'View saved answers' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText(/Open this item in Studio/)).toBeNull();

    history.fail = false;
    history.entries = [{ id: 'hist-1', text: 'Recovered answer' }];
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Recovered answer')).toBeTruthy();
  });

  it('saves a library answer to scratch once, then shows it saved', async () => {
    saveHighlight('alice', 'hist-1');
    history.entries = [{ id: 'hist-1', text: 'Saved answer' }];
    render(section('alice'));
    fireEvent.click(screen.getByRole('button', { name: 'View saved answers' }));
    await screen.findByText('Saved answer');

    const save = screen.getByRole('button', { name: 'Save to scratch' });
    fireEvent.click(save);
    fireEvent.click(save);
    expect(getMultiScratches().filter((pad) => pad.tags.includes('ai-coach'))).toHaveLength(1);
    const saved = screen.getByRole('button', { name: 'Saved to scratch' });
    expect(saved.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(saved);
    expect(getMultiScratches().filter((pad) => pad.tags.includes('ai-coach'))).toHaveLength(1);
  });
});
