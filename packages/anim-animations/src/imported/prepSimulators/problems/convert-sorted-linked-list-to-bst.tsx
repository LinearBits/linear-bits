import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
  type RunnerJsonValue,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';
import { TreeBoard } from '@linear-anim/runtime';

interface ListToBstInput {
  /** Sorted (ascending) values of the linked list, head → tail. */
  list: number[];
}

type Status = 'idle' | 'active' | 'done';

interface ListToBstState {
  list: number[]; // the sorted list values, head → tail
  cur: number | null; // index into `list` of the current head cursor
  tree: (number | null)[]; // level-order BST built so far (null = empty slot)
  status: Status[]; // per tree-slot visit status
  active: number | null; // tree slot currently being processed
  built: number[]; // list values consumed as roots so far (in-order)
  done: boolean;
}

function record({ list }: ListToBstInput): Frame<ListToBstState>[] {
  const n = list.length;

  // Map each build(l, r) call to a stable level-order tree slot so the whole
  // tree is laid out consistently as nodes get filled in. Root = slot 0,
  // children of slot i live at 2i+1 (left) and 2i+2 (right).
  const capacity = n === 0 ? 1 : Math.pow(2, Math.ceil(Math.log2(n + 1)) + 1);
  const tree: (number | null)[] = new Array<number | null>(capacity).fill(null);
  const status: Status[] = new Array<Status>(capacity).fill('idle');
  const built: number[] = [];

  let cur = 0;

  const { emit, frames } = createPrepRecorder<ListToBstState>(() => ({
    list,
    cur: cur < n ? cur : null,
    tree: tree.slice(),
    status: status.slice(),
    active: null,
    built: built.slice(),
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    'Count the nodes, then build each range in order. Build the left half first so the cursor lands on the middle value, take that node as the root, then build the right half. An empty list is null.',
    {},
  );

  if (n === 0) {
    emit(
      'DONE',
      'empty',
      'The list is empty, so the BST is empty — return null.',
      { done: true },
      'good',
    );
    return frames;
  }

  // Recursive builder mirroring the Go solution. `slot` is the level-order tree
  // index assigned to this build(l, r) call.
  const build = (l: number, r: number, slot: number): void => {
    if (l > r) return;
    const m = (l + r) >> 1;
    const left = 2 * slot + 1;
    const right = 2 * slot + 2;

    emit(
      'RANGE',
      `[${l},${r}] m=${m}`,
      l <= m - 1
        ? `Enter build(${l}, ${r}). The middle index is m = (${l} + ${r}) / 2 = ${m}; that middle element will become the root of this subtree. But first we must build its left subtree, which consumes the ${m - l} smaller value${m - l === 1 ? '' : 's'} so the head cursor reaches the middle value.`
        : `Enter build(${l}, ${r}). The middle index is m = (${l} + ${r}) / 2 = ${m}; that middle element will become the root of this subtree. Its left half is empty, so the head cursor already points at the middle value.`,
      { active: slot, status: status.slice() },
    );

    // Build LEFT first — this drains the smaller values from the list head.
    if (l <= m - 1) {
      emit(
        'GO_LEFT',
        `build(${l},${m - 1})`,
        `Recurse into the left half build(${l}, ${m - 1}) before touching this node. Its values are all smaller, so they must be consumed from the list first.`,
        { active: slot, status: status.slice() },
      );
    }
    build(l, m - 1, left);

    // Take the CURRENT list head as this node's value, then advance the cursor.
    const nodeVal = list[cur]!;
    tree[slot]! = nodeVal;
    status[slot]! = 'active';
    built.push(nodeVal!);
    emit(
      'TAKE',
      `root=${nodeVal}`,
      l <= m - 1
        ? `The left subtree is done, so the head cursor now points at ${nodeVal} — exactly the middle value for range [${l}, ${r}]. Make ${nodeVal} the root of this subtree and attach the left subtree we just built.`
        : `The head cursor points at ${nodeVal} — exactly the middle value for range [${l}, ${r}]. Make ${nodeVal} the root of this subtree; its left child stays empty.`,
      { active: slot },
    );
    cur++;
    emit(
      'ADVANCE',
      `cur→${cur < n ? list[cur]! : 'end'}`,
      cur >= n
        ? `Advance the head cursor past ${nodeVal}. It now points past the end of the list: every value has been placed.`
        : m + 1 <= r
          ? `Advance the head cursor past ${nodeVal}. It now points at ${list[cur]!}, the first value of ${nodeVal}'s right subtree.`
          : `Advance the head cursor past ${nodeVal}. It now points at ${list[cur]!}; ${nodeVal} has no right subtree, so ${list[cur]!} is taken next by an ancestor.`,
      { active: slot },
    );

    // Build RIGHT — the remaining larger values.
    if (m + 1 <= r) {
      emit(
        'GO_RIGHT',
        `build(${m + 1},${r})`,
        `Recurse into the right half build(${m + 1}, ${r}) to attach the larger values as ${nodeVal}'s right subtree.`,
        { active: slot },
      );
    }
    build(m + 1, r, right);

    status[slot]! = 'done';
    emit(
      'RETURN',
      `done ${nodeVal}`,
      slot === 0
        ? `Both subtrees of ${nodeVal} are attached, so the whole tree is complete with ${nodeVal} as its root.`
        : l === r
          ? `${nodeVal} is a leaf: both of its subtrees are empty. Return ${nodeVal} to its parent.`
          : `Both subtrees of ${nodeVal} are attached, so this subtree is complete. Return ${nodeVal} to its parent.`,
      { active: slot },
    );
  };

  build(0, n - 1, 0);

  emit(
    'DONE',
    `root=${tree[0]!}`,
    `The whole list has been consumed in order and the balanced BST is built. Its in-order traversal is exactly the original sorted list ${list.join(', ')}. Return the root ${tree[0]!}.`,
    { done: true },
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
 * Every height-balanced BST whose in-order sequence is `list`, in the runner's JSON
 * shape. The middle of an even-length range is a free choice (the slow/fast split
 * takes the upper one), so any of these trees is a correct answer. linear-learn's
 * generate-runner-cases.mts reuses it for the server-private judge case.
 */
export function balancedBsts(list: number[]): RunnerJsonValue[] {
  type Built = { tree: RunnerJsonValue; height: number };
  const build = (l: number, r: number): Built[] => {
    if (l > r) return [{ tree: null, height: 0 }];
    const out: Built[] = [];
    for (let m = l; m <= r; m++) {
      for (const left of build(l, m - 1)) {
        for (const right of build(m + 1, r)) {
          if (Math.abs(left.height - right.height) > 1) continue;
          out.push({
            tree: { Val: list[m]!, Left: left.tree, Right: right.tree },
            height: 1 + Math.max(left.height, right.height),
          });
        }
      }
    }
    return out;
  };
  return build(0, list.length - 1).map((built) => built.tree);
}

function View({ frame }: PluginViewProps<ListToBstState>) {
  const s = frame.state;
  const nodeClass = (i: number) => {
    const st = s.status[i]! ?? 'idle';
    if (st === 'active') return 'team-1';
    if (st === 'done') return 'team-2';
    return 'team-0';
  };
  const listCells = s.list.map((v, i) => {
    if (s.cur === i) return `▸${v}`;
    return String(v);
  });
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        sorted list:{' '}
        <span className="font-mono text-ink">{listCells.length ? listCells.join('  ') : '·'}</span>
      </div>
      <div className={cn(vizText.sm, 'text-ink3')}>
        head cursor →{' '}
        <span className="font-mono text-ink">{s.cur !== null ? s.list[s.cur]! : 'end'}</span>
      </div>
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.active} />
      <div className={cn('mt-1 font-mono', vizText.base, s.done ? 'text-good' : 'text-ink')}>
        in-order taken: {s.built.length ? s.built.join(', ') : '·'}
      </div>
      <div className={cn('mt-1', vizText.sm, 'text-ink3')}>
        current subtree ringed; roots taken in sorted order
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<ListToBstState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="list length" v={s.list.length} />
      <VizStatRow k="head cursor" v={s.cur !== null ? s.list[s.cur]! : 'end'} />
      <VizStatRow k="roots taken" v={s.built.length} />
      <VizStatRow
        k="active subtree"
        v={s.active !== null && s.tree[s.active]! != null ? s.tree[s.active]! : '—'}
      />
      <VizStatRow k="root" v={s.tree[0]! != null ? s.tree[0]! : '…'} />
      <VizStatRow k="in-order" v={s.built.length ? s.built.join(',') : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-convert-sorted-linked-list-to-bst';
export const title = 'Convert sorted linked list to BST';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The list is 1→2→3→4→5→6→7. What level order does the inorder build return?',
    choices: [
      { label: '[4,2,6,1,3,5,7]. The left half is consumed before 4 is taken', correct: true },
      { label: '[1,null,2,null,3,null,4,null,5,null,6,null,7]. The head is the root' },
      { label: '[7,6,5,4,3,2,1]. The tail is the root' },
      { label: '[1,2,3,4,5,6,7]. List order is already the level order' },
    ],
    explain:
      'The range middle is index 3. Building the left half first places 1, 2, and 3, so the cursor is on 4.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The left range is the first three nodes of 1→7. What is taken next?',
    choices: [
      { label: '1 as a leaf, then 2, then 3 as the right child of 2', correct: true },
      { label: '2 before 1, because the middle of the half is chosen first' },
      { label: '4, before any left node' },
      { label: '1, 2, and 3 as three children of 4' },
    ],
    explain:
      'The left range is indices 0 through 2. Its own left half is the single node 1, then 2, then 3.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just before 4 is taken from 1→2→3→4→5→6→7, what has the cursor already done?',
    choices: [
      { label: 'Placed 1, 2, and 3. The cursor is on 4', correct: true },
      { label: 'Nothing. The cursor is still on 1 because the root is chosen first' },
      { label: 'Placed 5, 6, and 7' },
      { label: 'Finished. 4 was never a node' },
    ],
    explain:
      'The left half of a 7-node list is three nodes. They are taken before the middle value.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The head of 1→7 is taken as the root immediately. What is missed?',
    choices: [
      {
        label: 'Build the left subtree first so the list head is consumed in-order',
        correct: true,
      },
      { label: 'Nothing. A list has no middle index, so the head must be the root' },
      { label: 'The right half should be built first so 7 becomes the root' },
      { label: 'A non-empty list should return null' },
    ],
    explain:
      'The cursor only reaches 4 after 1, 2, and 3 have been placed. An empty list is the case that returns null.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Every node is taken once, and the result stores every node. What is the cost?',
    choices: [
      { label: 'O(n) time and O(n) space', correct: true },
      { label: 'O(log n) time and O(n) space — only the height is walked' },
      { label: 'O(n) time and O(1) space — nothing is stored beyond the cursor' },
      { label: 'O(n^2) time and O(n) space — the list is copied for each range' },
    ],
    explain: 'Each node is taken once. The tree itself holds n nodes.',
  },
];
const inputs = [
  {
    id: 'cll1',
    label: '[1,2,3,4,5,6,7]',
    value: { list: [1, 2, 3, 4, 5, 6, 7] },
    hint: 'This solution returns the perfect tree [4,2,6,1,3,5,7]: every range has odd length, so either middle choice gives it. Any of the 17 height-balanced BSTs over these values is accepted.',
  },
  {
    id: 'cll2',
    label: '[-10,-3,0,5,9]',
    value: { list: [-10, -3, 0, 5, 9] },
    hint: 'This solution returns [0,-10,5,null,-3,null,9] (lower middles). The slow/fast split takes upper middles and returns [0,-3,9,-10,null,5], which is also accepted: any of the 6 height-balanced BSTs is.',
  },
] satisfies SampleInput<ListToBstInput>[];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs,
  runnerCases: inputs.map((input) => ({
    id: input.id,
    inputId: input.id,
    comparator: { kind: 'one-of' as const, options: balancedBsts(input.value.list) },
  })),
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ListToBstState | undefined;
    if (!s) return { ok: false, label: 'empty' };
    if (s.list.length === 0) return { ok: s.done, label: 'null' };
    // The BST is correct iff its in-order traversal equals the original sorted list.
    const ok = s.built.length === s.list.length && s.built.every((v, i) => v === s.list[i]!);
    return {
      ok,
      label: `[${levelOrder(s.tree)
        .map((v) => (v == null ? 'null' : v))
        .join(',')}]`,
    };
  },
};
