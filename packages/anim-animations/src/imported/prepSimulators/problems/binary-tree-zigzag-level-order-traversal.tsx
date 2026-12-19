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
  VizInspector,
  VizEmpty,
  VizStage,
  RailStack,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';

interface ZigzagInput {
  // Level-order array; null marks an absent node. Children of i are 2i+1, 2i+2.
  tree: (number | null)[];
}

interface ZigzagState {
  tree: (number | null)[];
  visited: number[]; // node indices already dequeued and recorded
  queue: number[]; // node indices currently in the BFS queue (level-order tree indices)
  active: number | null; // node index currently being processed
  ltr: boolean; // current level direction: left-to-right?
  levelBuf: (number | null)[]; // the value slots being filled for the current level
  levelNo: number; // current level number (0-based)
  result: number[][]; // completed levels, in zigzag order
  done: boolean;
}

// Follow the queue in insertion order, but keep the level-order *tree index*
// alongside each node so the TreeBoard can highlight the right circle.
function record({ tree }: ZigzagInput): Frame<ZigzagState>[] {
  const val = (i: number): number => tree[i]! as number;

  const visited: number[] = [];
  const result: number[][] = [];

  const { emit, frames } = createPrepRecorder<ZigzagState>(() => ({
    tree,
    visited: visited.slice(),
    queue: [],
    active: null,
    ltr: true,
    levelBuf: [],
    levelNo: 0,
    result: result.map((r) => r.slice()),
    done: false,
  }));

  if (tree.length === 0 || tree[0]! == null) {
    emit(
      'INIT',
      'no root',
      'Each level flips direction. Left-to-right writes slot i. Right-to-left writes slot size - 1 - i. There is no root, so the queue starts empty.',
      {},
    );
    emit(
      'DONE',
      'empty',
      'The tree is empty, so the zigzag traversal is an empty list.',
      {
        done: true,
      },
      'good',
    );
    return frames;
  }

  emit(
    'INIT',
    'root → queue',
    'Each level flips direction. Left-to-right writes slot i. Right-to-left writes slot size - 1 - i.',
    { queue: [0], ltr: true, levelNo: 0 },
  );

  let queue: number[] = [0];
  let ltr = true;
  let levelNo = 0;

  while (queue.length > 0) {
    const sz = queue.length;
    const levelBuf: (number | null)[] = new Array<number | null>(sz).fill(null);
    const levelIdx = queue.slice();

    emit(
      'LEVEL',
      `level ${levelNo} · ${ltr ? 'L→R' : 'R→L'}`,
      `Start level ${levelNo} with ${sz} node${sz === 1 ? '' : 's'}. Direction is ${ltr ? 'left-to-right' : 'right-to-left'}, so each node dequeued at position i lands at slot ${ltr ? 'i' : `${sz}−1−i`} of this level.`,
      { queue: levelIdx, ltr, levelNo, levelBuf: levelBuf.slice() },
    );

    const next: number[] = [];
    for (let i = 0; i < sz; i++) {
      const node = queue[i]!;
      const idx = ltr ? i : sz - 1 - i;
      levelBuf[idx]! = val(node!);
      visited.push(node!);

      // Remaining queue after conceptually dequeuing this node.
      const remaining = queue.slice(i + 1);

      emit(
        'PLACE',
        `${val(node!)} → slot ${idx}`,
        `Dequeue node ${val(node!)} (position ${i} in this level) and place its value at slot ${idx} because the level fills ${ltr ? 'left-to-right' : 'right-to-left'}.`,
        {
          queue: [...remaining, ...next],
          active: node,
          ltr,
          levelNo,
          levelBuf: levelBuf.slice(),
        },
      );

      const left = 2 * node! + 1;
      const right = 2 * node! + 2;
      if (left < tree.length && tree[left]! != null) next.push(left);
      if (right < tree.length && tree[right]! != null) next.push(right);
    }

    result.push(levelBuf.map((v) => v as number));
    emit(
      'COMMIT',
      `[${levelBuf.join(', ')}]`,
      next.length
        ? `Level ${levelNo} is complete: [${levelBuf.join(', ')}]. The children enqueued while it drained (${next.length} node${next.length === 1 ? '' : 's'}) form the next level, and the write direction flips.`
        : `Level ${levelNo} is complete: [${levelBuf.join(', ')}]. It enqueued no children, so this was the last level.`,
      {
        queue: next.slice(),
        ltr,
        levelNo,
        levelBuf: levelBuf.slice(),
      },
      'good',
    );

    queue = next;
    ltr = !ltr;
    levelNo += 1;
  }

  const flat = result.map((r) => `[${r.join(',')}]`).join(', ');
  emit(
    'DONE',
    `${result.length} levels`,
    `Every level has been processed. The zigzag level order is [${flat}].`,
    { done: true, result: result.map((r) => r.slice()) },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<ZigzagState>) {
  const s = frame.state;
  const visitedSet = new Set(s.visited);
  const queueSet = new Set(s.queue);

  const nodeClass = (i: number) => {
    if (s.active === i) return 'team-1';
    if (visitedSet.has(i)) return 'team-2';
    if (queueSet.has(i)) return 'team-1';
    return 'team-0';
  };

  const displayTree = s.tree.map((v) => (v == null ? null : v));
  const queueVals = s.queue.map((i) => String(s.tree[i]! as number));
  const levelBufVals = s.levelBuf.map((v) => (v == null ? '·' : String(v)));
  const resultLabel = s.result.length ? s.result.map((r) => `[${r.join(',')}]`).join(' ') : '…';

  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="level" v={s.levelNo} />
        <RailStat k="dir" v={s.ltr ? 'L→R' : 'R→L'} tone="accent" />
        <RailStat k="active" v={s.active !== null ? (s.tree[s.active]! as number) : '—'} />
      </RailGroup>
      <RailStack label="queue" items={queueVals} topLabel="front" highlightEnd="bottom" />
      {!s.done && levelBufVals.length > 0 && <RailStack label="level buf" items={levelBufVals} />}
      {s.result.length > 0 && (
        <RailResult label="result" value={resultLabel} tone={s.done ? 'good' : 'accent'} />
      )}
    </>
  );

  return (
    <VizStage rail={rail}>
      <TreeBoard tree={displayTree} nodeClass={nodeClass} activeNode={s.active} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<ZigzagState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const queueVals = s.queue.map((i) => s.tree[i]! as number);
  return (
    <VizInspector>
      <VizStatRow k="level" v={s.levelNo} />
      <VizStatRow k="direction" v={s.ltr ? 'L→R' : 'R→L'} />
      <VizStatRow k="active" v={s.active !== null ? (s.tree[s.active]! as number) : '—'} />
      <VizStatRow k="queue" v={queueVals.length ? `[${queueVals.join(', ')}]` : '[]'} />
      <VizStatRow k="levels done" v={s.result.length} />
      <VizStatRow
        k="result"
        v={s.result.length ? s.result.map((r) => `[${r.join(',')}]`).join(' ') : '…'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-binary-tree-zigzag-level-order-traversal';
export const title = 'Binary Tree Zigzag Level Order Traversal';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The tree is [3, 9, 20, null, null, 15, 7]. What are the zigzag rows?',
    choices: [
      { label: '[3], [20, 9], [15, 7]. Level 1 is reversed', correct: true },
      { label: '[3], [9, 20], [15, 7]. No level flips' },
      { label: '[3], [20, 9], [7, 15]. Every level flips' },
      { label: '[3], [9, 20], [7, 15]. Only the last level flips' },
    ],
    explain:
      'The root stays [3]. Level 1 writes right to left. Level 2 writes left to right, so 15 stays ahead of 7.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'Level 1 dequeues 9 first, and the level size is 2. Where do 9 and 20 land?',
    choices: [
      { label: '9 at slot 1 and 20 at slot 0, so the row is [20, 9]', correct: true },
      { label: '9 at slot 0 and 20 at slot 1' },
      { label: 'Both at slot 1' },
      { label: '9 is skipped' },
    ],
    explain:
      'Right to left, position i lands at size - 1 - i. Position 0 lands at 1. Position 1 lands at 0.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Level 1 was written [20, 9]. What is the next queue?',
    choices: [
      { label: '15, then 7. Children were queued left, then right', correct: true },
      { label: '7, then 15. The reversed row reverses the children' },
      { label: '9, then 20. The same level is repeated' },
      { label: 'Empty. A reversed level enqueues nothing' },
    ],
    explain: 'The level is drained left to right. Only the write slot flips.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Level 0 was [3]. Level 1 is still filled left to right. What row is written?',
    choices: [
      { label: '[9, 20], but the flipped row is [20, 9]', correct: true },
      { label: '[20, 9]. The first level is already reversed' },
      { label: '[3, 9, 20]. Levels are concatenated' },
      { label: '[7, 15]. The last level is written early' },
    ],
    explain:
      'The direction starts left to right and flips once per finished level. Level 1 is the first reversed row.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each node is enqueued once and every row is stored. What is the cost?',
    choices: [
      { label: 'O(n) time and O(n) space', correct: true },
      { label: 'O(n^2) time — each level restarts the walk' },
      { label: 'O(n) time and O(1) space — the queue is not stored' },
      { label: 'O(h) time — only the reversed levels are visited' },
    ],
    explain: 'The queue and the stored rows together hold every node.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'zz1', label: '[3,9,20,null,null,15,7]', value: { tree: [3, 9, 20, null, null, 15, 7] } },
    { id: 'zz2', label: '[1,2,3,4,5,6,7]', value: { tree: [1, 2, 3, 4, 5, 6, 7] } },
    {
      id: 'zz3',
      label: 'empty tree',
      value: { tree: [] },
      hint: 'Expected []: with no root there are no levels, so the result is an empty list of rows.',
    },
  ] satisfies SampleInput<ZigzagInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ZigzagState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    const label = s.result.map((r) => `[${r.join(',')}]`).join(' ') || '[]';
    return { ok: true, label };
  },
};
