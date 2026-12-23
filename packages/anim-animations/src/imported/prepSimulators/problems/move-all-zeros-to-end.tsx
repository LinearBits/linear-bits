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
import { ArrayCanvas, Cell, Cells, Hopper, Track, useReplacedValues } from './array-canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';

interface ZerosInput {
  nums: number[];
}

type Phase = 'rake' | 'fill' | 'done';

interface ZerosState {
  nums: number[]; // live array, mutated in place as the algorithm runs
  i: number | null; // read pointer (current element being inspected)
  w: number; // write pointer — next slot to drop a non-zero into
  phase: Phase;
  rakedUpTo: number; // how many slots [0, rakedUpTo) are finalized non-zeros
  done: boolean;
}

function record({ nums: input }: ZerosInput): Frame<ZerosState>[] {
  const nums = input.slice();
  let w = 0;

  const { emit, frames } = createPrepRecorder<ZerosState>(() => ({
    nums: nums.slice(),
    i: null,
    w,
    phase: 'rake',
    rakedUpTo: w,
    done: false,
  }));

  emit(
    'INIT',
    `n=${nums.length}`,
    `Move Zeros: shift every non-zero to the front in order, then pad the tail with zeros — all in place, O(n) time and O(1) space. A write pointer w marks the next slot to receive a non-zero; it starts at 0.`,
    { i: null, w: 0, phase: 'rake', rakedUpTo: 0 },
  );

  // Pass 1: rake non-zeros to the front using the write pointer w.
  for (let i = 0; i < nums.length; i++) {
    const v = nums[i]!;
    if (v !== 0) {
      const movedInPlace = i === w;
      nums[w]! = v;
      const next = w + 1;
      emit(
        'KEEP',
        movedInPlace ? `keep ${v}` : `nums[${w}]=${v}`,
        movedInPlace
          ? `nums[${i}] = ${v} is non-zero and w already points here (i = w = ${i}), so it stays put. Advance w to ${next}.`
          : `nums[${i}] = ${v} is non-zero, so copy it into slot w=${w}. Now nums[${w}]=${v}. Advance w to ${next}.`,
        { i, w, phase: 'rake', rakedUpTo: next },
      );
      w = next;
    } else {
      emit(
        'SKIP',
        `skip 0 @${i}`,
        `nums[${i}] = 0, so the read pointer skips it — w stays at ${w}. This zero's slot will be overwritten later (or back-filled at the end).`,
        { i, w, phase: 'rake', rakedUpTo: w },
      );
    }
  }

  emit(
    'RAKED',
    `w=${w}`,
    `First pass done: indices [0, ${w}) now hold every non-zero in original order. The remaining ${nums.length - w} slot(s) from index ${w} onward must become zeros.`,
    { i: null, w, phase: 'fill', rakedUpTo: w },
  );

  // Pass 2: zero-fill the tail from w to the end.
  for (let i = w; i < nums.length; i++) {
    nums[i]! = 0;
    emit(
      'FILL',
      `nums[${i}] = 0`,
      `Back-fill the tail: set nums[${i}] = 0. Everything from w=${w} to the end becomes zero.`,
      { i, w, phase: 'fill', rakedUpTo: w },
    );
  }

  emit(
    'DONE',
    `${nums.join(',')}`,
    `Finished: non-zeros sit in front in their original order and all zeros are pushed to the end — [${nums.join(', ')}].`,
    { i: null, w, phase: 'done', rakedUpTo: w, done: true },
    'good',
  );

  return frames;
}

const ZERO_STEPS = [
  { id: 'rake', label: 'Rake' },
  { id: 'fill', label: 'Fill' },
  { id: 'done', label: 'Zeros' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<ZerosState>) {
  const s = frame.state;
  const replaced = useReplacedValues(s.nums, previousFrame?.state.nums);
  const step = s.done ? 2 : s.phase === 'fill' ? 1 : 0;
  const here = s.i !== null ? s.nums[s.i] : null;
  const story = s.done
    ? `[${s.nums.join(', ')}]`
    : s.phase === 'fill'
      ? `zero at ${s.i}`
      : here === 0
        ? `skip 0`
        : here === null
          ? `write at ${s.w}`
          : `keep ${here}`;
  const writeAt = s.done ? null : Math.min(s.w, s.nums.length - 1);
  return (
    <ArrayCanvas
      steps={ZERO_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'read', v: s.i == null ? '—' : String(s.i) },
        { k: 'write', v: String(s.w) },
        { k: 'kept', v: String(s.rakedUpTo), ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Track n={s.nums.length}>
        <Cells n={s.nums.length}>
          {s.nums.map((value, index) => {
            const kept = index < s.rakedUpTo;
            const reading = index === s.i;
            const tone = s.done
              ? value === 0
                ? 'is-dim'
                : 'is-good'
              : reading && value === 0
                ? 'is-bad'
                : reading
                  ? 'is-now'
                  : kept
                    ? 'is-good'
                    : '';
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
        <Hopper at={s.i} label="i" side="right" />
        <Hopper at={writeAt} label="w" tone="good" side="left" />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ZerosState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="i (read)" v={s.i ?? '—'} />
      <VizStatRow k="nums[i]" v={s.i !== null ? s.nums[s.i]! : '—'} />
      <VizStatRow k="w (write)" v={s.w} />
      <VizStatRow k="non-zeros placed" v={s.rakedUpTo} />
      <VizStatRow k="array" v={`[${s.nums.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-move-all-zeros-to-end';
export const title = 'Move all zeros to end';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-arrays-move-all-zeros-to-end');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'mz1', label: '[0,1,0,3,12]', value: { nums: [0, 1, 0, 3, 12] } },
    { id: 'mz2', label: '[4,0,0,5,0,6]', value: { nums: [4, 0, 0, 5, 0, 6] } },
    {
      id: 'mz3',
      label: '[0,-1,2,0,-3]',
      value: { nums: [0, -1, 2, 0, -3] },
      hint: 'Answer [-1,2,-3,0,0]: negatives are non-zero too, so they keep their order in front and only the two 0s move to the end.',
    },
  ] satisfies SampleInput<ZerosInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ZerosState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    return { ok: true, label: `[${s.nums.join(',')}]` };
  },
};
