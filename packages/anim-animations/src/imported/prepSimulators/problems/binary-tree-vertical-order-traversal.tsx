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
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStack,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';

// The tree is provided in level-order (heap layout): children of index i are
// 2i+1 (left) and 2i+2 (right); `null` marks an absent slot. TreeBoard consumes
// this exact shape, so we drive both the BFS and the board off one array.
interface VerticalOrderInput {
  tree: (number | null)[];
}

interface VerticalOrderState {
  tree: (number | null)[];
  visited: number[]; // node indices already popped + recorded
  current: number | null; // node index popped this step
  queue: number[]; // node indices currently waiting in the BFS queue
  colOf: [number, number][]; // node index -> its column
  cols: [number, string][]; // column -> comma-joined values recorded there
  currentCol: number | null; // column of the current node
  result: number[][] | null; // final left-to-right grouping when done
  done: boolean;
}

function record({ tree }: VerticalOrderInput): Frame<VerticalOrderState>[] {
  // BFS bookkeeping mirrors the Go solution: a queue of (nodeIndex, col), a
  // map col -> values, and running min/max column. Root sits at column 0,
  // every left child is col-1, every right child is col+1.
  const visited: number[] = [];
  const colByNode = new Map<number, number>();
  const cols = new Map<number, number[]>();
  let queue: number[] = [];

  const colEntries = (): [number, string][] =>
    [...cols.entries()].sort((a, b) => a[0]! - b[0]!).map(([c, vals]) => [c, vals.join(',')]);

  const { emit, frames } = createPrepRecorder<VerticalOrderState>(() => ({
    tree,
    visited: visited.slice(),
    current: null,
    queue: queue.slice(),
    colOf: [...colByNode.entries()],
    cols: colEntries(),
    currentCol: null,
    result: null,
    done: false,
  }));

  if (tree.length === 0 || tree[0]! == null) {
    emit(
      'INIT',
      'no root',
      'The root is column 0. A left child steps left. A right child steps right. BFS writes each column top to bottom — but there is no root to enqueue.',
      {},
    );
    emit(
      'DONE',
      'empty',
      'The tree is empty, so there are no columns: the vertical order traversal is [].',
      { result: [], done: true },
      'good',
    );
    return frames;
  }

  colByNode.set(0, 0);
  queue = [0];
  emit(
    'INIT',
    'root col 0',
    'The root is column 0. A left child steps left. A right child steps right. BFS writes each column top to bottom.',
    { queue: [0] },
  );

  while (queue.length > 0) {
    const i = queue[0]!;
    queue = queue.slice(1);
    const col = colByNode.get(i!)!;
    const val = tree[i!]! as number;

    // Record this node's value into its column bucket, in dequeue order.
    const bucket = cols.get(col) ?? [];
    bucket.push(val);
    cols.set(col, bucket);
    visited.push(i!);

    emit(
      'VISIT',
      `${val}@col ${col}`,
      `Dequeue node ${val} (column ${col}) and append it to column ${col}: [${bucket.join(', ')}]. Because we dequeue in BFS order, this value lands after any node above it in the same column.`,
      { current: i, currentCol: col },
    );

    const left = 2 * i! + 1;
    const right = 2 * i! + 2;
    if (left < tree.length && tree[left]! != null) {
      colByNode.set(left, col - 1);
      queue = [...queue, left];
      emit(
        'ENQUEUE',
        `${tree[left]!}→col ${col - 1}`,
        `Node ${val} has a left child ${tree[left]!}. A left child sits one column to the left, so it goes to column ${col - 1}. Enqueue it.`,
        { current: i, currentCol: col },
      );
    }
    if (right < tree.length && tree[right]! != null) {
      colByNode.set(right, col + 1);
      queue = [...queue, right];
      emit(
        'ENQUEUE',
        `${tree[right]!}→col ${col + 1}`,
        `Node ${val} has a right child ${tree[right]!}. A right child sits one column to the right, so it goes to column ${col + 1}. Enqueue it.`,
        { current: i, currentCol: col },
      );
    }
  }

  // Sweep columns from smallest (leftmost) to largest (rightmost) to build
  // the final left-to-right list of columns.
  const sorted = [...cols.entries()].sort((a, b) => a[0]! - b[0]!);
  const result = sorted.map(([, vals]) => vals);
  emit(
    'DONE',
    `${result.length} cols`,
    `The queue is empty. Reading columns left to right gives the answer: ${result.map((c) => `[${c.join(',')}]`).join(', ')}.`,
    { result, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<VerticalOrderState>) {
  const s = frame.state;
  const visitedSet = new Set(s.visited);
  const nodeClass = (i: number) =>
    s.current === i ? 'team-1' : visitedSet.has(i) ? 'team-2' : 'team-0';
  const colMap = new Map(s.colOf);
  const queueItems = s.queue.map((i) => {
    const col = colMap.get(i) ?? '?';
    return `${s.tree[i]!}(c${col})`;
  });
  const colItems = s.cols.map(([c, vals]) => `col ${c}: [${vals}]`);
  const resultStr = s.result ? s.result.map((c) => `[${c.join(',')}]`).join(' ') : null;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="scan">
            <RailStat
              k="node"
              v={s.current !== null ? (s.tree[s.current]! ?? '—') : '—'}
              tone={s.current !== null && !s.done ? 'accent' : undefined}
            />
            <RailStat k="col" v={s.currentCol ?? '—'} />
            <RailStat k="visited" v={s.visited.length} />
          </RailGroup>
          <RailStack label="queue" items={queueItems} highlightEnd="bottom" topLabel="front" />
          <RailStack label="columns" items={colItems} />
          {resultStr && <RailResult label="answer" value={resultStr} tone="good" />}
        </>
      }
    >
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.current} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<VerticalOrderState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.current !== null ? (s.tree[s.current]! ?? '—') : '—'} />
      <VizStatRow k="current col" v={s.currentCol ?? '—'} />
      <VizStatRow k="queue size" v={s.queue.length} />
      <VizStatRow k="columns filled" v={s.cols.length} />
      <VizStatRow k="visited" v={s.visited.length} />
      <VizStatRow
        k="result"
        v={s.result ? s.result.map((c) => `[${c.join(',')}]`).join(' ') : s.done ? 'none' : '…'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-binary-tree-vertical-order-traversal';
export const title = 'Binary Tree Vertical Order Traversal';










const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The tree is [3, 9, 20, null, null, 15, 7]. What are the columns?',
    choices: [
      { label: '[9], [3, 15], [20], [7]. 15 sits under 3', correct: true },
      { label: '[9], [3], [20, 15], [7]. 15 stays with 20' },
      { label: '[9, 3, 15, 20, 7]. Columns are ignored' },
      { label: '[7], [20], [15, 3], [9]. Columns run right to left' },
    ],
    explain: '9 is column -1. 3 and 15 are column 0. 20 is column 1. 7 is column 2.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '20 is in column 1 and its left child is 15. Where is 15 enqueued?',
    choices: [
      { label: 'Column 0, to be appended after 3', correct: true },
      { label: 'Column 1, with its parent' },
      { label: 'Column 2, one step right' },
      { label: 'Ahead of 3 in column 0' },
    ],
    explain: 'A left child is one column left of its parent. 1 - 1 = 0.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '15 was just appended. What does column 0 hold, and has 7 been written?',
    choices: [
      { label: 'Column 0 is [3, 15]. 7 is still in the queue', correct: true },
      { label: 'Column 0 is [15, 3]' },
      { label: 'Column 0 is closed, so 15 was rejected' },
      { label: '15 was stored in column 1' },
    ],
    explain: 'BFS dequeues 3 before 15, so the higher node stays first.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Column 1 holds 8 at depth 1 and 2 at depth 3. A depth-first walk reaches 2 first. What is the column?',
    choices: [
      { label: '[8, 2]. The deeper node does not jump ahead', correct: true },
      { label: '[2, 8]. Discovery order is the column order' },
      { label: '[2, 8]. The column is sorted by value' },
      { label: '[8]. 2 is dropped because it is not a child of 8' },
    ],
    explain: 'BFS dequeues depth 1 before depth 3. The same column keeps that order.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each node is enqueued once and every column bucket is stored. What is the cost?',
    choices: [
      { label: 'O(n) time and O(n) space', correct: true },
      { label: 'O(n^2) time — the walk restarts from every column' },
      { label: 'O(n) time and O(1) space — the queue is not stored' },
      { label: 'O(h) time and O(h) space — only one column is kept' },
    ],
    explain: 'The queue and the column map together hold every node.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'vo1',
      label: '[3,9,20,·,·,15,7]',
      value: { tree: [3, 9, 20, null, null, 15, 7] },
    },
    {
      id: 'vo2',
      label: '[1,2,3,4,5,6,7]',
      value: { tree: [1, 2, 3, 4, 5, 6, 7] },
    },
    {
      id: 'vo3',
      label: '[3,9,8,4,0,1,7,·,·,·,2,5]',
      value: { tree: [3, 9, 8, 4, 0, 1, 7, null, null, null, 2, 5] },
      hint: 'Expected [4] [9,5] [3,0,1] [8,2] [7]: in column 1, 8 (depth 1) comes before 2 (depth 3), even though a depth-first walk reaches 2 first.',
    },
    {
      id: 'vo4',
      label: 'empty tree',
      value: { tree: [] },
      hint: 'Expected []: an empty tree has no columns.',
    },
  ] satisfies SampleInput<VerticalOrderInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as VerticalOrderState | undefined;
    const res = s?.result;
    if (!res) return { ok: false, label: 'no result' };
    return { ok: true, label: res.length ? res.map((c) => `[${c.join(',')}]`).join(' ') : '[]' };
  },
};
