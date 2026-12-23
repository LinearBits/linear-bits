/**
 * @vitest-environment happy-dom
 */
import { createElement, type ReactNode } from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';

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
  let runtime: AppRuntime;
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(RuntimeProvider, { runtime, children });

  beforeEach(() => {
    runtime = createAppRuntime();
    resetDojoDialogForTests(runtime);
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
    openDojo({ gameId: 'heap' }, runtime);
    closeDojo(runtime);
    openDojo({ gameId: 'two-pointers' }, runtime);

    markDojoGameStarted('two-pointers', runtime);
    markDojoGameStarted('two-pointers', runtime);
    setDojoDialogLevel('tp-02', runtime);
    markDojoGameStarted('two-pointers', runtime);
    await expectStarted(['two-pointers']);
  });

  it('counts once per open, again after a switch or a reopen, and Vim too', async () => {
    // Each play settles before the next: overlapping first imports of a mocked
    // module can resolve to the real one under Vitest.
    markDojoGameStarted('heap', runtime);
    openDojo({ gameId: 'heap' }, runtime);
    markDojoGameStarted('vim', runtime);
    markDojoGameStarted('heap', runtime);
    await expectStarted(['heap']);
    setDojoDialogGame('vim', undefined, undefined, runtime);
    markDojoGameStarted('vim', runtime);
    await expectStarted(['heap', 'vim']);
    closeDojo(runtime);
    markDojoGameStarted('vim', runtime);
    openDojo({ gameId: 'vim' }, runtime);
    markDojoGameStarted('vim', runtime);
    await expectStarted(['heap', 'vim', 'vim']);
  });

  it('opens a game and ignores hub-only open calls', () => {
    openDojo(undefined, runtime);
    expect(isDojoDialogOpen(runtime)).toBe(false);

    openDojo({ gameId: 'two-pointers', levelId: 'tp-01' }, runtime);
    expect(getDojoDialogState(runtime)).toMatchObject({
      open: true,
      mode: 'game',
      gameId: 'two-pointers',
      levelId: 'tp-01',
    });
    expect(isDojoDialogGameSession('two-pointers', runtime)).toBe(true);
    expect(isDojoDialogGameSession('vim', runtime)).toBe(false);
  });

  it('opens Vim in the same dialog store as every other game', () => {
    openDojo({ gameId: 'vim', levelId: '1' }, runtime);
    expect(getDojoDialogState(runtime)).toMatchObject({
      open: true,
      mode: 'game',
      gameId: 'vim',
      levelId: '1',
    });
    setDojoDialogGame('two-pointers', undefined, undefined, runtime);
    setDojoDialogGame('vim', undefined, undefined, runtime);
    expect(getDojoDialogState(runtime)).toMatchObject({ open: true, gameId: 'vim' });
  });

  it('switches games and levels while open', () => {
    openDojo({ gameId: 'two-pointers' }, runtime);
    setDojoDialogGame('heap', 'hp-02', undefined, runtime);
    expect(getDojoDialogState(runtime)).toMatchObject({ gameId: 'heap', levelId: 'hp-02' });
    setDojoDialogLevel('hp-03', runtime);
    expect(getDojoDialogState(runtime).levelId).toBe('hp-03');
  });

  it('keeps problem identity with a level and clears it when switching modules', () => {
    openDojo(
      {
        gameId: 'problem:prep-arrays-two-sum',
        identity: {
          title: 'Two Sum',
          concept: 'Problem Dojo · Easy',
          c1: '#14b8a6',
          c2: '#22c55e',
        },
      },
      runtime,
    );
    setDojoDialogLevel('recognize', runtime);
    expect(getDojoDialogState(runtime)).toMatchObject({
      gameId: 'problem:prep-arrays-two-sum',
      levelId: 'recognize',
      identity: { title: 'Two Sum' },
    });

    setDojoDialogIdentity({ title: 'Two Sum Dojo', concept: 'Recall lab' }, runtime);
    expect(getDojoDialogState(runtime).identity).toEqual({
      title: 'Two Sum Dojo',
      concept: 'Recall lab',
    });

    setDojoDialogGame('heap', undefined, undefined, runtime);
    expect(getDojoDialogState(runtime)).toEqual({ open: true, mode: 'game', gameId: 'heap' });
  });

  it('closes and clears target', () => {
    openDojo({ gameId: 'dijkstra' }, runtime);
    closeDojo(runtime);
    expect(isDojoDialogOpen(runtime)).toBe(false);
    expect(getDojoDialogState(runtime)).toEqual({ open: false, mode: 'hub' });
  });

  it('re-renders open-flag readers only when the flag flips', () => {
    let renders = 0;
    const { result } = renderHook(
      () => {
        renders += 1;
        return useDojoDialogOpen();
      },
      { wrapper },
    );
    expect(result.current).toBe(false);

    act(() => openDojo({ gameId: 'problem:binary-search' }, runtime));
    expect(result.current).toBe(true);
    const afterOpen = renders;

    act(() => {
      setDojoDialogLevel('invariant', runtime);
      setDojoDialogLevel('move', runtime);
      setDojoDialogIdentity({ title: 'Binary Search' }, runtime);
    });
    expect(getDojoDialogState(runtime)).toMatchObject({
      levelId: 'move',
      identity: { title: 'Binary Search' },
    });
    expect(renders).toBe(afterOpen);

    act(() => closeDojo(runtime));
    expect(result.current).toBe(false);
    expect(renders).toBe(afterOpen + 1);
  });

  it('re-renders a field reader only when that field moves', () => {
    openDojo({ gameId: 'heap', levelId: 'hp-01', identity: { title: 'Heap' } }, runtime);
    let renders = 0;
    const { result } = renderHook(
      () => {
        renders += 1;
        return useDojoDialogSelector((dialog) => dialog.identity);
      },
      { wrapper },
    );
    const identity = result.current;
    expect(identity).toEqual({ title: 'Heap' });

    act(() => setDojoDialogLevel('hp-02', runtime));
    expect(result.current).toBe(identity);
    expect(renders).toBe(1);

    act(() => setDojoDialogIdentity({ title: 'Heap', concept: 'Priority queue' }, runtime));
    expect(result.current).toEqual({ title: 'Heap', concept: 'Priority queue' });
    expect(renders).toBe(2);
  });
});
