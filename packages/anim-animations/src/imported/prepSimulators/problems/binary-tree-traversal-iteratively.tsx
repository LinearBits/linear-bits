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
  RailStack,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';

interface TraversalInput {
  /** Level-order values; null marks an absent node (children of i are 2i+1, 2i+2). */
  tree: (number | null)[];
}

interface TraversalState {
  tree: (number | null)[];
  cur: number | null; // index of the current node (2i+1/2i+2 layout); null = walked off the tree
  stack: number[]; // node indices sitting on the explicit stack
  visited: number[]; // node indices already emitted to the output
  out: number[]; // in-order values collected so far
  done: boolean;
}

function record({ tree }: TraversalInput): Frame<TraversalState>[] {
  const n = tree.length;
  const left = (i: number) => 2 * i + 1;
  const right = (i: number) => 2 * i + 2;
  const exists = (i: number) => i >= 0 && i < n && tree[i]! !== null;
  const val = (i: number) => tree[i]! as number;

  const stack: number[] = [];
  const visited: number[] = [];
  const out: number[] = [];
  let cur: number | null = exists(0) ? 0 : null;

  const { emit, frames } = createPrepRecorder<TraversalState>(() => ({
    tree: tree,
    cur: cur,
    stack: stack.slice(),
    visited: visited.slice(),
    out: out.slice(),
    done: false,
  }));

  emit(
    'INIT',
    'iterative in-order',
    'Push the left spine. Pop to visit, then step to the right child.',
    {},
  );

  // for cur != nil || len(stack) > 0
  while (cur !== null || stack.length > 0) {
    // Push the whole left spine.
    while (cur !== null) {
      stack.push(cur);
      const c = cur;
      emit(
        'PUSH',
        `push ${val(c)}`,
        `cur is node ${val(c)} — push it onto the stack, then walk to its left child. We keep diving left, remembering each node so we can come back to it.`,
        {},
      );
      cur = exists(left(c)) ? left(c) : null;
    }

    // cur is null: pop the deepest un-visited node and visit it.
    const top = stack.pop() as number;
    cur = top;
    out.push(val(top));
    visited.push(top);
    emit(
      'VISIT',
      `visit ${val(top)}`,
      `Left is exhausted, so pop node ${val(top)} and visit it — append ${val(top)} to the output. In-order visits the left subtree, then the node, then the right subtree.`,
      {},
      'good',
    );

    // cur = cur.Right — dive into the right subtree next.
    cur = exists(right(top)) ? right(top) : null;
    emit(
      'RIGHT',
      cur !== null ? `go right → ${val(cur)}` : 'no right child',
      cur !== null
        ? `Now move to node ${val(top)}'s right child (${val(cur)}) and repeat: its left spine gets pushed next.`
        : `Node ${val(top)} has no right child, so cur becomes null. Next loop we pop the stack again (or stop if it is empty).`,
      {},
    );
  }

  emit(
    'DONE',
    `[${out.join(', ')}]`,
    out.length
      ? `Both cur and the stack are empty, so every node is visited. The in-order sequence is [${out.join(', ')}].`
      : `The tree is empty: cur starts null and the stack is empty, so the loop never runs. The in-order sequence is [].`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<TraversalState>) {
  const s = frame.state;
  const onStack = new Set(s.stack);
  const isVisited = new Set(s.visited);
  const nodeClass = (i: number) => {
    if (s.cur === i) return 'team-1';
    if (isVisited.has(i)) return 'team-2';
    if (onStack.has(i)) return 'team-1';
    return 'team-0';
  };
  const stackVals = s.stack.map((i) => String(s.tree[i]!));
  const outVals = s.out.map(String);
  const curVal = s.cur !== null ? String(s.tree[s.cur]!) : '—';
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="cur">
            <RailStat k="node" v={curVal} tone="accent" />
          </RailGroup>
          <RailStack label="stack" items={stackVals} />
          {s.done ? (
            <RailResult label="out" value={`[${s.out.join(', ')}]`} tone="good" />
          ) : (
            <RailStack label="out" items={outVals} />
          )}
        </>
      }
    >
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.cur} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<TraversalState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const curVal = s.cur !== null ? s.tree[s.cur]! : 'null';
  const stackVals = s.stack.map((i) => s.tree[i]!);
  return (
    <VizInspector>
      <VizStatRow k="cur" v={curVal ?? 'null'} />
      <VizStatRow k="stack size" v={s.stack.length} />
      <VizStatRow k="stack" v={stackVals.length ? `[${stackVals.join(', ')}]` : '[]'} />
      <VizStatRow k="visited" v={s.visited.length} />
      <VizStatRow k="out" v={`[${s.out.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-binary-tree-traversal-iteratively';
export const title = 'Binary tree traversal iteratively';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The tree is [1, 2, 3, 4, 5]. What is the inorder list?',
    choices: [
      { label: '[4, 2, 5, 1, 3]. The first pop visits 4', correct: true },
      { label: '[1, 2, 4, 5, 3]. Nodes are visited on the way down' },
      { label: '[4, 5, 2, 1, 3]. 5 comes out before 2' },
      { label: '[1, 3, 2, 5, 4]. The right child is walked first' },
    ],
    explain: 'The left spine is 1, 2, 4. After 4 and 2, the right child of 2 is 5, then 1, then 3.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The stack is [1, 2, 4] and cur is null. What happens next?',
    choices: [
      { label: 'Pop 4 and append it. The next pop is 2', correct: true },
      { label: 'Pop 1 first' },
      { label: 'Push 5 before any pop' },
      { label: 'Append 4 and also pop 2' },
    ],
    explain: 'A null cursor means the spine is done. 4 has no right child.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '2 was just visited. Its right child is 5. What is pushed next?',
    choices: [
      { label: '5, then it is popped before 1', correct: true },
      { label: "3. The root's right child comes before 5" },
      { label: 'Nothing. A right child is visited without a push' },
      { label: '1 again. The root goes back on the stack' },
    ],
    explain:
      "After a visit, cur becomes the right child and that node's left spine is pushed. 5 is a leaf, so the next pop is 5.",
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      '1 is pushed, and its left child 2 is still unvisited. The code appends 1 immediately. What does the list start with?',
    choices: [
      { label: '1, but the inorder list must start with 4', correct: true },
      { label: '4. Visiting on the push still walks left first' },
      { label: '2. The left child is written when the parent is pushed' },
      { label: 'Nothing. An early visit is ignored' },
    ],
    explain: 'Inorder visits a node only after its left spine has been pushed and popped.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each node is pushed and popped once. The stack holds one spine. An empty tree starts with cur null. What is true?',
    choices: [
      { label: 'O(n) time and O(h) space, and the empty tree returns []', correct: true },
      { label: 'O(n^2) time — the walk restarts at the root' },
      { label: 'O(n) time and O(1) space — the stack is not stored' },
      { label: 'The empty tree returns null' },
    ],
    explain:
      'The loop never runs when cur and the stack are both empty. A non-empty tree uses one spine of stack.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    // In-order of this tree is [4, 2, 5, 1, 3].
    { id: 'bt1', label: 'in-order of small tree', value: { tree: [1, 2, 3, 4, 5] } },
    // Right-leaning BST-ish tree; in-order is [1, 2, 3, 4].
    { id: 'bt2', label: 'right-leaning tree', value: { tree: [2, 1, 3, null, null, null, 4] } },
    {
      id: 'bt3',
      label: 'empty tree',
      value: { tree: [] },
      hint: 'Expected []: cur starts null and the stack is empty, so the loop never runs and nothing is pushed.',
    },
  ] satisfies SampleInput<TraversalInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as TraversalState | undefined;
    const out = s?.out ?? [];
    return { ok: !!s?.done, label: `[${out.join(', ')}]` };
  },
};
