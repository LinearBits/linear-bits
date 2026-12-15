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
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';

interface CalcInput {
  s: string;
}

interface CalcState {
  s: string;
  i: number | null; // index of the char being processed
  res: number; // running result inside the current paren level
  sign: number; // current sign (+1 or -1)
  stack: number[]; // saved (res, sign) pairs, pushed on '('
  done: boolean;
  answer: number | null; // final value once finished
}

function evaluate(s: string): number {
  const stack: number[] = [];
  let res = 0;
  let sign = 1;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c! >= '0' && c! <= '9') {
      let num = 0;
      while (i < s.length && s[i]! >= '0' && s[i]! <= '9') {
        num = num * 10 + (s.charCodeAt(i) - 48);
        i++;
      }
      i--;
      res += sign * num;
    } else if (c === '+') {
      sign = 1;
    } else if (c === '-') {
      sign = -1;
    } else if (c === '(') {
      stack.push(res, sign);
      res = 0;
      sign = 1;
    } else if (c === ')') {
      const prevSign = stack.pop()!;
      const prevRes = stack.pop()!;
      res = prevRes + prevSign * res;
    }
  }
  return res;
}

const signText = (sign: number) => (sign > 0 ? '+1' : '−1');
const valueText = (v: number) => (v < 0 ? `(−${-v})` : `${v}`);

function record({ s }: CalcInput): Frame<CalcState>[] {
  const stack: number[] = [];
  let res = 0;
  let sign = 1;

  const { emit, frames } = createPrepRecorder<CalcState>(() => ({
    s: s,
    res: res,
    sign: sign,
    stack: stack.slice(),
    answer: null,
    i: null,
    done: false,
  }));

  emit(
    'INIT',
    `"${s}"`,
    'On \'(\', save the result and the sign, then reset. On \')\', add sign times the inner result back.',
    { i: null },
  );

  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === ' ') {
      emit(
        'SKIP',
        `skip space`,
        `Index ${i} is a space — ignore it and keep res = ${res}, sign = ${signText(sign)}.`,
        { i: i },
      );
      continue;
    }
    if (c! >= '0' && c! <= '9') {
      let num = 0;
      const start = i;
      while (i < s.length && s[i]! >= '0' && s[i]! <= '9') {
        num = num * 10 + (s.charCodeAt(i) - 48);
        i++;
      }
      i--;
      const span = start === i ? `digit at ${start}` : `digits ${start}..${i}`;
      const before = res;
      res += sign * num;
      emit(
        'NUM',
        `${sign > 0 ? '+' : '−'}${num}`,
        `Read the whole number ${num} (${span}) and add it with the current sign ${signText(sign)}: res = ${before} ${sign > 0 ? '+' : '−'} ${num} = ${res}.`,
        { i: i },
      );
    } else if (c === '+') {
      sign = 1;
      emit(
        'SIGN',
        `sign = +1`,
        `Saw '+', so the next number or bracketed group is added: set sign = +1. res stays ${res}.`,
        { i: i },
      );
    } else if (c === '-') {
      sign = -1;
      emit(
        'SIGN',
        `sign = −1`,
        `Saw '−', so the next number or bracketed group is subtracted: set sign = −1. res stays ${res}.`,
        { i: i },
      );
    } else if (c === '(') {
      stack.push(res, sign);
      const savedRes = res;
      const savedSign = sign;
      res = 0;
      sign = 1;
      emit(
        'PUSH',
        `push ${savedRes},${savedSign > 0 ? '+1' : '−1'}`,
        `Open paren: push the outer res=${savedRes} and sign=${savedSign > 0 ? '+1' : '−1'} onto the stack, then reset res=0, sign=+1 to start evaluating the sub-expression fresh.`,
        { i: i },
      );
    } else if (c === ')') {
      const prevSign = stack.pop()!;
      const prevRes = stack.pop()!;
      const inner = res;
      res = prevRes + prevSign * inner;
      emit(
        'POP',
        `fold ${prevRes}${prevSign > 0 ? '+' : '−'}(${inner})`,
        `Close paren: the inner expression evaluated to ${inner}. Pop the saved sign ${signText(prevSign)} and res ${prevRes}, then fold: res = ${prevRes} ${prevSign > 0 ? '+' : '−'} ${valueText(inner)} = ${res}.`,
        { i: i },
      );
    }
  }

  emit(
    'DONE',
    `= ${res}`,
    `Reached the end of the string. The fully evaluated expression "${s}" = ${res}.`,
    { i: null, done: true, answer: res },
    'good',
  );
  return frames;
}

