import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder, railItem } from '@linear-anim/runtime';
import { TreeBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailStack,
  RailResult,
} from '@linear-anim/runtime';

interface LeavesInput {
  /** Level-order array; null marks an absent child slot. Children of i are 2i+1, 2i+2. */
  tree: (number | null)[];
}

interface LeavesState {
  tree: (number | null)[];
  active: number | null; // node index currently being processed
  visited: number[]; // indices already assigned a height (done)
  height: (number | null)[]; // height per node index (null = not yet computed)
  layers: number[][]; // res: layers[h]! = node VALUES grouped at height h
  removedLayer: number | null; // which layer index the active node just joined
  done: boolean;
}

function record({ tree }: LeavesInput): Frame<LeavesState>[] {
  const height = new Array<number | null>(tree.length).fill(null);
  const visited: number[] = [];
  const layers: number[][] = [];

  const { emit, frames } = createPrepRecorder<LeavesState>(() => ({
    tree: tree,
    visited: visited.slice(),
    height: height.slice(),
    layers: layers.map((l) => l.slice()),
    active: null,
    removedLayer: null,
    done: false,
  }));
  // renamed from snap

  emit(
    'INIT',
    `${visited.length} placed`,
    'A node\'s height is one more than its taller child. Equal heights leave in the same round.',
    { active: null, removedLayer: null, done: false },
  );

  // dfs returns the height of node index i, or -1 for a missing node (mirrors Go's nil -> -1).
  const dfs = (i: number): number => {
    if (i >= tree.length || tree[i]! == null) return -1;

    emit(
      'ENTER',
      `node ${tree[i]!}`,
      `Descend into node ${tree[i]!}. Before we can place it we must know how tall its subtrees are, so recurse left then right first (post-order).`,
      { active: i, removedLayer: null, done: false },
    );

    const left = dfs(2 * i + 1);
    const right = dfs(2 * i + 2);
    const h = Math.max(left, right) + 1; // leaf: max(-1,-1)+1 = 0

    if (h === layers.length) layers.push([]);
    layers[h]!.push(tree[i]! as number);
    height[i]! = h;
    visited.push(i);

    emit(
      'PLACE',
      `h=${h}`,
      `Node ${tree[i]!}: left height ${left}, right height ${right}, so its height is max(${left}, ${right}) + 1 = ${h}. It joins layer ${h}${h === 0 ? ' (a leaf)' : ''}, which now reads [${layers[h]!.join(', ')}].`,
      { active: i, removedLayer: h, done: false },
    );

    return h;
  };

  dfs(0);

  emit(
    'DONE',
    layers.length ? `${layers.length} layers` : 'no rounds',
    layers.length
      ? `Every node is placed. The result peels the tree leaf-layer by leaf-layer: ${layers
          .map((l, idx) => `layer ${idx} = [${l.join(', ')}]`)
          .join(', ')}.`
      : 'The tree is empty: the root call returns height -1 at once, so no node is placed and the answer is an empty list of rounds, [].',
    { active: null, removedLayer: null, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<LeavesState>) {
  const s = frame.state;
  const activeSet = new Set(s.visited);
  const nodeClass = (i: number) => {
    if (s.active === i) return 'team-1';
    if (activeSet.has(i)) return 'team-2';
    return 'team-0';
  };
  const activeVal = s.active !== null ? s.tree[s.active]! : null;
  const activeHeight = s.active !== null ? s.height[s.active]! : null;
  const layerItems = s.layers.map((l, idx) =>
    railItem(`L${idx}[${l.join(',')}]`, idx === s.removedLayer ? 'accent' : undefined),
  );
  const resultLabel = s.done
    ? s.layers.map((l) => `[${l.join(',')}]`).join('') || '[]'
    : undefined;
  const rail = (
    <>
      <RailGroup label="node">
        <RailStat k="val" v={activeVal ?? '—'} tone="accent" />
        <RailStat k="h" v={activeHeight ?? '—'} />
        <RailStat k="placed" v={s.visited.length} />
      </RailGroup>
      <RailStack label="layers" items={layerItems} />
      {s.done && resultLabel !== undefined && (
        <RailResult label="answer" value={resultLabel} tone="good" />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.active} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<LeavesState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const activeVal = s.active !== null ? s.tree[s.active]! : null;
  const activeHeight = s.active !== null ? s.height[s.active]! : null;
  return (
    <VizInspector>
      <VizStatRow k="active node" v={activeVal ?? '—'} />
      <VizStatRow k="height(active)" v={activeHeight ?? '—'} />
      <VizStatRow k="layer joined" v={s.removedLayer ?? '—'} />
      <VizStatRow k="layers so far" v={s.layers.length} />
      <VizStatRow k="placed" v={s.visited.length} />
      <VizStatRow
        k="result"
        v={s.done ? s.layers.map((l) => `[${l.join(',')}]`).join('') || '[]' : '…'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-find-leaves-of-binary-tree';
export const title = 'Find Leaves of Binary Tree';










const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The tree is 1, 2, 3, null, 4. Which rounds are removed?',
    choices: [
      { label: '[4, 3], then [2], then [1]. 4 and 3 are both height 0', correct: true },
      { label: '[4], then [2, 3], then [1]. Deeper nodes leave before shallower ones' },
      { label: '[1], then [2, 3], then [4]. The root leaves first' },
      { label: '[4, 2, 3, 1]. One round holds every node' },
    ],
    explain: '4 and 3 have no children. 2 still has 4, and 1 still has both 2 and 3.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '4 has been placed at height 0, and the left child of 2 is missing. What is 2\'s height?',
    choices: [
      { label: '1. The first round is still only 4 until 3 is placed', correct: true },
      { label: '0. A parent leaves with its child' },
      { label: 'The root is next. 1 follows the first leaf immediately' },
      { label: '3 is height 1. A right child of the root is taller than a leaf' },
    ],
    explain: 'max(-1, 0) + 1 is 1. 3 is a leaf, so it joins 4.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The walk is on 2 before its right child returns. What stays true?',
    choices: [
      { label: '2 is not in a round yet. 4 must be placed at height 0 first', correct: true },
      { label: '2 is already in the first round. A null left child makes it a leaf' },
      { label: '1 is already placed. The root is grouped before its children' },
      { label: '2 has height 0. A missing left child cancels the right child' },
    ],
    explain: 'The left child of 2 is missing, height -1. 2 waits for the height of 4.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: '4 is deeper than 3, and both are current leaves. Which grouping is right?',
    choices: [
      { label: '[4, 3], then [2], then [1]. Height is measured down to a leaf', correct: true },
      { label: '[4], then [2, 3], then [1]. Nodes at the same depth leave together' },
      { label: '[3], then [4, 2], then [1]. The shallower leaf leaves first' },
      { label: '[4, 2], then [3], then [1]. A parent leaves with its only child' },
    ],
    explain: '3 and 4 are both one step from nothing below them. 2 is one step above 4.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each node is placed once, and the rounds store every value. What is the cost?',
    choices: [
      { label: 'O(n) time and O(n) space', correct: true },
      { label: 'O(1) time and O(n) space — remove only one leaf per full tree scan' },
      { label: 'O(n) time and O(1) space — only the current round is stored' },
      { label: 'O(n²) time and O(n) space — the tree is scanned once for every leaf' },
    ],
    explain: 'Every node is visited once, and the answer lists every node.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'fl1', label: '[1,2,3,4,5]', value: { tree: [1, 2, 3, 4, 5] } },
    { id: 'fl2', label: '[1,2,3,null,4]', value: { tree: [1, 2, 3, null, 4] } },
    {
      id: 'fl3',
      label: 'empty tree []',
      value: { tree: [] },
      hint: 'Expected []: with no root there is nothing to remove, so there are no rounds at all — an empty list, not [[]] and not null.',
    },
  ] satisfies SampleInput<LeavesInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LeavesState | undefined;
    if (!s || !s.done) return { ok: false, label: 'unfinished' };
    if (s.layers.length === 0) return { ok: true, label: '[]' };
    const label = s.layers.map((l) => `[${l.join(',')}]`).join('');
    return { ok: true, label };
  },
};
