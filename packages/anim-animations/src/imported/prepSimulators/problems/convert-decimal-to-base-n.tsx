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

const DIGITS = '0123456789ABCDEF';

interface ConvertInput {
  n: number;
  base: number;
}

interface ConvertState {
  n: number; // original decimal input
  base: number;
  neg: boolean; // was the input negative
  cur: number; // current working value (n after divisions)
  rem: number | null; // most recent remainder n % base
  digit: string | null; // symbol for the most recent remainder
  collected: string[]; // remainders in collection order (reversed vs final)
  reversing: boolean; // true once we start the reversal phase
  swap: [number, number] | null; // indices being swapped in the reversal
  result: string | null; // final answer once done
  done: boolean;
}

function record({ n, base }: ConvertInput): Frame<ConvertState>[] {
  const collected: string[] = [];

  const { emit, frames } = createPrepRecorder<ConvertState>(() => ({
    n,
    base,
    neg: n < 0,
    cur: 0,
    rem: null,
    digit: null,
    collected: collected.slice(),
    reversing: false,
    swap: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `${n} → base ${base}`,
    'Take the remainder, then divide by the base. The remainders come out least-significant first, so reverse them. Zero returns "0". A negative value converts its absolute value and keeps the sign.',
    { cur: n },
  );

  // Special case: zero.
  if (n === 0) {
    emit(
      'ZERO',
      '0',
      `The input is 0, which is "0" in every base. Return "0" directly.`,
      { cur: 0, result: '0', collected: ['0'], done: true },
      'good',
    );
    return frames;
  }

  const neg = n < 0;
  let cur = neg ? -n : n;
  if (neg) {
    emit(
      'ABS',
      `|n| = ${cur}`,
      `${n} is negative, so we remember the sign and work with the absolute value ${cur}. The '-' is prepended after conversion.`,
      { cur },
    );
  }

  // Repeated divmod: collect remainders least-significant first.
  while (cur > 0) {
    const rem = cur % base;
    const digit = DIGITS[rem]!;
    const next = Math.floor(cur / base);
    collected.push(digit!);
    emit(
      'DIVMOD',
      `${cur} % ${base} = ${rem}`,
      `${cur} % ${base} = ${rem}, which maps to digit '${digit}'. Append it, then set n = ⌊${cur} / ${base}⌋ = ${next}. These digits are in reverse (least-significant) order for now.`,
      { cur, rem, digit, collected: collected.slice() },
    );
    cur = next;
  }

  emit(
    'COLLECTED',
    `${collected.length} digits`,
    `n has been divided down to 0. The collected digits [${collected.join(', ')}] are least-significant first, so the number reads correctly only once reversed.`,
    { cur: 0, collected: collected.slice() },
  );

  // Reverse the collected digits in place (mirrors the Go two-pointer swap).
  const out = collected.slice();
  let l = 0;
  let r = out.length - 1;
  while (l < r) {
    const tmp = out[l]!;
    out[l]! = out[r]!;
    out[r]! = tmp;
    emit(
      'SWAP',
      `swap ${l} ↔ ${r}`,
      `Reverse in place: swap positions ${l} and ${r}, the outermost pair not yet swapped. Now [${out.join(', ')}].`,
      { cur: 0, collected: out.slice(), reversing: true, swap: [l, r] },
    );
    l++;
    r--;
  }

  const result = (neg ? '-' : '') + out.join('');
  emit(
    'DONE',
    result,
    `Reversal complete. Joining the digits${neg ? " with a leading '-'" : ''} gives "${result}" — that is ${n} written in base ${base}.`,
    { cur: 0, collected: out.slice(), reversing: true, result, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<ConvertState>) {
  const s = frame.state;
  const cells = s.collected.length > 0 ? s.collected : ['·'];
  const pointers: ArrayPointer[] = [];
  if (s.swap) {
    pointers.push({ i: s.swap[0]!, label: 'l', tone: 'accent', place: 'above' });
    pointers.push({ i: s.swap[1]!, label: 'r', tone: 'warn', place: 'below' });
  } else if (!s.reversing && s.collected.length > 0) {
    pointers.push({ i: s.collected.length - 1, label: 'last', tone: 'accent', place: 'above' });
  }
  const tone = (i: number) => {
    if (s.done) return 'found';
    if (s.swap && (i === s.swap[0]! || i === s.swap[1]!)) return 'match';
    if (!s.reversing && i === s.collected.length - 1) return 'match';
    return '';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        n = <span className="font-mono text-ink">{s.n}</span>
        {' · base '}
        <span className="font-mono text-ink">{s.base}</span>
        {!s.done && (
          <>
            {' · working n = '}
            <span className="font-mono text-ink">{s.cur}</span>
          </>
        )}
      </div>
      {s.rem !== null && s.digit !== null && !s.reversing && (
        <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
          {s.cur} % {s.base} = <span className="text-ink">{s.rem}</span> → '
          <span className="text-ink">{s.digit}</span>'
        </div>
      )}
      <ArrayRow values={cells} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn(vizText.sm, 'text-ink3')}>
        {s.reversing
          ? 'digits reversed → most-significant first'
          : 'remainders collected least-significant first'}
      </div>
      {s.result !== null && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>→ "{s.result}"</div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<ConvertState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n (input)" v={s.n} />
      <VizStatRow k="base" v={s.base} />
      <VizStatRow k="working n" v={s.cur} />
      <VizStatRow k="n % base" v={s.rem ?? '—'} />
      <VizStatRow k="digit" v={s.digit ?? '—'} />
      <VizStatRow k="collected" v={s.collected.length > 0 ? s.collected.join('') : '—'} />
      <VizStatRow k="phase" v={s.done ? 'done' : s.reversing ? 'reversing' : 'divmod'} />
      <VizStatRow k="result" v={s.result ?? (s.done ? 'none' : '…')} />
    </VizInspector>
  );
}

function compute(n: number, base: number): string {
  if (n === 0) return '0';
  const neg = n < 0;
  let cur = neg ? -n : n;
  let out = '';
  while (cur > 0) {
    out = DIGITS[cur % base]! + out;
    cur = Math.floor(cur / base);
  }
  return (neg ? '-' : '') + out;
}

export const manifestId = 'prep-math-convert-decimal-to-base-n';
export const title = 'Convert decimal to base N';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The value is 45 and the base is 16. What is the result?',
    choices: [
      { label: '"2D". Remainders 13 then 2, and 13 is the digit D', correct: true },
      { label: '"D2". The first remainder is the leading digit' },
      { label: '"45". A two-digit value is unchanged' },
      { label: '"2". Only the quotient is kept' },
    ],
    explain:
      '45 divided by 16 is 2 remainder 13. 2 divided by 16 is 0 remainder 2. Reversing D, 2 gives "2D".',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '45 in base 16 has stored D, and 2 remains. What happens next?',
    choices: [
      { label: 'The next remainder is 2, then D and 2 reverse into "2D"', correct: true },
      { label: 'Stop. D is the whole answer' },
      { label: 'Write "D2" and do not reverse' },
      { label: 'Divide 13 by 16 next' },
    ],
    explain:
      'The least-significant digit comes out first. The final join reads the remainders from last to first.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The value is 0 and the base is 7. The division loop does not run. What is returned?',
    choices: [
      { label: '"0". Zero is returned before the loop', correct: true },
      { label: 'An empty result, because no remainder was stored' },
      { label: '"7". The base itself is the answer' },
      { label: '"00". One zero for the value and one for the base' },
    ],
    explain:
      'A value of 0 never enters the division loop, so the zero digit has to be produced on its own.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The value is -45 and the base is 16. The remainder is taken from -45 directly. What is missed?',
    choices: [
      {
        label: 'Negate first: convert 45 to "2D" in base 16, then prefix "-" for "-2D"',
        correct: true,
      },
      { label: 'Nothing. The answer is "2D" and the sign is dropped' },
      { label: 'Nothing. -13 is a valid digit index' },
      { label: 'A negative value has no base-16 form, so the answer is "0"' },
    ],
    explain:
      'Digit indexes are 0 through 15. The sign is attached after the absolute value is converted.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each step divides the value by the base, and every remainder is kept until the reverse. What is the cost?',
    choices: [
      { label: 'O(log n) time and O(log n) space', correct: true },
      { label: 'O(n) time — the base is subtracted once per unit' },
      { label: 'O(log n) time and O(1) space — only the latest remainder is stored' },
      { label: 'O(1) time — one division writes the whole answer' },
    ],
    explain:
      'The number of digits is proportional to the log of the value, and those digits are kept until they are reversed.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'cb1', label: '45 → base 16', value: { n: 45, base: 16 } },
    { id: 'cb2', label: '13 → base 2', value: { n: 13, base: 2 } },
    {
      id: 'cb3',
      label: '0 → base 7',
      value: { n: 0, base: 7 },
      hint: 'Expected "0": the divide loop never runs for 0, so the zero digit must be returned explicitly instead of an empty string.',
    },
    {
      id: 'cb4',
      label: '-45 → base 16',
      value: { n: -45, base: 16 },
      hint: 'Expected "-2D": convert |n| = 45 (remainders 13, 2 → D, 2), reverse, and put the sign in front. Taking -45 % 16 directly gives -13 in Go and Java, which is not a digit index.',
    },
  ] satisfies SampleInput<ConvertInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ConvertState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    const expected = compute(s.n, s.base);
    const ok = s.result === expected;
    return { ok, label: s.result ?? expected };
  },
};