function View({ frame, compact }: PluginViewProps<CalcState>) {
  const s = frame.state;
  const chars = s.s.split('').map((c) => (c === ' ' ? '␣' : c));
  const pointers: ArrayPointer[] = [];
  if (s.i !== null) pointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });
  const tone = (i: number) => (s.i === i ? 'match' : '');

  const stackPairs = s.stack.reduce<string[]>((acc, _v, idx) => {
    if (idx % 2 === 0)
      acc.push(`res ${s.stack[idx]!}, sign ${s.stack[idx + 1]! > 0 ? '+1' : '−1'}`);
    return acc;
  }, []);

  const cur = s.i !== null && s.i >= 0 && s.i < s.s.length ? s.s[s.i]! : null;

  const rail = (
    <>
      <RailStack label="stack" items={stackPairs} topLabel="top" />
      <RailGroup label="state">
        {cur !== null && <RailStat k="char" v={cur === ' ' ? '␣' : cur} tone="accent" />}
        <RailStat k="res" v={s.res} />
        <RailStat k="sign" v={s.sign > 0 ? '+1' : '−1'} />
      </RailGroup>
      {s.done && s.answer !== null && <RailResult label="answer" value={s.answer} tone="good" />}
    </>
  );

  return (
    <VizStage compact={compact} rail={rail}>
      <ArrayRow values={chars} cellTone={tone} pointers={pointers} windowRange={null} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<CalcState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = s.i !== null && s.i >= 0 && s.i < s.s.length ? s.s[s.i]! : '—';
  return (
    <VizInspector>
      <VizStatRow k="char (i)" v={cur === ' ' ? '␣' : cur} />
      <VizStatRow k="res" v={s.res} />
      <VizStatRow k="sign" v={s.sign > 0 ? '+1' : '−1'} />
      <VizStatRow k="stack depth" v={s.stack.length / 2} />
      <VizStatRow k="answer" v={s.answer ?? (s.done ? s.res : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-stacks-queues-basic-calculator';
export const title = 'Basic Calculator';










const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The expression is "1-(2+3)". What is the value?',
    choices: [
      { label: '-4. The saved minus applies to the inner sum 5', correct: true },
      { label: '6. The group is added' },
      { label: '2. It is read as 1 - 2 + 3' },
      { label: '-6. The leading 1 is dropped' },
    ],
    explain: '2+3 is 5. The sign banked before the parenthesis is -1, so 1 + (-1)*5 = -4.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The next character in "1-(2+3)" is \'(\'. What is saved?',
    choices: [
      { label: 'Push 1 and sign -1. The inner result resets to 0', correct: true },
      { label: 'Subtract 2 immediately' },
      { label: 'Push only the minus' },
      { label: 'Ignore the parenthesis' },
    ],
    explain: 'The sign in front of the group has to survive until the matching close.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '"12 - (4 - 10)" has spaces. The inner level is -6. What is the value?',
    choices: [
      { label: '18. 12 is one number, and 12 - (-6) = 18', correct: true },
      { label: '-2. The inner minus is dropped, so it is 12 - 14' },
      { label: '1. The digits of 12 are added separately' },
      { label: '6. Spaces end the number' },
    ],
    explain: 'Spaces are skipped. 12 stays one number. The banked minus flips the inner -6.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The expression is "-(3 + 45) + 7". The leading minus is unary. What is the value?',
    choices: [
      { label: '-41. The minus is banked at \'(\' and negates 48, then 7 is added', correct: true },
      { label: '55. The leading minus is ignored' },
      { label: '-55. The 7 is negated too' },
      { label: '41. The parentheses flip the sign back' },
    ],
    explain: 'sign = -1 is saved with the open parenthesis. -(3+45) is -48, and -48 + 7 is -41.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each character is visited once and each open parenthesis pushes a frame. What is the cost?',
    choices: [
      { label: 'O(n) time and O(n) space', correct: true },
      { label: 'O(n^2) time — each parenthesis restarts the scan' },
      { label: 'O(n) time and O(1) space — the stack is not stored' },
      { label: 'O(1) time — the expression is handed to a built-in evaluator' },
    ],
    explain: 'The scan is one pass. The stack holds one frame per open group.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'bc1', label: '(1+(4+5+2)-3)', value: { s: '(1+(4+5+2)-3)' } },
    { id: 'bc2', label: '1-(2+3)', value: { s: '1-(2+3)' } },
    {
      id: 'bc3',
      label: '12 - (4 - 10)',
      value: { s: '12 - (4 - 10)' },
      hint: 'Expected 18: 12 is read as one number, the spaces are skipped, and the inner level evaluates to −6, so the banked minus gives 12 − (−6) = 18.',
    },
    {
      id: 'bc4',
      label: '-(3 + 45) + 7',
      value: { s: '-(3 + 45) + 7' },
      hint: "Expected −41: the leading '-' is unary. It only sets sign = −1, which is banked at '(' and negates the whole inner sum 48; then 7 is added: −48 + 7 = −41.",
    },
  ] satisfies SampleInput<CalcInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CalcState | undefined;
    const v = s ? evaluate(s.s) : 0;
    return { ok: true, label: `= ${v}` };
  },
};
