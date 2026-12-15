import { describe, expect, it } from 'vitest';
import type { ProblemPlugin } from '@/core/types';
import { loadRunnerCompatibilityPlugins } from '../../scripts/runnerCompatibilityCorpus.mts';

/**
 * Binary-tree samples are drawn in heap order (children of i at 2i+1 / 2i+2)
 * but the judge harness builds them in level order, where a null child takes
 * no slot. An array with interior nulls can therefore animate one tree while
 * the judge tests another — the expectation then describes a tree the learner
 * never saw. Every sample must read as the same tree both ways.
 *
 * N-ary samples are exempt: the harness wires those in heap order too. So are
 * simulators that already convert level order to heap slots before drawing
 * (list them below) — any array animates the judged tree there.
 */
const LEVEL_ORDER_SIMULATORS: ReadonlySet<string> = new Set(['prep-trees-get-diameter']);

type Tree = { value: unknown; left: Tree; right: Tree } | null;

function heapTree(values: readonly unknown[], index = 0): Tree {
  if (index >= values.length || values[index] === null || values[index] === undefined) return null;
  return {
    value: values[index],
    left: heapTree(values, 2 * index + 1),
    right: heapTree(values, 2 * index + 2),
  };
}

function levelOrderTree(values: readonly unknown[]): Tree {
  if (values.length === 0 || values[0] === null) return null;
  const root: NonNullable<Tree> = { value: values[0], left: null, right: null };
  const queue: NonNullable<Tree>[] = [root];
  let index = 1;
  while (queue.length > 0 && index < values.length) {
    const node = queue.shift()!;
    for (const side of ['left', 'right'] as const) {
      const value = values[index++];
      if (value !== null && value !== undefined) {
        node[side] = { value, left: null, right: null };
        queue.push(node[side]);
      }
    }
  }
  return root;
}

const shape = (tree: Tree): string =>
  tree ? `(${String(tree.value)} ${shape(tree.left)} ${shape(tree.right)})` : '#';

/** Flat scalar arrays holding at least one null — the only arrays the two readings can disagree on. */
function sparseArrays(value: unknown, path: string, out: [string, unknown[]][]): void {
  if (Array.isArray(value)) {
    const flat = value.every((entry) => entry === null || typeof entry !== 'object');
    if (flat && value.includes(null)) out.push([path, value]);
    else value.forEach((entry, index) => sparseArrays(entry, `${path}[${index}]`, out));
  } else if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) sparseArrays(entry, `${path}.${key}`, out);
  }
}

// Simulator inputs: the sync imported/prep lists hold only placeholder concept/scene samples.
const plugins: readonly ProblemPlugin<any, any>[] = await loadRunnerCompatibilityPlugins();

describe('binary-tree sample inputs', () => {
  it('read as the same tree in the animation and in the judge', () => {
    const mismatches: string[] = [];
    for (const plugin of plugins) {
      const subject = `${plugin.meta.id} ${(plugin.meta.tags ?? []).join(' ')}`;
      if (!/tree|bst/i.test(subject) || /nary|n-ary/i.test(subject)) continue;
      if (LEVEL_ORDER_SIMULATORS.has(plugin.meta.id)) continue;
      for (const input of plugin.inputs) {
        const arrays: [string, unknown[]][] = [];
        sparseArrays(input.value, 'value', arrays);
        for (const [path, values] of arrays) {
          if (shape(heapTree(values)) !== shape(levelOrderTree(values))) {
            mismatches.push(`${plugin.meta.id} ${input.id} ${path}`);
          }
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});
