/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Rating } from 'ts-fsrs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceNavigationContext } from '@/store/workspace/workspaceContextStore';
import { DueReviewBar } from './DueReviewBar';

const mocks = vi.hoisted(() => ({
  cards: {} as Record<string, unknown>,
  grade: vi.fn(),
  continueReview: vi.fn(),
  openProblem: vi.fn(),
  enterMemoryRooms: vi.fn(),
  roomIds: new Set(['two-sum']),
  syncActive: true,
  memorizationAllowed: true,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ userId: 'owner-1' }),
}));
vi.mock('@/surfaces/learning/learn/premium/useMemorizationEntitlement', () => ({
  useMemorizationEntitlement: () => ({ allowed: true, resolved: true }),
}));
vi.mock('@/store/persistence/srs', () => ({
  gradeDueReviewRating: mocks.grade,
  srsSnapshot: () => ({ cards: mocks.cards }),
}));
vi.mock('@/store/persistence/sync/syncSession', () => ({
  useSyncActive: () => mocks.syncActive,
}));
vi.mock('@/store/study/memorizationGate', () => ({
  useMemorizationAllowed: () => mocks.memorizationAllowed,
}));
vi.mock('@/content/catalogStore', () => {
  const items = [
    { id: 'two-sum', pluginId: 'two-sum', kind: 'problem' },
    { id: 'binary-search', pluginId: 'legacy-binary-search', kind: 'problem' },
  ];
  const catalog = { items, getItem: (id: string) => items.find((item) => item.id === id) };
  return { getLiveCatalog: () => catalog };
});
vi.mock('@/content/memoryRoomSpecIdentities', () => ({
  hasMemoryRoomSpecIdentity: (id: string, pluginId?: string) =>
    mocks.roomIds.has(id) || (!!pluginId && mocks.roomIds.has(pluginId)),
}));
vi.mock('@/store/study/reviewSession', () => ({
  useActiveReview: () => ({ currentId: 'two-sum', done: 0, total: 2 }),
  continueReviewSession: mocks.continueReview,
}));

function renderBar(onRevealAnswer = vi.fn()) {
  return {
    onRevealAnswer,
    ...render(
      <WorkspaceNavigationContext.Provider
        value={
          { openProblem: mocks.openProblem, enterMemoryRooms: mocks.enterMemoryRooms } as never
        }
      >
        <DueReviewBar itemId="two-sum" onRevealAnswer={onRevealAnswer} />
      </WorkspaceNavigationContext.Provider>,
    ),
  };
}

