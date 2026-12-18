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

interface ReverseArrayInput {
  nums: number[];
}

interface ReverseArrayState {
  nums: number[];
  i: number | null; // left pointer
  j: number | null; // right pointer
  swapped: boolean; // did this frame perform a swap of i and j?
  done: boolean;
}

function record({ nums }: ReverseArrayInput): Frame<ReverseArrayState>[] {
  const arr = nums.slice();
  const { emit, frames } = createPrepRecorder<ReverseArrayState>(() => ({
    nums: arr.slice(),
    i: null,
    j: null,
    swapped: false,
    done: false,
  }));

  emit(
    'INIT',
    `n=${arr.length}`,
    `Reverse the array in place. Put one pointer i at the left end and another pointer j at the right end, then march them toward each other swapping the values they sit on.`,
    { i: 0, j: arr.length - 1 },
  );

  let i = 0;
  let j = arr.length - 1;

  while (i < j) {
    emit(
      'COMPARE',
      `i=${i} j=${j}`,
      `i (${i}) is still left of j (${j}), so there is a pair to mirror. Swap nums[${i}] = ${arr[i]!} with nums[${j}] = ${arr[j]!}.`,
      { i, j },
    );

    const tmp = arr[i]!;
    arr[i]! = arr[j]!;
    arr[j]! = tmp;

    emit(
      'SWAP',
      `swap ${i}↔${j}`,
      `Swapped: nums[${i}] is now ${arr[i]!} and nums[${j}] is now ${arr[j]!}. Step i inward (i++) and step j inward (j--).`,
      { i, j, swapped: true },
    );

    i++;
    j--;
  }

  if (i === j) {
    emit(
      'CENTER',
      `i=j=${i}`,
      `i and j meet at the middle index ${i}. A single middle element stays where it is, so there is nothing to swap.`,
      { i, j },
    );
  } else {
    emit(
      'CROSS',
      `i=${i} j=${j}`,
      `i (${i}) has crossed j (${j}). Every pair has been mirrored, so the loop stops.`,
      { i, j },
    );
  }

  emit(
    'DONE',
    `[${arr.join(',')}]`,
    `The array is fully reversed in place: [${arr.join(', ')}]. Time O(n), Space O(1).`,
    { i: null, j: null, done: true },
    'good',
  );

  return frames;
}

const REVERSE_STEPS = [
  { id: 'pair', label: 'Pair' },
  { id: 'swap', label: 'Swap' },
  { id: 'done', label: 'Reversed' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<ReverseArrayState>) {
  const s = frame.state;
  const replaced = useReplacedValues(s.nums, previousFrame?.state.nums);
  const step = s.done ? 2 : s.swapped ? 1 : 0;
  const story = s.done
    ? `[${s.nums.join(', ')}]`
    : s.i !== null && s.j !== null
      ? s.swapped
        ? `${s.nums[s.i]} ↔ ${s.nums[s.j]}`
        : `i ${s.i} · j ${s.j}`
      : 'ends';
  return (
    <ArrayCanvas
      steps={REVERSE_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'i', v: s.i == null ? '—' : String(s.i) },
        { k: 'j', v: s.j == null ? '—' : String(s.j) },
        { k: 'array', v: `[${s.nums.join(',')}]`, ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Track n={s.nums.length}>
        <Cells n={s.nums.length}>
          {s.nums.map((value, index) => {
            const live = index === s.i || index === s.j;
            const settled = s.i !== null && s.j !== null && (index < s.i || index > s.j);
            const tone = s.done
              ? 'is-good'
              : s.swapped && live
                ? 'is-good'
                : live
                  ? 'is-now'
                  : settled
                    ? 'is-dim'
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
        <Hopper at={s.i} label="i" side="left" />
        <Hopper at={s.j} label="j" tone="good" side="right" />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ReverseArrayState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const at = (k: number | null) => (k !== null && k >= 0 && k < s.nums.length ? s.nums[k]! : '—');
  return (
    <VizInspector>
      <VizStatRow k="length" v={s.nums.length} />
      <VizStatRow k="i (left)" v={s.i ?? '—'} />
      <VizStatRow k="j (right)" v={s.j ?? '—'} />
      <VizStatRow k="nums[i]" v={at(s.i)} />
      <VizStatRow k="nums[j]" v={at(s.j)} />
      <VizStatRow k="array" v={`[${s.nums.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-reverse-array';
export const title = 'Reverse array';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-arrays-reverse-array');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ra1', label: '[1,2,3,4,5]', value: { nums: [1, 2, 3, 4, 5] } },
    { id: 'ra2', label: '[7,3,9,2]', value: { nums: [7, 3, 9, 2] } },
  ] satisfies SampleInput<ReverseArrayInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ReverseArrayState | undefined;
    return s ? { ok: true, label: `[${s.nums.join(',')}]` } : { ok: false, label: 'no result' };
  },
};
