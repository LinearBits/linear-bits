import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { TreeBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createPrepRecorder } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';

interface GoodNodesInput {
  // Level-order binary tree; null marks an absent slot. Children of i are 2i+1, 2i+2.
  tree: (number | null)[];
}

interface GoodNodesState {
  tree: (number | null)[];
  current: number | null; // node index being visited
  maxVal: number | null; // greatest value seen on the path from root to this node
  good: number[]; // indices confirmed "good" so far
  visited: number[]; // indices whose subtree DFS has fully returned
  count: number; // running count of good nodes
  done: boolean;
}

function record({ tree }: GoodNodesInput): Frame<GoodNodesState>[] {
  const good: number[] = [];
  const visited: number[] = [];
  let count = 0;

  const { emit, frames } = createPrepRecorder<GoodNodesState>(() => ({
    tree,
    current: null,
    maxVal: null,
    good: good.slice(),
    visited: visited.slice(),
    count,
    done: false,
  }));

  const rootVal = tree[0]!;

  emit(
    'INIT',
    'start DFS',
    'A node is good when its value is at least every value already on the path from the root. Carry that path maximum down. A tie counts. The root is always good.',
    { current: 0, maxVal: rootVal ?? null },
  );

  // Faithful re-implementation of the Go dfs(node, maxVal) -> int.
  const dfs = (i: number, maxVal: number): number => {
    if (i >= tree.length || tree[i]! == null) return 0;
    const val = tree[i]! as number;
    const hasChild = [2 * i + 1, 2 * i + 2].some((c) => c < tree.length && tree[c]! != null);

    let cnt = 0;
    let nextMax = maxVal;
    if (val >= maxVal) {
      cnt = 1;
      nextMax = val;
      count += 1;
      good.push(i);
      emit(
        'GOOD',
        `${val} >= ${maxVal}`,
        `Visit node ${val}. maxVal on this path is ${maxVal}, and ${val} >= ${maxVal}, so no ancestor beats it — node ${val} is GOOD. Count is now ${count}. ${hasChild ? `Carry maxVal = ${nextMax} into its children.` : 'It has no children.'}`,
        { current: i, maxVal: nextMax },
        'good',
      );
    } else {
      emit(
        'SKIP',
        `${val} < ${maxVal}`,
        `Visit node ${val}. maxVal on this path is ${maxVal}, and ${val} < ${maxVal}, so an ancestor is larger — node ${val} is NOT good. ${hasChild ? `Carry maxVal = ${maxVal} unchanged into its children.` : 'It has no children.'}`,
        { current: i, maxVal },
        'bad',
      );
    }

    const left = dfs(2 * i + 1, nextMax);
    const right = dfs(2 * i + 2, nextMax);

    visited.push(i);
    const total = cnt + left + right;
    emit(
      'RETURN',
      `subtree=${total}`,
      i === 0
        ? `The root's subtree is the whole tree: ${cnt} (itself) + ${left} (left subtree) + ${right} (right subtree) = ${total} good node${total === 1 ? '' : 's'}.`
        : `Node ${val}'s subtree is fully explored. It contributes ${cnt} (itself) + ${left} (left subtree) + ${right} (right subtree) = ${total} good node${total === 1 ? '' : 's'} back up to its parent.`,
      { current: i, maxVal: nextMax },
    );

    return cnt + left + right;
  };

  const answer = rootVal == null ? 0 : dfs(0, rootVal);

  emit(
    'DONE',
    `${answer} good`,
    `DFS is complete. Every path was checked against its running maximum, giving ${answer} good node${answer === 1 ? '' : 's'} in the tree. Time O(n) — one visit per node; Space O(h) — the recursion stack is as deep as the tree.`,
    { current: null, maxVal: null, count: answer, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<GoodNodesState>) {
  const s = frame.state;
  const nodeClass = (i: number) => {
    if (s.current === i) return 'team-1';
    if (s.good.includes(i)) return 'team-2';
    return 'team-0';
  };
  const rail = (
    <>
      <RailGroup label="path">
        <RailStat k="maxVal" v={s.maxVal ?? '—'} tone="accent" />
        <RailStat k="good" v={s.count} tone={s.count > 0 ? 'good' : undefined} />
      </RailGroup>
      {s.done && <RailResult label="answer" value={s.count} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.current} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<GoodNodesState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const curVal = s.current !== null ? s.tree[s.current]! : null;
  return (
    <VizInspector>
      <VizStatRow k="node.val" v={curVal ?? '—'} />
      <VizStatRow k="maxVal (path)" v={s.maxVal ?? '—'} />
      <VizStatRow
        k="node.val ≥ maxVal?"
        v={curVal != null && s.maxVal != null ? (curVal >= s.maxVal ? 'yes → good' : 'no') : '—'}
      />
      <VizStatRow k="good count" v={s.count} />
      <VizStatRow k="visited" v={s.visited.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-count-good-nodes-in-binary-tree';
export const title = 'Count Good Nodes in Binary Tree';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The tree is [3,1,4,3,null,1,5]. How many nodes are good?',
    choices: [
      { label: '4: the root 3, the left leaf 3, the node 4, and the node 5', correct: true },
      { label: '3: a tie with an ancestor does not count' },
      { label: '6: every non-null node is good' },
      { label: '1: only the root can be good' },
    ],
    explain:
      'The left child 1 loses to 3. Its child 3 ties the path maximum. On the right, 4 and then 5 each raise it.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The root 3 is good, and the left child 1 is not. What is counted next?',
    choices: [
      { label: 'The left leaf 3, then 4, then 5. The 1 under 4 is skipped', correct: true },
      { label: 'Nothing on the left. The leaf equals an ancestor' },
      { label: 'The 1 under 4, because it is larger than the skipped 1' },
      { label: 'Only 4. A right child replaces the whole count' },
    ],
    explain:
      'The leaf ties 3. The node 4 becomes the new maximum, so 5 counts and the 1 under 4 does not.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just after visiting the left child 1 of the root 3, what is the path maximum?',
    choices: [
      { label: 'Still 3. The node 1 is not good', correct: true },
      { label: '1. Children should see the latest value' },
      { label: '3, and 1 has already been counted' },
      { label: 'The walk is finished. The left child ends it' },
    ],
    explain:
      'A smaller node does not change the maximum carried to its children. The leaf 3 is still compared with 3.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The tree is [-1,5,-1,null,null,4]. The maximum starts at 0, or 5 leaks into the right arm. What is missed?',
    choices: [
      { label: 'The count is 4: root -1, 5, the right -1, and 4', correct: true },
      { label: 'Nothing. A maximum seeded at 0 still counts both -1 nodes' },
      { label: 'Nothing. The 5 should stay in the maximum for the right arm' },
      { label: 'The right -1 ties the root, so it must be excluded' },
    ],
    explain:
      'Each arm gets the maximum of its own path. The right -1 ties the root, and 4 is compared with -1, not with 5.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each node is visited once, and the walk is as deep as the tree. What is the cost?',
    choices: [
      { label: 'O(n) time and O(h) space', correct: true },
      { label: 'O(n^2) time and O(h) space — the path is rescanned at every node' },
      { label: 'O(n) time and O(n) space — a maximum is stored for every node' },
      { label: 'O(n) time and O(1) space — the maximum is a single shared variable' },
    ],
    explain: 'One visit per node. The extra space is the call depth, which is the height.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'gn1', label: '[3,1,4,3,null,1,5]', value: { tree: [3, 1, 4, 3, null, 1, 5] } },
    { id: 'gn2', label: '[3,3,null,4,2]', value: { tree: [3, 3, null, 4, 2] } },
    {
      id: 'gn3',
      label: 'Negatives [-1,5,-1,null,null,4]',
      value: { tree: [-1, 5, -1, null, null, 4] },
      hint: "4 good nodes: the root -1, 5, the right -1 (a tie with the root counts) and 4, whose path maximum is only -1. Seeding the maximum with 0, or letting the left arm's 5 leak into the right arm through a shared variable, gives 2.",
    },
  ] satisfies SampleInput<GoodNodesInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as GoodNodesState | undefined;
    const v = s?.count ?? 0;
    return { ok: true, label: `${v} good node${v === 1 ? '' : 's'}` };
  },
};
