import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailStack,
  RailResult,
  RailGroup,
  RailStat,
} from '@linear-anim/runtime';

interface CalcInput {
  s: string;
}

type Op = '+' | '-' | '*' | '/';

interface CalcState {
  chars: string[]; // the expression, one char per cell
  i: number | null; // index currently being scanned
  num: number; // digit accumulator for the current number
  op: Op; // operator that applies to `num` when it is flushed
  stack: number[]; // signed terms; final answer is their sum
  applied: number | null; // stack slot just written/updated (for highlight)
  result: number | null; // final sum, once computed
  done: boolean;
}

const OPS: readonly Op[] = ['+', '-', '*', '/'] as const;
function isOp(c: string): c is Op {
  return (OPS as readonly string[]).includes(c);
}

function record({ s }: CalcInput): Frame<CalcState>[] {
  const chars = s.split('');
  const stack: number[] = [];
  let num = 0;
  let op: Op = '+';

  const { emit, frames } = createPrepRecorder<CalcState>(() => ({
    chars,
    i: null,
    num,
    op,
    stack: stack.slice(),
    applied: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `"${s}"`,
    'Plus and minus push a signed term. Times and divide fold into the stack top. The answer is the sum.',
    {},
  );

  // Iterate one extra step (i === chars.length) to flush the last pending number,
  // exactly like the Go `for i := 0; i <= len(s); i++` loop.
  for (let i = 0; i <= chars.length; i++) {
    const c = i < chars.length ? chars[i]! : '';

    if (i < chars.length && c === ' ') {
      emit('SKIP', 'space', `Index ${i} is a space — ignore it and keep scanning.`, { i });
      continue;
    }

    if (i < chars.length && c! >= '0' && c! <= '9') {
      num = num * 10 + (c!.charCodeAt(0) - 48);
      emit(
        'DIGIT',
        `num=${num}`,
        `Digit '${c}' at index ${i}: fold it into the running number — num = num×10 + ${c} = ${num}. We only act once the number ends.`,
        { i, num },
      );
      continue;
    }

    // We hit an operator (or the end of the string): flush `num` using the
    // PREVIOUS operator `op`, then adopt this char as the next operator.
    const opName = op === '+' ? 'plus' : op === '-' ? 'minus' : op === '*' ? 'times' : 'divide';
    let flushCaption: string;
    let applied: number | null = null;

    switch (op) {
      case '+':
        stack.push(num);
        applied = stack.length - 1;
        flushCaption = `Pending operator is '+', so push +${num} onto the stack as its own term.`;
        break;
      case '-':
        stack.push(-num);
        applied = stack.length - 1;
        flushCaption = `Pending operator is '−', so push −${num} onto the stack as its own term.`;
        break;
      case '*': {
        const top = stack[stack.length - 1]!;
        const prod = top! * num;
        stack[stack.length - 1]! = prod;
        applied = stack.length - 1;
        flushCaption = `Pending operator is '×', so fold into the top of the stack: ${top} × ${num} = ${prod}. Multiplication binds tighter, so it consumes the previous term.`;
        break;
      }
      case '/': {
        const top = stack[stack.length - 1]!;
        // Integer division truncates toward zero.
        const q = Math.trunc(top! / num);
        const floor = Math.floor(top! / num);
        stack[stack.length - 1]! = q;
        applied = stack.length - 1;
        const towardZero =
          floor !== q
            ? ` Truncation goes toward zero, so this is ${q}, not the floor ${floor}.`
            : '';
        flushCaption = `Pending operator is '÷', so fold into the top of the stack: trunc(${top} ÷ ${num}) = ${q}.${towardZero} Division binds tighter, so it consumes the previous term.`;
        break;
      }
    }

    const atEnd = i >= chars.length;
    const nextOp: Op = atEnd ? op : isOp(c!) ? c : op;
    const where = atEnd ? 'End of expression' : `Operator '${c}' at index ${i}`;

    // Reset the number accumulator for the next term, and adopt the new operator.
    num = 0;
    op = nextOp;

    emit(
      atEnd ? 'FLUSH' : 'OP',
      atEnd ? `flush (${opName})` : `op '${c}'`,
      `${where}: the number just built is complete. ${flushCaption}${atEnd ? '' : ` Remember '${c}' as the operator for the next number.`}`,
      { i: atEnd ? null : i, num: 0, op, applied },
    );
  }

  const result = stack.reduce((a, b) => a + b, 0);
  emit(
    'DONE',
    `= ${result}`,
    `Every term is on the stack: [${stack.join(', ')}]. Sum them to get the answer: ${result}.`,
    { result, done: true },
    'good',
  );

  return frames;
}

function View({ frame, compact }: PluginViewProps<CalcState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.i !== null) pointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });
  const tone = (i: number) => (s.i === i ? 'match' : '');
  const opGlyph = s.op === '*' ? '×' : s.op === '/' ? '÷' : s.op === '-' ? '−' : '+';
  const stackItems = s.stack.map((v, i) => ({
    label: v,
    ...(i === s.applied
      ? { tone: 'accent' as const }
      : i === s.stack.length - 1
        ? { tone: 'good' as const }
        : {}),
  }));

  return (
    <VizStage
      compact={compact}
      rail={
        <>
          <RailStack label="terms" items={stackItems} topLabel="top" />
          <RailGroup label="pending">
            <RailStat k="num" v={s.num} />
            <RailStat k="op" v={opGlyph} tone="accent" />
          </RailGroup>
          {s.result !== null && <RailResult label="sum" value={s.result} tone="good" />}
        </>
      }
    >
      <ArrayRow values={s.chars} cellTone={tone} pointers={pointers} windowRange={null} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<CalcState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const opGlyph = s.op === '*' ? '×' : s.op === '/' ? '÷' : s.op === '-' ? '−' : '+';
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="char" v={s.i !== null && s.i < s.chars.length ? `'${s.chars[s.i]!}'` : '—'} />
      <VizStatRow k="num" v={s.num} />
      <VizStatRow k="pending op" v={opGlyph} />
      <VizStatRow k="stack" v={`[${s.stack.join(', ')}]`} />
      <VizStatRow k="result" v={s.result ?? (s.done ? '0' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-basic-calculator-ii';
export const title = 'Basic Calculator II';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The expression is "3+2*2". What is the value?',
    choices: [
      { label: '7. The stack is [3, 4]', correct: true },
      { label: '10. It adds before it multiplies' },
      { label: '8. It multiplies every number' },
      { label: '3. It stops at the first term' },
    ],
    explain:
      'Plus pushes 3, then plus pushes 2. The pending times folds 2 * 2 into the top. 3 + 4 = 7.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The last number in "3+2*2" is 2 and the pending operator is times. What happens?',
    choices: [
      { label: 'Replace the stack top 2 with 4. The stack becomes [3, 4]', correct: true },
      { label: 'Push 2 as a third term' },
      { label: 'Multiply the whole stack by 2' },
      { label: 'Add 2 to 3 first' },
    ],
    explain: 'Times consumes the previous term. Plus and minus start a new signed term.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '" 3/2 " has spaces. Integer division truncates toward zero. What is the value?',
    choices: [
      { label: '1. Spaces are skipped and trunc(3 / 2) is 1', correct: true },
      { label: '1.5. Division stays a fraction' },
      { label: '2. It rounds to the nearest integer' },
      { label: '0. It floors every quotient' },
    ],
    explain: 'Spaces are ignored. The pending divide folds into the top: trunc(3 / 2) = 1.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The expression is "14-3/2". The minus pushed -3. What is the value?',
    choices: [
      { label: '13. trunc(-3 / 2) is -1, so 14 + -1 = 13', correct: true },
      { label: '12. Floor division makes -3 / 2 into -2' },
      { label: '15. The minus is ignored' },
      { label: '11. 14 - 3 is divided by 2' },
    ],
    explain:
      'The signed term is -3. Division truncates toward zero, so -3 / 2 is -1, not the floor -2. 14 - 1 = 13.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each character is visited once and each plus or minus pushes a term. What is the cost?',
    choices: [
      { label: 'O(n) time and O(n) space', correct: true },
      { label: 'O(n^2) time — every operator restarts the scan' },
      { label: 'O(n) time and O(1) space — the stack is not stored' },
      { label: 'O(1) time — the expression is handed to a built-in evaluator' },
    ],
    explain: 'The scan is one pass. The stack holds one signed term per plus or minus.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'bc1', label: '"3+2*2"', value: { s: '3+2*2' } },
    { id: 'bc2', label: '" 3/2 "', value: { s: ' 3/2 ' } },
    {
      id: 'bc3',
      label: '"14-3/2"',
      value: { s: '14-3/2' },
      hint: 'Expected 13: the minus pushes −3, and −3 / 2 truncates toward zero to −1, so 14 − 1 = 13. Floor division (Python //) gives −2 and answers 12.',
    },
  ] satisfies SampleInput<CalcInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CalcState | undefined;
    const v = s?.result ?? 0;
    return { ok: true, label: `= ${v}` };
  },
};
