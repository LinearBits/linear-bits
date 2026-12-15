import { describe, it, expect } from 'vitest';
import { applyMotion, isWalkable } from './vimMotions';

const grid = ['#####', '#.@.#', '#...#', '#####'];

describe('vimMotions', () => {
  it('detects walkable cells', () => {
    expect(isWalkable(grid, 1, 2)).toBe(true);
    expect(isWalkable(grid, 0, 0)).toBe(false);
  });

  it('moves with h/j/k/l', () => {
    expect(applyMotion(grid, [1, 2], { kind: 'l', count: 1 })).toEqual([1, 3]);
    expect(applyMotion(grid, [1, 2], { kind: 'j', count: 1 })).toEqual([2, 2]);
  });

  it('blocks wall collision', () => {
    expect(applyMotion(grid, [1, 1], { kind: 'h', count: 1 })).toBeNull();
  });

  it('jumps with $ to end of line', () => {
    expect(applyMotion(grid, [2, 2], { kind: '$', count: 1 })).toEqual([2, 3]);
  });

  it('honours a count on gg and $ instead of echoing it and ignoring it', () => {
    const tall = ['#####', '#...#', '#...#', '#...#', '#####'];
    // 3gg is line 3, like 3G — not the top of the grid.
    expect(applyMotion(tall, [3, 2], { kind: 'gg', count: 3 })).toEqual([2, 2]);
    expect(applyMotion(tall, [3, 2], { kind: 'gg', count: 1 })).toEqual([1, 1]);
    // 2$ is the end of the next line.
    expect(applyMotion(tall, [1, 1], { kind: '$', count: 2 })).toEqual([2, 3]);
    // Past the last line the motion fails, as Vim's does.
    expect(applyMotion(tall, [2, 1], { kind: '$', count: 9 })).toBeNull();
  });

  it('finds character with f', () => {
    const g = ['######', '#..x.#', '######'];
    expect(applyMotion(g, [1, 1], { kind: 'f', count: 1, char: 'x' })).toEqual([1, 3]);
  });

  it('stops before the counted occurrence with t and T', () => {
    const g = ['#########', '#.x..x..#', '#########'];
    expect(applyMotion(g, [1, 1], { kind: 't', count: 1, char: 'x' })).toEqual([1, 1]);
    expect(applyMotion(g, [1, 1], { kind: 't', count: 2, char: 'x' })).toEqual([1, 4]);
    expect(applyMotion(g, [1, 7], { kind: 'T', count: 2, char: 'x' })).toEqual([1, 3]);
    expect(applyMotion(g, [1, 1], { kind: 't', count: 3, char: 'x' })).toBeNull();
  });

  it('word motion w jumps gap', () => {
    const g = ['##########', '#.@..##....#', '##########'];
    expect(applyMotion(g, [1, 2], { kind: 'w', count: 1 })).toEqual([1, 7]);
  });
});
