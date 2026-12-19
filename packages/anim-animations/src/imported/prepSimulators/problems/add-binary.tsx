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
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface AddBinaryInput {
  a: string;
  b: string;
}

interface AddBinaryState {
  a: string;
  b: string;
  i: number | null; // current index into a (-1 = past the front)
  j: number | null; // current index into b (-1 = past the front)
  carry: number; // carry bit going into this column
  sum: number | null; // carry + a[i]! + b[j]! for the current column
  bit: number | null; // sum % 2, the digit we emit for this column
  result: string; // bits produced so far, already in final (left-to-right) order
  done: boolean;
}

const digitAt = (s: string, idx: number): number =>
  idx >= 0 && idx < s.length ? s.charCodeAt(idx) - 48 : 0;

function record({ a, b }: AddBinaryInput): Frame<AddBinaryState>[] {
  const out: string[] = [];

  const { emit, frames } = createPrepRecorder<AddBinaryState>(() => ({
    a,
    b,
    i: null,
    j: null,
    carry: 0,
    sum: null,
    bit: null,
    result: out.slice().reverse().join(''),
    done: false,
  }));

  let i = a.length - 1;
  let j = b.length - 1;
  let carry = 0;

  emit(
    'INIT',
    `${a} + ${b}`,
    'Walk from the right. Emit sum % 2 and keep sum / 2 as carry. A leftover carry is a leading 1.',
    { i, j, carry },
  );

  while (i >= 0 || j >= 0 || carry > 0) {
    const av = digitAt(a, i);
    const bv = digitAt(b, j);
    const sum = carry + av + bv;
    const bit = sum % 2;
    const nextCarry = Math.floor(sum / 2);

    const aLabel = i >= 0 ? `a[${i}]=${av}` : 'a exhausted → 0';
    const bLabel = j >= 0 ? `b[${j}]=${bv}` : 'b exhausted → 0';
    emit(
      'ADD',
      `sum ${carry}+${av}+${bv}=${sum}`,
      `Column with carry ${carry}: ${aLabel}, ${bLabel}. sum = ${carry} + ${av} + ${bv} = ${sum}. The emitted bit is sum % 2 = ${bit}, and the new carry is sum / 2 = ${nextCarry}.`,
      { i, j, carry, sum, bit },
    );

    out.push(String(bit));
    carry = nextCarry;
    if (i >= 0) i--;
    if (j >= 0) j--;

    emit(
      'EMIT',
      `bit ${bit}, carry ${carry}`,
      `Append bit ${bit} to the buffer, which collects the answer lowest bit first — reversed, the ${out.length === 1 ? 'bit' : `${out.length} bits`} so far read "${out.slice().reverse().join('')}". ${i >= 0 || j >= 0 || carry > 0 ? `Carry ${carry} moves into the next column to the left.` : 'The carry is 0 and both strings are used up.'}`,
      { i, j, carry },
    );
  }

  const answer = out.slice().reverse().join('');
  emit(
    'DONE',
    `= ${answer}`,
    `No bits and no carry remain. Reversing the LSB-first bits gives the sum "${answer}".`,
    { i: -1, j: -1, carry: 0, done: true },
    'good',
  );

  return frames;
}

function operandPointer(idx: number | null, label: string): ArrayPointer[] {
  return idx !== null && idx >= 0 ? [{ i: idx, label, tone: 'accent', place: 'above' }] : [];
}

