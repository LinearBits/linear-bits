// @vitest-environment happy-dom
import { describe, expect, it, beforeEach } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import {
  clearPendingProblemDrop,
  consumePendingProblemDrop,
  peekPendingProblemDrop,
  setPendingProblemDrop,
  setPendingCanvasAddition,
  peekPendingCanvasAddition,
  consumePendingCanvasAddition,
  clearPendingCanvasAddition,
} from './pendingProblemDrop';

describe('pendingProblemDrop', () => {
  beforeEach(() => {
    clearPendingProblemDrop();
  });

  it('forgets a pinned card at sign-out, in memory and in sessionStorage', () => {
    setPendingCanvasAddition({ kind: 'article', id: 'two-pointers', title: 'Private' });
    announceAccountStateCleared();
    expect(peekPendingCanvasAddition()).toBeNull();
    expect(sessionStorage.getItem('linear:pending_canvas_addition')).toBeNull();
  });

  it('carries a guest’s pinned card into the account that signs in', () => {
    publishAccountSession({ id: 'guest-1', anonymous: true });
    setPendingCanvasAddition({ kind: 'article', id: 'two-pointers' });
    publishAccountSession({ id: 'ada', anonymous: false });
    expect(peekPendingCanvasAddition()?.id).toBe('two-pointers');
    resetAccountSessionForTests();
  });

  it('stores and consumes a drop for the matching item id', () => {
    setPendingProblemDrop('binary-search', { x: 120, y: 80 });
    expect(peekPendingProblemDrop('binary-search')?.position).toEqual({ x: 120, y: 80 });
    expect(consumePendingProblemDrop('binary-search')).toEqual({ x: 120, y: 80 });
    expect(consumePendingProblemDrop('binary-search')).toBeNull();
  });

  it('ignores consume when item id does not match', () => {
    setPendingProblemDrop('a', { x: 1, y: 2 });
    expect(consumePendingProblemDrop('b')).toBeNull();
    expect(consumePendingProblemDrop('a')).toEqual({ x: 1, y: 2 });
  });

  it('normalizes padded ids and invalid coordinates', () => {
    setPendingProblemDrop(' binary-search ', { x: Number.NaN, y: Number.POSITIVE_INFINITY });
    expect(consumePendingProblemDrop('binary-search')).toEqual({ x: 0, y: 0 });
  });

  it('a blank id clears the pending drop in memory and in sessionStorage', () => {
    setPendingProblemDrop('binary-search', { x: 120, y: 80 });
    setPendingProblemDrop('   ', { x: 1, y: 1 });
    expect(sessionStorage.getItem('linear:pending_canvas_addition')).toBeNull();
    expect(peekPendingCanvasAddition()).toBeNull();
  });

  it('stores and consumes universal canvas additions', () => {
    setPendingCanvasAddition({
      kind: 'scene',
      id: 'two-pointers',
      position: { x: 300, y: 150 },
      title: 'Two Pointers Hall',
    });
    expect(peekPendingCanvasAddition()).toEqual({
      kind: 'scene',
      id: 'two-pointers',
      position: { x: 300, y: 150 },
      title: 'Two Pointers Hall',
    });
    expect(consumePendingCanvasAddition()).toEqual({
      kind: 'scene',
      id: 'two-pointers',
      position: { x: 300, y: 150 },
      title: 'Two Pointers Hall',
    });
    expect(consumePendingCanvasAddition()).toBeNull();
  });

  it('handles bundle additions and clearing', () => {
    setPendingCanvasAddition({
      kind: 'bundle',
      id: 'two-sum',
      topicId: 'two-pointers',
    });
    expect(peekPendingCanvasAddition()?.kind).toBe('bundle');
    clearPendingCanvasAddition();
    expect(peekPendingCanvasAddition()).toBeNull();
  });

  it('persists and restores pending additions via sessionStorage across page reloads', () => {
    setPendingCanvasAddition({
      kind: 'bundle',
      id: 'two-sum-sorted',
      title: 'Two Sum Walk',
      topicId: 'two-pointers',
    });

    // Verify sessionStorage has written the key
    expect(sessionStorage.getItem('linear:pending_canvas_addition')).toBeTruthy();

    // Consume and ensure sessionStorage is wiped clean
    const consumed = consumePendingCanvasAddition();
    expect(consumed?.id).toBe('two-sum-sorted');
    expect(sessionStorage.getItem('linear:pending_canvas_addition')).toBeNull();
  });

  it('restores pending problem drop from sessionStorage', () => {
    sessionStorage.setItem(
      'linear:pending_canvas_addition',
      JSON.stringify({ kind: 'problem', id: 'binary-search', position: { x: 50, y: 100 } }),
    );
    expect(peekPendingProblemDrop('binary-search')?.position).toEqual({ x: 50, y: 100 });
    expect(consumePendingProblemDrop('binary-search')).toEqual({ x: 50, y: 100 });
    expect(sessionStorage.getItem('linear:pending_canvas_addition')).toBeNull();
  });
});
