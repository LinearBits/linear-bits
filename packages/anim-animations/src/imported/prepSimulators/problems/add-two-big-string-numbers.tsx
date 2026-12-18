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

interface AddInput {
  a: string;
  b: string;
}

interface AddState {
  a: string;
  b: string;
  i: number | null; // current digit index into a (from the right)
  j: number | null; // current digit index into b (from the right)
  aDigit: number | null; // digit pulled from a this step (0 if past the end)
  bDigit: number | null; // digit pulled from b this step (0 if past the end)
  carry: number; // carry going INTO the current column
  sum: number | null; // aDigit + bDigit + carry for the current column
  out: string; // digits appended so far, least-significant first
  result: string | null; // final reversed answer, once known
  done: boolean;
}

function record({ a, b }: AddInput): Frame<AddState>[] {
  let i = a.length - 1;
  let j = b.length - 1;
  let carry = 0;
  let out = '';

  const { emit, frames } = createPrepRecorder<AddState>(() => ({
    a,
    b,
    i: null,
    j: null,
    aDigit: null,
    bDigit: null,
    carry,
    sum: null,
    out,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `${a} + ${b}`,
    'Walk from the right. Emit sum % 10 and keep sum / 10 as carry. A leftover carry is a leading digit.',
    { i, j, carry: 0 },
  );

  while (i >= 0 || j >= 0 || carry > 0) {
    let sum = carry;
    const aDigit = i >= 0 ? a.charCodeAt(i) - 48 : 0;
    const bDigit = j >= 0 ? b.charCodeAt(j) - 48 : 0;
    sum += aDigit;
    sum += bDigit;

    const aLabel = i >= 0 ? `a[${i}]=${aDigit}` : `a exhausted →0`;
    const bLabel = j >= 0 ? `b[${j}]=${bDigit}` : `b exhausted →0`;
    emit(
      'ADD',
      `${aDigit}+${bDigit}+${carry}=${sum}`,
      `Add this column: ${aLabel}, ${bLabel}, plus carry-in ${carry}. sum = ${aDigit} + ${bDigit} + ${carry} = ${sum}.`,
      { i: i >= 0 ? i : null, j: j >= 0 ? j : null, aDigit, bDigit, sum },
    );

    const digit = sum % 10;
    const nextCarry = Math.floor(sum / 10);
    out += String(digit);
    emit(
      'WRITE',
      `digit=${digit}, carry=${nextCarry}`,
      `Keep sum % 10 = ${digit} as this column's output digit, and carry sum / 10 = ${nextCarry} into the next column. Digits collected so far (least-significant first): ${out}.`,
      {
        i: i >= 0 ? i : null,
        j: j >= 0 ? j : null,
        aDigit,
        bDigit,
        sum,
        out,
        carry: nextCarry,
      },
    );

    carry = nextCarry;
    if (i >= 0) i--;
    if (j >= 0) j--;
  }

  const result = out.split('').reverse().join('');
  emit(
    'REVERSE',
    `= ${result}`,
    `Every column is processed and the carry is gone. The digits were appended least-significant first, so reverse them to get the answer: ${result}.`,
    { i: null, j: null, out, result, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<AddState>) {
  const s = frame.state;

  const aChars = s.a.split('');
  const bChars = s.b.split('');
  const aPointers: ArrayPointer[] = [];
  if (s.i !== null) aPointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });
  const bPointers: ArrayPointer[] = [];
  if (s.j !== null) bPointers.push({ i: s.j, label: 'j', tone: 'accent', place: 'above' });

  const aTone = (idx: number) => (s.i === idx ? 'match' : '');
  const bTone = (idx: number) => (s.j === idx ? 'match' : '');

  const outLeastFirst = s.out || '·';
  const built = s.result ?? (s.out.split('').reverse().join('') || '·');

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        a = <span className="font-mono text-ink">{s.a}</span>
        {' + '}b = <span className="font-mono text-ink">{s.b}</span>
      </div>

      <div className={cn(vizText.xs, 'mt-1 text-ink3')}>a</div>
      <ArrayRow values={aChars} cellTone={aTone} pointers={aPointers} windowRange={null} />
      <div className={cn(vizText.xs, 'mt-1 text-ink3')}>b</div>
      <ArrayRow values={bChars} cellTone={bTone} pointers={bPointers} windowRange={null} />

      <div className={cn('mt-2 font-mono', vizText.sm, 'text-ink3')}>
        carry = <span className="text-ink">{s.carry}</span>
        {s.sum !== null && !s.done && (
          <>
            {' · '}sum = <span className="text-ink">{s.sum}</span>
          </>
        )}
      </div>
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        digits (rev) = <span className="text-ink">{outLeastFirst}</span>
      </div>
      <div className={cn('mt-1 font-mono', vizText.base, s.result ? 'text-good' : 'text-ink2')}>
        {s.result ? '→ ' : '= '}
        {built}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<AddState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="a" v={s.a} />
      <VizStatRow k="b" v={s.b} />
      <VizStatRow k="i (into a)" v={s.i ?? '—'} />
      <VizStatRow k="j (into b)" v={s.j ?? '—'} />
      <VizStatRow k="a digit" v={s.aDigit ?? '—'} />
      <VizStatRow k="b digit" v={s.bDigit ?? '—'} />
      <VizStatRow k="carry" v={s.carry} />
      <VizStatRow k="sum" v={s.sum ?? '—'} />
      <VizStatRow k="out (rev)" v={s.out || '·'} />
      <VizStatRow k="result" v={s.result ?? (s.done ? '—' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-add-two-big-string-numbers';
export const title = 'Add two big string numbers';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      '"456" + "77". The columns are 6+7, then 5+7 plus carry, then 4 plus carry. What is the sum?',
    choices: [
      { label: '"533". Each column writes one digit and may carry 1', correct: true },
      { label: '"45677". The strings are concatenated' },
      { label: '"335". The digits stay least-significant first' },
      { label: '"523". The carry is dropped after the first column' },
    ],
    explain: '6+7 writes 3 carry 1. 5+7+1 writes 3 carry 1. 4+1 writes 5.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The first column of "456" + "77" is 6 and 7. Which digit is emitted?',
    choices: [
      { label: '3, and the carry becomes 1', correct: true },
      { label: '13, the raw sum' },
      { label: '6, because a is the longer number' },
      { label: '1, and the column is finished' },
    ],
    explain: 'sum = 13. The digit is 13 % 10 and the carry is 1.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '"999" + "1" finishes as "1000". Why is there a fourth digit?',
    choices: [
      { label: 'The leftover carry is a leading 1', correct: true },
      { label: 'A zero is padded on the left before the walk starts' },
      { label: 'The strings are concatenated' },
      { label: 'The answer is reversed twice' },
    ],
    explain: 'Every column is 9+carry and writes 0. The last carry is the leading 1.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Two 30-digit numbers. A 64-bit integer parse returns what kind of wrong answer?',
    choices: [
      { label: 'It overflows. The digit walk still returns the 31-digit sum', correct: true },
      { label: 'It returns "0", because the strings are the same length' },
      { label: 'It keeps only the last 18 digits' },
      { label: 'It drops the carry and returns the longer input' },
    ],
    explain:
      'Both operands are past the 64-bit range. The column walk does not need a machine integer.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each column is visited once and the answer holds every digit. What is the cost?',
    choices: [
      { label: 'O(max(len)) time and O(max(len)) space', correct: true },
      { label: 'O(1) time — add the two integers' },
      { label: 'O(n^2) time — each carry rescans the string' },
      { label: 'O(max(len)) time and O(1) space — the answer reuses input a' },
    ],
    explain:
      'The walk is one pass over the longer string, and the result holds every emitted digit.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'add1', label: '"456" + "77"', value: { a: '456', b: '77' } },
    { id: 'add2', label: '"999" + "1"', value: { a: '999', b: '1' } },
    {
      id: 'add3',
      label: '"0" + "0"',
      value: { a: '0', b: '0' },
      hint: 'Expected "0": one column writes a single 0 digit, so the answer is never an empty string.',
    },
    {
      id: 'add4',
      label: 'two 30-digit numbers',
      value: { a: '123456789012345678901234567890', b: '987654321098765432109876543210' },
      hint: 'Expected "1111111110111111111011111111100" (31 digits): both operands are far past the 64-bit range, so parse-and-add solutions overflow, while the digit walk handles any length.',
    },
  ] satisfies SampleInput<AddInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as AddState | undefined;
    return s?.result ? { ok: true, label: s.result } : { ok: false, label: 'no result' };
  },
};
