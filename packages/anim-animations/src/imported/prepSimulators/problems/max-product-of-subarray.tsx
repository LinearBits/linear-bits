import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Cell, Cells, Hopper, Track } from './array-canvas';

interface MaxProductInput {
  nums: number[];
}

interface MaxProductState {
  nums: number[];
  i: number | null; // current index being folded in
  v: number | null; // nums[i]!
  swapped: boolean; // did we swap curMax/curMin because v < 0?
  curMax: number; // best product ending at i
  curMin: number; // worst (most negative) product ending at i
  best: number; // global answer so far
  hi: number | null; // curMax(prev) * v
  lo: number | null; // curMin(prev) * v
  bestUpdated: boolean; // did best change on this frame?
  bestRange: [number, number]; // a run whose product is best
  done: boolean;
}

function record({ nums }: MaxProductInput): Frame<MaxProductState>[] {
  let best = nums[0]!;
  let curMax = nums[0]!;
  let curMin = nums[0]!;
  // Start index of the run behind curMax / curMin, so the answer run can be shown.
  let maxStart = 0;
  let minStart = 0;
  let bestRange: [number, number] = [0, 0];

  const { emit, frames } = createPrepRecorder<MaxProductState>(() => ({
    nums,
    i: null,
    v: null,
    swapped: false,
    curMax,
    curMin,
    best,
    hi: null,
    lo: null,
    bestUpdated: false,
    bestRange,
    done: false,
  }));

  emit(
    'INIT',
    `best=${best}`,
    `Max Product Subarray: find the largest product of any contiguous run. We carry BOTH a running max and a running min, because multiplying by a negative flips the largest into the smallest. Seed all three with nums[0] = ${nums[0]!}.`,
    { i: 0, v: nums[0]! },
  );

  for (let i = 1; i < nums.length; i++) {
    const v = nums[i]!;

    if (v! < 0) {
      const t = curMax;
      curMax = curMin;
      curMin = t;
      const ts = maxStart;
      maxStart = minStart;
      minStart = ts;
      emit(
        'SWAP',
        `v=${v}<0`,
        `nums[${i}] = ${v} is negative, so it flips signs: a big product becomes small and vice-versa. Swap curMax and curMin first — now curMax=${curMax}, curMin=${curMin}.`,
        { i, v, swapped: true },
      );
    }

    const sv = v < 0 ? `(${v})` : `${v}`;
    const hi = curMax! * v!;
    const lo = curMin! * v!;
    emit(
      'EXTEND',
      `v=${v}`,
      `Fold nums[${i}] = ${v} in. Two candidate products extend the run: curMax·v = ${curMax}·${sv} = ${hi} and curMin·v = ${curMin}·${sv} = ${lo}. We can also start fresh at just v = ${v}.`,
      { i, v, hi, lo, swapped: false },
    );

    curMax = Math.max(v!, hi, lo);
    curMin = Math.min(v!, hi, lo);
    const fromMax = maxStart;
    const fromMin = minStart;
    maxStart = curMax === hi ? fromMax : curMax === lo ? fromMin : i;
    minStart = curMin === lo ? fromMin : curMin === hi ? fromMax : i;
    emit(
      'PICK',
      `cMax=${curMax}`,
      `Pick curMax = max(${v}, ${hi}, ${lo}) = ${curMax} and curMin = min(${v}, ${hi}, ${lo}) = ${curMin}. These are the best/worst products of any run ending exactly at index ${i}.`,
      { i, v, hi, lo, swapped: false },
    );

    if (curMax > best!) {
      best = curMax;
      bestRange = [maxStart, i];
      emit(
        'BEST',
        `best=${best}`,
        `curMax = ${curMax} beats the old best, so the global answer is now ${best}.`,
        { i, v, hi, lo, swapped: false, bestUpdated: true },
        'good',
      );
    } else {
      emit(
        'KEEP',
        `best=${best}`,
        `curMax = ${curMax} does not beat the running best ${best}, so the answer is unchanged.`,
        { i, v, hi, lo, swapped: false },
      );
    }
  }

  emit(
    'DONE',
    `${best}`,
    `Every index has been folded in. The largest product of any contiguous subarray is ${best}, from nums[${bestRange[0]}..${bestRange[1]}].`,
    { i: null, done: true },
    'good',
  );

  return frames;
}

const PRODUCT_STEPS = [
  { id: 'fold', label: 'Fold' },
  { id: 'flip', label: 'Flip' },
  { id: 'best', label: 'Best' },
] as const;

function View({ frame }: PluginViewProps<MaxProductState>) {
  const s = frame.state;
  const step = s.done ? 2 : s.swapped ? 1 : s.i !== null && s.i > 0 ? 1 : 0;
  const story = s.done
    ? `product ${s.best} · [${s.bestRange[0]}..${s.bestRange[1]}]`
    : s.swapped
      ? `${s.v} flips max ↔ min`
      : s.hi !== null
        ? `max ${s.curMax} · min ${s.curMin}`
        : `start ${s.curMax}`;
  return (
    <ArrayCanvas
      steps={PRODUCT_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'max', v: String(s.curMax) },
        { k: 'min', v: String(s.curMin) },
        {
          k: 'best',
          v: String(s.best),
          ...(s.done || s.bestUpdated ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Track n={s.nums.length}>
        <Cells n={s.nums.length}>
          {s.nums.map((value, index) => {
            const answer = s.done && index >= s.bestRange[0] && index <= s.bestRange[1];
            const tone = answer
              ? 'is-good'
              : s.done
                ? 'is-dim'
                : index === s.i
                  ? s.bestUpdated
                    ? 'is-good'
                    : value < 0
                      ? 'is-bad'
                      : 'is-now'
                  : s.i !== null && index < s.i
                    ? 'is-dim'
                    : '';
            return <Cell key={index} i={index} value={value} tone={tone} />;
          })}
        </Cells>
        <Hopper at={s.i} label="i" />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<MaxProductState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="nums[i]" v={s.v ?? '—'} />
      <VizStatRow k="swapped (v<0)" v={s.swapped ? 'yes' : 'no'} />
      <VizStatRow k="curMax·v" v={s.hi ?? '—'} />
      <VizStatRow k="curMin·v" v={s.lo ?? '—'} />
      <VizStatRow k="curMax" v={s.curMax} />
      <VizStatRow k="curMin" v={s.curMin} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow k="best run" v={`[${s.bestRange[0]}..${s.bestRange[1]}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-max-product-of-subarray';
export const title = 'Max product of subarray';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-arrays-max-product-of-subarray');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'mp1', label: '[2,3,-2,4]', value: { nums: [2, 3, -2, 4] } },
    { id: 'mp2', label: '[-2,3,-4]', value: { nums: [-2, 3, -4] } },
    {
      id: 'mp3',
      label: '[0,3,-1,-4,0]',
      value: { nums: [0, 3, -1, -4, 0] },
      hint: 'Answer 12 from [3,-1,-4]: the zeros on both sides cut off every longer run, and the two negatives inside multiply back to a positive.',
    },
  ] satisfies SampleInput<MaxProductInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MaxProductState | undefined;
    return s ? { ok: true, label: `${s.best}` } : { ok: false, label: '—' };
  },
};
