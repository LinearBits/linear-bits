import { describe, expect, it } from 'vitest';
import { twoSumSortedPlugin } from './index';

describe('two-sum-sorted example output', () => {
  it('shows the returned 1-based pair or null for every sample', () => {
    const expected = new Map([
      ['hit', '[1, 2]'],
      ['mid', '[3, 4]'],
      ['miss', 'null'],
      ['twins', '[2, 3]'],
      ['self', 'null'],
    ]);

    for (const input of twoSumSortedPlugin.inputs) {
      expect(twoSumSortedPlugin.verdict?.(twoSumSortedPlugin.record(input.value))).toEqual({
        ok: true,
        label: expected.get(input.id),
      });
    }
  });
});