function View({ frame }: PluginViewProps<AddBinaryState>) {
  const s = frame.state;
  const aDigits = s.a.split('');
  const bDigits = s.b.split('');
  const aTone = (idx: number) => (s.i === idx ? 'match' : '');
  const bTone = (idx: number) => (s.j === idx ? 'match' : '');

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        adding{' '}
        <span className="font-mono text-ink">
          {s.a} + {s.b}
        </span>{' '}
        in base 2
      </div>
      <div className={cn(vizText.xs, 'mt-1 text-ink3')}>a</div>
      <ArrayRow
        values={aDigits}
        cellTone={aTone}
        pointers={operandPointer(s.i, 'i')}
        windowRange={null}
      />
      <div className={cn(vizText.xs, 'mt-1 text-ink3')}>b</div>
      <ArrayRow
        values={bDigits}
        cellTone={bTone}
        pointers={operandPointer(s.j, 'j')}
        windowRange={null}
      />
      <div className={cn('mt-2 font-mono', vizText.sm, 'text-ink3')}>
        carry = <span className="text-ink">{s.carry}</span>
        {s.sum !== null && (
          <>
            {' · '}sum = <span className="text-ink">{s.sum}</span>
            {' · '}bit = <span className="text-ink">{s.bit}</span>
          </>
        )}
      </div>
      <div className={cn('mt-1 font-mono', s.done ? 'text-good' : 'text-ink', vizText.base)}>
        {s.done ? '→ ' : 'result = '}
        {s.result || '·'}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<AddBinaryState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="a" v={s.a} />
      <VizStatRow k="b" v={s.b} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="j" v={s.j ?? '—'} />
      <VizStatRow k="carry" v={s.carry} />
      <VizStatRow k="sum" v={s.sum ?? '—'} />
      <VizStatRow k="bit" v={s.bit ?? '—'} />
      <VizStatRow k="result" v={s.result || (s.done ? '0' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-add-binary';
export const title = 'Add binary';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: '"11" + "1". The columns are 1+1, then 1+carry. What is the sum?',
    choices: [
      { label: '"100". The last column is the leftover carry', correct: true },
      { label: '"00". Stop when both strings end' },
      { label: '"110". Concatenate the strings' },
      { label: '"10". Drop the first column' },
    ],
    explain:
      '1+1 writes 0 and carries 1. The next column is 1+0+1, which writes 0 and carries 1. That leftover carry is the leading 1.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The first column of "11" + "1" is carry 0, a=1, b=1. Which bit is emitted?',
    choices: [
      { label: 'Bit 0, and the carry becomes 1', correct: true },
      { label: 'Bit 1, and the carry stays 0' },
      { label: 'Bit 2, because the sum is written as a digit' },
      { label: 'Nothing. Equal bits cancel' },
    ],
    explain: 'sum = 0+1+1 = 2. The bit is 2 % 2 = 0 and the next carry is 1.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '"1010" + "1011" finishes as "10101". Why is there a fifth bit?',
    choices: [
      { label: 'The last column is 1+1+carry 1, so a new leading 1 is emitted', correct: true },
      { label: 'The strings are concatenated' },
      { label: 'A zero is padded on the left before the walk starts' },
      { label: 'The answer is reversed twice' },
    ],
    explain: 'Both strings are length 4. The carry out of the leftmost column is the fifth bit.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: '64 ones plus "1". A 64-bit integer parse returns what kind of wrong answer?',
    choices: [
      { label: 'It overflows. The carry needs a 65th bit: 1 followed by 64 zeros', correct: true },
      { label: 'It returns "0", because the strings are equal length after padding' },
      { label: 'It returns the 64 ones unchanged' },
      { label: 'It drops only the first bit' },
    ],
    explain:
      'The carry ripples through every column. The sum is one bit wider than a 64-bit integer.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each column is visited once and the answer has one bit per column. What is the cost?',
    choices: [
      { label: 'O(max(len)) time and O(max(len)) space', correct: true },
      { label: 'O(1) time — add the two integers' },
      { label: 'O(n^2) time — each carry rescans the string' },
      { label: 'O(max(len)) time and O(1) space — the answer reuses input a' },
    ],
    explain: 'The walk is one pass over the longer string, and the result holds every emitted bit.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ab1', label: '"11" + "1"', value: { a: '11', b: '1' } },
    { id: 'ab2', label: '"1010" + "1011"', value: { a: '1010', b: '1011' } },
    {
      id: 'ab3',
      label: '"0" + "0"',
      value: { a: '0', b: '0' },
      hint: 'Expected "0": the loop runs once for the single column and writes one 0, so the answer is never an empty string.',
    },
    {
      id: 'ab4',
      label: '64 ones + "1"',
      value: { a: '1111111111111111111111111111111111111111111111111111111111111111', b: '1' },
      hint: 'Expected "1" followed by 64 zeros: the carry ripples through all 64 columns into a 65th bit. The sum is too wide for a 64-bit integer, so parse-and-add solutions overflow.',
    },
  ] satisfies SampleInput<AddBinaryInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as AddBinaryState | undefined;
    const label = s?.result && s.result.length > 0 ? s.result : '0';
    return { ok: true, label };
  },
};
