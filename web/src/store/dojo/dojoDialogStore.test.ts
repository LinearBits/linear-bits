/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const engagement = vi.hoisted(() => ({ record: vi.fn() }));
vi.mock('@/lib/analytics/engagement', () => ({ recordEngagement: engagement.record }));

import {
  closeDojo,
  getDojoDialogState,
  isDojoDialogGameSession,
  isDojoDialogOpen,
  markDojoGameStarted,
  openDojo,
  resetDojoDialogForTests,
  setDojoDialogGame,
  setDojoDialogIdentity,
  setDojoDialogLevel,
  useDojoDialogOpen,
  useDojoDialogSelector,
} from './dojoDialogStore';

describe('dojoDialogStore', () => {
  beforeEach(() => {
    resetDojoDialogForTests();
    engagement.record.mockClear();
  });

  // The store records through a dynamic import, so a recorded play lands a
  // little later; a mark that is refused never starts that import at all.
  const startedIds = () =>
    engagement.record.mock.calls
      .filter(([name]) => name === 'dojo_started')
      .map(([, meta]) => (meta as { contentId: string }).contentId);
  const expectStarted = (ids: string[]) => vi.waitFor(() => expect(startedIds()).toEqual(ids));

  it('counts dojo_started when the game mounts, not when the dialog opens', async () => {
    openDojo({ gameId: 'heap' });
    closeDojo();
    openDojo({ gameId: 'two-pointers' });

    markDojoGameStarted('two-pointers');
    markDojoGameStarted('two-pointers');
    setDojoDialogLevel('tp-02');
    markDojoGameStarted('two-pointers');
    await expectStarted(['two-pointers']);
  });

  it('counts once per open, again after a switch or a reopen, and Vim too', async () => {
    // Each play settles before the next: overlapping first imports of a mocked
    // module can resolve to the real one under Vitest.
    markDojoGameStarted('heap');
    openDojo({ gameId: 'heap' });
    markDojoGameStarted('vim');
    markDojoGameStarted('heap');
    await expectStarted(['heap']);
    setDojoDialogGame('vim');
    markDojoGameStarted('vim');
    await expectStarted(['heap', 'vim']);
    closeDojo();
    markDojoGameStarted('vim');
    openDojo({ gameId: 'vim' });
    markDojoGameStarted('vim');
    await expectStarted(['heap', 'vim', 'vim']);
  });

  it('opens a game and ignores hub-only open calls', () => {
    openDojo();
    expect(isDojoDialogOpen()).toBe(false);

    openDojo({ gameId: 'two-pointers', levelId: 'tp-01' });
    expect(getDojoDialogState()).toMatchObject({
      open: true,
      mode: 'game',
      gameId: 'two-pointers',
      levelId: 'tp-01',
    });
    expect(isDojoDialogGameSession('two-pointers')).toBe(true);
    expect(isDojoDialogGameSession('vim')).toBe(false);
  });

  it('opens Vim in the same dialog store as every other game', () => {
    openDojo({ gameId: 'vim', levelId: '1' });
    expect(getDojoDialogState()).toMatchObject({
      open: true,
      mode: 'game',
      gameId: 'vim',
      levelId: '1',
    });
    setDojoDialogGame('two-pointers');
    setDojoDialogGame('vim');
    expect(getDojoDialogState()).toMatchObject({ open: true, gameId: 'vim' });
  });

  it('switches games and levels while open', () => {
    openDojo({ gameId: 'two-pointers' });
    setDojoDialogGame('heap', 'hp-02');
    expect(getDojoDialogState()).toMatchObject({ gameId: 'heap', levelId: 'hp-02' });
    setDojoDialogLevel('hp-03');
    expect(getDojoDialogState().levelId).toBe('hp-03');
  });

  it('keeps problem identity with a level and clears it when switching modules', () => {
    openDojo({
      gameId: 'problem:prep-arrays-two-sum',
      identity: {
        title: 'Two Sum',
        concept: 'Problem Dojo · Easy',
        c1: '#14b8a6',
        c2: '#22c55e',
      },
    });
    setDojoDialogLevel('recognize');
    expect(getDojoDialogState()).toMatchObject({
      gameId: 'problem:prep-arrays-two-sum',
      levelId: 'recognize',
      identity: { title: 'Two Sum' },
    });

    setDojoDialogIdentity({ title: 'Two Sum Dojo', concept: 'Recall lab' });
    expect(getDojoDialogState().identity).toEqual({
      title: 'Two Sum Dojo',
      concept: 'Recall lab',
    });

    setDojoDialogGame('heap');
    expect(getDojoDialogState()).toEqual({ open: true, mode: 'game', gameId: 'heap' });
  });

  it('closes and clears target', () => {
    openDojo({ gameId: 'dijkstra' });
    closeDojo();
    expect(isDojoDialogOpen()).toBe(false);
    expect(getDojoDialogState()).toEqual({ open: false, mode: 'hub' });
  });

  it('re-renders open-flag readers only when the flag flips', () => {
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return useDojoDialogOpen();
    });
    expect(result.current).toBe(false);

    act(() => openDojo({ gameId: 'problem:binary-search' }));
    expect(result.current).toBe(true);
    const afterOpen = renders;

    act(() => {
      setDojoDialogLevel('invariant');
      setDojoDialogLevel('move');
      setDojoDialogIdentity({ title: 'Binary Search' });
    });
    expect(getDojoDialogState()).toMatchObject({
      levelId: 'move',
      identity: { title: 'Binary Search' },
    });
    expect(renders).toBe(afterOpen);

    act(() => closeDojo());
    expect(result.current).toBe(false);
    expect(renders).toBe(afterOpen + 1);
  });

  it('re-renders a field reader only when that field moves', () => {
    openDojo({ gameId: 'heap', levelId: 'hp-01', identity: { title: 'Heap' } });
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return useDojoDialogSelector((dialog) => dialog.identity);
    });
    const identity = result.current;
    expect(identity).toEqual({ title: 'Heap' });

    act(() => setDojoDialogLevel('hp-02'));
    expect(result.current).toBe(identity);
    expect(renders).toBe(1);

    act(() => setDojoDialogIdentity({ title: 'Heap', concept: 'Priority queue' }));
    expect(result.current).toEqual({ title: 'Heap', concept: 'Priority queue' });
    expect(renders).toBe(2);
  });
});
