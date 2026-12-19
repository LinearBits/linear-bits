import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
  type RunnerJsonValue,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { TreeBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface BstInput {
  nums: number[];
}

interface BstState {
  nums: number[];
  /** Level-order BST built so far; null = empty slot. Children of i are 2i+1, 2i+2. */
  tree: (number | null)[];
  l: number | null; // current sub-array left bound
  r: number | null; // current sub-array right bound
  m: number | null; // current mid = (l+r)/2, becomes this subtree's root
  pos: number | null; // heap index the current root lands at
  done: number[]; // heap indices already finalized as nodes
  finished: boolean;
}

function record({ nums }: BstInput): Frame<BstState>[] {
  const tree: (number | null)[] = [];
  const done: number[] = [];

  const setAt = (pos: number, val: number) => {
    while (tree.length <= pos) tree.push(null);
    tree[pos]! = val;
  };

  const { emit, frames } = createPrepRecorder<BstState>(() => ({
    nums,
    tree: tree.slice(),
    l: null,
    r: null,
    m: null,
    pos: null,
    done: done.slice(),
    finished: false,
  }));

  emit(
    'INIT',
    `n=${nums.length}`,
    'The array is already sorted. The middle index of a range is that subtree root. Recurse on the values before it and the values after it. An empty range is null.',
    {},
  );

  // build(l, r) mirrors the Go solution, threading `pos` = heap index of the
  // current subtree root so we can place it into the level-order `tree`.
  const build = (l: number, r: number, pos: number): void => {
    if (l > r) {
      emit(
        'EMPTY',
        `[${l},${r}] empty`,
        `Range [${l}, ${r}] is empty (l > r), so this branch has no node — return nil.`,
        { l, r, pos },
      );
      return;
    }
    const m = Math.floor((l + r) / 2);
    emit(
      'MID',
      `m=${m}`,
      `In range [${l}, ${r}] the middle index is m = ⌊(${l} + ${r}) / 2⌋ = ${m}, so nums[${m}] = ${nums[m]!} becomes the root of this subtree. Values left of ${m} are smaller, values right are larger.`,
      { l, r, m, pos },
    );
    setAt(pos, nums[m]!);
    done.push(pos);
    emit(
      'PLACE',
      `node ${nums[m]!}`,
      `Place ${nums[m]!} as this subtree's root. Now recurse left on [${l}, ${m - 1}] then right on [${m + 1}, ${r}].`,
      { l, r, m, pos },
      'good',
    );
    build(l, m - 1, 2 * pos + 1);
    build(m + 1, r, 2 * pos + 2);
  };

  build(0, nums.length - 1, 0);

  emit(
    'DONE',
    'balanced BST',
    `Every element has been placed. The tree is a height-balanced BST because each subtree used its own middle element as the root. Time O(n), Space O(n).`,
    { finished: true },
    'good',
  );
  return frames;
}

/** Level order (null for an absent child) of a heap-indexed tree: children of real nodes only, trailing nulls trimmed. */
function levelOrder(tree: (number | null)[]): (number | null)[] {
  const out: (number | null)[] = [];
  const queue: number[] = tree.length > 0 && tree[0] != null ? [0] : [];
  if (queue.length) out.push(tree[0]!);
  while (queue.length) {
    const i = queue.shift()!;
    for (const child of [2 * i + 1, 2 * i + 2]) {
      const value = child < tree.length ? tree[child]! : null;
      out.push(value);
      if (value != null) queue.push(child);
    }
  }
  while (out.length && out[out.length - 1] == null) out.pop();
  return out;
}

/**
 * Every height-balanced BST whose in-order sequence is `nums`, in the runner's JSON
 * shape. The middle of an even-length range is a free choice, so any of these trees
 * is a correct answer and the judge accepts exactly this set. linear-learn's
 * generate-runner-cases.mts reuses it for the server-private judge case.
 */
export function balancedBsts(nums: number[]): RunnerJsonValue[] {
  type Built = { tree: RunnerJsonValue; height: number };
  const build = (l: number, r: number): Built[] => {
    if (l > r) return [{ tree: null, height: 0 }];
    const out: Built[] = [];
    for (let m = l; m <= r; m++) {
      for (const left of build(l, m - 1)) {
        for (const right of build(m + 1, r)) {
          if (Math.abs(left.height - right.height) > 1) continue;
          out.push({
            tree: { Val: nums[m]!, Left: left.tree, Right: right.tree },
            height: 1 + Math.max(left.height, right.height),
          });
        }
      }
    }
    return out;
  };
  return build(0, nums.length - 1).map((built) => built.tree);
}

function View({ frame }: PluginViewProps<BstState>) {
  const s = frame.state;
  const doneSet = new Set(s.done);
  const nodeClass = (i: number) => {
    if (s.pos === i && s.m !== null) return 'team-1';
    if (doneSet.has(i)) return 'team-2';
    return 'team-0';
  };
  const activePos = s.m !== null ? s.pos : null;
  const range = s.l !== null && s.r !== null ? `[${s.l}, ${s.r}]` : '—';
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        nums = <span className="font-mono text-ink">[{s.nums.join(', ')}]</span>
        {s.m !== null && (
          <>
            {' · '}mid ={' '}
            <span className="font-mono text-ink">
              nums[{s.m}] = {s.nums[s.m]!}
            </span>
          </>
        )}
      </div>
      {s.tree.length === 0 ? (
        <div className={cn('py-4 font-mono', vizText.sm, 'text-ink3')}>empty tree</div>
      ) : (
        <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={activePos} />
      )}
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>build(l, r) on {range}</div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<BstState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const nodeCount = s.tree.filter((v) => v !== null).length;
  return (
    <VizInspector>
      <VizStatRow k="l" v={s.l ?? '—'} />
      <VizStatRow k="r" v={s.r ?? '—'} />
      <VizStatRow k="m = (l+r)/2" v={s.m ?? '—'} />
      <VizStatRow k="nums[m] (root)" v={s.m !== null ? s.nums[s.m]! : '—'} />
      <VizStatRow k="nodes placed" v={nodeCount} />
      <VizStatRow k="status" v={s.finished ? 'balanced BST' : '…building'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-convert-sorted-array-to-bst';
export const title = 'Convert sorted array to BST';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The array is [-10,-3,0,5,9]. What level order does the floor-middle build return?',
    choices: [
      { label: '[0,-10,5,null,-3,null,9]. Index 2 is the root', correct: true },
      { label: '[-10,-3,0,5,9]. The first value is the root' },
      { label: '[9,5,0,-3,-10]. The last value is the root' },
      { label: '[-3,-10,0,null,null,5,9]. Index 1 is the root' },
    ],
    explain: 'The range is indices 0 through 4. The middle index is 2, so 0 is the root.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '0 is placed, and the left range is indices 0 through 1. What is placed next?',
    choices: [
      { label: '-10 from index 0, then -3 as its right child', correct: true },
      { label: '-3 as the left child, leaving -10 unused' },
      { label: 'Both -10 and -3 as children of 0' },
      { label: '5, before the left range is finished' },
    ],
    explain:
      'The middle of indices 0 and 1 is index 0. The only remaining index is 1, on the right of -10.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just after placing 0 in [-10,-3,0,5,9], which ranges remain?',
    choices: [
      { label: 'Left is indices 0 through 1. Right is indices 3 through 4', correct: true },
      { label: 'The left range still includes index 2' },
      { label: 'The right range starts at index 2' },
      { label: 'Nothing remains. Only the root was required' },
    ],
    explain: 'The root index is excluded from both child ranges. Values before it are smaller.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The array is [1,2,3,4,5,6,7], and each value is inserted in order into a plain tree. What is missed?',
    choices: [
      {
        label: 'The middle of the full array is 4, so the level order is [4,2,6,1,3,5,7]',
        correct: true,
      },
      { label: 'A right spine [1,null,2,null,3,...] is still considered height-balanced' },
      { label: 'The array order is already the level order' },
      { label: 'The last value 7 should be the root' },
    ],
    explain: 'Index 3 is 4. Its left half is 1, 2, 3 and its right half is 5, 6, 7.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Every index is placed once, and the result stores every node. What is the cost?',
    choices: [
      { label: 'O(n) time and O(n) space', correct: true },
      { label: 'O(log n) time and O(n) space — only the height is walked' },
      { label: 'O(n) time and O(1) space — nothing is stored beyond the root' },
      { label: 'O(n^2) time and O(n) space — each range is copied' },
    ],
    explain: 'Each index becomes one node. The tree itself holds n nodes.',
  },
];
const inputs = [
  {
    id: 'csb1',
    label: '[-10,-3,0,5,9]',
    value: { nums: [-10, -3, 0, 5, 9] },
    hint: 'This solution returns [0,-10,5,null,-3,null,9] (lower middle of each even range). The upper middle gives [0,-3,9,-10,null,5], which is also correct: any of the 6 height-balanced BSTs over these values is accepted.',
  },
  {
    id: 'csb2',
    label: '[1,2,3,4,5,6,7]',
    value: { nums: [1, 2, 3, 4, 5, 6, 7] },
    hint: 'This solution returns the perfect tree [4,2,6,1,3,5,7]: every range has odd length, so both middle choices agree. Any of the 17 height-balanced BSTs over 1..7 is accepted; inserting the values one by one into a plain BST is not balanced.',
  },
] satisfies SampleInput<BstInput>[];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs,
  runnerCases: inputs.map((input) => ({
    id: input.id,
    inputId: input.id,
    comparator: { kind: 'one-of' as const, options: balancedBsts(input.value.nums) },
  })),
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BstState | undefined;
    const nodeCount = s ? s.tree.filter((v) => v !== null).length : 0;
    const ok = !!s && nodeCount === s.nums.length;
    if (!s || nodeCount === 0) return { ok, label: 'null' };
    return {
      ok,
      label: `[${levelOrder(s.tree)
        .map((v) => (v == null ? 'null' : v))
        .join(',')}]`,
    };
  },
};
