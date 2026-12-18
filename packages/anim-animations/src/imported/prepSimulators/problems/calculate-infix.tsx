import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailStack,
  RailResult,
  RailStat,
} from '@linear-anim/runtime';

interface InfixInput {
  exp: string;
}

interface InfixState {
  exp: string;
  i: number | null; // index of the char we are looking at
  nums: number[]; // value stack (left → bottom, right → top)
  ops: string[]; // operator stack
  applyA: number | null; // operand a in the last apply
  applyB: number | null; // operand b in the last apply
  applyOp: string | null; // operator in the last apply
  applyResult: number | null; // a op b
  answer: number | null;
  done: boolean;
}

function applyInfix(a: number, b: number, op: string): number {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
    case '/':
      return Math.trunc(a / b);
    default:
      return 0;
  }
}

function opPrec(op: string): number {
  return op === '+' || op === '-' ? 1 : 2;
}

const truncNote = ({ a, b, op }: { a: number; b: number; op: string }) =>
  op === '/' && a % b !== 0 ? ' (integer division drops the remainder)' : '';

function record({ exp }: InfixInput): Frame<InfixState>[] {
  const nums: number[] = [];
  const ops: string[] = [];
  let lastApply: { a: number; b: number; op: string; result: number } | null = null;

  const { emit, frames } = createPrepRecorder<InfixState>(() => ({
    exp,
    i: null,
    nums: nums.slice(),
    ops: ops.slice(),
    applyA: lastApply?.a ?? null,
    applyB: lastApply?.b ?? null,
    applyOp: lastApply?.op ?? null,
    applyResult: lastApply?.result ?? null,
    answer: null,
    done: false,
  }));

  const applyTop = () => {
    const op = ops.pop() as string;
    const b = nums.pop() as number;
    const a = nums.pop() as number;
    const result = applyInfix(a, b, op);
    nums.push(result);
    lastApply = { a, b, op, result };
  };

  emit(
    'INIT',
    `"${exp}"`,
    'Times and divide bind tighter. Equal operators reduce left to right. Division truncates.',
    { i: 0 },
  );

  const n = exp.length;
  let i = 0;
  while (i < n) {
    const c = exp[i]!;
    if (c === ' ') {
      i++;
      continue;
    }
    if (c! >= '0' && c! <= '9') {
      let val = 0;
      const start = i;
      while (i < n && exp[i]! >= '0' && exp[i]! <= '9') {
        val = val * 10 + (exp.charCodeAt(i) - 48);
        i++;
      }
      nums.push(val);
      lastApply = null;
      emit(
        'PUSH_NUM',
        `push ${val}`,
        `Read the number ${val} (${start === i - 1 ? `char ${start}` : `chars ${start}–${i - 1}`}). Push it onto the number stack.`,
        { i: start },
      );
      continue;
    }
    // operator: flush all pending ops whose precedence is >= the current op
    while (ops.length > 0 && opPrec(ops[ops.length - 1]!) >= opPrec(c!)) {
      const top = ops[ops.length - 1]!;
      emit(
        'APPLY',
        `${top}`,
        `Operator '${c}' arrives. Top of the op stack '${top}' has precedence ${opPrec(top!)} ≥ ${opPrec(c!)}, so apply it first to the two top numbers.`,
        { i },
      );
      applyTop();
      emit(
        'APPLIED',
        `=${lastApply!.result}`,
        `${lastApply!.a} ${lastApply!.op} ${lastApply!.b} = ${lastApply!.result}${truncNote(lastApply!)}. Pop both operands and '${lastApply!.op}', push the result ${lastApply!.result}.`,
        { i },
      );
    }
    ops.push(c!);
    lastApply = null;
    emit(
      'PUSH_OP',
      `push ${c}`,
      `No higher- or equal-precedence operator pending, so push '${c}' onto the operator stack to wait for its right operand.`,
      { i },
    );
    i++;
  }

  // flush any remaining operators
  while (ops.length > 0) {
    const top = ops[ops.length - 1]!;
    emit(
      'APPLY',
      `${top}`,
      `End of expression but operator '${top}' is still pending — apply it to the two top numbers.`,
      { i: null },
    );
    applyTop();
    emit(
      'APPLIED',
      `=${lastApply!.result}`,
      `${lastApply!.a} ${lastApply!.op} ${lastApply!.b} = ${lastApply!.result}${truncNote(lastApply!)}. Push the result ${lastApply!.result}.`,
      { i: null },
    );
  }

  const answer = nums.length > 0 ? nums[0]! : 0;
  emit(
    'DONE',
    `${answer}`,
    `Both stacks are drained. The single remaining number ${answer} is the value of "${exp}".`,
    { i: null, answer, done: true },
    'good',
  );
  return frames;
}

