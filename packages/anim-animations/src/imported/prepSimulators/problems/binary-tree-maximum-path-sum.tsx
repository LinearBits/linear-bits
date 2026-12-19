import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';
import { TreeBoard } from '@linear-anim/runtime';

// Level-order array; null marks an absent slot. Children of i are 2i+1, 2i+2.
type LevelOrderTree = (number | null)[];

interface PathSumInput {
  tree: LevelOrderTree;
}

interface PathSumState {
  tree: LevelOrderTree;
  active: number | null; // node index currently being processed (post-order)
  visited: number[]; // node indices whose gain has been computed
  left: number | null; // floored gain coming up from the left child
  right: number | null; // floored gain coming up from the right child
  through: number | null; // best path THROUGH this node: val + left + right
  best: number; // running global maximum path sum
  gain: number | null; // value this node returns to its parent: val + max(left, right)
  result: number | null; // final answer, set on the DONE frame
  done: boolean;
}

const NEG_INF = -(2 ** 31);

const leftChild = (i: number) => 2 * i + 1;
const rightChild = (i: number) => 2 * i + 2;

function record({ tree }: PathSumInput): Frame<PathSumState>[] {
  const visited: number[] = [];
  let best = NEG_INF;

  const { emit, frames } = createPrepRecorder<PathSumState>(() => ({
    tree,
    active: null,
    visited: visited.slice(),
    left: null,
    right: null,
    through: null,
    best,
    gain: null,
    result: null,
    done: false,
  }));

  const present = (i: number) => i >= 0 && i < tree.length && tree[i]! != null;

  emit(
    'INIT',
    'best = -inf',
    'A path through a node may use both children. The gain sent upward uses only the better child, and a negative child is 0.',
    {},
  );

  // Post-order DFS. Returns the max gain this subtree can contribute to a path
  // that continues up through its parent (a single downward branch).
  const dfs = (i: number): number => {
    if (!present(i)) return 0;
    const val = tree[i]! as number;

    const l = dfs(leftChild(i));
    const r = dfs(rightChild(i));

    // Floor negative branch gains at 0 — a negative branch is worse than skipping it.
    const left = l < 0 ? 0 : l;
    const right = r < 0 ? 0 : r;

    emit(
      'VISIT',
      `node ${val}`,
      `Post-order visit of node ${val}. Its left branch offers gain ${left} (raw ${l}${l < 0 ? ', floored to 0' : ''}) and its right branch offers gain ${right} (raw ${r}${r < 0 ? ', floored to 0' : ''}). Negative branches are floored to 0 because skipping them beats subtracting.`,
      { active: i, left, right },
    );

    // The best path with node i as its highest point (turning point) uses BOTH branches.
    const through = val + left + right;
    if (through > best) {
      best = through;
      emit(
        'BEST',
        `best = ${best}`,
        `A path turning at node ${val} is worth ${val} + ${left} + ${right} = ${through}. That beats the previous best, so the global maximum is now ${best}.`,
        { active: i, left, right, through, best },
        'good',
      );
    } else {
      emit(
        'THROUGH',
        `through = ${through}`,
        `A path turning at node ${val} is worth ${val} + ${left} + ${right} = ${through}, which does not beat the current best of ${best}. Leave the global maximum unchanged.`,
        { active: i, left, right, through, best },
      );
    }

    // But a path continuing UP to the parent can only take ONE branch.
    const gain = val + Math.max(left, right);
    visited.push(i);
    emit(
      'RETURN',
      `return ${gain}`,
      i === 0
        ? `The root has no parent, so its one-branch return ${val} + max(${left}, ${right}) = ${gain} goes unused; the answer is the running best.`
        : `To hand upward, node ${val} may keep only one branch, so it returns ${val} + max(${left}, ${right}) = ${gain} to its parent.`,
      { active: i, left, right, gain },
    );

    return gain;
  };

  dfs(0);

  emit(
    'DONE',
    `answer = ${best}`,
    `Every node has been visited in post-order. The largest path sum found anywhere in the tree is ${best}.`,
    { result: best, best, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<PathSumState>) {
  const s = frame.state;
  const visitedSet = new Set(s.visited);
  const nodeClass = (i: number) => {
    if (s.active === i) return 'team-1';
    if (visitedSet.has(i)) return 'team-2';
    return 'team-0';
  };
  const activeVal = s.active !== null ? s.tree[s.active]! : null;
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        best = <span className="font-mono text-ink">{s.best === NEG_INF ? '−∞' : s.best}</span>
        {activeVal != null && (
          <>
            {' · '}at node <span className="font-mono text-ink">{activeVal}</span>
          </>
        )}
      </div>
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.active} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        {s.active !== null && s.left !== null && s.right !== null ? (
          <>
            left {s.left} · right {s.right}
            {s.through !== null && <> · through {s.through}</>}
            {s.gain !== null && <> · return {s.gain}</>}
          </>
        ) : (
          'post-order DFS'
        )}
      </div>
      {s.result !== null && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>→ {s.result}</div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<PathSumState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const activeVal = s.active !== null ? s.tree[s.active]! : null;
  return (
    <VizInspector>
      <VizStatRow k="node" v={activeVal ?? '—'} />
      <VizStatRow k="left gain" v={s.left ?? '—'} />
      <VizStatRow k="right gain" v={s.right ?? '—'} />
      <VizStatRow k="through (val+L+R)" v={s.through ?? '—'} />
      <VizStatRow k="return (val+max)" v={s.gain ?? '—'} />
      <VizStatRow k="visited" v={s.visited.length} />
      <VizStatRow k="best" v={s.best === NEG_INF ? '−∞' : s.best} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-binary-tree-maximum-path-sum';
export const title = 'Binary Tree Maximum Path Sum';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The tree is [-10, 9, 20, null, null, 15, 7]. What is the maximum path sum?',
    choices: [
      { label: '42. The path is 15, 20, 7', correct: true },
      { label: '34. The path is forced through -10' },
      { label: '35. The one-branch gain is the answer' },
      { label: '9. The walk stops at the left child' },
    ],
    explain: 'Node 20 turns through both children: 15 + 20 + 7 = 42. The root path is only 34.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'Node 20 has child gains 15 and 7. What is written, and what is returned?',
    choices: [
      { label: 'Best becomes 42. The parent receives 35', correct: true },
      { label: 'The parent receives 42' },
      { label: '7 is dropped from the best as well' },
      { label: 'The return is 15 + 7, and 20 is left out' },
    ],
    explain:
      'Both children count in the turn. Only the larger one, 15, continues upward: 20 + 15 = 35.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The tree is [1, 2, 3]. What is the maximum path sum?',
    choices: [
      { label: '6. The path is 2, 1, 3', correct: true },
      { label: '3. Only the larger child is kept' },
      { label: '5. The root keeps one child' },
      { label: '1. A path must be a single node' },
    ],
    explain: 'The root turns through both children: 2 + 1 + 3 = 6.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The tree is [10, 5, -20, 4, 3]. Node 5 sends both child gains upward. What answer appears?',
    choices: [
      { label: '22, but the real answer is 19. A path cannot fork on the way up', correct: true },
      { label: '19. Sending both branches is correct' },
      { label: '12. The fork at 5 is the whole answer' },
      { label: '0. The -20 branch cancels the tree' },
    ],
    explain:
      'The path through 5 is 12, and the gain sent up is 5 + 4 = 9. Then 4 → 5 → 10 is 19. Sending 12 makes the root 22.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Every node is visited once and the recursion holds one root-to-leaf chain. The tree [-3, -2, -5] is all negative. What is true?',
    choices: [
      { label: 'O(n) time and O(h) space, and the answer is -2, not 0', correct: true },
      { label: 'O(n^2) time — every node is tried as a new root' },
      { label: 'O(n) time and O(1) space — the call stack is not stored' },
      { label: 'The answer is 0 because negative branches are floored' },
    ],
    explain:
      'Child gains floor at 0, but the node itself can be the path. The best single node is -2.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'bmps1',
      label: '[-10,9,20,null,null,15,7] → 42',
      value: { tree: [-10, 9, 20, null, null, 15, 7] },
    },
    { id: 'bmps2', label: '[1,2,3] → 6', value: { tree: [1, 2, 3] } },
    {
      id: 'bmps-neg',
      label: '[-3,-2,-5] → -2',
      value: { tree: [-3, -2, -5] },
      hint: 'Expected -2: every value is negative, so the best path is the single node -2; a best that starts at 0 would wrongly answer 0.',
    },
    {
      id: 'bmps-fork',
      label: '[10,5,-20,4,3] → 19',
      value: { tree: [10, 5, -20, 4, 3] },
      hint: 'Expected 19 (4 → 5 → 10): the -20 branch is clamped to 0, and node 5 hands up only 5 + 4 = 9, not its two-branch 12, which would give a forked 22.',
    },
  ] satisfies SampleInput<PathSumInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PathSumState | undefined;
    return s?.result != null
      ? { ok: true, label: `max path = ${s.result}` }
      : { ok: false, label: 'no result' };
  },
};
