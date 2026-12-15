import { describe, expect, it } from 'vitest';
import type { Edge } from '@xyflow/react';
import {
  effectChainOrder,
  stackFrames,
  transformFramesForGraph,
  sanitizeEffectFrames,
  MAX_EFFECT_FRAMES,
} from './trace';
import type { Frame } from '@/core/types';

const edge = (source: string, target: string): Edge => ({
  id: `${source}-${target}`,
  source,
  target,
});

describe('effectChainOrder', () => {
  it('topologically orders a branching (diamond) effect graph', () => {
    // a → b, a → c, b → d, c → d : d must come after BOTH b and c, not after only the
    // first-recorded successor (the pre-fix single-successor map dropped a→c / put d early).
    const nodeIds = new Set(['a', 'b', 'c', 'd']);
    const edges = [edge('a', 'b'), edge('a', 'c'), edge('b', 'd'), edge('c', 'd')];
    const order = effectChainOrder(nodeIds, edges, () => true);
    expect(order).toEqual(['a', 'b', 'c', 'd']);
    expect(order.indexOf('d')).toBeGreaterThan(order.indexOf('b'));
    expect(order.indexOf('d')).toBeGreaterThan(order.indexOf('c'));
  });

  it('keeps every source→successor edge when a node fans out to two targets', () => {
    // a fans out to b and c; the buggy map recorded only a→b, so c was appended last.
    const order = effectChainOrder(
      new Set(['a', 'b', 'c']),
      [edge('a', 'b'), edge('a', 'c')],
      () => true,
    );
    expect(order[0]).toBe('a');
    expect(order.slice(1).sort()).toEqual(['b', 'c']);
  });
});

describe('stackFrames', () => {
  it('interleaves two frame lanes', () => {
    const a: Frame[] = [{ move: { type: 'A', note: '', caption: 'a1' }, state: 1 }];
    const b: Frame[] = [{ move: { type: 'B', note: '', caption: 'b1' }, state: 2 }];
    const out = stackFrames([a, b]);
    expect(out).toHaveLength(2);
    expect(out[0]!.move.type).toBe('A');
    expect(out[1]!.move.type).toBe('B');
  });
});

describe('sanitizeEffectFrames', () => {
  const base: Frame[] = [
    { move: { type: 'step', note: '', caption: 's1' }, state: 0 },
    { move: { type: 'step', note: '', caption: 's2' }, state: 1 },
  ];

  it('falls back when result is empty', () => {
    expect(sanitizeEffectFrames([], base)).toBe(base);
  });

  it('clamps oversized arrays', () => {
    const huge = Array.from({ length: MAX_EFFECT_FRAMES + 10 }, (_, i) => ({
      move: { type: 'x', note: '', caption: String(i) },
      state: i,
    }));
    const out = sanitizeEffectFrames(huge, base);
    expect(out).toHaveLength(MAX_EFFECT_FRAMES);
  });
});

describe('transformFramesForGraph', () => {
  const base: Frame[] = [
    { move: { type: 'step', note: '', caption: 's1' }, state: 0 },
    { move: { type: 'step', note: '', caption: 's2' }, state: 1 },
  ];

  it('stacks independent effect chains in parallel', () => {
    const nodes = [
      { id: 'e1', type: 'effect', data: { effectId: 'reverse' }, position: { x: 0, y: 0 } },
      { id: 'e2', type: 'effect', data: { effectId: 'reverse' }, position: { x: 200, y: 0 } },
    ];
    const out = transformFramesForGraph(base, nodes, []);
    expect(out).toHaveLength(4);
  });

  it('falls back to base frames when an effect returns empty', () => {
    // `late` with skip >= length yields [] — guard must not pass total=0 to the player.
    const nodes = [
      {
        id: 'e1',
        type: 'effect',
        data: { effectId: 'late', effectData: { skip: 99 } },
        position: { x: 0, y: 0 },
      },
    ];
    const out = transformFramesForGraph(base, nodes, []);
    expect(out).toEqual(base);
    expect(out.length).toBeGreaterThan(0);
  });
});
