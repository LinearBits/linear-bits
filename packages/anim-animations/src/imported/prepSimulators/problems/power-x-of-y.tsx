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

interface PowerInput {
  base: number;
  exp: number;
}

interface PowerState {
  origBase: number;
  origExp: number;
  bits: string[]; // exponent in binary, most-significant bit first
  i: number | null; // index into bits of the bit currently processed
  base: number; // running squared base
  result: number; // accumulated product
  odd: boolean | null; // was the current low bit set?
  multiplied: boolean; // did we fold base into result this step?
  done: boolean;
}

// exp as MSB-first bit string, e.g. 13 -> "1101"
function toBits(exp: number): string[] {
  if (exp === 0) return ['0'];
  const out: string[] = [];
  let e = exp;
  while (e > 0) {
    out.push((e & 1).toString());
    e >>= 1;
  }
  return out.reverse();
}

function record({ base, exp }: PowerInput): Frame<PowerState>[] {
  const bits = toBits(Math.max(exp, 0));

  const { emit, frames } = createPrepRecorder<PowerState>(() => ({
    origBase: base,
    origExp: exp,
    bits,
    i: null,
    base,
    result: 1,
    odd: null,
    multiplied: false,
    done: false,
  }));

  if (exp < 0) {
    emit(
      'INIT',
      `${base}^${exp}`,
      `Compute ${base}^${exp} by binary exponentiation: square the base for every exponent bit and multiply it in where the bit is 1. The guard runs first — the exponent must not be negative.`,
      { i: null, base, result: 1 },
    );
    emit(
      'GUARD',
      'exp<0 → 0',
      `The exponent ${exp} is negative, so ${base}^${exp} is not a whole number; by this problem's rule the routine returns 0 immediately, before any squaring.`,
      { result: 0, done: true },
      'bad',
    );
    return frames;
  }

  emit(
    'INIT',
    `${base}^${exp}`,
    `Compute ${base}^${exp} by binary exponentiation. Read the exponent's bits from low to high: square the base every step, and multiply it into the result only when the current low bit is 1. Time O(log exp), space O(1).`,
    { i: null, base, result: 1 },
  );

  let result = 1;
  let curBase = base;
  let e = exp;
  // idx walks the bit string from the LEAST-significant end (rightmost) to match exp>>=1.
  let idx = bits.length - 1;

  while (e > 0) {
    const odd = (e & 1) === 1;
    const pos = bits.length - 1 - idx; // bit position, 0 = lowest
    const power = 2 ** pos; // curBase === base^power
    if (odd) {
      result *= curBase;
      emit(
        'MULT',
        `res*=${curBase}`,
        `Exponent bit ${pos} (worth ${power}) is 1, so this power of the base counts: result *= base → result = ${result} (base is ${curBase} = ${base}^${power}).`,
        { i: idx, base: curBase, result, odd: true, multiplied: true },
        'good',
      );
    } else {
      emit(
        'SKIP',
        `bit 0`,
        `Exponent bit ${pos} (worth ${power}) is 0, so base = ${curBase} = ${base}^${power} is not multiplied in — result stays ${result}.`,
        { i: idx, base: curBase, result, odd: false, multiplied: false },
      );
    }

    const squared = curBase * curBase;
    const last = e >> 1 === 0;
    emit(
      'SQUARE',
      `base=${squared}`,
      last
        ? `The loop body still squares the base (base = ${curBase} × ${curBase} = ${squared}) and shifts exp right, but exp is now 0, so the loop ends and this last square is never used.`
        : `Square the base for the next higher bit: base = ${curBase} × ${curBase} = ${squared} = ${base}^${power * 2}, then shift the exponent right (exp >>= 1) to look at the next bit.`,
      { i: idx, base: squared, result, odd },
    );
    curBase = squared;
    e >>= 1;
    idx -= 1;
  }

  emit(
    'DONE',
    `= ${result}`,
    `Every bit of the exponent has been consumed. The accumulated product is ${result}, so ${base}^${exp} = ${result}.`,
    { i: null, base: curBase, result, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<PowerState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.i !== null) pointers.push({ i: s.i, label: 'bit', tone: 'accent', place: 'above' });
  const tone = (i: number) => {
    if (s.i === i) return s.odd ? 'match' : 'mid';
    return '';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        computing{' '}
        <span className="font-mono text-ink">
          {s.origBase}^{s.origExp}
        </span>{' '}
        · exponent in binary (low bit = rightmost)
      </div>
      <ArrayRow values={s.bits} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        base = <span className="text-ink">{s.base}</span>
        {'  ·  '}result = <span className="text-ink">{s.result}</span>
        {s.odd !== null && !s.done && (
          <>
            {'  ·  '}
            <span className={s.odd ? 'text-good' : 'text-ink3'}>
              {s.odd ? 'bit 1 → multiply' : 'bit 0 → skip'}
            </span>
          </>
        )}
      </div>
      {s.done && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          {s.origExp < 0
            ? `→ ${s.result} (negative exponent)`
            : `→ ${s.origBase}^${s.origExp} = ${s.result}`}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<PowerState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="base^exp" v={`${s.origBase}^${s.origExp}`} />
      <VizStatRow k="bits (MSB→LSB)" v={s.bits.join('')} />
      <VizStatRow k="current bit" v={s.i !== null ? s.bits[s.i]! : '—'} />
      <VizStatRow k="base (squared)" v={s.base} />
      <VizStatRow k="result" v={s.result} />
      <VizStatRow k="answer" v={s.done ? s.result : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-power-x-of-y';
export const title = 'Power X of Y';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-math-power-x-of-y');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'pw1', label: '2 ^ 10', value: { base: 2, exp: 10 } },
    { id: 'pw2', label: '3 ^ 5', value: { base: 3, exp: 5 } },
    {
      id: 'pw3',
      label: '3 ^ 20 (needs 64 bits)',
      value: { base: 3, exp: 20 },
      hint: '3486784401 = 3^4 × 3^16 (20 = 10100 in binary); it is larger than 2^31 − 1 = 2147483647, so a signed 32-bit result would overflow.',
    },
    {
      id: 'pw4',
      label: '2 ^ -3 (negative exponent)',
      value: { base: 2, exp: -3 },
      hint: '0: a negative exponent returns 0 by this problem’s rule (2^-3 = 1/8 is not a whole number).',
    },
  ] satisfies SampleInput<PowerInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PowerState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    if (s.origExp < 0) return { ok: true, label: `= ${s.result} (negative exponent)` };
    return { ok: true, label: `= ${s.result}` };
  },
};
