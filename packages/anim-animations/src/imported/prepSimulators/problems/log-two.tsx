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

interface LogTwoInput {
  n: number;
}

interface LogTwoState {
  original: number; // the starting n (never mutated)
  bits: number[]; // fixed-width binary of `current`, MSB first
  current: number; // the working value after shifts
  count: number; // number of right-shifts performed = floor(log2 original)
  msb: number | null; // index (in bits[]) of the highest set bit, the "survivor"
  done: boolean;
  invalid: boolean; // n <= 0 → answer -1
}

const WIDTH = 6; // minimum bit-width for the board; wider inputs grow it

// Plain-number arithmetic (not `>>`, which truncates to 32 bits) keeps inputs up to 2^53 exact.
function bitLength(v: number): number {
  let len = 0;
  for (let cur = v; cur > 0; cur = Math.floor(cur / 2)) len++;
  return len;
}

function toBits(v: number, width: number): number[] {
  const out: number[] = [];
  for (let b = width - 1; b >= 0; b--) out.push(Math.floor(v / 2 ** b) % 2);
  return out;
}

// index of the highest set bit in the fixed-width bits[] (MSB first), or null.
function highestSetIndex(bits: number[]): number | null {
  for (let i = 0; i < bits.length; i++) if (bits[i]! === 1) return i;
  return null;
}

function record({ n }: LogTwoInput): Frame<LogTwoState>[] {
  const width = Math.max(WIDTH, bitLength(n));
  const { emit, frames } = createPrepRecorder<LogTwoState>(() => ({
    original: n,
    bits: toBits(Math.max(n, 0), width),
    current: n,
    count: 0,
    msb: null,
    done: false,
    invalid: false,
  }));

  if (n <= 0) {
    emit(
      'INIT',
      `n=${n}`,
      `We want floor(log2(${n})): count how many times n can be halved before it reaches 1. The guard runs first — a logarithm needs a positive input.`,
      {},
    );
    emit(
      'INVALID',
      'n<=0 → -1',
      `Log base 2 is only defined for positive integers, and n = ${n} is not positive, so the function returns -1.`,
      { done: true, invalid: true },
      'bad',
    );
    return frames;
  }

  let current = n;
  let count = 0;
  let bits = toBits(current, width);

  emit(
    'INIT',
    `n=${n}`,
    `We want floor(log2(${n})): how many times can we halve ${n} (integer division) before we hit 1? Each halving is one right-shift n >>= 1, and we count the shifts. Start with bits = 0.`,
    { current, count, bits, msb: highestSetIndex(bits) },
  );

  while (current > 1) {
    const before = current;
    current = Math.floor(current / 2);
    count += 1;
    bits = toBits(current, width);
    emit(
      'SHIFT',
      `${before}>>1=${current}`,
      `current = ${before} > 1, so shift right by one: ${before} >> 1 = ${current} (drop the lowest bit, i.e. halve and floor), and count it: bits = ${count}. The highest set bit now sits at position ${bitLength(current) - 1}.`,
      { current, count, bits, msb: highestSetIndex(bits) },
    );
  }

  emit(
    'DONE',
    `log2=${count}`,
    `current = ${current} is no longer greater than 1, so the loop stops. We performed ${count} right-shift${count === 1 ? '' : 's'} to reduce ${n} down to 1, so floor(log2(${n})) = ${count}.`,
    { current, count, bits, msb: highestSetIndex(bits), done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<LogTwoState>) {
  const s = frame.state;
  const cells = s.bits.map((b) => String(b));
  const pointers: ArrayPointer[] = [];
  if (s.msb !== null) {
    pointers.push({ i: s.msb, label: 'msb', tone: s.done ? 'good' : 'accent', place: 'above' });
  }
  const tone = (i: number) => {
    if (s.msb !== null && i === s.msb) return s.done ? 'found' : 'match';
    return s.bits[i]! === 1 ? 'in-window' : '';
  };

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        n = <span className="font-mono text-ink">{s.original}</span>
        {' · '}current = <span className="font-mono text-ink">{s.invalid ? '—' : s.current}</span>
      </div>
      {s.invalid ? (
        <div className={cn('mt-2 font-mono text-bad', vizText.base)}>n ≤ 0 → return -1</div>
      ) : (
        <>
          <ArrayRow
            values={cells}
            cellTone={tone}
            pointers={pointers}
            windowRange={null}
            label={(i) => cells.length - 1 - i}
            cellSize={cells.length > 12 ? 16 : undefined}
          />
          <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
            binary of current (MSB left, cells numbered by bit position) · shift count bits ={' '}
            <span className="text-ink">{s.count}</span>
          </div>
          {s.done && (
            <div className={cn('mt-1 font-mono text-good', vizText.base)}>
              → floor(log2({s.original})) = {s.count}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<LogTwoState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const bitsStr = s.invalid ? '—' : s.bits.join('');
  return (
    <VizInspector>
      <VizStatRow k="n (input)" v={s.original} />
      <VizStatRow k="current" v={s.invalid ? '—' : s.current} />
      <VizStatRow k="current (binary)" v={bitsStr} />
      <VizStatRow k="bits (shifts)" v={s.invalid ? '—' : s.count} />
      <VizStatRow k="answer" v={s.done ? (s.invalid ? -1 : s.count) : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-log-two';
export const title = 'Log two';

function computeLogTwo(n: number): number {
  if (n <= 0) return -1;
  let bits = 0;
  let cur = n;
  while (cur > 1) {
    cur = Math.floor(cur / 2);
    bits++;
  }
  return bits;
}









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-math-log-two');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'lt1', label: 'n = 37', value: { n: 37 } },
    { id: 'lt2', label: 'n = 16', value: { n: 16 } },
    {
      id: 'lt3',
      label: 'n = 0 (no logarithm)',
      value: { n: 0 },
      hint: '-1: log2 is only defined for n ≥ 1, so any n ≤ 0 returns the sentinel -1.',
    },
    {
      id: 'lt4',
      label: 'n = 2⁴⁹ − 1',
      value: { n: 562949953421311 },
      hint: '48: 2⁴⁹ − 1 has 49 bits, so 48 shifts bring it down to 1. A floating-point log2 returns exactly 49.0 here (48.999… rounds up) and would answer 49.',
    },
  ] satisfies SampleInput<LogTwoInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LogTwoState | undefined;
    if (!s) return { ok: false, label: '—' };
    const answer = s.invalid ? -1 : s.count;
    const expected = computeLogTwo(s.original);
    return {
      ok: answer === expected,
      label: s.invalid ? '-1 (n ≤ 0)' : `log2 = ${answer}`,
    };
  },
};
