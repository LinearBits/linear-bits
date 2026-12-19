import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface FibInput {
  n: number;
}

interface FibState {
  n: number;
  seq: number[]; // Fibonacci values computed so far, seq[k]! = F(k)
  i: number | null; // index just produced (the new cur), i.e. F(i)
  prevIdx: number | null; // index of prev (a) in seq
  curIdx: number | null; // index of cur (b) in seq
  prev: number | null; // a
  cur: number | null; // b
  answer: number | null; // final F(n)
  done: boolean;
}

function record({ n }: FibInput): Frame<FibState>[] {
  // seq mirrors F(0..k) as we build it; used only for the visual, the algorithm
  // itself carries just prev/cur exactly like the Go solution.
  const seq: number[] = [0, 1];

  const { emit, frames } = createPrepRecorder<FibState>(() => ({
    n,
    seq: seq.slice(),
    i: null,
    prevIdx: null,
    curIdx: null,
    prev: null,
    cur: null,
    answer: null,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    'Carry the previous two values, starting at 0 and 1. Each step replaces them with the second value and their sum. F(0) is 0 and F(1) is 1.',
    {},
  );

  // Base case — mirrors `if n <= 1 { return n }`.
  if (n <= 1) {
    emit(
      'CHECK',
      `n=${n}≤1`,
      `Base-case check: n ≤ 1 means F(n) equals n itself — no rolling pair needed.`,
      { n },
    );
    emit(
      'BASE',
      `F(${n})=${n}`,
      `Base case: n ≤ 1, so F(${n}) = ${n} directly — no iteration needed.`,
      { i: n, curIdx: n, cur: n, answer: n, done: true },
      'good',
    );
    return frames;
  }

  let prev = 0;
  let cur = 1;
  emit(
    'SEED',
    `prev=0, cur=1`,
    `Seed the pair with the first two Fibonacci numbers: prev = F(0) = 0 and cur = F(1) = 1. We now roll forward from i = 2.`,
    { prevIdx: 0, curIdx: 1, prev, cur },
  );

  for (let i = 2; i <= n; i++) {
    const next = prev + cur;
    seq.push(next); // seq[i]! = F(i)
    emit(
      'STEP',
      `F(${i})=${next}`,
      `Step i = ${i}: F(${i}) = prev + cur = ${prev} + ${cur} = ${next}. Slide the pair forward — the old cur becomes the new prev, and this sum becomes the new cur.`,
      { i, prevIdx: i - 2, curIdx: i - 1, prev, cur },
    );
    prev = cur;
    cur = next;
  }

  emit(
    'DONE',
    `F(${n})=${cur}`,
    `The pair reached i = ${n}. cur now holds F(${n}) = ${cur}, which is the answer.`,
    { i: n, prevIdx: n - 1, curIdx: n, prev, cur, answer: cur, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<FibState>) {
  const s = frame.state;
  // Long runs (n = 50) keep only the newest cells on the board so the values stay legible.
  const offset = Math.max(0, s.seq.length - 10);
  const shown = s.seq.slice(offset);
  const widest = Math.max(...shown.map((v) => String(v).length));
  const pointers: ArrayPointer[] = [];
  if (s.prevIdx !== null)
    pointers.push({ i: s.prevIdx - offset, label: 'prev', tone: 'warn', place: 'below' });
  if (s.curIdx !== null)
    pointers.push({ i: s.curIdx - offset, label: 'cur', tone: 'accent', place: 'below' });
  if (s.i !== null && s.done)
    pointers.push({ i: s.i - offset, label: 'F(n)', tone: 'good', place: 'above' });

  const tone = (k: number) => {
    const idx = k + offset;
    if (s.done && s.answer !== null && idx === s.i) return 'found';
    if (idx === s.curIdx) return 'match';
    if (idx === s.prevIdx) return 'in-window';
    return '';
  };

  // Values shown as F(offset..k); label each cell with its Fibonacci index.
  const labels = (k: number) => `F${k + offset}`;

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        n = <span className="font-mono text-ink">{s.n}</span>
        {' · '}goal = <span className="font-mono text-ink">F({s.n})</span>
        {s.answer !== null && (
          <>
            {' = '}
            <span className="font-mono text-good">{s.answer}</span>
          </>
        )}
      </div>
      <ArrayRow
        values={shown}
        cellTone={tone}
        pointers={pointers}
        windowRange={null}
        label={labels}
        {...(widest > 3 ? { cellSize: 12 + widest * 9 } : {})}
      />
      {s.prev !== null && s.cur !== null && !s.done && (
        <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
          prev = <span className="text-ink">{s.prev}</span>, cur ={' '}
          <span className="text-ink">{s.cur}</span> → next = prev + cur ={' '}
          <span className="text-ink">{s.prev + s.cur}</span>
        </div>
      )}
      {s.answer !== null && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          → F({s.n}) = {s.answer}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<FibState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n" v={s.n} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="prev (a)" v={s.prev ?? '—'} />
      <VizStatRow k="cur (b)" v={s.cur ?? '—'} />
      <VizStatRow
        k="next = a+b"
        v={s.prev !== null && s.cur !== null && !s.done ? s.prev + s.cur : '—'}
      />
      <VizStatRow k="F(n)" v={s.answer ?? (s.done ? 'none' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-fibonacci-number';
export const title = 'Fibonacci number';

function fib(n: number): number {
  if (n <= 1) return n;
  let prev = 0;
  let cur = 1;
  for (let i = 2; i <= n; i++) {
    const next = prev + cur;
    prev = cur;
    cur = next;
  }
  return cur;
}

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'n is 7. What is F(7)?',
    choices: [
      { label: '13. The pair ends as 8 and 13', correct: true },
      { label: '21. Both seeds start at 1' },
      { label: '8. The loop stops at the previous value' },
      { label: '1. Every n returns the second seed' },
    ],
    explain: 'The values are 0, 1, 1, 2, 3, 5, 8, 13. Index 7 holds 13.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The pair is 5 and 8. What happens on the next step?',
    choices: [
      { label: 'Add them to get 13. The pair becomes 8 and 13', correct: true },
      { label: 'Add 8 and 8, so the next value is 16' },
      { label: 'Keep 8. The first of the pair is discarded without being added' },
      { label: 'Write 5 as the answer. The older value is kept' },
    ],
    explain: 'The new value is the sum. The old second value becomes the first of the next pair.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'After F(6) has been computed and before the step for 7, what is the pair?',
    choices: [
      { label: '5 then 8. 13 has not been written yet', correct: true },
      { label: '13. The last sum happens before its index' },
      { label: '8 then 5. The newer value is kept first' },
      { label: '0 then 1. The seeds stay in place for every index' },
    ],
    explain: 'F(5) is 5 and F(6) is 8. The next sum is the first time 13 exists.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'n is 0. What is returned, and what does seeding both values at 1 do to F(7)?',
    choices: [
      { label: 'Return 0. F(1) is 1. Seeding both at 1 makes F(7) return 21', correct: true },
      { label: 'Return 1. The sequence starts at 1' },
      { label: 'Return 0 for both n = 0 and n = 1' },
      { label: 'Still loop when n is 0. The pair must slide once' },
    ],
    explain:
      'The base case returns n before any pair is seeded. The seeds 0 and 1 make index 7 land on 13.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each index from 2 through n is added once, and only the pair is stored. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n) time and O(n) space — the whole sequence is stored' },
      { label: 'O(2^n) time and O(n) space — each step branches to both earlier indexes' },
      { label: 'O(1) time and O(1) space — compute F(n) via closed-form Binet formula' },
    ],
    explain: 'The loop runs once per index, and the two rolling values are the only extra memory.',
  },
];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'fib7', label: 'n = 7', value: { n: 7 } },
    { id: 'fib0', label: 'n = 0', value: { n: 0 } },
    {
      id: 'fib50',
      label: 'n = 50 (past 32 bits)',
      value: { n: 50 },
      hint: 'F(50) = 12586269025 needs a 64-bit integer: F(47) = 2971215073 is already past the signed 32-bit limit.',
    },
  ] satisfies SampleInput<FibInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FibState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    const answer = s.answer ?? fib(s.n);
    return { ok: true, label: `F(${s.n}) = ${answer}` };
  },
};
