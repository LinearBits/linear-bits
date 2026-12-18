import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createPrepRecorder } from '@linear-anim/runtime';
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
import { TreeBoard } from '@linear-anim/runtime';

interface RightViewInput {
  /** Level-order array; null marks an absent child. Children of i are 2i+1, 2i+2. */
  tree: (number | null)[];
}

interface RightViewState {
  tree: (number | null)[];
  current: number | null; // node index being visited (null on INIT/DONE)
  depth: number | null; // depth of the current node
  visited: number[]; // node indices already entered by DFS
  res: number[]; // one value per depth: the first (rightmost) node seen there
  taken: number[]; // node indices whose value was pushed into res
  done: boolean;
}

function record({ tree }: RightViewInput): Frame<RightViewState>[] {
  const visited: number[] = [];
  const taken: number[] = [];
  const res: number[] = [];

  const { emit, frames } = createPrepRecorder<RightViewState>(() => ({
    tree,
    current: null,
    depth: null,
    visited: visited.slice(),
    res: res.slice(),
    taken: taken.slice(),
    done: false,
  }));

  emit(
    'INIT',
    'root, depth 0',
    'Visit the right child first. The first node at a new depth is the one you see.',
  );

  const dfs = (i: number, depth: number) => {
    if (i >= tree.length || tree[i]! == null) return; // null node → nothing to see
    visited.push(i);
    const val = tree[i]! as number;

    if (depth === res.length) {
      // First node encountered at this depth → it is the rightmost visible one.
      res.push(val);
      taken.push(i);
      emit(
        'RECORD',
        `depth ${depth} → ${val}`,
        `Depth ${depth} is new: res.length (${depth}) equals the depth we just reached, so this node (${val}) is the FIRST — and therefore rightmost — one seen at depth ${depth}. Record ${val}.`,
        { current: i, depth },
        'good',
      );
    } else {
      // A rightmost node at this depth was already recorded; this one is hidden.
      emit(
        'VISIT',
        `depth ${depth}, hidden`,
        `Node ${val} sits at depth ${depth}, but we already saw a node at that depth (${res[depth]!}), which was further right. ${val} is hidden behind it — visit but do not record.`,
        { current: i, depth },
      );
    }

    dfs(2 * i + 2, depth + 1); // RIGHT child first
    dfs(2 * i + 1, depth + 1); // then left
  };

  dfs(0, 0);

  emit(
    'DONE',
    `[${res.join(', ')}]`,
    res.length
      ? `DFS finished. Reading top-to-bottom, the rightmost node at each depth gives the right side view: [${res.join(', ')}].`
      : 'The tree is empty: the root call returns at once, no depth is ever reached, and the right side view is [].',
    { done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<RightViewState>) {
  const s = frame.state;
  const nodeClass = (i: number) => {
    if (s.current === i) return 'team-1';
    if (s.taken.includes(i)) return 'team-2';
    if (s.visited.includes(i)) return 'team-2';
    return 'team-0';
  };
  const curVal = s.current !== null ? s.tree[s.current]! : null;
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="node" v={curVal ?? '—'} tone="accent" />
        <RailStat k="depth" v={s.depth ?? '—'} />
      </RailGroup>
      <RailStack label="right view" items={s.res.map(String)} />
      {s.done && <RailResult label="answer" value={`[${s.res.join(', ')}]`} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.current} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<RightViewState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const curVal = s.current !== null ? s.tree[s.current]! : null;
  return (
    <VizInspector>
      <VizStatRow k="current node" v={curVal ?? '—'} />
      <VizStatRow k="depth" v={s.depth ?? '—'} />
      <VizStatRow k="res.length" v={s.res.length} />
      <VizStatRow k="visited" v={s.visited.length} />
      <VizStatRow k="right view" v={s.res.length ? `[${s.res.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-binary-tree-right-side-view';
export const title = 'Binary Tree Right Side View';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The tree is [1, 2, 3, null, 5, null, 4]. What is the right side view?',
    choices: [
      { label: '[1, 3, 4]. Depth 2 is 4, not 5', correct: true },
      { label: '[1, 3, 5]. Depth 2 records the left node' },
      { label: '[1, 2, 5]. The left child is visited first' },
      { label: '[1, 3]. The left subtree is never opened' },
    ],
    explain:
      'Right-first reaches 1, then 3, then 4. Node 5 is also at depth 2, so it stays hidden.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '1 was just recorded at depth 0. What is the next call?',
    choices: [
      { label: 'The right child 3 at depth 1, and it is recorded', correct: true },
      { label: 'The left child 2 first' },
      { label: 'Node 5 before node 3' },
      { label: 'Stop after the root' },
    ],
    explain: 'The right child is visited before the left, so 3 is the first node at depth 1.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt:
      '3 is already recorded at depth 1. The walk reaches node 2 at the same depth. What happens?',
    choices: [
      { label: '2 is visited and not recorded. Depth 1 stays 3', correct: true },
      { label: '3 is replaced by 2' },
      { label: 'Both 3 and 2 are recorded' },
      { label: '2 is skipped and its children are skipped too' },
    ],
    explain:
      'The first node at a depth is the rightmost. Later nodes at that depth are hidden, but their children are still visited.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The tree is [1, 2, 3, 4]. Depth 2 holds only 4, the left child of 2. What is the view?',
    choices: [
      { label: '[1, 3, 4]. Following only right children stops at [1, 3]', correct: true },
      { label: '[1, 3]. A left child is never visible' },
      { label: '[1, 2, 4]. Node 2 replaces 3' },
      { label: '[4, 3, 1]. The deepest node comes first' },
    ],
    explain: 'Depth 2 has no right-hand node. The first visit there is 4, so 4 is visible.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each node is visited once and the recursion holds one root-to-leaf chain. What is the cost?',
    choices: [
      { label: 'O(n) time and O(h) space', correct: true },
      { label: 'O(n^2) time — the walk restarts at every depth' },
      { label: 'O(n) time and O(1) space — the call stack is not stored' },
      { label: 'O(h) time — only the right spine is visited' },
    ],
    explain: 'Every node is entered once. The call stack is one spine, O(h).',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    // [1,2,3,null,5,null,4] → [1,3,4]
    { id: 'rv1', label: '[1,2,3,·,5,·,4]', value: { tree: [1, 2, 3, null, 5, null, 4] } },
    // [1,null,3] → [1,3]  (right-leaning chain)
    { id: 'rv2', label: '[1,·,3] right-leaning', value: { tree: [1, null, 3] } },
    {
      id: 'rv3',
      label: '[1,2,3,4] deep left node',
      value: { tree: [1, 2, 3, 4] },
      hint: 'Expected [1, 3, 4]: depth 2 holds only 4, the left child of 2, so it is visible from the right; just following right children would stop at [1, 3].',
    },
    {
      id: 'rv4',
      label: 'empty tree',
      value: { tree: [] },
      hint: 'Expected []: with no root no depth is ever reached, so the view is an empty list, not null.',
    },
  ] satisfies SampleInput<RightViewInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RightViewState | undefined;
    const res = s?.res ?? [];
    return { ok: s?.done === true, label: `[${res.join(', ')}]` };
  },
};
