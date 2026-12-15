import { describe, expect, it } from 'vitest';
import { derivePrivateCase } from '../../../scripts/private-case-families';
import { loadRunnerCompatibilityPlugins } from '../../../scripts/runnerCompatibilityCorpus.mts';
import { curatedPlugins } from '@/plugins';

describe('derivePrivateCase', () => {
  it('bijectively relabels graph vertices and aligned fields', () => {
    const source = {
      adj: [[1], [0, 2], [1]],
      pos: [
        [0, 0],
        [1, 0],
        [2, 0],
      ],
      start: 0,
    };
    const result = derivePrivateCase('imp-0-01-bfs-shortest-reach', [
      { id: 'sample', value: source },
    ]);

    expect(result).toMatchObject({
      ok: true,
      candidate: {
        family: 'graph-label-rotation',
        input: {
          adj: [[2], [2], [1, 0]],
          pos: [
            [2, 0],
            [0, 0],
            [1, 0],
          ],
          start: 1,
        },
      },
    });
    expect(source).toEqual({
      adj: [[1], [0, 2], [1]],
      pos: [
        [0, 0],
        [1, 0],
        [2, 0],
      ],
      start: 0,
    });
  });

  it('scales tree values and value references without changing its shape', () => {
    const result = derivePrivateCase('prep-trees-find-distance-of-two-nodes', [
      { id: 'sample', value: { tree: [4, 2, 6, null, 3], p: 2, q: 6 } },
    ]);

    expect(result).toMatchObject({
      ok: true,
      candidate: {
        family: 'tree-value-scale',
        input: { tree: [8, 4, 12, null, 6], p: 4, q: 12 },
      },
    });
  });

  it('scales a tree path-sum target with every node value', () => {
    const result = derivePrivateCase('prep-trees-path-sum-to-k', [
      { id: 'sample', value: { tree: [5, 4, 8], k: 9 } },
    ]);

    expect(result).toMatchObject({
      ok: true,
      candidate: { input: { tree: [10, 8, 16], k: 18 } },
    });
  });

  it('rotates a constrained sequence without changing its multiset', () => {
    const result = derivePrivateCase('imp-52-missing-number', [
      { id: 'sample', value: { nums: [3, 0, 1] } },
    ]);

    expect(result).toMatchObject({
      ok: true,
      candidate: { family: 'sequence-rotation', input: { nums: [0, 1, 3] } },
    });
  });

  it('uses a monotone alphabet shift across related string fields', () => {
    const result = derivePrivateCase('prep-strings-is-anagram', [
      { id: 'sample', value: { s: 'anagram', t: 'nagaram' } },
    ]);

    expect(result).toMatchObject({
      ok: true,
      candidate: {
        family: 'alphabet-shift',
        input: { s: 'bobhsbn', t: 'obhbsbn' },
      },
    });
  });

  it('transposes binary matrices without changing their value domain', () => {
    const result = derivePrivateCase('imp-71-maximal-square', [
      {
        id: 'sample',
        value: {
          matrix: [
            [1, 0, 1],
            [1, 1, 0],
          ],
        },
      },
    ]);

    expect(result).toMatchObject({
      ok: true,
      candidate: {
        family: 'matrix-transpose',
        input: {
          matrix: [
            [1, 1],
            [0, 1],
            [1, 0],
          ],
        },
      },
    });
  });

  it('translates every interval endpoint by the same constant', () => {
    const result = derivePrivateCase('prep-intervals-insert-interval', [
      {
        id: 'sample',
        value: {
          ins: [
            [1, 3],
            [6, 9],
          ],
          x: [2, 5],
        },
      },
    ]);

    expect(result).toMatchObject({
      ok: true,
      candidate: {
        family: 'interval-translation',
        input: {
          ins: [
            [12, 14],
            [17, 20],
          ],
          x: [13, 16],
        },
      },
    });
  });

  it('skips a derivation that is identical to another published sample', () => {
    const result = derivePrivateCase('prep-math-fibonacci-number', [
      { id: 'first', value: { n: 5 } },
      { id: 'second', value: { n: 6 } },
    ]);

    expect(result).toMatchObject({
      ok: true,
      candidate: { family: 'scalar-step', from: 'second', input: { n: 7 } },
    });
  });

  it('keeps a problem-specific derivation exclusive and inside its answer-set bound', () => {
    // Seven sorted values have 17 balanced BSTs, too many to enumerate privately; the
    // shared numeric-scale fallback must not take that sample either.
    const result = derivePrivateCase('prep-trees-convert-sorted-linked-list-to-bst', [
      { id: 'long', value: { list: [1, 2, 3, 4, 5, 6, 7] } },
      { id: 'short', value: { list: [-10, -3, 0, 5, 9] } },
    ]);

    expect(result).toMatchObject({
      ok: true,
      candidate: {
        family: 'numeric-scale',
        from: 'short',
        input: { list: [-20, -6, 0, 10, 18] },
      },
    });
  });

  it('grows an even split sum only while its maximal split stays unique', () => {
    // 16 splits into both {2,4,10} and {2,6,8}; 7 is odd; 12 = 2+4+6 grows to 20.
    const result = derivePrivateCase('prep-math-maximum-split-of-positive-even-integers', [
      { id: 'tie', value: { finalSum: 16 } },
      { id: 'odd', value: { finalSum: 7 } },
      { id: 'exact', value: { finalSum: 12 } },
    ]);

    expect(result).toMatchObject({
      ok: true,
      candidate: { family: 'scalar-step', from: 'exact', input: { finalSum: 20 } },
    });
  });

  it('declines values whose constraints are not covered by a family', () => {
    expect(derivePrivateCase('unknown', [{ id: 'sample', value: { enabled: true } }])).toEqual({
      ok: false,
      reason: 'scalar-step structural guard declined',
    });
  });

  // Loads every published runner plugin; under a busy --changed suite the
  // default 10s budget races transform contention rather than the assertion.
  it('covers every authoritative published runner plugin and no predicate-only plugin', async () => {
    // Families derive from simulator inputs, which the sync imported/prep lists do not carry.
    const curatedIds = new Set(curatedPlugins.map((plugin) => plugin.meta.id));
    const plugins = (await loadRunnerCompatibilityPlugins()).filter(
      (plugin) => !curatedIds.has(plugin.meta.id),
    );
    const authoritative = plugins.filter((plugin) =>
      (plugin.runnerCases ?? []).some((runnerCase) => runnerCase.comparator.kind !== 'predicate'),
    );
    const predicateOnly = plugins.filter(
      (plugin) =>
        (plugin.runnerCases ?? []).length > 0 &&
        plugin.runnerCases!.every((runnerCase) => runnerCase.comparator.kind === 'predicate'),
    );

    expect(authoritative).toHaveLength(363);
    expect(predicateOnly).toHaveLength(9);
    const failures = authoritative.flatMap((plugin) => {
      const result = derivePrivateCase(
        plugin.meta.id,
        (plugin.inputs ?? []).map((input) => ({ id: input.id, value: input.value })),
      );
      return result.ok ? [] : [`${plugin.meta.id}: ${result.reason}`];
    });
    expect(failures).toEqual([]);
  }, 30_000);
});
