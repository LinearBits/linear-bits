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

interface IsOddInput {
  n: number;
}

interface IsOddState {
  n: number;
  bits: string[]; // binary digits, most-significant first
  low: number; // index of the lowest bit (bit 0), always last cell
  reading: boolean; // are we currently reading the lowest bit?
  masked: number | null; // result of n & 1
  result: boolean | null; // true = odd, false = even
  done: boolean;
}

/**
 * Binary digits, most-significant first (min 1 char). A negative n is shown as the low
 * bits of its two's-complement pattern (8 bits, or more when needed for the sign).
 */
function toBits(n: number): string[] {
  if (n === 0) return ['0'];
  if (n > 0) return n.toString(2).split('');
  const width = Math.max(8, Math.ceil(((-n).toString(2).length + 1) / 8) * 8);
  return (2 ** width + n).toString(2).split('');
}

function record({ n }: IsOddInput): Frame<IsOddState>[] {
  const bits = toBits(n);
  const low = bits.length - 1;

  const { emit, frames } = createPrepRecorder<IsOddState>(() => ({
    n,
    bits,
    low,
    reading: false,
    masked: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `Is Odd Number: decide if ${n} is odd. A number's parity is decided entirely by its lowest binary bit — the 1s place. We never need to divide; the mask n & 1 reads that single bit in O(1) time and O(1) space.`,
    {},
  );

  emit(
    'SHOW_BITS',
    `bits=${bits.join('')}`,
    n < 0
      ? `A negative int is stored in two's complement; the low ${bits.length} bits of ${n} are ${bits.join('')}. Every place from the 2s upward (the sign place included) is worth an even amount, so only the rightmost bit (the 1s place) can make the total odd.`
      : `Write ${n} in binary as ${bits.join('')}. Each place is a power of two; every place from the 2s upward is even, so only the rightmost bit (the 1s place) can make the total odd.`,
    {},
  );

  emit(
    'READ_LOW',
    `bit0=${bits[low]!}`,
    `Look only at the lowest bit (bit 0, the rightmost cell — the 1s place): it is ${bits[low]!}. This is exactly what n & 1 isolates — it zeroes out every higher bit and keeps just this one.`,
    { reading: true },
  );

  const masked = n & 1;
  emit(
    'MASK',
    `n&1=${masked}`,
    `Compute the mask: ${n} & 1 = ${masked}. AND-ing with 1 (binary …0001) discards all higher bits and returns the value of the lowest bit.`,
    { reading: true, masked },
  );

  const result = masked === 1;
  emit(
    'DECIDE',
    result ? 'odd' : 'even',
    result
      ? `The lowest bit is 1, so n & 1 == 1 is true — ${n} is ODD.${
          n < 0
            ? ` A remainder test written n % 2 == 1 would miss this in Go or Java, where ${n} % 2 is -1.`
            : ''
        }`
      : `The lowest bit is 0, so n & 1 == 1 is false — ${n} is EVEN.`,
    { reading: true, masked, result, done: true },
    result ? 'good' : 'bad',
  );

  return frames;
}

function View({ frame }: PluginViewProps<IsOddState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.reading) {
    pointers.push({
      i: s.low,
      label: '1s bit',
      tone: s.result === false ? 'bad' : 'accent',
      place: 'above',
    });
  }
  const tone = (i: number) =>
    i === s.low ? (s.result === true ? 'found' : s.reading ? 'match' : '') : '';

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        n = <span className="font-mono text-ink">{s.n}</span>
        {' · '}
        {s.n < 0 ? "two's complement (low bits)" : 'binary'} ={' '}
        <span className="font-mono text-ink">{s.bits.join('')}</span>
      </div>
      <ArrayRow
        values={s.bits}
        cellTone={tone}
        pointers={pointers}
        windowRange={null}
        label={(i) => s.bits.length - 1 - i}
      />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        n &amp; 1 = <span className="text-ink">{s.masked === null ? '?' : s.masked}</span>
      </div>
      {s.result !== null && (
        <div className={cn('mt-1 font-mono', vizText.base, s.result ? 'text-good' : 'text-bad')}>
          → {s.result ? 'ODD' : 'EVEN'}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<IsOddState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n" v={s.n} />
      <VizStatRow k="binary" v={s.bits.join('')} />
      <VizStatRow k="lowest bit" v={s.bits[s.low]!} />
      <VizStatRow k="n & 1" v={s.masked === null ? '—' : s.masked} />
      <VizStatRow k="result" v={s.result === null ? '…' : s.result ? 'odd' : 'even'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-is-odd-number';
export const title = 'Is odd number';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-math-is-odd-number');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'io1', label: 'n = 7', value: { n: 7 } },
    { id: 'io2', label: 'n = 12', value: { n: 12 } },
    {
      id: 'io3',
      label: 'n = -7',
      value: { n: -7 },
      hint: 'Negative odd numbers are odd too: -7 ends in bit 1, so -7 & 1 = 1 → true. A test written n % 2 == 1 fails here in Go and Java, where -7 % 2 is -1.',
    },
  ] satisfies SampleInput<IsOddInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as IsOddState | undefined;
    const odd = s ? (s.n & 1) === 1 : false;
    return { ok: true, label: odd ? 'odd' : 'even' };
  },
};
