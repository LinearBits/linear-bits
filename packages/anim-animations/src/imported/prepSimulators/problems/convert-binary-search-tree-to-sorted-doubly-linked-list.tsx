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
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';

interface BstInput {
  /** Level-order array; null marks an absent slot. Children of i are 2i+1, 2i+2. Must be a valid BST. */
  tree: (number | null)[];
}

type Status = 'idle' | 'active' | 'done';

interface BstState {
  tree: (number | null)[];
  status: Status[]; // per-node visit status by tree index
  active: number | null; // node index currently being visited
  order: number[]; // in-order sequence of node indices linked so far
  first: number | null; // tree index of smallest node (head of DLL)
  last: number | null; // tree index of most recently linked node
  closed: boolean; // circular links first<->last connected
  done: boolean;
}

function record({ tree }: BstInput): Frame<BstState>[] {
  const status: Status[] = tree.map(() => 'idle');
  const order: number[] = [];
  let first: number | null = null;
  let last: number | null = null;

  const val = (i: number) => tree[i]! as number;

  const { emit, frames } = createPrepRecorder<BstState>(() => ({
    tree,
    status: status.slice(),
    active: null,
    order: order.slice(),
    first,
    last,
    closed: false,
    done: false,
  }));

  emit(
    'INIT',
    'in-order DFS',
    'Walk in order. Link each node to the previous one, and remember the first. After the walk, the first and last point at each other. An empty tree returns null.',
    {},
  );

  const inorder = (i: number) => {
    if (i >= tree.length || tree[i]! == null) return;
    const l = 2 * i + 1;
    const r = 2 * i + 2;

    // Recurse left first — smaller values are linked before this node.
    if (l < tree.length && tree[l]! != null) {
      emit(
        'GO_LEFT',
        `left of ${val(i)}`,
        `Before linking node ${val(i)}, recurse into its left subtree so every smaller value is placed first — that keeps the list sorted.`,
        { active: i, status: status.slice() },
      );
    }
    inorder(l);

    // Visit node i: this is the "process" step of in-order.
    status[i]! = 'active';
    if (last != null) {
      emit(
        'LINK',
        `${val(last)} → ${val(i)}`,
        `Visit node ${val(i)}. The previous in-order node was ${val(last)}, so link last.Right = ${val(i)} and ${val(i)}.Left = ${val(last)}, appending ${val(i)} to the tail of the list.`,
        { active: i },
      );
    } else {
      first = i;
      emit(
        'FIRST',
        `first = ${val(i)}`,
        `Visit node ${val(i)}. There is no previous node, so ${val(i)} is the smallest value and becomes first (the head of the doubly linked list).`,
        { active: i },
      );
    }
    order.push(i);
    last = i;
    status[i]! = 'done';
    const hasRight = r < tree.length && tree[r]! != null;
    emit(
      'ADVANCE',
      `last = ${val(i)}`,
      hasRight
        ? `Mark ${val(i)} as the most recent node (last = ${val(i)}). Its right subtree will be linked next.`
        : `Mark ${val(i)} as the most recent node (last = ${val(i)}). It has no right subtree, so the walk climbs back up.`,
      { active: i },
    );

    // Recurse right — larger values are linked after this node.
    if (hasRight) {
      emit(
        'GO_RIGHT',
        `right of ${val(i)}`,
        `Now recurse into ${val(i)}'s right subtree to link the values that come after it.`,
        { active: i },
      );
    }
    inorder(r);
  };

  inorder(0);

  // Close the ring: connect head and tail so it is circular.
  if (first != null && last != null) {
    emit(
      'CLOSE',
      `${val(last)} ⇄ ${val(first)}`,
      `Traversal done. Close the circle: first.Left = last (${val(first)}.Left = ${val(last)}) and last.Right = first (${val(last)}.Right = ${val(first)}). Return first (${val(first)}) as the head.`,
      { closed: true, done: true },
      'good',
    );
  } else {
    emit(
      'DONE',
      'empty tree',
      'The tree is empty, so there is nothing to link and no ring to close — return null.',
      { done: true },
      'good',
    );
  }

  return frames;
}

