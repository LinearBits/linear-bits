import { describe, expect, it } from 'vitest';
import {
  boardProgress,
  linkedNeighbours,
  nextInOrder,
  nextOpen,
  pinnedNotes,
  readingOrderIds,
} from './ideaBoardNavigation';

const note = (
  id: string,
  x: number,
  y: number,
  extra: { sectionId?: string | null; meta?: Record<string, number> } = {},
) => ({ id, x, y, sectionId: extra.sectionId ?? null, meta: extra.meta ?? {} });

describe('ideaBoardNavigation', () => {
  it('orders pins by the time they were pinned', () => {
    const notes = [
      note('late', 0, 0, { meta: { pin: 300 } }),
      note('none', 0, 0),
      note('early', 0, 0, { meta: { pin: 100 } }),
      note('bad', 0, 0, { meta: { pin: Number.NaN } }),
    ];
    expect(pinnedNotes(notes).map((item) => item.id)).toEqual(['early', 'late']);
  });

  it('reads sections first, row by row, then loose cards', () => {
    const sections = [
      { id: 'right', x: 600, y: 0 },
      { id: 'left', x: 0, y: 10 },
      { id: 'lower', x: 0, y: 500 },
    ];
    const notes = [
      note('loose-b', 900, 300),
      note('loose-a', 100, 290),
      note('r1', 620, 20, { sectionId: 'right' }),
      note('l2', 260, 44, { sectionId: 'left' }), // same row as l1 (within 24px)
      note('l1', 20, 30, { sectionId: 'left' }),
      note('l3', 20, 120, { sectionId: 'left' }),
      note('orphan', 50, 50, { sectionId: 'gone' }),
      note('low', 30, 520, { sectionId: 'lower' }),
    ];
    // 'left' (y 10) and 'right' (y 0) share a row, so left-to-right wins.
    expect(readingOrderIds(notes, sections)).toEqual([
      'l1',
      'l2',
      'l3',
      'r1',
      'low',
      'orphan',
      'loose-a',
      'loose-b',
    ]);
  });

  it('steps through an order and wraps at both ends', () => {
    const ids = ['a', 'b', 'c'];
    expect(nextInOrder(ids, 'a', 1)).toBe('b');
    expect(nextInOrder(ids, 'c', 1)).toBe('a');
    expect(nextInOrder(ids, 'a', -1)).toBe('c');
    expect(nextInOrder(ids, null, 1)).toBe('a');
    expect(nextInOrder(ids, null, -1)).toBe('c');
    expect(nextInOrder(ids, 'missing', 1)).toBe('a');
    expect(nextInOrder([], 'a', 1)).toBeNull();
  });

  it('lists linked neighbours in a stable order', () => {
    const links = [
      { source: 'a', target: 'z' },
      { source: 'a', target: 'b' },
      { source: 'q', target: 'a' },
      { source: 'a', target: 'a' },
      { source: 'a', target: 'b' },
    ];
    expect(linkedNeighbours(links, 'a')).toEqual({ out: ['b', 'z'], in: ['q'] });
    expect(linkedNeighbours(links, 'b')).toEqual({ out: [], in: ['a'] });
  });

  it('finds the next unfinished card after the current one, wrapping', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const status = new Map([
      ['a', 'open' as const],
      ['b', 'done' as const],
      ['c', 'done' as const],
      ['d', 'working' as const],
    ]);
    expect(nextOpen(ids, status, 'a')).toBe('d');
    expect(nextOpen(ids, status, 'd')).toBe('a');
    expect(nextOpen(ids, status, null)).toBe('a');
    status.set('a', 'done');
    expect(nextOpen(ids, status, 'd')).toBeNull();
    expect(nextOpen(ids, (id) => (id === 'c' ? 'open' : 'done'), 'd')).toBe('c');
  });

  it('counts progress without tool cards', () => {
    expect(
      boardProgress([
        { kind: 'idea', status: 'done' },
        { kind: 'question', status: 'open' },
        { kind: 'tool', status: 'open' },
        { kind: 'interview', status: 'done' },
      ]),
    ).toEqual({ done: 1, total: 2 });
  });
});
