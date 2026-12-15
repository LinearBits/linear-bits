import { describe, expect, it } from 'vitest';
import { layoutPrefixTree } from './prefixTreeLayout';

// root ─ c ─ a ─ t
//      └ a ─ n
//          └ d
const TREE = [
  { children: { c: 1, a: 4 } },
  { children: { a: 2 } },
  { children: { t: 3 } },
  { children: {} },
  { children: { n: 5, d: 6 } },
  { children: {} },
  { children: {} },
];

describe('layoutPrefixTree', () => {
  it('gives a lone root one row at depth zero', () => {
    const layout = layoutPrefixTree([{ children: {} }], 'insertion');
    expect(layout.placed).toEqual([{ index: 0, depth: 0, row: 0 }]);
    expect(layout).toMatchObject({ rows: 1, depth: 0 });
  });

  it('keeps inserted order, one row per leaf, parents centred on their children', () => {
    const layout = layoutPrefixTree(TREE, 'insertion');
    expect(layout.placed).toEqual([
      { index: 3, depth: 3, row: 0 },
      { index: 2, depth: 2, row: 0 },
      { index: 1, depth: 1, row: 0 },
      { index: 5, depth: 2, row: 1 },
      { index: 6, depth: 2, row: 2 },
      { index: 4, depth: 1, row: 1.5 },
      { index: 0, depth: 0, row: 0.75 },
    ]);
    expect(layout).toMatchObject({ rows: 3, depth: 3 });
    expect(layout.byIndex.get(4)).toBe(layout.placed[5]);
  });

  it('sorts children by letter when asked', () => {
    const rows = (order: 'alphabetical' | 'insertion') =>
      Object.fromEntries(
        layoutPrefixTree(TREE, order).placed.map((node) => [node.index, node.row]),
      );
    expect(rows('alphabetical')).toEqual({ 0: 1.25, 1: 2, 2: 2, 3: 2, 4: 0.5, 5: 1, 6: 0 });
  });
});
