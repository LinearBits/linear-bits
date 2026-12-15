import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { TreeBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface SumOfNodesInput {
  // Level-order binary tree; null marks an absent slot. Children of i are 2i+1, 2i+2.
  tree: (number | null)[];
}

interface SumOfNodesState {
  tree: (number | null)[];
  current: number | null; // node index currently being visited
  visited: number[]; // indices whose subtree DFS has fully returned
  total: number; // running total of every value summed so far
  lastSubtree: number | null; // sum just returned by the most recent subtree
  done: boolean;
}

function record({ tree }: SumOfNodesInput): Frame<SumOfNodesState>[] {
  const visited: number[] = [];
  let total = 0;

  const { emit, frames } = createPrepRecorder<SumOfNodesState>(() => ({
    tree,
    current: null,
    visited: visited.slice(),
    total,
    lastSubtree: null,
    done: false,
  }));

  emit(
    'INIT',
    'start DFS',
    `Sum of Nodes: total the value of every node. DFS the tree so each node returns node.val + sum(left) + sum(right); a missing (nil) child contributes 0. Start at the root.`,
    { current: tree.length > 0 && tree[0]! != null ? 0 : null },
  );

  // Faithful re-implementation of the Go sumOfNodes(root) -> int.
  const dfs = (i: number): number => {
    if (i >= tree.length || tree[i]! == null) {
      emit(
        'NIL',
        'nil -> 0',
        `Reached an empty (nil) child. There is nothing to add here, so this branch returns 0.`,
        { current: null },
      );
      return 0;
    }
    const val = tree[i]! as number;

    emit(
      'VISIT',
      `visit ${val}`,
      `Visit node ${val}. Its subtree sum is ${val} + sum(left) + sum(right). Descend into the left child first.`,
      { current: i },
    );

    const left = dfs(2 * i + 1);
    emit(
      'LEFT',
      `left=${left}`,
      `Left subtree of node ${val} summed to ${left}. Now descend into the right child.`,
      { current: i, lastSubtree: left },
    );

    const right = dfs(2 * i + 2);
    emit(
      'RIGHT',
      `right=${right}`,
      `Right subtree of node ${val} summed to ${right}. Both children are done, so add this node's own value.`,
      { current: i, lastSubtree: right },
    );

    const subtree = val + left + right;
    const term = (x: number) => (x < 0 ? `(${x})` : `${x}`);
    total += val;
    visited.push(i);
    emit(
      'RETURN',
      `${val}+${left}+${right}=${subtree}`,
      `Node ${val}'s subtree total is ${val} + ${term(left)} + ${term(right)} = ${subtree}. Running total of visited values is now ${total}. Return ${subtree} up to the parent.`,
      { current: i, lastSubtree: subtree },
      'good',
    );

    return subtree;
  };

  const answer = dfs(0);

  emit(
    'DONE',
    `sum=${answer}`,
    visited.length === 0
      ? 'The root itself is nil, so the tree is empty and the sum is 0. No node was visited.'
      : `DFS is complete. Every node was added exactly once, giving a total of ${answer}. Time O(n) — one visit per node; Space O(h) — the recursion stack is as deep as the tree.`,
    { current: null, total: answer, lastSubtree: answer, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<SumOfNodesState>) {
  const s = frame.state;
  const nodeClass = (i: number) => {
    if (s.current === i) return 'team-1';
    if (s.visited.includes(i)) return 'team-2';
    return 'team-0';
  };
  const curVal = s.current !== null ? s.tree[s.current]! : null;
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        node = <span className="font-mono text-ink">{curVal ?? '—'}</span>
        {' · '}running total = <span className="font-mono text-good">{s.total}</span>
      </div>
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.current} />
      <div className={cn(vizText.sm, 'text-ink3')}>
        bright = current · ringed = summed · each node returns val + sum(L) + sum(R), nil {'->'}{' '}
        0
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<SumOfNodesState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const curVal = s.current !== null ? s.tree[s.current]! : null;
  const nodeCount = s.tree.filter((v) => v != null).length;
  return (
    <VizInspector>
      <VizStatRow k="node.val" v={curVal ?? '—'} />
      <VizStatRow k="last subtree" v={s.lastSubtree ?? '—'} />
      <VizStatRow k="running total" v={s.total} />
      <VizStatRow k="visited" v={`${s.visited.length} / ${nodeCount}`} />
      <VizStatRow k="answer" v={s.done ? s.total : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-sum-of-nodes';
export const title = 'Sum of nodes';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-trees-sum-of-nodes');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'sn1', label: '[1,2,3,4,5,6,7]', value: { tree: [1, 2, 3, 4, 5, 6, 7] } },
    { id: 'sn2', label: '[5,3,8,null,4,null,10]', value: { tree: [5, 3, 8, null, 4, null, 10] } },
    {
      id: 'sn3',
      label: '[] (empty tree)',
      value: { tree: [] },
      hint: 'Expected 0. With no nodes, the nil base case answers at once. A loop that pushes the root without checking it first crashes here.',
    },
    {
      id: 'sn4',
      label: '[1000000000,999999999,999999998,null,-7]',
      value: { tree: [1000000000, 999999999, 999999998, null, -7] },
      hint: 'Expected 2999999990. The total is larger than a 32-bit int can hold, so it must be kept in a 64-bit integer (long in Java). The −7 checks that negative values are added too.',
    },
  ] satisfies SampleInput<SumOfNodesInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SumOfNodesState | undefined;
    const v = s?.total ?? 0;
    return { ok: true, label: `sum = ${v}` };
  },
};
