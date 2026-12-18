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
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailStack,
  RailResult,
} from '@linear-anim/runtime';

interface DoublyInput {
  /** Level-order tree; null marks an absent slot. Children of i are 2i+1, 2i+2. */
  tree: (number | null)[];
}

type NodeStatus = 'idle' | 'active' | 'done';

interface DoublyState {
  tree: (number | null)[];
  status: NodeStatus[]; // per level-order index
  active: number | null; // index currently being visited (ring)
  prev: number | null; // previous linked node (tree index)
  list: number[]; // values of the doubly-linked list built so far (in order)
  head: number | null; // value of the list head, once known
  done: boolean;
}

function record({ tree }: DoublyInput): Frame<DoublyState>[] {
  const status: NodeStatus[] = tree.map(() => 'idle');
  const list: number[] = [];

  let prevIdx: number | null = null;
  let headVal: number | null = null;

  const { emit, frames } = createPrepRecorder<DoublyState>(() => ({
    tree: tree,
    status: status.slice(),
    prev: prevIdx,
    list: list.slice(),
    head: headVal,
    active: null,
    done: false,
  }));

  emit(
    'INIT',
    'inorder',
    'Walk left, then the node, then right. Copy each visit onto the tail of a new list. Both ends are nil. An empty tree returns null.',
    { active: null, done: false },
  );

  const dfs = (i: number) => {
    if (i >= tree.length || tree[i]! == null) return;
    const left = 2 * i + 1;
    const right = 2 * i + 2;
    const val = tree[i]! as number;

    if (left < tree.length && tree[left]! != null) {
      emit(
        'GO_LEFT',
        `↙ ${val}`,
        `At node ${val}: recurse left first so its whole left subtree is linked before ${val} itself.`,
        { active: i, done: false },
      );
    }
    dfs(left);

    // Visit this node.
    status[i]! = 'active';
    if (headVal === null) {
      headVal = val;
      emit(
        'HEAD',
        `head=${val}`,
        `${val} is the leftmost node, the first one the in-order walk visits, so its copy becomes the head of the list. There is no previous node to link back to yet.`,
        { active: i, done: false },
      );
    } else {
      const prevVal = tree[prevIdx as number]! as number;
      emit(
        'LINK',
        `${prevVal}↔${val}`,
        `Copy ${val} into a new list node and link it: prev.Next = ${val} and ${val}.Prev = ${prevVal}. This appends ${val} to the tail of the list.`,
        { active: i, done: false },
      );
    }
    list.push(val);
    prevIdx = i;
    status[i]! = 'done';
    const hasRight = right < tree.length && tree[right]! != null;
    emit(
      'ADVANCE',
      `prev=${val}`,
      hasRight
        ? `${val} is now the tail. Set prev = ${val}, then recurse right: its right subtree is linked after it.`
        : `${val} is now the tail. Set prev = ${val}. It has no right subtree, so the walk climbs back up.`,
      { active: i, done: false },
    );

    dfs(right);
  };

  dfs(0);

  if (headVal === null) {
    emit(
      'DONE',
      'head=null',
      'The tree is empty, so the walk visits nothing and the list stays empty — return null.',
      { active: null, done: true },
      'good',
    );
  } else {
    emit(
      'DONE',
      `head=${headVal}`,
      `In-order walk complete. The list holds the tree's values in in-order sequence, ${list.join(' ↔ ')}, with nil before the head and after the tail. Return the head ${headVal}. Time O(n); space O(h) for the recursion stack, beyond the n new list nodes.`,
      { active: null, done: true },
      'good',
    );
  }

  return frames;
}

