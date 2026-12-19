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
  RailStat,
  RailStack,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import { TreeBoard } from '@linear-anim/runtime';

interface BtInOrderInput {
  /** Level-order tree; null marks absent child. Children of i are 2i+1, 2i+2. */
  tree: (number | null)[];
}

interface BtInOrderState {
  tree: (number | null)[];
  stack: number[];
  active: number | null;
  done: number[];
  output: number[];
  hasNext: boolean;
  finished: boolean;
}

const L = (i: number) => 2 * i + 1;
const R = (i: number) => 2 * i + 2;

function record({ tree }: BtInOrderInput): Frame<BtInOrderState>[] {
  const stack: number[] = [];
  const done: number[] = [];
  const output: number[] = [];

  const val = (i: number): number => tree[i]! as number;
  const exists = (i: number): boolean => i >= 0 && i < tree.length && tree[i]! != null;

  const { emit, frames } = createPrepRecorder<BtInOrderState>(() => ({
    tree: tree,
    stack: stack.slice(),
    done: done.slice(),
    output: output.slice(),
    hasNext: stack.length > 0,
    finished: false,
    active: null,
  }));

  const pushLeft = (start: number, from: number | null) => {
    let node = start;
    if (!exists(node)) {
      emit(
        'PUSH_NONE',
        'null spine',
        from === null
          ? 'The tree is empty — the constructor pushes nothing, so `hasNext()` is false at once.'
          : `${val(from)} has no right subtree — nothing to push, so the next value is already on the stack.`,
        { active: null },
      );
      return;
    }
    while (exists(node)) {
      stack.push(node);
      const who = from === null ? 'Constructor' : `pushLeft(${val(from)}.right)`;
      emit(
        'PUSH',
        `push ${val(node)}`,
        `${who}: push ${val(node)}, then step to its left child${exists(L(node)) ? ` (${val(L(node))})` : ' — there is none, so the spine ends here'}.`,
        { active: node },
      );
      node = L(node);
    }
    emit(
      'SPINE_DONE',
      'left spine done',
      `Left spine fully stacked. Top of stack (${stack.length ? val(stack[stack.length - 1]!) : '—'}) is the next in-order value.`,
      { active: stack[stack.length - 1]! ?? null },
    );
  };

  emit(
    'INIT',
    'build iterator',
    "Push the left spine. next pops the top, then pushes the right child's left spine.",
    { active: exists(0) ? 0 : null },
  );

  pushLeft(0, null);

  while (stack.length > 0) {
    const top = stack[stack.length - 1]!;
    emit(
      'HASNEXT',
      'hasNext = true',
      `\`hasNext()\`: stack non-empty — next value is ${val(top!)} at stack top.`,
      { active: top },
    );
    stack.pop();
    done.push(top!);
    output.push(val(top!));
    emit(
      'NEXT',
      `yield ${val(top!)}`,
      `\`next()\`: pop ${val(top!)} — it is the answer; before returning it, push the left spine of its right child. In-order so far: [${output.join(', ')}].`,
      { active: top },
      'good',
    );
    pushLeft(R(top!), top);
  }

  emit(
    'FINISHED',
    `[${output.join(', ')}]`,
    `\`hasNext()\`: the stack is empty — iteration complete. Full in-order sequence: [${output.join(', ')}].`,
    { active: null, finished: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<BtInOrderState>) {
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
  const topVal = s.stack.length > 0 ? (s.tree[s.stack[s.stack.length - 1]!] as number) : '—';
  const rail = (
    <>
      <RailStack label="stack" items={stackLabels} topLabel="top" />
      <RailGroup label="state">
        <RailStat k="top" v={topVal} tone="accent" />
        <RailStat k="hasNext" v={s.hasNext ? 'true' : 'false'} />
        <RailStat k="yielded" v={s.output.length} />
      </RailGroup>
      <RailResult
        label="in-order"
        value={s.output.length ? `[${s.output.join(', ')}]` : '…'}
        tone={s.finished ? 'good' : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.active} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<BtInOrderState>) {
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

export const manifestId = 'prep-streams-io-binary-tree-in-order-iterator';
export const title = 'Binary tree in-order iterator';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The tree is [1, 2, 3, 4, 5, 6, 7]. What does the iterator yield?',
    choices: [
      { label: '[4, 2, 5, 1, 6, 3, 7]. The first next pops 4', correct: true },
      { label: '[1, 2, 4, 5, 3, 6, 7]. The root comes first' },
      { label: '[4, 2, 5, 1, 3, 6, 7]. 6 is skipped until after 3' },
      { label: '[7, 3, 6, 1, 5, 2, 4]. It walks right spines' },
    ],
    explain: 'The left spine is 1, 2, 4. After 1 is popped, the next spine is 3 then 6.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt:
      'The constructor finished. The stack is [1, 2, 4] with 4 on top. What does the first next do?',
    choices: [
      { label: 'Pop 4 and return it. The stack left is [1, 2]', correct: true },
      { label: 'Pop 1 first' },
      { label: 'Push 5 before yielding anything' },
      { label: 'Return 4 and also pop 2' },
    ],
    explain: 'The top is the next inorder node. 4 has no right child, so nothing is pushed.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '1 was just popped. Its right child is 3, and 3 has left child 6. What is pushed?',
    choices: [
      { label: '3, then 6. The next value is 6', correct: true },
      { label: 'Only 3. The next value is 3' },
      { label: '7, then 3, then 6' },
      { label: 'Nothing. The right subtree waits until the stack is empty' },
    ],
    explain: 'pushLeft follows the new left spine. 6 sits on top of 3.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The tree is [5, 2, 8, null, 3, 6]. After popping 5, the code pushes 8 and stops. What is the next value?',
    choices: [
      { label: '8, and 6 comes out later, out of order', correct: true },
      { label: '6. The left child is visited automatically' },
      { label: '3. The previous right child is next' },
      { label: '5 again. The root is pushed back' },
    ],
    explain:
      "8's left child is 6. Skipping that spine yields 8 before 6. The inorder is [2, 3, 5, 6, 8].",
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
    { id: 'btio1', label: '[1,2,3,4,5,6,7]', value: { tree: [1, 2, 3, 4, 5, 6, 7] } },
    { id: 'btio2', label: '[4,2,6,1,3,5,7]', value: { tree: [4, 2, 6, 1, 3, 5, 7] } },
    {
      id: 'btio3',
      label: '[5,2,8,null,3,6]',
      value: { tree: [5, 2, 8, null, 3, 6] },
      hint: '[2, 3, 5, 6, 8]: 2 has no left child, so it is emitted before its right child 3, and popping 5 stacks 8 and then its left child 6, which comes out first.',
    },
  ] satisfies SampleInput<BtInOrderInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BtInOrderState | undefined;
    return s?.finished
      ? { ok: true, label: `[${s.output.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
