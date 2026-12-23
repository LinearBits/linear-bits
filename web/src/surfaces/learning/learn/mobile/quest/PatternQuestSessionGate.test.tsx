// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogAccessVerdict } from '@/content/catalogLock';

const topicItems = vi.hoisted(() => ({ ids: ['a', 'b'] }));
const verdicts = vi.hoisted(() => new Map<string, CatalogAccessVerdict>());

vi.mock('@/content/browse', () => ({
  getBrowseItemsForCategory: () => topicItems.ids.map((id) => ({ id })),
}));

vi.mock('@/content/catalogStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/content/catalogStore')>()),
  useLiveCatalog: () => ({}),
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return {
    ...actual,
    useCatalogItemVerdict: () => (id: string) =>
      verdicts.get(id) ?? { locked: false, read: true, practice: true },
  };
});

// The sign-in CTA opens the real auth popover, which needs the app's providers.
vi.mock('@/shell/auth/AuthPopover', () => ({ AuthPopover: () => null }));

// The notice's CTAs route through the workspace; the mobile shell provides it.
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ enterProfile: vi.fn(), enterPricing: vi.fn() }),
}));

const loadedQuest = { id: 'q-arrays', topicId: 'arrays', contentVersion: 'v1' };
const questState = vi.hoisted(() => ({
  quest: null as object | null,
  locked: null as 'sign-in' | 'plan' | null,
  reload: vi.fn(),
}));

vi.mock('./usePatternQuest', () => ({
  usePatternQuest: () => ({ ...questState, loading: false }),
}));

vi.mock('./PatternQuestSession', () => ({
  PatternQuestSession: ({
    onLocked,
    onContentChanged,
  }: {
    onLocked: (reason: 'sign-in' | 'plan') => void;
    onContentChanged: () => void;
  }) => (
    <div data-testid="quest-session">
      <button tabIndex={0} type="button" onClick={() => onLocked('sign-in')}>
        server refuses
      </button>
      <button tabIndex={0} type="button" onClick={onContentChanged}>
        quest changed
      </button>
    </div>
  ),
}));

import { PatternQuestSessionGate } from './PatternQuestSessionGate';

function legacyDenied(reason: 'sign-in' | 'plan'): CatalogAccessVerdict {
  return { locked: false, read: true, practice: false, reason };
}

function renderGate() {
  return render(
    <PatternQuestSessionGate
      topicId="arrays"
      sessionKey={0}
      onExit={vi.fn()}
      onHome={vi.fn()}
      onRetry={vi.fn()}
    />,
  );
}

describe('PatternQuestSessionGate practice gate', () => {
  beforeEach(() => {
    verdicts.clear();
    topicItems.ids = ['a', 'b'];
    questState.quest = loadedQuest;
    questState.locked = null;
    questState.reload.mockClear();
  });

  // The catalog's estimate said open; the server, which judges every answer,
  // said no. Its refusal is the one the learner sees.
  it('replaces a running session with the lock prompt when the server refuses an answer', () => {
    renderGate();
    fireEvent.click(screen.getByRole('button', { name: 'server refuses' }));

    expect(screen.queryByTestId('quest-session')).toBeNull();
    expect(screen.getByTestId('practice-locked-notice').dataset.reason).toBe('sign-in');
    expect(screen.getByRole('button', { name: /All pattern quests/ })).toBeTruthy();
  });

  it('shows the lock prompt, not "not found", for a quest the server withheld', () => {
    questState.quest = null;
    questState.locked = 'plan';
    renderGate();

    expect(screen.queryByText('Pattern quest not found.')).toBeNull();
    expect(screen.getByTestId('practice-locked-notice').dataset.reason).toBe('plan');
  });

  it('reloads the quest when the session reports it was republished', () => {
    renderGate();
    fireEvent.click(screen.getByRole('button', { name: 'quest changed' }));
    expect(questState.reload).toHaveBeenCalledTimes(1);
  });

  it('runs the quest while any item in the topic is still practiceable', () => {
    verdicts.set('a', legacyDenied('plan'));
    renderGate();
    expect(screen.getByTestId('quest-session')).toBeTruthy();
  });

  // A quest is graded end to end: there is no readable half, so it is replaced
  // rather than started and interrupted.
  it('replaces the session with the practice notice when nothing is practiceable', () => {
    verdicts.set('a', legacyDenied('plan'));
    verdicts.set('b', legacyDenied('plan'));
    renderGate();

    expect(screen.queryByTestId('quest-session')).toBeNull();
    expect(screen.getByTestId('practice-locked-notice').dataset.reason).toBe('plan');
    // The way out never disappears with the content.
    expect(screen.getByRole('button', { name: /All pattern quests/ })).toBeTruthy();
  });

  it('asks a guest to sign in rather than pitching a plan', () => {
    verdicts.set('a', legacyDenied('sign-in'));
    verdicts.set('b', legacyDenied('plan'));
    renderGate();

    expect(screen.getByTestId('practice-locked-notice').dataset.reason).toBe('sign-in');
  });

  // A quest authored ahead of its catalog items must not wall itself on a
  // taxonomy gap.
  it('stays open when the topic resolves to no items', () => {
    topicItems.ids = [];
    renderGate();
    expect(screen.getByTestId('quest-session')).toBeTruthy();
  });
});
