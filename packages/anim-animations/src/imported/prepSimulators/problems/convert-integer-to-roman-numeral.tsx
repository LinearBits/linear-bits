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

interface RomanInput {
  num: number;
}

interface RomanState {
  original: number; // the number we started with
  num: number; // remaining amount still to convert
  values: number[]; // greedy value table (fixed)
  symbols: string[]; // matching roman symbols (fixed)
  i: number | null; // current row in the table
  emitted: string | null; // symbol appended on this frame (if any)
  out: string; // roman numeral built so far
  done: boolean;
}

const VALUES = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1];
const SYMBOLS = ['M', 'CM', 'D', 'CD', 'C', 'XC', 'L', 'XL', 'X', 'IX', 'V', 'IV', 'I'];

function record({ num }: RomanInput): Frame<RomanState>[] {
  const original = num;
  let out = '';

  const { emit, frames } = createPrepRecorder<RomanState>(() => ({
    original,
    num,
    values: VALUES,
    symbols: SYMBOLS,
    i: null,
    emitted: null,
    out,
    done: false,
  }));

  emit(
    'INIT',
    `num=${original}`,
    'Walk the values from 1000 down through the subtractive pairs to 1. Append a symbol while it still fits. 4, 9, 40, 90, 400, and 900 are pairs, not repeated smaller symbols.',
    {},
  );

  for (let i = 0; i < VALUES.length; i++) {
    const v = VALUES[i]!;
    const sym = SYMBOLS[i]!;
    emit(
      'CONSIDER',
      `${sym}=${v}`,
      `Look at symbol ${sym} = ${v} with ${num} remaining: append ${sym} and subtract ${v} for as long as the remainder is at least ${v}.`,
      { i },
    );

    const before = num;
    while (num >= v!) {
      out += sym;
      num -= v!;
      emit(
        'EMIT',
        `+${sym} → ${num}`,
        `${num + v!} ≥ ${v}, so append ${sym} and subtract: ${num + v!} − ${v} = ${num}. Result so far is "${out}".`,
        { i, emitted: sym },
        'good',
      );
    }

    if (num > 0) {
      emit(
        'SKIP',
        `${num} < ${v}`,
        `${num === before ? `${num} < ${v}, so ${sym} does not fit.` : `Now ${num} < ${v}, so ${sym} no longer fits.`} Move down to the next-smaller symbol.`,
        { i },
      );
    } else {
      emit(
        'DRAINED',
        `num=0`,
        `Remaining number is 0 — everything has been converted. The Roman numeral is complete: "${out}".`,
        { i, out, done: true },
        'good',
      );
      break;
    }
  }

  const last = frames[frames.length - 1]!;
  if (!last!.state.done) {
    emit(
      'DONE',
      out || '(empty)',
      `Finished the value table. The Roman numeral for ${original} is "${out}".`,
      { done: true },
      'good',
    );
  }
  return frames;
}

function View({ frame }: PluginViewProps<RomanState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.i !== null) pointers.push({ i: s.i, label: 'v', tone: 'accent', place: 'above' });
  const tone = (i: number) => {
    if (s.i !== i) return '';
    if (s.emitted !== null) return 'found';
    return 'match';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        num = <span className="font-mono text-ink">{s.original}</span>
        {' · '}remaining = <span className="font-mono text-ink">{s.num}</span>
      </div>
      <ArrayRow
        values={s.symbols}
        cellTone={tone}
        pointers={pointers}
        windowRange={null}
        label={(i) => s.values[i]!}
      />
      <div className={cn(vizText.xs, 'text-ink3')}>row = symbol, label = its value</div>
      <div className={cn('mt-1 font-mono', vizText.base, s.done ? 'text-good' : 'text-ink')}>
        {s.out === '' ? '·' : s.out}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<RomanState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="num (input)" v={s.original} />
      <VizStatRow k="remaining" v={s.num} />
      <VizStatRow k="row i" v={s.i ?? '—'} />
      <VizStatRow k="value" v={s.i !== null ? s.values[s.i]! : '—'} />
      <VizStatRow k="symbol" v={s.i !== null ? s.symbols[s.i]! : '—'} />
      <VizStatRow k="result" v={s.out === '' ? '…' : s.out} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-convert-integer-to-roman-numeral';
export const title = 'Convert Integer to Roman Numeral';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The number is 1994. What is the Roman numeral?',
    choices: [
      { label: '"MCMXCIV": M, then CM, XC, and IV', correct: true },
      { label: '"MDCCCCLXXXXIIII": each place is repeated ones' },
      { label: '"MCMXCIVI": the final 4 is IV plus another I' },
      { label: '"MIM": 999 is 1000 minus 1' },
    ],
    explain: '1000 leaves 994. 900 leaves 94. 90 leaves 4. 4 is the pair IV.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '1994 has emitted M, and 994 remains. What is appended next?',
    choices: [
      { label: 'CM, leaving 94, then XC and IV', correct: true },
      { label: 'DCCCC for 900' },
      { label: 'C for 100, leaving the 94 untouched' },
      { label: 'MIM for the remaining 999' },
    ],
    explain:
      '900, 90, and 4 are entries in the value table. They are taken before the smaller plain symbols.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The number is 58. Which symbols are emitted?',
    choices: [
      { label: '"LVIII": L, then V, then I three times', correct: true },
      { label: '"IIX": 8 is written by subtracting 2 from 10' },
      { label: '"LVIIII": 9 is four I symbols after V' },
      { label: '"XXXXXVIII": 50 is five X symbols' },
    ],
    explain: '50 leaves 8. 5 leaves 3. Three I symbols finish it. 8 is not a subtractive pair.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The number is 3449. 400, 40, and 9 are written with repeated symbols. What is missed?',
    choices: [
      { label: 'Those are the pairs CD, XL, and IX, so the numeral is "MMMCDXLIX"', correct: true },
      { label: 'Nothing. "MMMCCCCXXXXVIIII" is the standard form' },
      { label: '400 is DC, so the numeral starts MMMDC' },
      { label: '40 is LX, so the middle is CDLX' },
    ],
    explain: 'M is emitted three times. The leftover 449 uses the pairs 400, 40, and 9.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'The value table has a fixed number of symbols, and each symbol is tried a bounded number of times. What is the cost?',
    choices: [
      { label: 'O(1) time and O(1) space', correct: true },
      { label: 'O(n) time — a symbol is scanned once per unit' },
      { label: 'O(1) time and O(n) space — a choice is stored for every value up to n' },
      { label: 'O(n) time and O(1) space — the numeral length grows with n' },
    ],
    explain: 'The input is at most 3999, and the symbol table does not grow with the number.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'roman1', label: '1994 → MCMXCIV', value: { num: 1994 } },
    { id: 'roman2', label: '58 → LVIII', value: { num: 58 } },
    {
      id: 'roman3',
      label: '3449 → MMMCDXLIX',
      value: { num: 3449 },
      hint: 'Expected "MMMCDXLIX": M three times, then the pairs CD (400), XL (40) and IX (9) — the three subtractive pairs the other samples never use.',
    },
  ] satisfies SampleInput<RomanInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RomanState | undefined;
    const label = s?.out ? s.out : '(empty)';
    return { ok: !!s?.done, label };
  },
};
