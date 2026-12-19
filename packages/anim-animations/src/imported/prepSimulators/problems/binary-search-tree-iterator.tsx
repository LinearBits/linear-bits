import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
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
import { TreeBoard } from '@linear-anim/runtime';

interface BstInput {
  /** Level-order BST; null marks an absent child. Children of i are 2i+1, 2i+2. */
  tree: (number | null)[];
}

interface BstState {
  tree: (number | null)[];
  stack: number[]; // node indices on the controlled stack, bottom→top
  active: number | null; // node index being pushed / popped this step
  done: number[]; // node indices already yielded by Next()
  output: number[]; // yielded values, in call order
  hasNext: boolean;
  finished: boolean; // whole iteration complete
}

const L = (i: number) => 2 * i + 1;
const R = (i: number) => 2 * i + 2;

function record({ tree }: BstInput): Frame<BstState>[] {
  const stack: number[] = [];
  const done: number[] = [];
  const output: number[] = [];

  const val = (i: number): number => tree[i]! as number;
  const exists = (i: number): boolean => i >= 0 && i < tree.length && tree[i]! != null;

  const { emit, frames } = createPrepRecorder<BstState>(() => ({
    tree,
    stack: stack.slice(),
    active: null,
    done: done.slice(),
    output: output.slice(),
    hasNext: stack.length > 0,
    finished: false,
  }));

  // pushLeft(node): push node and every left descendant, emitting a frame per push.
  const pushLeft = (start: number) => {
    let node = start;
    if (!exists(node)) {
      emit(
        'PUSH_NONE',
        'null spine',
        `pushLeft on an empty subtree: nothing to push. The left-spine walk stops immediately.`,
        { active: null },
      );
      return;
    }
    while (exists(node)) {
      stack.push(node);
      emit(
        'PUSH',
        `push ${val(node)}`,
        `pushLeft: push node ${val(node)} onto the stack, then follow its LEFT child. This buries larger ancestors under their smaller left descendants so the smallest sits on top.`,
        { active: node },
      );
      node = L(node);
    }
    emit(
      'SPINE_DONE',
      'left spine done',
      `Reached a null left child, so the left spine is fully on the stack. The stack top is now the next-smallest unvisited value.`,
      { active: stack[stack.length - 1]! ?? null },
    );
  };

  emit(
    'INIT',
    'build iterator',
    "Push the left spine. next pops the top, then pushes the right child's left spine.",
    { active: exists(0) ? 0 : null },
  );

  // Constructor: pushLeft(root)
  pushLeft(0);

  // Drive the iterator: HasNext() / Next() until the stack drains.
  while (stack.length > 0) {
    const top = stack[stack.length - 1]!;
    emit(
      'HASNEXT',
      'hasNext = true',
      `HasNext(): the stack is non-empty, so there is another value to yield. The top of the stack, ${val(top!)}, is the next smallest.`,
      { active: top },
    );
    // Next(): pop top
    stack.pop();
    done.push(top!);
    output.push(val(top!));
    emit(
      'NEXT',
      `yield ${val(top!)}`,
      `Next(): pop ${val(top!)} and emit it — the in-order sequence so far is [${output.join(', ')}]. Now open its RIGHT subtree.`,
      { active: top },
      'good',
    );
    // pushLeft(top.Right)
    pushLeft(R(top!));
  }

  emit(
    'FINISHED',
    `[${output.join(', ')}]`,
    output.length
      ? `HasNext() is now false and the stack is empty. The iterator produced the full sorted order [${output.join(', ')}] using only O(h) stack space.`
      : `The tree is empty, so HasNext() is false from the start and the iterator yields nothing: [].`,
    { active: null, finished: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<BstState>) {
  const s = frame.state;
  const doneSet = new Set(s.done);
  const stackSet = new Set(s.stack);
  const nodeClass = (i: number) => {
    if (s.active === i) return 'team-1';
    if (doneSet.has(i)) return 'team-2';
    if (stackSet.has(i)) return 'team-1';
    return 'team-0';
  };
  const stackLabels = s.stack.map((i) => String(s.tree[i]! as number));
  const outputLabels = s.output.map(String);
  const topVal = s.stack.length > 0 ? String(s.tree[s.stack[s.stack.length - 1]!] as number) : '—';
  const rail = (
    <>
      <RailStack label="stack" items={stackLabels} topLabel="top" />
      <RailGroup label="state">
        <RailStat k="top" v={topVal} tone="accent" />
        <RailStat k="hasNext" v={s.hasNext ? 'true' : 'false'} />
      </RailGroup>
      <RailStack label="in-order" items={outputLabels} highlightEnd="bottom" />
      {s.finished && <RailResult label="result" value={`[${s.output.join(', ')}]`} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.active} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<BstState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const topVal = s.stack.length > 0 ? (s.tree[s.stack[s.stack.length - 1]!] as number) : '—';
  return (
    <VizInspector>
      <VizStatRow k="stack depth" v={s.stack.length} />
      <VizStatRow k="stack top" v={topVal} />
      <VizStatRow k="hasNext" v={s.hasNext ? 'true' : 'false'} />
      <VizStatRow k="yielded" v={s.output.length} />
      <VizStatRow k="in-order" v={s.output.length ? `[${s.output.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-binary-search-tree-iterator';
export const title = 'Binary Search Tree Iterator';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The tree is [7, 3, 15, null, null, 9, 20]. What does the iterator yield?',
    choices: [
      { label: '[3, 7, 9, 15, 20]. The first next pops 3', correct: true },
      { label: '[7, 3, 15, 9, 20]. The root comes first' },
      { label: '[3, 7, 15, 9, 20]. 9 is skipped until after 15' },
      { label: '[20, 15, 9, 7, 3]. It walks right spines' },
    ],
    explain: 'The left spine is 7 then 3, so 3 is on top. After 7, the next spine is 15 then 9.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt:
      'The constructor finished. The stack is [7, 3] with 3 on top. What does the first next do?',
    choices: [
      { label: 'Pop 3 and return it. The stack left is [7]', correct: true },
      { label: 'Pop 7 first' },
      { label: 'Push 15 before yielding anything' },
      { label: 'Return 3 and also pop 7' },
    ],
    explain: 'The top is the next inorder node. 3 has no right child, so nothing is pushed.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '7 was just popped. Its right child is 15, and 15 has left child 9. What is pushed?',
    choices: [
      { label: '15, then 9. The next value is 9', correct: true },
      { label: 'Only 15. The next value is 15' },
      { label: '20, then 15, then 9' },
      { label: 'Nothing. The right subtree waits until the stack is empty' },
    ],
    explain: 'pushLeft follows the new left spine. 9 sits on top of 15.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'After popping 7, the code pushes 15 and stops. What is the next yielded value?',
    choices: [
      { label: '15, and 9 is yielded later, out of order', correct: true },
      { label: '9. The left child is visited automatically' },
      { label: '20. The rightmost node is next' },
      { label: '7 again. The root is pushed back' },
    ],
    explain:
      'Skipping the left spine of the right child leaves 9 under 15, or off the stack until a later walk.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each node is pushed and popped once. The stack holds one root-to-leaf spine. What is the cost?',
    choices: [
      { label: 'O(1) amortized time and O(h) space', correct: true },
      { label: 'O(n) time per next — the walk restarts at the root' },
      { label: 'O(1) time and O(n) space — every node stays on the stack' },
      { label: 'O(h) time and O(1) space — the stack stores only the top' },
    ],
    explain:
      'n next calls push each node once, so one call is O(1) amortized. The stack is one spine, O(h).',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'bsti1',
      label: 'BST [7,3,15,_,_,9,20]',
      value: { tree: [7, 3, 15, null, null, 9, 20] },
    },
    {
      id: 'bsti2',
      label: 'BST [4,2,6,1,3,5,7]',
      value: { tree: [4, 2, 6, 1, 3, 5, 7] },
    },
  ] satisfies SampleInput<BstInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BstState | undefined;
    const sorted = s ? [...s.output].sort((a, b) => a - b) : [];
    const ok = !!s && s.finished && s.output.every((v, i) => v === sorted[i]!);
    return { ok, label: s ? `[${s.output.join(', ')}]` : 'empty' };
  },
};
