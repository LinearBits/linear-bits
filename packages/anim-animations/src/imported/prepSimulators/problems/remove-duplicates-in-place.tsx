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

interface RemoveDupInput {
  nums: number[];
}

interface RemoveDupState {
  nums: number[]; // current array contents (mutated in place by the write pointer)
  n: number; // original length
  w: number; // write pointer: next slot to overwrite with a unique value
  i: number | null; // read pointer scanning the array
  prev: number | null; // index i-1 we compare against (the value just before i)
  prevValue: number | null; // value read at i-1 before any write (a write may overwrite that slot)
  kept: boolean | null; // did the last compared value get written (true) or skipped as a duplicate (false)
  length: number | null; // final length of the de-duplicated prefix
  done: boolean;
}

function record({ nums }: RemoveDupInput): Frame<RemoveDupState>[] {
  const n = nums.length;
  const arr = nums.slice();
  const { emit, frames } = createPrepRecorder<RemoveDupState>(() => ({
    nums: arr.slice(),
    n,
    w: 1,
    i: null,
    prev: null,
    prevValue: null,
    kept: null,
    length: null,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `Remove Duplicates: the array is already sorted, so identical values sit next to each other. First guard the empty case — with no elements the answer is 0. Then a write pointer w and a read pointer i do the work in one pass. Time O(n), Space O(1).`,
    { w: 1, i: null, prev: null },
  );

  if (n === 0) {
    emit(
      'DONE',
      'length 0',
      `The array is empty, so the de-duplicated length is 0.`,
      { length: 0, done: true },
      'good',
    );
    return frames;
  }

  let w = 1;
  emit(
    'BASE',
    'w=1',
    `The first element is always kept, so start w at index 1 — index 0 is already in its final place. We compare every later value to the one immediately before it.`,
    { w, i: null, prev: null },
  );

  for (let i = 1; i < n; i++) {
    // Slot i-1 still holds its original value here; the write below may overwrite it.
    const prevValue = arr[i - 1]!;
    emit(
      'COMPARE',
      `nums[${i}] vs nums[${i - 1}]`,
      `Read index ${i}: compare nums[${i}] = ${arr[i]!} with the previous value nums[${i - 1}] = ${prevValue}. If they differ it is a new unique value; if equal it is a duplicate to skip.`,
      { w, i, prev: i - 1, prevValue, kept: null },
    );

    if (arr[i]! !== prevValue) {
      arr[w]! = arr[i]!;
      emit(
        'WRITE',
        `nums[${w}]=${arr[i]!}`,
        `${arr[i]!} differs from ${prevValue}, so it is unique. Write it to nums[${w}] and advance the write pointer to ${w + 1}. The prefix nums[0..${w}] now holds the distinct values so far.`,
        { w, i, prev: i - 1, prevValue, kept: true },
        'good',
      );
      w++;
    } else {
      emit(
        'SKIP',
        `dup ${arr[i]!}`,
        `nums[${i}] = ${arr[i]!} equals nums[${i - 1}] = ${prevValue}, so it is a duplicate. Leave the write pointer at ${w} and move the read pointer on — nothing is written.`,
        { w, i, prev: i - 1, prevValue, kept: false },
        'bad',
      );
    }
  }

  emit(
    'DONE',
    `length ${w}`,
    `The scan is finished. The write pointer ended at ${w}, so there are ${w} unique values occupying nums[0..${w - 1}]. Return ${w} as the new length.`,
    { w, i: null, prev: null, length: w, done: true },
    'good',
  );

  return frames;
}

const DEDUP_STEPS = [
  { id: 'read', label: 'Read' },
  { id: 'write', label: 'Write' },
  { id: 'len', label: 'Length' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<RemoveDupState>) {
  const s = frame.state;
  const replaced = useReplacedValues(s.nums, previousFrame?.state.nums);
  const step = s.done ? 2 : s.kept === true ? 1 : 0;
  const len = s.length ?? s.w;
  const story = s.done
    ? `length ${s.length}`
    : s.i === null
      ? `keep index 0`
      : s.kept === false
        ? `${s.nums[s.i]} repeats`
        : s.kept === true
          ? `write ${s.nums[s.w]}`
          : `${s.nums[s.i]} vs ${s.prevValue}`;
  return (
    <ArrayCanvas
      steps={DEDUP_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'read', v: s.i == null ? '—' : String(s.i) },
        { k: 'write', v: String(s.w) },
        { k: 'length', v: String(len), ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Track n={s.nums.length}>
        <Cells n={s.nums.length}>
          {s.nums.map((value, index) => {
            const unique = s.done ? s.length !== null && index < s.length : index < s.w;
            const tone = s.done
              ? unique
                ? 'is-good'
                : 'is-dim'
              : s.kept === true && index === s.w
                ? 'is-good'
                : index === s.i
                  ? s.kept === false
                    ? 'is-bad'
                    : 'is-now'
                  : index === s.prev
                    ? 'is-pick'
                    : unique
                      ? 'is-window'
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
        <Hopper
          at={s.done ? null : s.w < s.nums.length ? s.w : null}
          label="w"
          tone="good"
          side="left"
        />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<RemoveDupState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n (orig length)" v={s.n} />
      <VizStatRow k="i (read)" v={s.i ?? '—'} />
      <VizStatRow k="nums[i]" v={s.i !== null ? s.nums[s.i]! : '—'} />
      <VizStatRow k="nums[i−1]" v={s.prevValue ?? '—'} />
      <VizStatRow k="w (write)" v={s.w} />
      <VizStatRow
        k="last step"
        v={s.kept === true ? 'wrote unique' : s.kept === false ? 'skipped dup' : '—'}
      />
      <VizStatRow k="length" v={s.length ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-remove-duplicates-in-place';
export const title = 'Remove duplicates in place';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz(
  'prep-arrays-remove-duplicates-in-place',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'rd1', label: '[1,1,2,2,3]', value: { nums: [1, 1, 2, 2, 3] } },
    { id: 'rd2', label: '[0,0,1,1,1,2,3]', value: { nums: [0, 0, 1, 1, 1, 2, 3] } },
    {
      id: 'rd3',
      label: '[-3,-1,-1,0,5] (starts distinct)',
      value: { nums: [-3, -1, -1, 0, 5] },
      hint: 'Expected 4: the prefix becomes -3, -1, 0, 5. The first two values already differ, so the very first comparison writes; comparing with nums[w] instead of the last kept nums[w-1] would check -1 against itself and return 3.',
    },
  ] satisfies SampleInput<RemoveDupInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RemoveDupState | undefined;
    const len = s?.length ?? 0;
    return { ok: true, label: `length ${len}` };
  },
};
