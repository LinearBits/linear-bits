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
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface ReverseInput {
  n: number;
}

interface ReverseState {
  original: number; // the input, signed
  neg: boolean; // was the input negative
  digits: string[]; // digits of |original|, most-significant first (for display)
  n: number; // the working value we keep dividing down
  rev: number; // reversed accumulator (magnitude)
  popped: number | null; // last digit peeled off via n % 10
  consumed: number; // how many digits have been peeled (from the right)
  done: boolean;
  answer: number | null; // signed final answer
}

function reverseNumber(input: number): number {
  let n = input;
  const neg = n < 0;
  if (neg) n = -n;
  let rev = 0;
  while (n > 0) {
    rev = rev * 10 + (n % 10);
    n = Math.floor(n / 10);
  }
  return neg ? -rev : rev;
}

function record({ n: input }: ReverseInput): Frame<ReverseState>[] {
  const neg = input < 0;
  const magnitude = Math.abs(input);
  const digits = String(magnitude).split('');
  const total = digits.length;

  let n = magnitude;
  let rev = 0;

  const { emit, frames } = createPrepRecorder<ReverseState>(() => ({
    original: input,
    neg,
    digits,
    n,
    rev,
    popped: null,
    consumed: 0,
    done: false,
    answer: null,
  }));

  emit(
    'INIT',
    `n=${input}`,
    `Reverse Number: flip the digit order of ${input}. We peel the last digit off n with n % 10 and push it onto a growing reversed value rev, then drop that digit with n /= 10. Sign is handled separately.`,
    { consumed: 0 },
  );

  if (neg) {
    emit(
      'SIGN',
      'negative',
      `${input} is negative, so record the minus sign and work with the magnitude ${magnitude}. We reattach the sign to the result at the end.`,
      { consumed: 0 },
    );
  }

  let consumed = 0;
  while (n > 0) {
    const digit = n % 10;
    const nextRev = rev * 10 + digit;
    emit(
      'POP',
      `%10 → ${digit}`,
      `Peel the last digit of ${n}: ${n} % 10 = ${digit}. Push it onto rev: rev = ${rev} × 10 + ${digit} = ${nextRev}.`,
      { popped: digit, rev: nextRev, consumed: consumed + 1 },
    );
    rev = nextRev;
    const nextN = Math.floor(n / 10);
    consumed += 1;
    emit(
      'DIV',
      `/10 → ${nextN}`,
      `Drop that digit with integer division: n = ${n} / 10 = ${nextN}. ${nextN > 0 ? 'Still more digits to process.' : 'n is now 0 — the loop ends.'}`,
      { popped: digit, n: nextN, rev, consumed },
    );
    n = nextN;
  }

  const answer = neg ? -rev : rev;
  const trailingZeros = magnitude > 0 && magnitude % 10 === 0;
  const past32 = Math.abs(answer) > 2147483647;
  emit(
    'DONE',
    `${answer}`,
    `n reached 0, so every digit has been moved. rev = ${rev}${neg ? `, and reattaching the minus sign gives ${answer}` : ` is the answer`}. Reversing ${input} yields ${answer}.${
      trailingZeros
        ? ` The trailing zeros of ${magnitude} became leading zeros of rev, which simply vanish.`
        : ''
    }${past32 ? ` That is past 2147483647, so rev must be a 64-bit integer — a 32-bit one would wrap.` : ''}`,
    { n: 0, rev, done: true, answer, consumed: total },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<ReverseState>) {
  const s = frame.state;
  const total = s.digits.length;
  // Digits are shown most-significant first; we consume from the right, so the
  // pointer sits on the right-most not-yet-consumed digit.
  const activeIdx = s.done ? -1 : total - 1 - s.consumed;
  const pointers: ArrayPointer[] = [];
  if (activeIdx >= 0)
    pointers.push({ i: activeIdx, label: 'n%10', tone: 'accent', place: 'above' });
  const tone = (i: number) => {
    if (s.done) return 'found';
    // consumed digits are the last `consumed` cells (right side)
    if (i >= total - s.consumed) return 'dead';
    if (i === activeIdx) return 'match';
    return '';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        input = <span className="font-mono text-ink">{s.original}</span>
        {s.neg && <span className="font-mono text-ink3">{'  (sign held: −)'}</span>}
      </div>
      <ArrayRow values={s.digits} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        n = <span className="text-ink">{s.n}</span>
        {s.popped !== null && !s.done && (
          <>
            {'   ·   popped = '}
            <span className="text-ink">{s.popped}</span>
          </>
        )}
      </div>
      <div className={cn('mt-1 font-mono', vizText.base, s.done ? 'text-good' : 'text-ink')}>
        rev = {s.rev}
        {/* Only a negative input changes the answer from rev (its sign comes back). */}
        {s.done && s.answer !== s.rev ? ` → ${s.answer}` : ''}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<ReverseState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="input" v={s.original} />
      <VizStatRow k="negative" v={s.neg ? 'yes' : 'no'} />
      <VizStatRow k="n (working)" v={s.n} />
      <VizStatRow k="last n%10" v={s.popped ?? '—'} />
      <VizStatRow k="rev" v={s.rev} />
      <VizStatRow k="answer" v={s.answer ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-reverse-number';
export const title = 'Reverse number';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-math-reverse-number');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'rn1', label: 'n = 1234', value: { n: 1234 } },
    { id: 'rn2', label: 'n = -507', value: { n: -507 } },
    {
      id: 'rn3',
      label: 'n = 1200 (trailing zeros)',
      value: { n: 1200 },
      hint: '21: the two trailing zeros become leading zeros of the reversal and vanish, so the answer is the number 21, not "0021".',
    },
    {
      id: 'rn4',
      label: 'n = 1534236469 (needs 64 bits)',
      value: { n: 1534236469 },
      hint: '9646324351: the reversal is larger than 2147483647, so rev must be 64-bit; a 32-bit rev wraps to 1056389759, and this problem does not clamp to 0.',
    },
  ] satisfies SampleInput<ReverseInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ReverseState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    const expected = reverseNumber(s.original);
    const got = s.answer ?? 0;
    return { ok: got === expected, label: `${got}` };
  },
};