describe('DueReviewBar', () => {
  beforeEach(() => {
    mocks.cards = {};
    mocks.roomIds = new Set(['two-sum']);
    mocks.grade.mockReset();
    mocks.continueReview.mockReset();
    mocks.openProblem.mockReset();
    mocks.syncActive = true;
    mocks.memorizationAllowed = true;
  });

  it('holds grading until saved reviews are ready', () => {
    mocks.syncActive = false;
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));

    const grade = screen.getByRole('button', { name: 'Hard' }) as HTMLButtonElement;
    expect(grade.disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toContain('Getting your reviews ready');
    fireEvent.click(grade);
    expect(mocks.grade).not.toHaveBeenCalled();
  });

  it('keeps grading hidden until reveal, then advances from the reconciled card', async () => {
    let resolveGrade!: (value: unknown) => void;
    mocks.grade.mockReturnValue(
      new Promise((resolve) => {
        resolveGrade = resolve;
      }),
    );
    mocks.continueReview.mockReturnValue('binary-search');
    const { onRevealAnswer } = renderBar();

    expect(screen.queryByRole('button', { name: 'Good' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));
    expect(onRevealAnswer).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Good' }));

    await waitFor(() =>
      expect(mocks.grade).toHaveBeenCalledWith('two-sum', Rating.Good, expect.anything()),
    );
    expect(mocks.continueReview).not.toHaveBeenCalled();
    await act(async () => {
      resolveGrade({
        ok: true,
        rating: Rating.Good,
        card: { problemId: 'two-sum' },
      });
    });
    await waitFor(() => expect(mocks.continueReview).toHaveBeenCalledWith({}, 'owner-1'));
    expect(mocks.continueReview).toHaveBeenCalledWith({}, 'owner-1');
    expect(mocks.openProblem).toHaveBeenCalledWith('binary-search', { stage: 'run' });
  });

  it('does not pull the learner off a problem they moved to while the grade was saving', async () => {
    let resolveGrade!: (value: unknown) => void;
    mocks.grade.mockReturnValue(
      new Promise((resolve) => {
        resolveGrade = resolve;
      }),
    );
    mocks.continueReview.mockReturnValue('binary-search');
    const { rerender } = renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Good' }));
    await waitFor(() =>
      expect(mocks.grade).toHaveBeenCalledWith('two-sum', Rating.Good, expect.anything()),
    );

    // The learner pages on to another problem before the server answers.
    rerender(
      <WorkspaceNavigationContext.Provider value={{ openProblem: mocks.openProblem } as never}>
        <DueReviewBar itemId="binary-search" onRevealAnswer={vi.fn()} />
      </WorkspaceNavigationContext.Provider>,
    );
    await act(async () => {
      resolveGrade({ ok: true, rating: Rating.Good, card: { problemId: 'two-sum' } });
    });

    // The grade still moves the run past the card, but nothing navigates.
    expect(mocks.continueReview).toHaveBeenCalledOnce();
    expect(mocks.openProblem).not.toHaveBeenCalled();
    expect(screen.queryByText('Review session complete.')).toBeNull();
  });

  it('keeps the current card retryable when grading fails', async () => {
    mocks.grade.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hard' }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/went wrong on our side/i);
    expect((screen.getByRole('button', { name: 'Hard' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect(mocks.continueReview).not.toHaveBeenCalled();
  });

  it('says plainly when today’s new-card limit refused the grade', async () => {
    mocks.grade.mockResolvedValue({
      ok: false,
      status: 429,
      error:
        'You have reached today’s limit for new review cards. This card can be graded tomorrow.',
    });
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Good' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('limit for new review cards');
    expect(alert.textContent).not.toContain('Retry when ready');
    expect(mocks.continueReview).not.toHaveBeenCalled();
  });

  it('continues the run from the catalog deck, so a card saved under a legacy id stays due', async () => {
    const due = { due: 0, reps: 1 };
    mocks.cards = {
      'legacy-binary-search': { ...due, problemId: 'legacy-binary-search' },
      'retired-problem': { ...due, problemId: 'retired-problem' },
    };
    mocks.grade.mockResolvedValue({
      ok: true,
      rating: Rating.Good,
      card: { problemId: 'two-sum' },
    });
    mocks.continueReview.mockReturnValue('binary-search');
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Good' }));

    await waitFor(() => expect(mocks.continueReview).toHaveBeenCalledOnce());
    expect(mocks.continueReview).toHaveBeenCalledWith(
      { 'binary-search': { ...due, problemId: 'binary-search' } },
      'owner-1',
    );
    expect(mocks.openProblem).toHaveBeenCalledWith('binary-search', { stage: 'run' });
  });
  it('links the due card to its memory room, which grades the same FSRS card', () => {
    renderBar();
    const link = screen.getByRole('link', { name: 'Walk this room' });
    expect(link.getAttribute('href')).toBe('/learn/memory/rooms#p/two-sum');
    fireEvent.click(link);
    expect(mocks.enterMemoryRooms).toHaveBeenCalledWith('two-sum');
  });

  it('offers no room link for a problem without a room', () => {
    mocks.roomIds = new Set();
    renderBar();
    expect(screen.queryByRole('link', { name: 'Walk this room' })).toBeNull();
  });
});