function View({ frame }: PluginViewProps<BstState>) {
  const s = frame.state;
  const nodeClass = (i: number) => {
    const st = s.status[i]! ?? 'idle';
    if (st === 'active') return 'team-1';
    if (st === 'done') return 'team-2';
    return 'team-0';
  };
  const chain = s.order.map((i) => s.tree[i]!);
  const headVal = s.first !== null ? s.tree[s.first]! : null;
  const tailVal = s.last !== null ? s.tree[s.last]! : null;
  const total = s.tree.filter((v) => v != null).length;

  if (total === 0) {
    return (
      <div className="board-area">
        <div className={cn(vizText.sm, 'text-ink3')}>
          empty tree · {s.done ? 'nothing to link, return null' : 'no node to visit'}
        </div>
      </div>
    );
  }

  // One slot per node: the list fills left to right in in-order, so an
  // unfilled slot reads as "not linked yet" rather than a missing board.
  const slots: (number | string)[] = [...chain];
  while (slots.length < total) slots.push('·');
  const pointers: ArrayPointer[] = [];
  if (chain.length) {
    pointers.push({ i: 0, label: 'first', tone: 'good', place: 'above' });
    pointers.push({ i: chain.length - 1, label: 'last', tone: 'accent', place: 'below' });
  }
  const slotTone = (i: number) =>
    i >= chain.length ? 'dead' : s.closed ? 'found' : s.order[i] === s.active ? 'match' : 'lo';

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        first = <span className="font-mono text-ink">{headVal ?? 'nil'}</span>
        {' · '}last = <span className="font-mono text-ink">{tailVal ?? 'nil'}</span>
      </div>
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.active} />
      <div className={cn(vizText.sm, 'text-ink3')}>bright = being linked · ringed = linked</div>
      <ArrayRow
        values={slots}
        cellTone={slotTone}
        pointers={pointers}
        windowRange={null}
        label={() => ''}
      />
      <div className={cn('font-mono', vizText.sm, s.closed ? 'text-good' : 'text-ink3')}>
        {s.closed
          ? `ring closed: ${tailVal} ⇄ ${headVal}`
          : `${chain.length} of ${total} linked${chain.length ? '' : ' yet'}`}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<BstState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const nodeVal = (i: number | null) => (i !== null && s.tree[i]! != null ? s.tree[i]! : '—');
  return (
    <VizInspector>
      <VizStatRow k="active node" v={s.active !== null ? nodeVal(s.active) : '—'} />
      <VizStatRow k="first (head)" v={nodeVal(s.first)} />
      <VizStatRow k="last (tail)" v={nodeVal(s.last)} />
      <VizStatRow k="linked count" v={s.order.length} />
      <VizStatRow k="list" v={s.order.length ? s.order.map((i) => s.tree[i]!).join(',') : '…'} />
      <VizStatRow k="circular" v={s.closed ? 'yes' : s.done ? 'empty' : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list';
export const title = 'Convert Binary Search Tree to Sorted Doubly Linked List';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The tree is [4, 2, 5, 1, 3]. What is the head of the circular list?',
    choices: [
      { label: '1, with 1.Left = 5 and 5.Right = 1', correct: true },
      { label: '4, the root' },
      { label: '5, the largest node' },
      { label: '1, and 1.Left stays empty' },
    ],
    explain:
      'In order the nodes are 1, 2, 3, 4, 5. The smallest is the head, and it points back to the largest.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '1 is already first in that tree. What is the next link?',
    choices: [
      { label: 'Visit 2 and set 1.Right = 2 and 2.Left = 1', correct: true },
      { label: 'Visit 4, the parent of 2' },
      { label: 'Visit 3, the right child of 2' },
      { label: 'Close the circle before visiting 2' },
    ],
    explain:
      'After the left child is placed, the node itself is linked. 2 comes immediately after 1.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The walk has just visited 1. What is stored?',
    choices: [
      { label: 'First and last are both 1, and no right link has been written', correct: true },
      { label: '1 is already linked to 4' },
      { label: 'First is 4, because the walk started at the root' },
      { label: 'The circle is closed, so 1.Left = 1' },
    ],
    explain:
      '1 has no in-order predecessor. It becomes the head, and the next visit writes the first link.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'First has just been set to 1, and the circle is closed immediately. What is missed?',
    choices: [
      {
        label: 'The circle must wait until last is 5, then 1.Left = 5 and 5.Right = 1',
        correct: true,
      },
      { label: 'Nothing. 1.Left = 1 is correct once the head is known' },
      { label: '1.Left should be 4, the root' },
      { label: 'The list must stay linear, so the circle is never closed' },
    ],
    explain:
      'The last node is not known until the walk finishes. An empty tree returns null and never closes a ring.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each node is linked once, and the walk recurses down the height. What is the cost?',
    choices: [
      { label: 'O(n) time and O(h) space', correct: true },
      { label: 'O(n) time and O(n) space — every node is copied into an array first' },
      { label: 'O(n²) time — each node is revisited for both directions' },
      { label: 'O(h) time and O(1) space — only the root is rewritten' },
    ],
    explain: 'The walk visits each node once. The call depth is the height of the tree.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    // Level-order BST: 4 / (2,5) / (1,3) -> in-order 1 2 3 4 5
    { id: 'bst1', label: 'BST [4,2,5,1,3]', value: { tree: [4, 2, 5, 1, 3] } },
    // Level-order BST: 3 / (1,4) / (null,2,null,5) -> in-order 1 2 3 4 5
    {
      id: 'bst2',
      label: 'BST [3,1,4,null,2,null,5]',
      value: { tree: [3, 1, 4, null, 2, null, 5] },
    },
    {
      id: 'bst3',
      label: 'Empty tree []',
      value: { tree: [] },
      hint: 'Empty tree → null. There is no node to link and no ring to close, so return null before first or last is ever touched.',
    },
  ] satisfies SampleInput<BstInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BstState | undefined;
    if (!s) return { ok: false, label: 'empty' };
    if (s.order.length === 0) return { ok: s.done, label: 'null' };
    const seq = s.order.map((i) => s.tree[i]!);
    return { ok: s.closed, label: seq.join(' ⇄ ') };
  },
};
