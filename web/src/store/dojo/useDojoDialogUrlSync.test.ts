/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import {
  closeDojo,
  getDojoDialogState,
  openDojo,
  resetDojoDialogForTests,
  setDojoDialogLevel,
  subscribeDojoDialog,
} from './dojoDialogStore';
import { useDojoDialogUrlSync } from './useDojoDialogUrlSync';

function query(): URLSearchParams {
  return new URLSearchParams(window.location.search);
}

describe('useDojoDialogUrlSync', () => {
  beforeEach(() => {
    resetDojoDialogForTests();
    window.history.replaceState(null, '', '/learn/studio?item=two-sum');
  });

  afterEach(() => {
    resetDojoDialogForTests();
  });

  it('reopens the game and level a refreshed URL names', () => {
    window.history.replaceState(null, '', '/learn/studio?item=two-sum&game=vim&level=v3');
    renderHook(() => useDojoDialogUrlSync());
    expect(getDojoDialogState()).toMatchObject({ open: true, gameId: 'vim', levelId: 'v3' });
  });

  it('writes the open game and its level, and clears both on close', () => {
    renderHook(() => useDojoDialogUrlSync());

    act(() => openDojo({ gameId: 'vim' }));
    expect(query().get('game')).toBe('vim');
    expect(query().get('item')).toBe('two-sum');

    act(() => setDojoDialogLevel('v2'));
    expect(query().get('level')).toBe('v2');

    act(() => closeDojo());
    expect(window.location.search).toBe('?item=two-sum');
  });

  it('closes the dialog when Back leaves the game entry', () => {
    renderHook(() => useDojoDialogUrlSync());
    act(() => openDojo({ gameId: 'vim' }));

    act(() => {
      window.history.replaceState(window.history.state, '', '/learn/studio?item=two-sum');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(getDojoDialogState().open).toBe(false);
  });

  it('leaves the hub to its hash routes and drops a carried-in ?game', () => {
    window.history.replaceState(null, '', '/learn/dojo?game=vim#g/chess');
    renderHook(() => useDojoDialogUrlSync());

    expect(getDojoDialogState().open).toBe(false);
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('#g/chess');

    act(() => openDojo({ gameId: 'chess' }));
    expect(query().get('game')).toBeNull();
  });

  it('leaves the live hub game and its identity intact while its level hash changes', () => {
    window.history.replaceState(null, '', '/learn/dojo#g/problem-arcade%3Atwo-sum-sorted/arcade-1');
    renderHook(() => useDojoDialogUrlSync());
    const gameId = 'problem-arcade:two-sum-sorted';
    const identity = { title: 'Two Sum II' };
    act(() => openDojo({ gameId, levelId: 'arcade-1', identity }));
    const changes: boolean[] = [];
    const unsubscribe = subscribeDojoDialog(() => changes.push(getDojoDialogState().open));
    try {
      act(() => {
        setDojoDialogLevel('arcade-2');
        replaceAppUrl('/learn/dojo#g/problem-arcade%3Atwo-sum-sorted/arcade-2');
      });
      expect(changes).toEqual([true]);
      expect(getDojoDialogState()).toMatchObject({
        open: true,
        gameId,
        levelId: 'arcade-2',
        identity,
      });
    } finally {
      unsubscribe();
    }
  });

  it('keeps the game identity when navigating to another off-hub level', () => {
    renderHook(() => useDojoDialogUrlSync());
    const gameId = 'problem-arcade:two-sum-sorted';
    const identity = { title: 'Two Sum II' };
    act(() => openDojo({ gameId, levelId: 'arcade-1', identity }));
    act(() =>
      replaceAppUrl(
        '/learn/studio?item=two-sum&game=problem-arcade%3Atwo-sum-sorted&level=arcade-2',
      ),
    );
    expect(getDojoDialogState()).toMatchObject({
      open: true,
      gameId,
      levelId: 'arcade-2',
      identity,
    });
  });
});
