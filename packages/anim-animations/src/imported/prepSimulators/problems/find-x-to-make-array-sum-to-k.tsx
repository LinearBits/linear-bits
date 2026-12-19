import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { ChipList, HashRow, type RowCell, type TileTone, type Tone } from './hash-family-kit';

interface FindXInput {
  a: number[];
  target: number;
}

interface FindXState {
  a: number[]; // sorted array
  target: number;
  lo: number | null; // low candidate for x
  hi: number | null; // high candidate for x
  mid: number | null; // x being tested this step
  capped: number | null; // cappedSum(a, mid) for this step
  result: number | null; // answer x once found
  done: boolean;
}

/** Sum of the array with every value capped at x — rises monotonically with x. */
function cappedSum(a: number[], x: number): number {
  let s = 0;
  for (const v of a) s += v > x ? x : v;
  return s;
}

function record({ a, target }: FindXInput): Frame<FindXState>[] {
  const sorted = [...a].sort((p, q) => p - q);

  const { emit, frames } = createPrepRecorder<FindXState>(() => ({
    a: sorted,
    target,
    lo: null,
    hi: null,
    mid: null,
    capped: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `target=${target}`,
    `Find the smallest cap x, from the smallest value up to the largest, so that capping every value at x makes the array sum reach at least ${target}. cappedSum(a, x) only ever grows as x grows, so we can binary-search x. First sort the array so its smallest and largest values sit at the ends: [${sorted.join(', ')}].`,
    {},
  );

  let lo = sorted[0]!;
  let hi = sorted[sorted.length - 1]!;
  const total = cappedSum(sorted, hi);

  if (total < target) {
    emit(
      'DONE',
      `sum=${total}<${target}`,
      `Even capping at the largest value (${hi}) keeps the full sum, ${total}, which is below ${target}, and a higher cap changes nothing. No cap reaches ${target}.`,
      { lo, hi, mid: hi, capped: total, done: true },
      'bad',
    );
    return frames;
  }

  emit(
    'BOUNDS',
    `lo=${lo} hi=${hi}`,
    `Search x between lo = ${lo} (the smallest value, the lowest cap allowed) and hi = ${hi} (the largest value). Capping at the largest value changes nothing, so cappedSum(a, ${hi}) is the full sum, ${total}, which already reaches ${target}: hi is always a workable cap.`,
    { lo, hi },
  );

  while (lo! < hi!) {
    const mid = lo! + Math.floor((hi! - lo!) / 2);
    const cap = cappedSum(sorted, mid);
    if (cap >= target) {
      emit(
        'TEST',
        `cap(${mid})=${cap}>=${target}`,
        `Test mid = ${mid}: cappedSum = ${cap} which is at least ${target}. This x works, but a smaller one might too — keep it as a candidate by setting hi = mid.`,
        { lo, hi, mid, capped: cap },
        'good',
      );
      hi = mid;
    } else {
      emit(
        'TEST',
        `cap(${mid})=${cap}<${target}`,
        `Test mid = ${mid}: cappedSum = ${cap} which is below ${target}. This x is too small, so discard it and everything beneath it by setting lo = mid + 1.`,
        { lo, hi, mid, capped: cap },
        'bad',
      );
      lo = mid + 1;
    }
  }

  const answer = lo;
  const reached = cappedSum(sorted, answer);
  const why =
    answer > sorted[0]!
      ? `cappedSum(a, ${answer}) = ${reached} ≥ ${target}, while cap ${answer - 1} gives only ${cappedSum(sorted, answer - 1)}.`
      : `x = ${answer} is the smallest value, the lowest cap the search allows, and cappedSum(a, ${answer}) = ${reached} ≥ ${target}.`;
  emit(
    'DONE',
    `x=${answer}`,
    `lo and hi have met at x = ${answer}. ${why} The answer is ${answer}.`,
    {
      lo: answer,
      hi: answer,
      mid: answer,
      capped: cappedSum(sorted, answer!),
      result: answer,
      done: true,
    },
    'good',
  );

  return frames;
}

const FIND_X_STEPS = [
  { id: 'bounds', label: 'Bounds' },
  { id: 'test', label: 'Test cap x' },
  { id: 'answer', label: 'Answer' },
] as const;

/** Widest candidate range drawn as its own lane of x cells; wider ranges fall back to chips. */
const X_LANE_MAX = 12;

function View({ frame }: PluginViewProps<FindXState>) {
  const s = frame.state;
  const move = frame.move.type;
  const failed = s.done && s.result === null;
  const step = s.done ? 2 : move === 'TEST' ? 1 : 0;
  // The cap on show: the one under test, or the answer once lo and hi meet.
  const x = s.result ?? s.mid;
  const total = s.a.reduce((sum, value) => sum + value, 0);
  const reached = s.capped !== null && s.capped >= s.target;
  const xMin = s.a[0] ?? 0;
  const xCount = s.a.length ? (s.a[s.a.length - 1] ?? xMin) - xMin + 1 : 0;
  const live = (value: number) => s.lo !== null && s.hi !== null && value >= s.lo && value <= s.hi;

  const story = failed
    ? `Σ ${total} < ${s.target}: no cap works`
    : s.done
      ? `x = ${s.result}`
      : move === 'TEST' && s.mid !== null && s.capped !== null
        ? `cap ${s.mid}: Σ ${s.capped} ${reached ? '≥' : '<'} ${s.target}`
        : move === 'BOUNDS' && s.lo !== null && s.hi !== null
          ? `x in [${s.lo}..${s.hi}]`
          : `smallest x with Σ ≥ ${s.target}`;

  const cells: RowCell[] = s.a.map((value) => {
    if (x === null) return { value };
    const capped = value > x;
    const sub = String(capped ? x : value);
    if (failed) return { value, tone: 'dim', sub, subTone: 'dim' };
    const tone: Tone | '' = capped ? (s.done ? 'good' : 'look') : '';
    return { value, tone, sub, subTone: tone };
  });
  const firstCapped = x === null || failed ? -1 : s.a.findIndex((value) => value > x);

  const xs = Array.from({ length: xCount <= X_LANE_MAX ? xCount : 0 }, (_, c) => xMin + c);
  const xCells: RowCell[] = xs.map((value) => {
    const sum = s.capped !== null ? `Σ${s.capped}` : undefined;
    if (s.done) {
      const hit = value === x;
      return {
        value,
        tone: hit ? (failed ? 'bad' : 'good') : 'dim',
        ...(hit && sum ? { sub: sum, subTone: failed ? ('bad' as const) : ('good' as const) } : {}),
      };
    }
    if (move === 'TEST' && value === s.mid && sum) {
      return { value, tone: 'now', sub: sum, subTone: reached ? 'good' : 'bad' };
    }
    if (move === 'BOUNDS' && value === s.hi) return { value, sub: `Σ${total}`, subTone: 'good' };
    return { value, tone: s.lo === null || live(value) ? '' : 'dim' };
  });

  return (
    <ArrayCanvas
      className="hk-board"
      steps={FIND_X_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'target', v: String(s.target) },
        { k: 'lo..hi', v: s.lo !== null && s.hi !== null ? `${s.lo}..${s.hi}` : '—' },
        { k: 'Σ capped', v: s.capped !== null ? String(s.capped) : '—' },
        {
          k: 'x',
          v: s.result !== null ? String(s.result) : failed ? 'none' : '…',
          ...(s.done ? { tone: failed ? ('no' as const) : ('yes' as const) } : {}),
        },
      ]}
    >
      <HashRow
        label="a"
        cells={cells}
        spans={
          firstCapped >= 0
            ? [
                {
                  l: firstCapped,
                  r: s.a.length - 1,
                  tone: s.done ? ('good' as const) : ('look' as const),
                  label: s.done ? `x = ${x}` : `cap ${x}`,
                },
              ]
            : []
        }
      />
      {xs.length ? (
        <HashRow
          label="x"
          cells={xCells}
          pointers={[
            {
              at: x !== null ? x - xMin : null,
              label: 'x',
              ...(s.done ? { tone: failed ? ('bad' as const) : ('good' as const) } : {}),
            },
          ]}
          spans={
            !s.done && s.lo !== null && s.hi !== null
              ? [{ l: s.lo - xMin, r: s.hi - xMin, tone: 'look' as const }]
              : []
          }
        />
      ) : (
        <ChipList
          label="x range"
          empty="not set"
          items={
            s.lo === null || s.hi === null
              ? []
              : [
                  { id: 'lo', v: `lo ${s.lo}`, tone: s.done ? 'dim' : undefined },
                  ...(x !== null
                    ? [
                        {
                          id: `x${x}`,
                          v: `x ${x}`,
                          tone: (s.done
                            ? failed
                              ? 'miss'
                              : 'hit'
                            : reached
                              ? 'pick'
                              : 'miss') as TileTone,
                        },
                      ]
                    : []),
                  { id: 'hi', v: `hi ${s.hi}`, tone: s.done ? 'dim' : undefined },
                ]
          }
        />
      )}
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<FindXState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="target" v={s.target} />
      <VizStatRow k="low" v={s.lo ?? '—'} />
      <VizStatRow k="high" v={s.hi ?? '—'} />
      <VizStatRow k="mid (x tested)" v={s.mid ?? '—'} />
      <VizStatRow k="cappedSum(a, mid)" v={s.capped ?? '—'} />
      <VizStatRow k="answer x" v={s.result ?? (s.done ? 'none' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-hash-maps-find-x-to-make-array-sum-to-k';
export const title = 'Find X to make array sum to K';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz(
  'prep-hash-maps-find-x-to-make-array-sum-to-k',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'fx1', label: '[1,2,5,8] → 9', value: { a: [1, 2, 5, 8], target: 9 } },
    { id: 'fx2', label: '[3,1,4,1,5] → 8', value: { a: [3, 1, 4, 1, 5], target: 8 } },
    {
      id: 'fx3',
      label: '[4,9,2,7] → 15',
      value: { a: [4, 9, 2, 7], target: 15 },
      hint: 'No cap sums to exactly 15: cap 4 gives 4+4+2+4 = 14 and cap 5 gives 4+5+2+5 = 16, so the smallest cap that reaches 15 is x = 5.',
    },
    {
      id: 'fx4',
      label: '[6,8,7] → 12',
      value: { a: [6, 8, 7], target: 12 },
      hint: 'The lowest cap allowed is the smallest value, 6, and it already gives 6+6+6 = 18 ≥ 12, so x = 6 (the search never goes below min(a)).',
    },
  ] satisfies SampleInput<FindXInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FindXState | undefined;
    return s && s.result !== null
      ? { ok: true, label: `x = ${s.result}` }
      : { ok: false, label: 'no x' };
  },
};
