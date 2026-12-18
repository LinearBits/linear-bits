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
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailStack,
  RailResult,
  RailStat,
  vizText,
} from '@linear-anim/runtime';

interface PostfixInput {
  tokens: string[];
}

interface PostfixState {
  tokens: string[];
  ti: number | null; // index of the token currently being processed
  stack: number[]; // operand stack, bottom -> top (left -> right)
  a: number | null; // left operand, popped second (second-from-top)
  b: number | null; // right operand, popped first (top)
  op: string | null; // operator applied this step
  pushed: number | null; // value just pushed (top of stack)
  highlight: number[]; // stack indices to mark this frame (operands / result)
  result: number | null;
  done: boolean;
}

const OPS = new Set(['+', '-', '*', '/']);

function applyOp(a: number, b: number, op: string): number {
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

/** Wrap a negative right operand in parentheses so "5 - (-2)" reads unambiguously. */
const rhs = (v: number) => (v < 0 ? `(${v})` : `${v}`);

function record({ tokens }: PostfixInput): Frame<PostfixState>[] {
  const stack: number[] = [];

  const { emit, frames } = createPrepRecorder<PostfixState>(() => ({
    tokens,
    ti: null,
    stack: stack.slice(),
    a: null,
    b: null,
    op: null,
    pushed: null,
    highlight: [],
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `${tokens.length} tokens`,
    'A number is pushed. An operator pops the right operand, then the left, and pushes the result.',
    {},
  );

  for (let ti = 0; ti < tokens.length; ti++) {
    const tok = tokens[ti]!;

    if (OPS.has(tok!)) {
      const b = stack[stack.length - 1]!;
      const a = stack[stack.length - 2]!;
      emit(
        'POP',
        `pop ${a} ${tok} ${rhs(b)}`,
        `Token "${tok}" is an operator. Pop the top two operands: b = ${b} (top) and a = ${a} (below it). The lower one (a) is the left-hand side of the operation.`,
        {
          ti,
          a,
          b,
          op: tok,
          highlight: [stack.length - 1, stack.length - 2],
        },
      );

      stack.pop();
      stack.pop();
      const r = applyOp(a!, b!, tok!);
      stack.push(r);

      emit(
        'APPLY',
        `${a} ${tok} ${rhs(b)} = ${r}`,
        `Apply the operator: a ${tok} b = ${a} ${tok} ${rhs(b)} = ${r}${tok === '/' && a! % b! !== 0 ? ' (integer division truncates toward zero)' : ''}. Remove both operands and push the result ${r} back onto the stack.`,
        {
          ti,
          a,
          b,
          op: tok,
          pushed: r,
          highlight: [stack.length - 1],
        },
      );
    } else {
      const v = Number.parseInt(tok!, 10);
      stack.push(v);
      emit(
        'PUSH',
        `push ${v}`,
        `Token "${tok}" is a number. Push ${v} onto the stack; it waits there as an operand for a future operator.`,
        {
          ti,
          pushed: v,
          highlight: [stack.length - 1],
        },
      );
    }
  }

  const result = stack.length > 0 ? stack[0]! : 0;
  emit(
    'DONE',
    `= ${result}`,
    `All tokens processed. One value remains on the stack: ${result}. That is the value of the postfix expression.`,
    { result, done: true, highlight: stack.length > 0 ? [0] : [] },
    'good',
  );

  return frames;
}

function View({ frame, compact }: PluginViewProps<PostfixState>) {
  const s = frame.state;
  const highlight = new Set(s.highlight);
  const stackItems = s.stack.map((value, i) => {
    const live = i === s.stack.length - 1;
    const kind =
      s.done && i === 0
        ? 'good'
        : s.pushed !== null && highlight.has(i)
          ? 'accent'
          : highlight.has(i)
            ? 'warn'
            : live
              ? 'accent'
              : undefined;
    return { label: value, ...(kind ? { tone: kind as 'accent' | 'good' | 'warn' } : {}) };
  });
  const apply =
    s.op !== null && s.a !== null && s.b !== null && !s.done
      ? `${s.a} ${s.op} ${s.b}${s.pushed !== null ? ` = ${s.pushed}` : ''}`
      : null;

  return (
    <VizStage
      compact={compact}
      rail={
        <>
          <RailStack label="stack" items={stackItems} topLabel="top" />
          {apply !== null && <RailStat k="apply" v={apply} tone="accent" />}
          {s.result !== null && <RailResult label="value" value={s.result} tone="good" />}
        </>
      }
    >
      <div className={cn('flex flex-wrap items-center gap-1 font-mono', vizText.sm)}>
        {s.tokens.map((t, i) => (
          <span
            key={i}
            className={cn(
              'rounded px-1.5 py-0.5',
              i === s.ti ? 'bg-accentbg text-accent' : 'text-ink3',
              s.ti !== null && i < s.ti ? 'opacity-50' : '',
            )}
          >
            {t}
          </span>
        ))}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<PostfixState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const tok = s.ti !== null ? s.tokens[s.ti]! : '—';
  const top = s.stack.length > 0 ? s.stack[s.stack.length - 1]! : '—';
  return (
    <VizInspector>
      <VizStatRow k="token" v={tok} />
      <VizStatRow k="stack size" v={s.stack.length} />
      <VizStatRow k="top" v={top} />
      <VizStatRow k="a (lower)" v={s.a ?? '—'} />
      <VizStatRow k="b (top)" v={s.b ?? '—'} />
      <VizStatRow k="op" v={s.op ?? '—'} />
      <VizStatRow k="result" v={s.result ?? (s.done ? 'none' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-stacks-queues-calculate-postfix';
export const title = 'Calculate postfix';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The tokens are ["2", "1", "+", "3", "*"]. What is the value?',
    choices: [
      { label: '9. The plus pushes 3, and the times multiplies it by 3', correct: true },
      { label: '7. Every number is added' },
      { label: '6. It is 2 * 1 * 3' },
      { label: '2. It stops at the first number' },
    ],
    explain: '2 and 1 add to 3. That result and the later 3 multiply to 9.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The stack is [2, 1] and the next token is "+". What is pushed?',
    choices: [
      { label: '3. Pop 1 as the right operand and 2 as the left', correct: true },
      { label: '3. Pop 2 first, so the add is reversed' },
      { label: 'The plus sign' },
      { label: '6. Multiply before adding' },
    ],
    explain: 'The top is the right operand. 2 + 1 is 3.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt:
      'The tokens are ["4", "13", "5", "/", "+"]. 13 / 5 truncates toward zero. What is the value?',
    choices: [
      { label: '6. The quotient is 2, then 4 + 2', correct: true },
      { label: '4. 5 / 13 is 0, then 4 + 0' },
      { label: '6.6. 13 / 5 stays 2.6' },
      { label: '22. 4 + 13 + 5' },
    ],
    explain: 'Pop 5, then 13. 13 / 5 is 2. Then 4 + 2 is 6.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The tokens are ["5", "-2", "-", "-3", "/"]. "-2" is a number. 7 / -3 truncates toward zero. What is the value?',
    choices: [
      { label: '-2. 5 - (-2) is 7, and trunc(7 / -3) is -2', correct: true },
      { label: '-3. Floor division of 7 / -3 is -3' },
      { label: '1. The minus signs are operators, so the tokens do not parse' },
      { label: '7. The divide is ignored' },
    ],
    explain:
      '"-2" and "-3" are negative numbers. 5 - (-2) is 7. Division toward zero makes 7 / -3 into -2, not the floor -3.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each token is visited once and the stack holds the unfinished values. What is the cost?',
    choices: [
      { label: 'O(n) time and O(n) space', correct: true },
      { label: 'O(n^2) time — every operator restarts the scan' },
      { label: 'O(n) time and O(1) space — the stack is not stored' },
      { label: 'O(1) time — the last token is the answer' },
    ],
    explain: 'The scan is one pass. The stack holds one value per unfinished operand.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'pf1', label: '2 1 + 3 * → 9', value: { tokens: ['2', '1', '+', '3', '*'] } },
    { id: 'pf2', label: '4 13 5 / + → 6', value: { tokens: ['4', '13', '5', '/', '+'] } },
    {
      id: 'pf3',
      label: '5 -2 - -3 / → -2',
      value: { tokens: ['5', '-2', '-', '-3', '/'] },
      hint: 'Expected −2: "-2" and "-3" are negative numbers, not operators. 5 − (−2) = 7, and 7 / (−3) truncates toward zero to −2 (floor division would give −3).',
    },
  ] satisfies SampleInput<PostfixInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PostfixState | undefined;
    if (!s || s.result === null) return { ok: false, label: 'no result' };
    return { ok: true, label: `= ${s.result}` };
  },
};
