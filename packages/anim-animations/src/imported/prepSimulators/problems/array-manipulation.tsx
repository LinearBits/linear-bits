import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { ChipList, HashRow, type RowCell, type Tone } from './hash-family-kit';

interface ArrayManipulationInput {
  n: number;
  queries: [number, number, number][]; // [a, b, k] — add k to range [a, b] (1-indexed)
}

type Phase = 'queries' | 'sweep';

interface ArrayManipulationState {
  n: number;
  queries: [number, number, number][];
  diff: number[]; // difference array, length n + 2 (1-indexed; index 0 unused)
  phase: Phase;
  qIdx: number | null; // which query is being applied
  markA: number | null; // diff index that just got += k (= a)
  markB: number | null; // diff index that just got -= k (= b+1)
  i: number | null; // current index in the prefix-sum sweep
  cur: number; // running prefix sum at i
  res: number; // best (max) value seen so far
  done: boolean;
}

function record({ n, queries }: ArrayManipulationInput): Frame<ArrayManipulationState>[] {
  const diff = new Array<number>(n + 2).fill(0);

  const { emit, frames } = createPrepRecorder<ArrayManipulationState>(() => ({
    n,
    queries,
    diff: diff.slice(),
    phase: 'queries',
    qIdx: null,
    markA: null,
    markB: null,
    i: null,
    cur: 0,
    res: 0,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}, ${queries.length} queries`,
    'Mark +k at a and -k at b+1. The prefix sum is the array. The answer is the largest prefix.',
    { phase: 'queries' },
  );

  // Phase 1 — fold every query into the difference array.
  for (let q = 0; q < queries.length; q++) {
    const [a, b, k] = queries[q]!;
    diff[a]! += k;
    diff[b + 1]! -= k;
    emit(
      'QUERY',
      `[${a},${b},+${k}]`,
      `Query ${q + 1} = add ${k} to positions ${a}..${b}. We record diff[${a}] += ${k} (the value rises here) and diff[${b + 1}] -= ${k} (it falls right after position ${b}). Only two indices change, regardless of how wide the range is.`,
      { phase: 'queries', qIdx: q, markA: a, markB: b + 1 },
    );
  }

  // Phase 2 — prefix-sum the difference array, tracking the running max.
  let cur = 0;
  let res = 0;
  emit(
    'SWEEP_START',
    'prefix sum',
    `Now sweep left to right taking a running prefix sum of the difference array. At each position i the prefix sum equals the actual array value there. We watch for the largest value as we go.`,
    { phase: 'sweep', i: null, cur: 0, res: 0 },
  );

  for (let i = 1; i <= n; i++) {
    cur += diff[i]!;
    const improved = cur > res;
    if (improved) res = cur;
    emit(
      improved ? 'MAX' : 'STEP',
      `i=${i}, cur=${cur}, max=${res}`,
      improved
        ? `Position ${i}: cur += diff[${i}] (=${diff[i]!}) → value ${cur}. That beats the previous best, so the running maximum becomes ${res}.`
        : `Position ${i}: cur += diff[${i}] (=${diff[i]!}) → value ${cur}. The best so far is still ${res}.`,
      { phase: 'sweep', i, cur, res },
      improved ? 'good' : undefined,
    );
  }

  emit(
    'DONE',
    `max=${res}`,
    `The sweep is complete. The largest value in the final array is ${res} — that is the answer, found in O(n+m) time without ever filling a range cell by cell.`,
    { phase: 'sweep', i: null, cur, res, done: true },
    'good',
  );

  return frames;
}

const MANIPULATION_STEPS = [
  { id: 'mark', label: 'Mark ±k' },
  { id: 'sweep', label: 'Prefix sweep' },
  { id: 'max', label: 'Max' },
] as const;

/** 100 → "100", −100 → "−100", 3000000000 → "3e9": keeps 10⁹ queries inside a cell. */
function fmt(value: number): string {
  const sign = value < 0 ? '−' : '';
  const abs = Math.abs(value);
  return sign + (abs >= 1e6 ? abs.toExponential().replace('e+', 'e') : String(abs));
}

function View({ frame }: PluginViewProps<ArrayManipulationState>) {
  const s = frame.state;
  const move = frame.move.type;
  const sweeping = s.phase === 'sweep';
  const step = s.done ? 2 : sweeping ? 1 : 0;
  const m = s.queries.length;
  // Diff indices 1..n+1: index n+1 is where a query ending at n puts its −k.
  const positions = Array.from({ length: Math.max(s.diff.length - 1, 0) }, (_, c) => c + 1);
  // The running sum through each position is the array value the sweep rebuilds.
  const sums: number[] = [];
  positions.reduce((acc, p) => {
    sums.push(acc + (s.diff[p] ?? 0));
    return acc + (s.diff[p] ?? 0);
  }, 0);
  const reach = sweeping ? (s.i ?? (s.done ? s.n : 0)) : 0;
  const query = s.qIdx !== null ? s.queries[s.qIdx] : undefined;
  const atMax = (p: number) => s.res > 0 && p <= reach && sums[p - 1] === s.res;

  const story = s.done
    ? `max = ${fmt(s.res)}`
    : query
      ? `diff[${query[0]}] += ${fmt(query[2])} · diff[${query[1] + 1}] −= ${fmt(query[2])}`
      : move === 'SWEEP_START'
        ? 'prefix-sum the diff array'
        : sweeping && s.i !== null
          ? move === 'MAX'
            ? `a[${s.i}] = ${fmt(s.cur)} · new max`
            : `a[${s.i}] = ${fmt(s.cur)} · max ${fmt(s.res)}`
          : `${m} quer${m === 1 ? 'y' : 'ies'} on n = ${s.n}`;

  const diffCells: RowCell[] = positions.map((p) => {
    const value = fmt(s.diff[p] ?? 0);
    if (s.done) return { value, index: p, tone: 'dim' };
    if (!sweeping) {
      if (query && p === s.markA)
        return { value, index: p, tone: 'good', sub: `+${fmt(query[2])}`, subTone: 'good' };
      if (query && p === s.markB)
        return { value, index: p, tone: 'bad', sub: `−${fmt(query[2])}`, subTone: 'bad' };
      return { value, index: p, tone: (s.diff[p] ?? 0) !== 0 ? 'mem' : '' };
    }
    return { value, index: p, tone: s.i === null ? '' : p === s.i ? 'now' : p < s.i ? 'mem' : '' };
  });

  const sumCells: RowCell[] = positions.map((p) => {
    if (p > s.n || !sweeping || p > reach) return { value: '·', index: p, tone: 'dim' };
    const value = fmt(sums[p - 1]!);
    const max = atMax(p);
    const tone: Tone | '' = s.done
      ? max
        ? 'good'
        : 'dim'
      : p === s.i
        ? move === 'MAX'
          ? 'good'
          : 'now'
        : max
          ? 'good'
          : 'mem';
    return { value, index: p, tone, ...(max ? { sub: 'max', subTone: 'good' as const } : {}) };
  });

  return (
    <ArrayCanvas
      className="hk-board hk-dense"
      steps={MANIPULATION_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'n', v: String(s.n) },
        {
          k: 'query',
          v: s.qIdx !== null ? `${s.qIdx + 1}/${m}` : sweeping ? `${m}/${m}` : `0/${m}`,
        },
        { k: 'cur', v: sweeping ? fmt(s.cur) : '—' },
        { k: 'max', v: sweeping ? fmt(s.res) : '…', ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <HashRow
        label="diff"
        cells={diffCells}
        pointers={[{ at: sweeping && !s.done && s.i !== null ? s.i - 1 : null, label: 'i' }]}
        spans={
          query
            ? [
                {
                  l: query[0] - 1,
                  r: query[1] - 1,
                  tone: 'look' as const,
                  label: `+${fmt(query[2])}`,
                },
              ]
            : []
        }
      />
      <HashRow label="a[i]" cells={sumCells} />
      <ChipList
        label="queries"
        items={s.queries.map(([a, b, k], q) => ({
          id: `q${q}`,
          v: `${a}..${b} +${fmt(k)}`,
          tone: s.done
            ? 'dim'
            : sweeping
              ? undefined
              : s.qIdx === null || q > s.qIdx
                ? 'dim'
                : q === s.qIdx
                  ? 'new'
                  : undefined,
        }))}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ArrayManipulationState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n" v={s.n} />
      <VizStatRow k="phase" v={s.phase === 'queries' ? 'build diff[]' : 'prefix sum'} />
      <VizStatRow k="query #" v={s.qIdx !== null ? s.qIdx + 1 : '—'} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="cur (prefix)" v={s.phase === 'sweep' ? s.cur : '—'} />
      <VizStatRow k="max" v={s.res} />
    </VizInspector>
  );
}

function computeAnswer({ n, queries }: ArrayManipulationInput): number {
  const diff = new Array<number>(n + 2).fill(0);
  for (const [a, b, k] of queries) {
    diff[a]! += k;
    diff[b + 1]! -= k;
  }
  let cur = 0;
  let res = 0;
  for (let i = 1; i <= n; i++) {
    cur += diff[i]!;
    if (cur > res) res = cur;
  }
  return res;
}

export const manifestId = 'prep-prefix-sum-array-manipulation';
export const title = 'Array Manipulation';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'n = 8. Queries [1,5,3], [4,8,7], [6,7,1]. What is the largest value?',
    choices: [
      { label: '10. Index 4 is 3 + 7', correct: true },
      { label: '11. Index 6 adds all three queries' },
      { label: '3. Only the first query counts' },
      { label: '8. The last index is the answer' },
    ],
    explain: 'The prefix stays 3 until index 4, where +7 makes 10. Index 6 falls to 8.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The query is [4, 8, 7]. Which two marks are written?',
    choices: [
      { label: '+7 at index 4 and -7 at index 9', correct: true },
      { label: '+7 at every index from 4 through 8' },
      { label: '+7 at index 4 and -7 at index 8' },
      { label: '+7 only at index 8' },
    ],
    explain: 'The value rises at a and falls just after b. Index 8 is still included.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'n = 5. Queries [1,2,100], [2,5,100], [3,4,100]. What is the max?',
    choices: [
      { label: '200. Indexes 2, 3, and 4 each hold two hundreds', correct: true },
      { label: '300. Every query stacks on index 2' },
      { label: '100. The ranges do not overlap' },
      { label: '400. The difference marks are summed raw' },
    ],
    explain:
      'Index 2 is in the first two queries. Index 3 is in the last two. Neither reaches 300.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Position 3 lies in three ranges of 10^9. A 32-bit total does what?',
    choices: [
      { label: 'It overflows. 3·10^9 needs a 64-bit running total', correct: true },
      { label: 'It returns 10^9. Extra ranges are ignored' },
      { label: 'It returns 0. Overflow resets the max' },
      { label: 'It is fine. 3·10^9 fits in 32 bits' },
    ],
    explain: '2^31 − 1 is about 2.1·10^9. Three billions do not fit.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each query writes two marks, then one sweep reads n cells. What is the cost?',
    choices: [
      { label: 'O(n+m) time and O(n) space', correct: true },
      { label: 'O(n*m) time and O(1) space — every cell of every query is filled' },
      { label: 'O(m) time and O(1) space — the max is the largest k' },
      { label: 'O(n+m) time and O(1) space — the difference array is not stored' },
    ],
    explain: 'm queries mark two ends each. The sweep is one pass over n.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'am1',
      label: 'n=5, 3 queries',
      value: {
        n: 5,
        queries: [
          [1, 2, 100],
          [2, 5, 100],
          [3, 4, 100],
        ],
      },
    },
    {
      id: 'am2',
      label: 'n=8, 3 queries',
      value: {
        n: 8,
        queries: [
          [1, 5, 3],
          [4, 8, 7],
          [6, 7, 1],
        ],
      },
    },
    {
      id: 'am3',
      label: 'n=4, 3 queries of k=10⁹',
      hint: 'Expected 3000000000: position 3 lies inside all three ranges, so it reaches 3·10⁹ — past the 32-bit limit 2³¹−1 ≈ 2.1·10⁹, so the running total must be 64-bit.',
      value: {
        n: 4,
        queries: [
          [1, 4, 1000000000],
          [2, 3, 1000000000],
          [3, 3, 1000000000],
        ],
      },
    },
  ] satisfies SampleInput<ArrayManipulationInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ArrayManipulationState | undefined;
    const label = s ? `max = ${s.res}` : 'max = 0';
    return { ok: true, label };
  },
};

// Reference for the documented O(n+m) / O(n) approach; verdict reads the last frame.
void computeAnswer;
