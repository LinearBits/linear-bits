import { describe, expect, it } from 'vitest';
import type { Frame, Player } from '@/core';
import {
  buildFrameContextValue,
  diffFrameStates,
  EMPTY_FRAME,
  frameChangedFromPrevious,
} from './frameDiff';

const player = { index: 0 } as Player;

describe('buildFrameContextValue', () => {
  it('uses EMPTY_FRAME when frames are empty (standalone canvas)', () => {
    const value = buildFrameContextValue([], player, undefined);
    expect(value.frame).toBe(EMPTY_FRAME);
    expect(value.changedKeys).toEqual([]);
  });

  it('diffs consecutive frame states', () => {
    const frames: Frame[] = [
      { move: { type: 'a', note: '', caption: '' }, state: { x: 1 } },
      { move: { type: 'b', note: '', caption: '' }, state: { x: 2 } },
    ];
    const value = buildFrameContextValue(frames, { ...player, index: 1 }, frames[1]);
    expect(value.changedKeys).toEqual(['x']);
  });

  it('detects caption or state delta via frameChangedFromPrevious', () => {
    const a: Frame = { move: { type: 'a', note: 'n1', caption: 'c1' }, state: { x: 1 } };
    const b: Frame = { move: { type: 'b', note: 'n2', caption: 'c1' }, state: { x: 1 } };
    const c: Frame = { move: { type: 'c', note: 'n2', caption: 'c1' }, state: { x: 2 } };
    expect(frameChangedFromPrevious(a, b)).toBe(true);
    expect(frameChangedFromPrevious(b, c)).toBe(true);
    expect(frameChangedFromPrevious(b, { ...b })).toBe(false);
  });

  it('handles cyclic state values as changed instead of throwing', () => {
    const prev: Record<string, unknown> = {};
    prev.self = prev;
    const cur: Record<string, unknown> = {};
    cur.self = cur;
    expect(diffFrameStates(prev, cur)).toEqual(['self']);
  });

  it('treats a reference shared by sibling slots as unchanged', () => {
    const cellA = { v: 1 };
    const cellB = { v: 1 };
    expect(diffFrameStates({ row: [cellA, cellA] }, { row: [cellB, cellB] })).toEqual([]);
  });
});
