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

interface NextPermInput {
  nums: number[];
}

interface NextPermState {
  nums: number[];
  /** 'find-dip' | 'find-swap' | 'reverse' | 'done' */
  phase: 'find-dip' | 'find-swap' | 'reverse' | 'done';
  i: number | null; // pivot index (first nums[i]! < nums[i+1]! from the right)
  j: number | null; // rightmost index with nums[j]! > nums[i]!
  cmp: number | null; // the index currently being compared while scanning
  lo: number | null; // left bound of suffix-reverse
  hi: number | null; // right bound of suffix-reverse
  /** indices that have settled into their final reversed position */
  reversed: number[];
  done: boolean;
}

function record({ nums: input }: NextPermInput): Frame<NextPermState>[] {
  const nums = input.slice();
  const n = nums.length;
  const { emit, frames } = createPrepRecorder<NextPermState>(() => ({
    nums: nums.slice(),
    phase: 'find-dip',
    i: null,
    j: null,
    cmp: null,
    lo: null,
    hi: null,
    reversed: [],
    done: false,
  }));

  emit(
    'INIT',
    `[${nums.join(',')}]`,
    `Find the dip from the right, swap it with the next-bigger value, then flip the tail — in place, O(n) time, O(1) space. Start i at n−2 = ${n - 2}, the last index with a right neighbour.`,
    { phase: 'find-dip' },
  );

  // Step 1: find the pivot i — first index from the right with nums[i]! < nums[i+1]!.
  let i = n - 2;
  while (i >= 0) {
    if (nums[i]! < nums[i + 1]!) {
      emit(
        'DIP_FOUND',
        `pivot i=${i}`,
        `nums[${i}] (=${nums[i]!}) < nums[${i + 1}] (=${nums[i + 1]!}): a rise, so the loop stops with i=${i}. Everything to its right is non-increasing, so the pivot ${nums[i]!} is the value we must bump up.`,
        { phase: 'find-dip', i, cmp: i },
        'good',
      );
      break;
    }
    emit(
      'SCAN_DIP',
      `i=${i}`,
      `nums[${i}] (=${nums[i]!}) ≥ nums[${i + 1}] (=${nums[i + 1]!}): no rise yet — the suffix is still non-increasing — so step left to i=${i - 1}.`,
      { phase: 'find-dip', i: null, cmp: i },
    );
    i--;
  }

  if (i < 0) {
    // Whole array is descending — it's the last permutation; reverse to the first.
    emit(
      'NO_DIP',
      'last perm',
      `i = -1: the scan ran off the left end without a rise, so the whole array is non-increasing — the largest permutation. Skip the swap; reversing the whole array wraps to the smallest one.`,
      { phase: 'reverse', i: null },
      'bad',
    );
  } else {
    // Step 2: find j — rightmost index with nums[j]! > nums[i]!.
    emit(
      'SWAP_PHASE',
      `find j > ${nums[i]!}`,
      `i = ${i} ≥ 0, so a pivot exists. Start j at the last index (${n - 1}) and find the rightmost value strictly bigger than ${nums[i]!} — since the suffix is non-increasing, it is the smallest value still greater than the pivot.`,
      { phase: 'find-swap', i },
    );
    let j = n - 1;
    while (nums[j]! <= nums[i]!) {
      emit(
        'SCAN_SWAP',
        `j=${j}`,
        `nums[${j}] (=${nums[j]!}) ≤ pivot ${nums[i]!}, so it can't be the swap target. Step left.`,
        { phase: 'find-swap', i, j: null, cmp: j },
      );
      j--;
    }
    emit(
      'SWAP_TARGET',
      `j=${j}`,
      `nums[${j}] (=${nums[j]!}) > pivot nums[${i}] (=${nums[i]!}), so the loop stops with j=${j}. This is the next-bigger value; swap it into the pivot position.`,
      { phase: 'find-swap', i, j, cmp: j },
      'good',
    );
    const tmp = nums[i]!;
    nums[i]! = nums[j]!;
    nums[j]! = tmp;
    emit(
      'SWAP',
      `swap ${i}↔${j}`,
      `Swapped nums[${i}] and nums[${j}]. The prefix is now one notch larger; only the suffix to the right of i still needs to be made as small as possible.`,
      { phase: 'find-swap', i, j },
      'good',
    );
  }

  // Step 3: reverse the suffix to the right of i (or the whole array if i < 0).
  let l = i + 1;
  let r = n - 1;
  const settled: number[] = [];
  for (let k = 0; k < l; k++) settled.push(k);
  emit(
    'REVERSE_PHASE',
    `reverse [${l}, ${r}]`,
    l < r
      ? `The suffix from index ${l} to ${r} is non-increasing; reversing it makes the smallest possible tail, completing the next permutation.`
      : `The tail to reverse holds at most one value, so it is already the smallest possible tail; nothing to reverse.`,
    { phase: 'reverse', i: i < 0 ? null : i, lo: l, hi: r, reversed: settled.slice() },
  );
  while (l < r) {
    const tmp = nums[l]!;
    nums[l]! = nums[r]!;
    nums[r]! = tmp;
    settled.push(l, r);
    emit(
      'REVERSE_SWAP',
      `swap ${l}↔${r}`,
      `Reversed the tail ends: swapped indices ${l} and ${r}. Move both pointers inward (l=${l + 1}, r=${r - 1}).`,
      { phase: 'reverse', i: i < 0 ? null : i, lo: l, hi: r, reversed: settled.slice() },
    );
    l++;
    r--;
  }
  if (l === r) settled.push(l);

  const allIdx: number[] = [];
  for (let k = 0; k < n; k++) allIdx.push(k);
  emit(
    'DONE',
    `[${nums.join(',')}]`,
    `l=${l}, r=${r}: l < r is false, so the loop ends. The next permutation is [${nums.join(', ')}].`,
    { phase: 'done', i: null, lo: null, hi: null, reversed: allIdx, done: true },
    'good',
  );

  return frames;
}