function View({ frame }: PluginViewProps<DoublyState>) {
  const s = frame.state;
  const nodeClass = (i: number) => {
    if (s.active === i) return 'team-1';
    if (s.status[i]! === 'done') return 'team-2';
    return 'team-0';
  };
  const prevVal = s.prev !== null ? (s.tree[s.prev]! as number) : '—';
  const rail = (
    <>
      <RailGroup label="pointers">
        <RailStat k="head" v={s.head ?? '—'} tone="accent" />
        <RailStat k="prev" v={prevVal} />
      </RailGroup>
      <RailStack label="list" items={s.list.map(String)} highlightEnd="bottom" topLabel="head" />
      {s.done && (
        <RailResult label="result" value={s.list.length ? s.list.join('↔') : '∅'} tone="good" />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.active} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DoublyState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = s.active !== null ? (s.tree[s.active]! as number) : '—';
  const prevVal = s.prev !== null ? (s.tree[s.prev]! as number) : '—';
  return (
    <VizInspector>
      <VizStatRow k="cur (visiting)" v={cur} />
      <VizStatRow k="prev (tail)" v={prevVal} />
      <VizStatRow k="head" v={s.head ?? '—'} />
      <VizStatRow k="linked" v={s.list.length} />
      <VizStatRow k="list" v={s.list.length ? s.list.join('↔') : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-convert-binary-tree-to-doubly';
export const title = 'Convert binary tree to doubly';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The tree is [1, 3, 2, 4, 5]. What does the list look like?',
    choices: [
      { label: 'Head 4, then 4 ↔ 3 ↔ 5 ↔ 1 ↔ 2, with nil at both ends', correct: true },
      { label: 'Head 1, the root' },
      { label: 'A circle, with 2.Next = 4' },
      { label: 'Head 2, the rightmost node' },
    ],
    explain:
      'The walk visits 4, 3, 5, 1, 2. The first visit is the head, and the tail does not point back.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The head is 4. What is the next link?',
    choices: [
      { label: 'Visit 3 and set 4.Next = 3 and 3.Prev = 4', correct: true },
      { label: 'Visit 1, the parent' },
      { label: 'Visit 5 next' },
      { label: 'Set 2.Next = 4 before visiting 3' },
    ],
    explain:
      'After the left child, the node is copied, then the right subtree. 3 is the next visit.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The first visit in [1, 3, 2, 4, 5] has just happened. What is stored?',
    choices: [
      { label: 'The head is 4, and it has no previous node', correct: true },
      { label: '4 is already linked to 3' },
      { label: 'The head is 1' },
      { label: '4.Prev = 2' },
    ],
    explain: '4 is the leftmost node. Nothing has been visited before it.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The tree is [7, 9, 4, 2, null, 8]. The values are sorted into a list. What is missed?',
    choices: [
      { label: 'The visit order is 2 ↔ 9 ↔ 7 ↔ 8 ↔ 4, not 2 ↔ 4 ↔ 7 ↔ 8 ↔ 9', correct: true },
      { label: 'Nothing. The list must be sorted' },
      { label: 'The list should be the level order 7 ↔ 9 ↔ 4 ↔ 2 ↔ 8' },
      { label: 'A tree that is not sorted has no in-order walk, so the head is 7' },
    ],
    explain:
      'The order is left, node, right. 9 is visited after its left child 2 and before the root 7.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each node is copied once, and the walk recurses down the height. What is the cost?',
    choices: [
      { label: 'O(n) time and O(h) space', correct: true },
      { label: 'O(n log n) time — the values are sorted first' },
      { label: 'O(n) time and O(n²) space — every path is stored' },
      { label: 'O(h) time and O(1) space — only the root is copied' },
    ],
    explain: 'The walk visits each node once. The call depth is the height of the tree.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'cd1', label: 'Tree [1,3,2,4,5]', value: { tree: [1, 3, 2, 4, 5] } },
    {
      id: 'cd2',
      label: 'Tree [5,3,8,2,4,null,9]',
      value: { tree: [5, 3, 8, 2, 4, null, 9] },
    },
    {
      id: 'cd3',
      label: 'Non-BST [7,9,4,2,null,8]',
      value: { tree: [7, 9, 4, 2, null, 8] },
      hint: '2 ↔ 9 ↔ 7 ↔ 8 ↔ 4, head 2. This tree is not a BST, so the list follows in-order visit order (left, node, right), not sorted order — sorting the values would give 2 ↔ 4 ↔ 7 ↔ 8 ↔ 9.',
    },
    {
      id: 'cd4',
      label: 'Empty tree []',
      value: { tree: [] },
      hint: 'Empty tree → null. Nothing is visited, so there is no head to return — code that unhooks a dummy head with dummy.Next.Prev = nil crashes here.',
    },
  ] satisfies SampleInput<DoublyInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DoublyState | undefined;
    if (!s) return { ok: false, label: 'empty' };
    if (s.list.length === 0) return { ok: s.done, label: 'null' };
    return { ok: true, label: s.list.join(' ↔ ') };
  },
};