function View({ frame, compact }: PluginViewProps<InfixState>) {
  const s = frame.state;
  if (s.exp.length === 0) return <VizEmpty />;

  const chars = s.exp.split('');
  const pointers: ArrayPointer[] = [];
  if (s.i !== null && s.i < chars.length) {
    pointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });
  }
  const charTone = (idx: number) => (s.i === idx ? 'match' : '');
  const topIdx = s.nums.length - 1;
  const numItems = s.nums.map((n, idx) => {
    const kind =
      s.applyResult !== null && idx === topIdx ? 'good' : idx === topIdx ? 'accent' : undefined;
    return { label: n, ...(kind ? { tone: kind as 'accent' | 'good' } : {}) };
  });
  const apply =
    s.applyOp !== null ? `${s.applyA} ${s.applyOp} ${s.applyB} = ${s.applyResult}` : null;

  return (
    <VizStage
      compact={compact}
      rail={
        <>
          <RailStack label="nums" items={numItems} topLabel="top" />
          <RailStack label="ops" items={s.ops} topLabel="top" />
          {apply !== null && <RailStat k="fold" v={apply} tone="accent" />}
          {s.done && s.answer !== null && <RailResult label="value" value={s.answer} tone="good" />}
        </>
      }
    >
      <ArrayRow values={chars} cellTone={charTone} pointers={pointers} windowRange={null} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<InfixState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const ch = s.i !== null && s.i < s.exp.length ? s.exp[s.i]! : '—';
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="char" v={ch === ' ' ? '␣' : ch} />
      <VizStatRow k="nums top" v={s.nums.length > 0 ? s.nums[s.nums.length - 1]! : '—'} />
      <VizStatRow k="nums size" v={s.nums.length} />
      <VizStatRow k="ops top" v={s.ops.length > 0 ? s.ops[s.ops.length - 1]! : '—'} />
      <VizStatRow
        k="last apply"
        v={s.applyOp !== null ? `${s.applyA} ${s.applyOp} ${s.applyB} = ${s.applyResult}` : '—'}
      />
      <VizStatRow k="answer" v={s.done && s.answer !== null ? s.answer : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-stacks-queues-calculate-infix';
export const title = 'Calculate infix';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The expression is "2+3*4". What is the value?',
    choices: [
      { label: '14. The times applies before the plus', correct: true },
      { label: '20. It adds 2 + 3 before multiplying' },
      { label: '24. It multiplies every number' },
      { label: '9. It stops at 2 + 3 * 2' },
    ],
    explain: 'The plus stays pending. Times reduces 3 and 4 to 12, then 2 + 12 is 14.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '"2+3*4" has ended and times is on top of plus. What is applied?',
    choices: [
      { label: '3 * 4 = 12, then 2 + 12 = 14', correct: true },
      { label: '2 + 3 first' },
      { label: 'The last number, 4' },
      { label: 'Plus, leaving times pending' },
    ],
    explain: 'The end of the expression drains the operator stack from the top.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The expression is "10+2*6-3". 10 is one number. What is the value?',
    choices: [
      { label: '19. 2 * 6 is 12, then 10 + 12 - 3', correct: true },
      { label: '69. It is (10 + 2) * 6 - 3' },
      { label: '1. The digits of 10 are added separately' },
      { label: '15. The minus applies before the times' },
    ],
    explain:
      'Times binds tighter than plus. Plus and minus have equal precedence, so they reduce left to right.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The expression is "20 - 9 / 2 / 2 - 3". The second divide meets a pending divide and is not flushed. What value appears?',
    choices: [
      { label: '14, but left-to-right reduction is 15', correct: true },
      { label: '15. Equal operators can wait' },
      { label: '15.5. Division stays a fraction' },
      { label: '2. The spaces split 20 into 2 and 0' },
    ],
    explain:
      'Equal precedence flushes: 9 / 2 = 4, 4 / 2 = 2, and 20 - 2 - 3 = 15. Waiting makes the minuses bind the other way and returns 14.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each character is visited once and both stacks are stored. What is the cost?',
    choices: [
      { label: 'O(n) time and O(n) space', correct: true },
      { label: 'O(n^2) time — every operator restarts the scan' },
      { label: 'O(n) time and O(1) space — the stacks are not stored' },
      { label: 'O(1) time — the expression is handed to a built-in evaluator' },
    ],
    explain: 'The scan is one pass. The stacks hold the pending numbers and operators.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ci1', label: '"2+3*4"', value: { exp: '2+3*4' } },
    { id: 'ci2', label: '"10+2*6-3"', value: { exp: '10+2*6-3' } },
    {
      id: 'ci3',
      label: '"20 - 9 / 2 / 2 - 3"',
      value: { exp: '20 - 9 / 2 / 2 - 3' },
      hint: 'Expected 15: spaces are skipped, equal-precedence operators reduce left to right, and division truncates, so 9 / 2 / 2 = 4 / 2 = 2 and 20 − 2 − 3 = 15. Flushing only on strictly higher precedence would give 14.',
    },
  ] satisfies SampleInput<InfixInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as InfixState | undefined;
    if (!s || s.answer === null) return { ok: false, label: 'no result' };
    return { ok: true, label: `${s.answer}` };
  },
};
