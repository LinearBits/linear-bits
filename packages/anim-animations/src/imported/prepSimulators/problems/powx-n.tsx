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

interface PowInput {
  x: number;
  n: number;
}

interface PowState {
  x: number; // original base input, for display
  n: number; // original exponent input, for display
  negative: boolean; // was n < 0 (so base is reciprocal)?
  base: number; // current squared base value
  bits: string[]; // binary digits of |n|, LSB first (index 0 = bit 0)
  i: number | null; // bit index currently being processed
  res: number; // accumulated result
  done: boolean;
}

function round(v: number): number {
  // Trim floating noise so captions read cleanly (x^n on tiny inputs is exact-ish).
  return Math.round(v * 1e6) / 1e6;
}

/** Display text: six decimals, but a tiny non-zero value keeps its magnitude. */
function show(v: number): string {
  if (v !== 0 && Math.abs(v) < 1e-4) return v.toExponential(3);
  return String(round(v));
}

function squared(v: number): string {
  const text = show(v);
  return text.includes('e') ? `(${text})²` : `${text}²`;
}

function record({ x, n }: PowInput): Frame<PowState>[] {
  let base = x;
  let N = n;
  const negative = n < 0;
  if (negative) {
    base = 1 / x;
    N = -n;
  }
  // The power-of-two factor a bit stands for, named in the base the loop squares.
  const chunk = (k: number) => (negative ? `(1/x)^${2 ** k}` : `x^${2 ** k}`);

  // Binary digits of |n|, least-significant first (matches the N%2 / N/=2 loop order).
  const bits: string[] = [];
  let tmp = N;
  if (tmp === 0) bits.push('0');
  while (tmp > 0) {
    bits.push((tmp % 2).toString());
    tmp = Math.floor(tmp / 2);
  }

  const { emit, frames } = createPrepRecorder<PowState>(() => ({
    x,
    n,
    negative,
    base,
    bits,
    i: null,
    res: 1,
    done: false,
  }));

  emit(
    'INIT',
    `x=${x}, n=${n}`,
    `On a set bit, multiply res by the base. Then square the base. A negative n starts from 1/x.`,
    {},
  );

  if (negative) {
    emit(
      'NEGATE',
      `base=1/${x}`,
      `n = ${n} is negative, so x^n = (1/x)^${N}. Flip the base to 1/${x} = ${show(base)} and treat the exponent as |n| = ${N}${N > 2147483647 ? ', which does not fit in a 32-bit int, so it is held in 64 bits' : ''}.`,
      { base, res: 1 },
    );
  }

  let res = 1;
  let curBase = base;

  for (let i = 0; i < bits.length; i++) {
    const bit = bits[i]!;
    if (bit === '1') {
      const before = res;
      res = res * curBase;
      emit(
        'MULT',
        `res*=${show(curBase)}`,
        `Bit ${i} of |n| is 1, so the power-of-two chunk ${chunk(i)} belongs in the answer: res = ${show(before)} × ${show(curBase)} = ${show(res)}.`,
        { i, base: curBase, res },
        'good',
      );
    } else {
      emit(
        'SKIP',
        `bit ${i}=0`,
        `Bit ${i} of |n| is 0, so ${chunk(i)} is not a factor of the answer. Leave res = ${show(res)} unchanged.`,
        { i, base: curBase, res },
      );
    }

    const nextBase = curBase * curBase;
    // Only show the squaring step if there is another bit to process.
    if (i < bits.length - 1) {
      const underflow =
        nextBase === 0 && curBase !== 0 ? ' — too small for a double, so it underflows to 0' : '';
      emit(
        'SQUARE',
        `base=${show(nextBase)}`,
        `Square the base so it represents the next power of two: ${squared(curBase)} = ${show(nextBase)} (this is ${chunk(i + 1)})${underflow}. Move to bit ${i + 1}.`,
        { i, base: nextBase, res },
      );
    }
    curBase = nextBase;
  }

  const underflowed = res === 0 && x !== 0 ? ' (the true value is too small for a double)' : '';
  emit(
    'DONE',
    show(res),
    `All bits processed. ${x}^${n} = ${show(res)}${underflowed}.`,
    { res, base: curBase, done: true, i: null },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<PowState>) {
  const s = frame.state;
  // Display bits most-significant first (natural reading order), remember mapping to LSB index.
  const msbFirst = [...s.bits].reverse();
  const lsbIndexAt = (display: number) => s.bits.length - 1 - display;
  const pointers: ArrayPointer[] = [];
  if (s.i !== null) {
    const disp = s.bits.length - 1 - s.i;
    pointers.push({ i: disp, label: `bit ${s.i}`, tone: 'accent', place: 'above' });
  }
  const tone = (display: number) => {
    const lsb = lsbIndexAt(display);
    if (s.i === lsb) return 'match';
    return msbFirst[display]! === '1' ? 'found' : '';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        computing <span className="font-mono text-ink">{s.x}</span>
        <sup className="font-mono text-ink">{s.n}</sup>
        {s.negative && (
          <>
            {' · base = 1/'}
            <span className="font-mono text-ink">{s.x}</span>
          </>
        )}
      </div>
      <div className={cn('mt-1', vizText.sm, 'text-ink3')}>|n| in binary (MSB → LSB):</div>
      <ArrayRow
        values={msbFirst}
        cellTone={tone}
        pointers={pointers}
        windowRange={null}
        label={(display) => `2^${lsbIndexAt(display)}`}
      />
      <div className={cn('mt-2 font-mono', vizText.base, 'text-ink')}>base = {show(s.base)}</div>
      <div className={cn('font-mono', vizText.base, s.done ? 'text-good' : 'text-ink')}>
        res&nbsp;&nbsp;= {show(s.res)}
        {s.done && ' ✓'}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<PowState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const curBit = s.i !== null && s.i >= 0 && s.i < s.bits.length ? s.bits[s.i]! : '—';
  return (
    <VizInspector>
      <VizStatRow k="x" v={s.x} />
      <VizStatRow k="n" v={s.n} />
      <VizStatRow k="negative" v={s.negative ? 'yes (1/x)' : 'no'} />
      <VizStatRow k="bit i" v={s.i ?? '—'} />
      <VizStatRow k="bits[i]" v={curBit} />
      <VizStatRow k="base" v={show(s.base)} />
      <VizStatRow k="res" v={show(s.res)} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-powx-n';
export const title = 'Pow(x, n)';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      '2^10. Bit 0 is 0, so res stays 1 and the base squares to 4. Bit 1 is 1. What is res after that multiply?',
    choices: [
      { label: '2 — multiplied by the original base' },
      { label: '4 — 1 × 4', correct: true },
      { label: '8 — added the bit index' },
      { label: '16 — squared res instead of the base' },
    ],
    explain: 'The base is already 4 when the first set bit arrives. res becomes 1 × 4.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt:
      '2^10 continues. After bit 1, res is 4 and the base squares through 16 to 256. Bit 3 is 1. What is the answer?',
    choices: [
      { label: '256 — the last base replaces res' },
      { label: '20 — ten additions of 2' },
      { label: '1024 — 4 × 256', correct: true },
      { label: '512 — dropped the earlier factor of 4' },
    ],
    explain: 'Bit 3 multiplies the running product: 4 × 256 = 1024.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '2^-3. What has to happen before the bits of 3 are read?',
    choices: [
      { label: 'Return 1. A negative exponent is defined as the empty product.' },
      { label: 'Compute 2^3 = 8 and stop.' },
      { label: 'Flip the base to 1/2, then read |n| = 3.', correct: true },
      { label: 'Square 2 three times and never multiply.' },
    ],
    explain: 'A negative n starts from 1/x. Bits of 3 then make 0.5 × 0.25 = 0.125.',
  },
  {
    id: 'medium-edge',
    difficulty: 'Medium',
    prompt: 'n = -2147483648. Why is a 32-bit negation wrong?',
    choices: [
      { label: 'It stays negative, the loop never runs, and 1 comes back.', correct: true },
      { label: 'It becomes zero, so the answer is defined as 0 immediately.' },
      { label: 'It becomes 2147483647, off by one, and the answer is still exact.' },
      { label: 'Signed and unsigned negation are the same at that width.' },
    ],
    explain: '|n| = 2147483648 needs 64 bits. The true power underflows a double to 0.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'How many steps does one exponent take, and how much extra memory?',
    choices: [
      { label: 'O(n) time and O(1) space — one multiply per unit of the exponent' },
      { label: 'O(log n) time and O(log n) space — one frame per bit' },
      { label: 'O(log n) time and O(1) space — one bit per step, two numbers live', correct: true },
      { label: 'O(1) time and O(1) space — a single multiply' },
    ],
    explain: 'Each step drops one bit of |n|. res and the base are the only extra values.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'pow1', label: '2^10', value: { x: 2, n: 10 } },
    { id: 'pow2', label: '2^-3', value: { x: 2, n: -3 } },
    {
      id: 'pow3',
      label: '2^-2147483648',
      value: { x: 2, n: -2147483648 },
      hint: 'Expected 0: 2^-2147483648 is too small for a double. |n| = 2147483648 needs 64 bits; negating a 32-bit n leaves it negative, the loop never runs, and 1 comes back.',
    },
  ] satisfies SampleInput<PowInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PowState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    return { ok: true, label: `${s.x}^${s.n} = ${show(s.res)}` };
  },
};
