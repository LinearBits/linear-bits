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
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Cell, Cells, Hopper, Track } from './array-canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';

interface MaxSumKInput {
  nums: number[];
  k: number;
}

interface MaxSumKState {
  nums: number[];
  k: number;
  lo: number | null; // left edge of the current window (inclusive)
  hi: number | null; // right edge of the current window (inclusive)
  enter: number | null; // index sliding into the window this step
  leave: number | null; // index sliding out of the window this step
  sum: number; // running sum of the current window
  best: number; // best window sum seen so far
  bestRange: [number, number] | null; // window that produced best
  done: boolean;
}

function record({ nums, k }: MaxSumKInput): Frame<MaxSumKState>[] {
  const { emit, frames } = createPrepRecorder<MaxSumKState>(() => ({
    nums,
    k,
    lo: null,
    hi: null,
    enter: null,
    leave: null,
    sum: 0,
    best: 0,
    bestRange: null,
    done: false,
  }));

  emit(
    'INIT',
    `k=${k}`,
    `Max Sum of Subarray Size K: slide a fixed window of width ${k} across the array and track the largest window sum. We seed the first ${k} elements, then move the window one slot at a time.`,
    {},
  );

  if (nums.length < k) {
    emit(
      'DONE',
      'too short',
      `The array has only ${nums.length} elements, which is fewer than k = ${k}, so no window of size ${k} exists. Return 0.`,
      { done: true, best: 0 },
      'bad',
    );
    return frames;
  }

  // Seed the first window (indices 0..k-1).
  let sum = 0;
  for (let i = 0; i < k; i++) {
    sum += nums[i]!;
    emit(
      'SEED',
      `sum=${sum}`,
      `Building the first window: add nums[${i}] = ${nums[i]!} to the running sum, giving ${sum}. This window covers indices 0..${k - 1}.`,
      { lo: 0, hi: i, enter: i, sum },
    );
  }

  let best = sum;
  let bestRange: [number, number] = [0, k - 1];
  emit(
    'BEST',
    `best=${best}`,
    `The first full window [0..${k - 1}] sums to ${sum}, so that is our best so far: best = ${best}.`,
    { lo: 0, hi: k - 1, sum, best, bestRange },
    'good',
  );

  // Slide the window one position at a time.
  for (let i = k; i < nums.length; i++) {
    const incoming = nums[i]!;
    const outgoing = nums[i - k]!;
    const prevSum = sum;
    const signed = (v: number) => (v < 0 ? `(${v})` : `${v}`);
    sum += incoming! - outgoing!;
    const lo = i - k + 1;
    const hi = i;
    emit(
      'SLIDE',
      `sum=${sum}`,
      `Slide right: nums[${i}] = ${incoming} enters and nums[${i - k}] = ${outgoing} leaves, so sum = ${prevSum} + ${signed(incoming)} − ${signed(outgoing)} = ${sum}. Window is now [${lo}..${hi}].`,
      { lo, hi, enter: i, leave: i - k, sum, best, bestRange },
    );

    if (sum > best) {
      best = sum;
      bestRange = [lo, hi];
      emit(
        'BEST',
        `best=${best}`,
        `Window [${lo}..${hi}] sums to ${sum}, which beats the previous best. Update best = ${best}.`,
        { lo, hi, sum, best, bestRange },
        'good',
      );
    } else {
      emit(
        'KEEP',
        `best=${best}`,
        `Window [${lo}..${hi}] sums to ${sum}, which does not beat best = ${best}. Keep the current best.`,
        { lo, hi, sum, best, bestRange },
      );
    }
  }

  emit(
    'DONE',
    `${best}`,
    `Every window of size ${k} has been checked. The maximum sum is ${best}, from the highlighted window.`,
    // The highlight moves back to the best window, so its sum must move with it.
    { done: true, sum: best, best, bestRange, lo: bestRange[0]!, hi: bestRange[1]! },
    'good',
  );

  return frames;
}

const WINDOW_STEPS = [
  { id: 'seed', label: 'Seed' },
  { id: 'slide', label: 'Slide' },
  { id: 'best', label: 'Best' },
] as const;

function View({ frame }: PluginViewProps<MaxSumKState>) {
  const s = frame.state;
  const step = s.done ? 2 : s.leave !== null ? 1 : 0;
  const story = s.done
    ? `max ${s.best}`
    : s.lo === null
      ? `window ${s.k}`
      : `[${s.lo}..${s.hi}] = ${s.sum}`;
  return (
    <ArrayCanvas
      steps={WINDOW_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'k', v: String(s.k) },
        { k: 'sum', v: String(s.sum) },
        { k: 'best', v: String(s.best), ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Track n={s.nums.length}>
        <Cells n={s.nums.length}>
          {s.nums.map((value, index) => {
            const inside = s.lo !== null && s.hi !== null && index >= s.lo && index <= s.hi;
            const best =
              s.done && s.bestRange && index >= s.bestRange[0]! && index <= s.bestRange[1]!;
            const tone = best
              ? 'is-good'
              : index === s.enter
                ? 'is-now'
                : index === s.leave
                  ? 'is-bad'
                  : inside
                    ? 'is-window'
                    : 'is-dim';
            return <Cell key={index} i={index} value={value} tone={tone} />;
          })}
        </Cells>
        <Hopper at={s.lo} label="lo" side="left" />
        <Hopper at={s.hi} label="hi" tone="good" side="right" />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<MaxSumKState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="k (window)" v={s.k} />
      <VizStatRow k="low" v={s.lo ?? '—'} />
      <VizStatRow k="high" v={s.hi ?? '—'} />
      <VizStatRow
        k="entering"
        v={s.enter !== null ? `nums[${s.enter}]=${s.nums[s.enter]!}` : '—'}
      />
      <VizStatRow k="leaving" v={s.leave !== null ? `nums[${s.leave}]=${s.nums[s.leave]!}` : '—'} />
      <VizStatRow k="window sum" v={s.sum} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow
        k="best window"
        v={s.bestRange ? `[${s.bestRange[0]!}..${s.bestRange[1]!}]` : '—'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-max-sum-of-subarray-size-k';
export const title = 'Max sum of subarray size K';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz(
  'prep-arrays-max-sum-of-subarray-size-k',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'msk1', label: '[2,1,5,1,3,2], k=3', value: { nums: [2, 1, 5, 1, 3, 2], k: 3 } },
    {
      id: 'msk2',
      label: '[1,9,-1,-2,7,3,-1,2], k=4',
      value: { nums: [1, 9, -1, -2, 7, 3, -1, 2], k: 4 },
    },
    {
      id: 'msk3',
      label: '[-3,-1,-5,-2,-4,-1,-1], k=3',
      value: { nums: [-3, -1, -5, -2, -4, -1, -1], k: 3 },
      hint: 'Answer -6: every window sum is negative, so a best seeded with 0 is wrong, and only the last window [-4,-1,-1] reaches -6.',
    },
    {
      id: 'msk4',
      label: '[-4,2,-3], k=3',
      value: { nums: [-4, 2, -3], k: 3 },
      hint: 'Answer -5: k equals n, so the seeded first window is the only window and must itself count as the best.',
    },
  ] satisfies SampleInput<MaxSumKInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MaxSumKState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    return { ok: true, label: `max sum = ${s.best}` };
  },
};
