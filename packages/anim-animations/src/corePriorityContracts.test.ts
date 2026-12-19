import { expect, it } from 'vitest';
import { binarySearchPlugin } from './binary-search';
import { binarySearchRecursivePlugin } from './binary-search-recursive';
import { unionFindPlugin } from './union-find';
import { nQueensPlugin } from './n-queens';

it('returns the two authored Union-Find MST results', () => {
  const expected = [
    'MST 16: [0,1,2] [1,2,3] [1,4,5] [0,3,6]',
    'MST 13: [1,2,1] [1,3,2] [3,4,2] [0,2,3] [2,5,5]',
  ];
  for (const [index, answer] of expected.entries()) {
    const input = unionFindPlugin.inputs[index]!;
    expect(unionFindPlugin.verdict?.(unionFindPlugin.record(input.value)).label).toBe(answer);
  }
});

it('returns the authored hit index and -1 miss for both binary search implementations', () => {
  for (const plugin of [binarySearchPlugin, binarySearchRecursivePlugin]) {
    for (const [index, answer] of [5, -1].entries()) {
      const input = plugin.inputs[index]!;
      const frames = plugin.record(input.value);
      expect(
        frames[frames.length - 1]?.state.found ?? -1,
        `${plugin.meta.id} case ${index + 1}`,
      ).toBe(answer);
    }
  }
});

it('returns both authored N-Queens boards and rejects n=3', () => {
  for (const [index, answer] of [
    [1, 3, 0, 2],
    [1, 3, 5, 0, 2, 4],
  ].entries()) {
    const input = nQueensPlugin.inputs[index]!;
    const frames = nQueensPlugin.record(input.value);
    expect(frames[frames.length - 1]?.state.queens).toEqual(answer);
  }
  const impossible = nQueensPlugin.record(nQueensPlugin.inputs[2]!.value);
  expect(impossible[impossible.length - 1]?.state.solved).toBe(false);
});
