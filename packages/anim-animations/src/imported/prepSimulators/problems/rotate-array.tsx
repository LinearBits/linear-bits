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
import { ArrayCanvas, Cell, Cells, Hopper, Track, useReplacedValues } from './array-canvas';

interface RotateInput {
  nums: number[];
  k: number;
}

type Phase = 'init' | 'whole' | 'first' | 'rest' | 'done';

interface RotateState {
  nums: number[]; // current array contents (mutated as we reverse)
  k: number; // effective rotation (after k %= n)
  rawK: number; // the k that was passed in, before %= n
  phase: Phase;
  seg: [number, number] | null; // inclusive [lo, hi] segment being reversed
  l: number | null; // left pointer of the current swap
  r: number | null; // right pointer of the current swap
  done: boolean;
}

function record({ nums: input, k: rawK }: RotateInput): Frame<RotateState>[] {
  const nums = input.slice();
  const n = nums.length;
  const k = n === 0 ? 0 : ((rawK % n) + n) % n;
  const { emit, frames } = createPrepRecorder<RotateState>(() => ({
    nums: nums.slice(),
    k,
    rawK: rawK,
    phase: 'init',
    seg: null,
    l: null,
    r: null,
    done: false,
  }));

  if (n === 0) {
    emit(
      'DONE',
      'empty',
      'The array is empty, so there is nothing to rotate.',
      { phase: 'done', seg: null, l: null, r: null, done: true },
      'good',
    );
    return frames;
  }

  emit(
    'INIT',
    `k=${rawK} → ${k}`,
    `Rotate right by ${rawK}. Since rotating by n returns the array to itself, only k % n = ${rawK} % ${n} = ${k} matters. We rotate in place with three reversals: reverse the whole array, then reverse the first k, then reverse the rest.`,
    { phase: 'init', seg: null, l: null, r: null },
  );

  const reverse = (lo: number, hi: number, phase: Phase, segLabel: string, why: string) => {
    emit(
      'SEG',
      `${segLabel} [${lo}..${hi}]`,
      `${segLabel}: reverse(${lo}, ${hi}) — ${why}. Swap the two ends and walk inward.`,
      { phase: phase, seg: lo <= hi ? [lo, hi] : null, l: null, r: null },
    );
    let l = lo;
    let r = hi;
    while (l < r) {
      const a = nums[l]!;
      const b = nums[r]!;
      nums[l]! = b;
      nums[r]! = a;
      emit(
        'SWAP',
        `swap ${l}↔${r}`,
        `Swap nums[${l}] and nums[${r}]: ${a} and ${b} trade places, then move the left pointer right and the right pointer left.`,
        { phase: phase, seg: [lo, hi], l: l, r: r },
      );
      l++;
      r--;
    }
    if (lo >= hi) {
      emit(
        'SKIP',
        `${segLabel} trivial`,
        `${segLabel} covers ${lo > hi ? 'no' : 'a single'} element, so there is nothing to swap — it is already reversed.`,
        { phase: phase, seg: lo <= hi ? [lo, hi] : null, l: null, r: null },
      );
    }
  };

  reverse(
    0,
    n - 1,
    'whole',
    'Step 1',
    `flip the whole array so the last ${k} value${k === 1 ? ' moves' : 's move'} to the front, though backwards`,
  );
  reverse(
    0,
    k - 1,
    'first',
    'Step 2',
    `flip the first k = ${k} value${k === 1 ? '' : 's'} back into their original order`,
  );
  reverse(
    k,
    n - 1,
    'rest',
    'Step 3',
    `flip the other n − k = ${n - k} value${n - k === 1 ? '' : 's'} back into their original order`,
  );

  emit(
    'DONE',
    `rotated by ${k}`,
    `All three reversals are complete. The array is now rotated right by ${rawK === k ? k : `${rawK} (the same as ${k})`}: [${nums.join(', ')}].`,
    { phase: 'done', seg: null, l: null, r: null, done: true },
    'good',
  );
  return frames;
}

function phaseLabel(phase: Phase): string {
  switch (phase) {
    case 'init':
      return 'setup';
    case 'whole':
      return 'reverse whole';
    case 'first':
      return 'reverse first k';
    case 'rest':
      return 'reverse rest';
    case 'done':
      return 'done';
  }
}

const ROTATE_STEPS = [
  { id: 'whole', label: 'Whole' },
  { id: 'head', label: 'First k' },
  { id: 'tail', label: 'Rest' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<RotateState>) {
  const s = frame.state;
  const replaced = useReplacedValues(s.nums, previousFrame?.state.nums);
  const step = s.done || s.phase === 'rest' ? 2 : s.phase === 'first' ? 1 : 0;
  const story = s.done
    ? `rotated by ${s.k}`
    : s.l !== null && s.r !== null
      ? `swap ${s.l} ↔ ${s.r}`
      : phaseLabel(s.phase);
  return (
    <ArrayCanvas
      steps={ROTATE_STEPS}
      step={s.done ? 2 : step}
      story={story}
      meta={[
        { k: 'k', v: String(s.k) },
        { k: 'segment', v: s.seg ? `${s.seg[0]}..${s.seg[1]}` : '—' },
        { k: 'array', v: `[${s.nums.join(',')}]`, ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Track n={s.nums.length}>
        <Cells n={s.nums.length}>
          {s.nums.map((value, index) => {
            const inSeg = s.seg && index >= s.seg[0] && index <= s.seg[1];
            const live = index === s.l || index === s.r;
            const tone = s.done
              ? 'is-good'
              : live
                ? 'is-now'
                : inSeg
                  ? 'is-window'
                  : s.phase === 'init'
                    ? ''
                    : 'is-dim';
            return (
              <Cell
                key={index}
                i={index}
                value={value}
                tone={tone}
                prev={replaced[index]}
                indexOutside
              />
            );
          })}
        </Cells>
        <Hopper at={s.l} label="l" side="left" />
        <Hopper at={s.r} label="r" tone="bad" side="right" />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<RotateState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="raw k" v={s.rawK} />
      <VizStatRow k="effective k" v={s.k} />
      <VizStatRow k="n" v={s.nums.length} />
      <VizStatRow k="phase" v={phaseLabel(s.phase)} />
      <VizStatRow k="segment" v={s.seg ? `[${s.seg[0]!}..${s.seg[1]!}]` : '—'} />
      <VizStatRow k="l, r" v={s.l !== null && s.r !== null ? `${s.l}, ${s.r}` : '—'} />
      <VizStatRow k="array" v={`[${s.nums.join(',')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-rotate-array';
export const title = 'Rotate array';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-arrays-rotate-array');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ra1', label: '[1,2,3,4,5,6,7] k=3', value: { nums: [1, 2, 3, 4, 5, 6, 7], k: 3 } },
    { id: 'ra2', label: '[-1,-100,3,99] k=2', value: { nums: [-1, -100, 3, 99], k: 2 } },
    {
      id: 'ra3',
      label: '[10,20,30,40,50] k=7 (k > n)',
      value: { nums: [10, 20, 30, 40, 50], k: 7 },
      hint: 'Expected [40,50,10,20,30]. k = 7 is larger than n = 5, and rotating by 5 changes nothing, so only 7 % 5 = 2 matters. Skipping k %= n makes reverse(0, k-1) run past the end of the array.',
    },
  ] satisfies SampleInput<RotateInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RotateState | undefined;
    return s ? { ok: true, label: `[${s.nums.join(',')}]` } : { ok: false, label: 'no result' };
  },
};
