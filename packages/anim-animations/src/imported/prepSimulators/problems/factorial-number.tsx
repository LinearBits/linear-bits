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

interface FactorialInput {
  n: number;
}

interface FactorialState {
  n: number;
  factors: number[]; // the multiplicands 2..n laid out as a row
  i: number | null; // current factor value being multiplied in
  idx: number | null; // index of that factor in the `factors` row
  before: number | null; // accumulator before this multiply
  result: number; // running accumulator (final = n!)
  done: boolean;
}

function record({ n }: FactorialInput): Frame<FactorialState>[] {
  const factors: number[] = [];
  for (let i = 2; i <= n; i++) factors.push(i);

  const { emit, frames } = createPrepRecorder<FactorialState>(() => ({
    n,
    factors,
    i: null,
    idx: null,
    before: null,
    result: 1,
    done: false,
  }));

  if (n < 0) {
    emit(
      'GUARD',
      'n < 0',
      `Factorial is undefined for negative n. The Go solution returns 0 for n = ${n} rather than looping.`,
      { result: 0, done: true },
      'bad',
    );
    return frames;
  }

  emit(
    'INIT',
    `n=${n}`,
    'Start the product at 1 and multiply each integer from 2 through n. A negative n returns 0, and 0! stays 1.',
    { result: 1 },
  );

  let result = 1;
  emit(
    'BASE',
    'result=1',
    `Seed the accumulator: result = 1. This is the identity for multiplication and also the correct answer for 0! and 1! (the loop below runs zero times for n ≤ 1).`,
    { result },
  );

  for (let k = 0; k < factors.length; k++) {
    const i = factors[k]!;
    const before = result;
    result *= i!;
    emit(
      'MUL',
      `×${i} → ${result}`,
      `Multiply factor ${i} into the accumulator: result = ${before} × ${i} = ${result}. This folds ${i} into the running product 1·2·…·${i}.`,
      { i, idx: k, before, result },
    );
  }

  emit(
    'DONE',
    `${n}! = ${result}`,
    n <= 1
      ? `No factor was multiplied in, so the seed is returned untouched: ${n}! = 1, the empty product.`
      : `All factors from 2 up to ${n} have been multiplied in. ${n}! = ${result}.`,
    { result, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<FactorialState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.idx !== null) pointers.push({ i: s.idx, label: 'i', tone: 'accent', place: 'above' });
  const tone = (i: number) => {
    if (s.done) return 'found';
    if (s.idx === i) return 'match';
    if (s.idx !== null && i < s.idx) return 'dead';
    return '';
  };
  const cells = s.factors.length > 0 ? s.factors : ['—'];
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        n = <span className="font-mono text-ink">{s.n}</span> ·{' '}
        {s.n >= 2 ? `factors 2…${s.n}` : 'no factors to multiply'}
      </div>
      <ArrayRow values={cells} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        {s.i !== null && s.before !== null ? (
          <>
            result = <span className="text-ink3">{s.before}</span>
            {' × '}
            <span className="text-accent">{s.i}</span>
            {' = '}
            <span className="text-ink">{s.result}</span>
          </>
        ) : (
          <>
            result = <span className="text-ink">{s.result}</span>
          </>
        )}
      </div>
      {s.done && (
        <div className={cn('mt-1 font-mono', s.n < 0 ? 'text-bad' : 'text-good', vizText.base)}>
          → {s.n}! = {s.result}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<FactorialState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n" v={s.n} />
      <VizStatRow k="i (factor)" v={s.i ?? '—'} />
      <VizStatRow k="result before" v={s.before ?? '—'} />
      <VizStatRow k="result" v={s.result} />
      <VizStatRow k="answer" v={s.done ? `${s.n}! = ${s.result}` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-factorial-number';
export const title = 'Factorial number';

function factorialNumber(n: number): number {
  if (n < 0) return 0;
  let result = 1;
  for (let i = 2; i <= n; i++) result *= i;
  return result;
}

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'n is 5. What is returned?',
    choices: [
      { label: '120. The product is 1×2×3×4×5', correct: true },
      { label: '15. The integers from 1 through 5 are added' },
      { label: '25. Only the last factor is squared' },
      { label: '0. The product is seeded at 0' },
    ],
    explain: '2 makes 2, 3 makes 6, 4 makes 24, and 5 makes 120.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The accumulator is 6 and the next factor is 4. What are the last two products?',
    choices: [
      { label: '6×4 is 24. Then 24×5 is 120', correct: true },
      { label: 'Add 4, so the accumulator becomes 10' },
      { label: 'Multiply by 5 next. The last factor is taken before 4' },
      { label: 'Stop at 6. Factors above 3 are ignored' },
    ],
    explain: 'The loop walks upward. 4 folds into 6, then 5 folds into 24.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'After 2 and 3 have been multiplied and before 4, what is the accumulator?',
    choices: [
      { label: '6. The factors still waiting are 4 and 5', correct: true },
      { label: '120. The remaining factors were applied early' },
      { label: '1. Each factor replaces the product instead of extending it' },
      { label: '5. The upper bound is multiplied first' },
    ],
    explain: '1×2×3 is 6. 4 and 5 have not been folded in yet.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'n is 0. What is returned, and what does a negative n return?',
    choices: [
      { label: '1. No factor from 2 upward exists. A negative n returns 0', correct: true },
      { label: '0. An empty product is 0' },
      { label: '0 for n = 0, and 1 for a negative n. The two guards are swapped' },
      { label: '0 for both, because the loop starts at 0 and multiplies by 0' },
    ],
    explain:
      'The seed 1 is the identity. 0! and 1! never enter the loop. A negative n is rejected before that seed is used.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each integer from 2 through n is multiplied once, and only the accumulator is stored. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n) time and O(n) space — every partial product is stored' },
      { label: 'O(n²) time and O(n) space — recompute all earlier products at each step' },
      { label: 'O(1) time and O(1) space — n! is a closed formula with no loop' },
    ],
    explain: 'The loop runs once per factor, and the accumulator is the only extra memory.',
  },
];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'fn5', label: 'n = 5', value: { n: 5 } },
    {
      id: 'fn0',
      label: 'n = 0',
      value: { n: 0 },
      hint: '0! = 1: the loop from 2 never runs, so the seed 1 (the empty product) is the answer.',
    },
    {
      id: 'fn20',
      label: 'n = 20 (64-bit ceiling)',
      value: { n: 20 },
      hint: '20! = 2432902008176640000, the largest factorial a signed 64-bit integer holds; a 32-bit accumulator already overflows at 13!.',
    },
  ] satisfies SampleInput<FactorialInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FactorialState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    const expected = factorialNumber(s.n);
    return { ok: s.result === expected, label: `${s.n}! = ${s.result}` };
  },
};