const PERM_STEPS = [
  { id: 'dip', label: 'Dip' },
  { id: 'swap', label: 'Swap' },
  { id: 'flip', label: 'Flip' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<NextPermState>) {
  const s = frame.state;
  const replaced = useReplacedValues(s.nums, previousFrame?.state.nums);
  const step = s.done || s.phase === 'reverse' ? 2 : s.phase === 'find-swap' ? 1 : 0;
  const story = s.done
    ? `[${s.nums.join(', ')}]`
    : s.phase === 'reverse'
      ? `flip ${s.lo}..${s.hi}`
      : s.j !== null
        ? `swap ${s.i} ↔ ${s.j}`
        : s.i !== null && s.phase === 'find-dip' && s.cmp === s.i
          ? `pivot ${s.nums[s.i]}`
          : s.cmp !== null
            ? `look at ${s.nums[s.cmp]}`
            : 'from the right';
  const scanAt = s.phase === 'reverse' ? s.lo : s.cmp;
  return (
    <ArrayCanvas
      steps={PERM_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'pivot', v: s.i == null ? '—' : String(s.nums[s.i]) },
        { k: 'swap', v: s.j == null ? '—' : String(s.nums[s.j]) },
        { k: 'nums', v: `[${s.nums.join(',')}]`, ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Track n={s.nums.length}>
        <Cells n={s.nums.length}>
          {s.nums.map((value, index) => {
            const inTail =
              s.phase === 'reverse' &&
              s.lo !== null &&
              s.hi !== null &&
              index >= s.lo &&
              index <= s.hi;
            const scanning = s.phase === 'find-dip' && s.i === null && s.cmp !== null;
            const tone = s.done
              ? 'is-good'
              : index === s.i || (scanning && index === s.cmp)
                ? 'is-now'
                : index === s.j
                  ? 'is-good'
                  : scanning && index === s.cmp! + 1
                    ? 'is-pick'
                    : inTail
                      ? 'is-window'
                      : s.reversed.includes(index)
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
        <Hopper at={scanAt} label={s.phase === 'reverse' ? 'l' : 'scan'} side="left" />
        <Hopper
          at={s.phase === 'reverse' ? s.hi : s.j}
          label={s.phase === 'reverse' ? 'r' : 'j'}
          tone="good"
          side="right"
        />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<NextPermState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const at = (idx: number | null) =>
    idx !== null && idx >= 0 && idx < s.nums.length ? s.nums[idx]! : '—';
  return (
    <VizInspector>
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="i (pivot)" v={s.i ?? '—'} />
      <VizStatRow k="nums[i]" v={at(s.i)} />
      <VizStatRow k="j (swap)" v={s.j ?? '—'} />
      <VizStatRow k="nums[j]" v={at(s.j)} />
      <VizStatRow
        k="reverse [l,r]"
        v={s.lo !== null && s.hi !== null ? `[${s.lo}, ${s.hi}]` : '—'}
      />
      <VizStatRow k="nums" v={`[${s.nums.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-next-permutation';
export const title = 'Next permutation';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-arrays-next-permutation');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'np1', label: '[1,2,3]', value: { nums: [1, 2, 3] } },
    { id: 'np2', label: '[1,3,5,4,2]', value: { nums: [1, 3, 5, 4, 2] } },
    { id: 'np3', label: '[3,2,1] (last)', value: { nums: [3, 2, 1] } },
    {
      id: 'np4',
      label: '[1,2,2,1] (duplicates)',
      value: { nums: [1, 2, 2, 1] },
      hint: 'Expected [2,1,1,2]. Equal 2s do not stop the pivot scan (it needs a strict rise), so the pivot is the 1 at index 0; its successor is the 2 at index 2, not the equal 1 at the end.',
    },
  ] satisfies SampleInput<NextPermInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as NextPermState | undefined;
    return s ? { ok: true, label: `[${s.nums.join(',')}]` } : { ok: false, label: 'no frames' };
  },
};
