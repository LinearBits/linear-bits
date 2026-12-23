/**
 * @vitest-environment happy-dom
 */
import { createElement, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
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
  let runtime: AppRuntime;
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(RuntimeProvider, { runtime, children });

  beforeEach(() => {
    runtime = createAppRuntime();
    resetDojoDialogForTests(runtime);
    window.history.replaceState(null, '', '/learn/studio?item=two-sum');
  });

  afterEach(() => {
    resetDojoDialogForTests(runtime);
  });

  it('reopens the game and level a refreshed URL names', () => {
    window.history.replaceState(null, '', '/learn/studio?item=two-sum&game=vim&level=v3');
    renderHook(() => useDojoDialogUrlSync(), { wrapper });
    expect(getDojoDialogState(runtime)).toMatchObject({ open: true, gameId: 'vim', levelId: 'v3' });
  });

  it('writes the open game and its level, and clears both on close', () => {
    renderHook(() => useDojoDialogUrlSync(), { wrapper });

    act(() => openDojo({ gameId: 'vim' }, runtime));
    expect(query().get('game')).toBe('vim');
    expect(query().get('item')).toBe('two-sum');

    act(() => setDojoDialogLevel('v2', runtime));
    expect(query().get('level')).toBe('v2');

    act(() => closeDojo(runtime));
    expect(window.location.search).toBe('?item=two-sum');
  });

  it('closes the dialog when Back leaves the game entry', () => {
    renderHook(() => useDojoDialogUrlSync(), { wrapper });
    act(() => openDojo({ gameId: 'vim' }, runtime));

    act(() => {
      window.history.replaceState(window.history.state, '', '/learn/studio?item=two-sum');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(getDojoDialogState(runtime).open).toBe(false);
  });

  it('leaves the hub to its hash routes and drops a carried-in ?game', () => {
    window.history.replaceState(null, '', '/learn/dojo?game=vim#g/chess');
    renderHook(() => useDojoDialogUrlSync(), { wrapper });

    expect(getDojoDialogState(runtime).open).toBe(false);
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('#g/chess');

    act(() => openDojo({ gameId: 'chess' }, runtime));
    expect(query().get('game')).toBeNull();
  });

  it('leaves the live hub game and its identity intact while its level hash changes', () => {
    window.history.replaceState(null, '', '/learn/dojo#g/problem-arcade%3Atwo-sum-sorted/arcade-1');
    renderHook(() => useDojoDialogUrlSync(), { wrapper });
    const gameId = 'problem-arcade:two-sum-sorted';
    const identity = { title: 'Two Sum II' };
    act(() => openDojo({ gameId, levelId: 'arcade-1', identity }, runtime));
    const changes: boolean[] = [];
    const unsubscribe = subscribeDojoDialog(
      () => changes.push(getDojoDialogState(runtime).open),
      runtime,
    );
    try {
      act(() => {
        setDojoDialogLevel('arcade-2', runtime);
        replaceAppUrl('/learn/dojo#g/problem-arcade%3Atwo-sum-sorted/arcade-2');
      });
      expect(changes).toEqual([true]);
      expect(getDojoDialogState(runtime)).toMatchObject({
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
    renderHook(() => useDojoDialogUrlSync(), { wrapper });
    const gameId = 'problem-arcade:two-sum-sorted';
    const identity = { title: 'Two Sum II' };
    act(() => openDojo({ gameId, levelId: 'arcade-1', identity }, runtime));
    act(() =>
      replaceAppUrl(
        '/learn/studio?item=two-sum&game=problem-arcade%3Atwo-sum-sorted&level=arcade-2',
      ),
    );
    expect(getDojoDialogState(runtime)).toMatchObject({
      open: true,
      gameId,
      levelId: 'arcade-2',
      identity,
    });
  });
});
