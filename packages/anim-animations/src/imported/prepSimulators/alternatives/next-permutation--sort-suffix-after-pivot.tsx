import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import {
  ArrayCanvas,
  Cell,
  Cells,
  Hopper,
  Track,
  useReplacedValues,
} from '../problems/array-canvas';
import type { AlternativeSimulator } from '../types';

interface NextPermInput {
  nums: number[];
}

interface SortSuffixState {
  nums: number[];
  phase: 'find-pivot' | 'find-successor' | 'sort' | 'done';
  pivot: number | null;
  successor: number | null;
  /** Index the current loop is testing (pivot candidate or successor candidate). */
  cmp: number | null;
  /** First index of the tail handed to the sort (pivot + 1). */
  tailFrom: number | null;
  done: boolean;
}

function record({ nums: input }: NextPermInput): Frame<SortSuffixState>[] {
  const nums = input.slice();
  const n = nums.length;
  const { emit, frames } = createPrepRecorder<SortSuffixState>(() => ({
    nums: nums.slice(),
    phase: 'find-pivot',
    pivot: null,
    successor: null,
    cmp: null,
    tailFrom: null,
    done: false,
  }));

  let pivot = n - 2;
  emit(
    'INIT',
    `pivot=${pivot}`,
    `Same pivot and successor search as the main solution, but the tail is fixed with a library sort instead of a reversal. Start pivot at n−2 = ${pivot}.`,
    { phase: 'find-pivot', cmp: pivot >= 0 ? pivot : null },
  );

  while (pivot >= 0 && nums[pivot]! >= nums[pivot + 1]!) {
    emit(
      'SCAN_PIVOT',
      `pivot=${pivot}`,
      `nums[${pivot}] (=${nums[pivot]}) ≥ nums[${pivot + 1}] (=${nums[pivot + 1]}): no rise here, so pivot-- → ${pivot - 1}.`,
      { phase: 'find-pivot', cmp: pivot },
    );
    pivot--;
  }

  if (pivot >= 0) {
    emit(
      'PIVOT',
      `pivot=${pivot}`,
      `nums[${pivot}] (=${nums[pivot]}) < nums[${pivot + 1}] (=${nums[pivot + 1]}): a rise, so the loop stops. The pivot ${nums[pivot]} at index ${pivot} is the value to bump up.`,
      { phase: 'find-pivot', pivot, cmp: pivot },
      'good',
    );
    let successor = n - 1;
    emit(
      'SUCC_START',
      `successor=${successor}`,
      `pivot = ${pivot} ≥ 0, so find its successor: start at the last index ${successor} and walk left to the first value bigger than ${nums[pivot]}.`,
      { phase: 'find-successor', pivot, cmp: successor },
    );
    while (nums[successor]! <= nums[pivot]!) {
      emit(
        'SCAN_SUCC',
        `successor=${successor}`,
        `nums[${successor}] (=${nums[successor]}) ≤ pivot ${nums[pivot]}, so it cannot replace the pivot. successor-- → ${successor - 1}.`,
        { phase: 'find-successor', pivot, cmp: successor },
      );
      successor--;
    }
    emit(
      'SUCC_FOUND',
      `successor=${successor}`,
      `nums[${successor}] (=${nums[successor]}) > pivot ${nums[pivot]}, so the loop stops with successor = ${successor}: the smallest value in the tail that is still bigger than the pivot.`,
      { phase: 'find-successor', pivot, successor, cmp: successor },
      'good',
    );
    const tmp = nums[pivot]!;
    nums[pivot] = nums[successor]!;
    nums[successor] = tmp;
    emit(
      'SWAP',
      `swap ${pivot}↔${successor}`,
      `Swap nums[${pivot}] and nums[${successor}]: the prefix is now one notch larger. The tail after index ${pivot} is [${nums.slice(pivot + 1).join(', ')}]${n - pivot - 1 > 1 ? ' — still in descending order' : ''}.`,
      { phase: 'find-successor', pivot, successor },
      'good',
    );
  } else {
    emit(
      'NO_PIVOT',
      'pivot=-1',
      `pivot = -1: no rise anywhere, so [${nums.join(', ')}] is the largest permutation. Skip the swap; sorting from index 0 wraps it to the smallest.`,
      { phase: 'find-pivot' },
      'bad',
    );
  }

  const tailFrom = pivot + 1;
  const tail = nums.slice(tailFrom);
  const sorted = tail.slice().sort((x, y) => x - y);
  for (let k = 0; k < sorted.length; k++) nums[tailFrom + k] = sorted[k]!;
  const k = tail.length;
  emit(
    'DONE',
    `[${nums.join(',')}]`,
    k > 1
      ? `Sort the tail nums[${tailFrom}..${n - 1}] = [${tail.join(', ')}] → [${sorted.join(', ')}]. It was already descending, so a reversal (${Math.floor(k / 2)} swap${Math.floor(k / 2) === 1 ? '' : 's'}) would do; the sort pays O(k log k). Result: [${nums.join(', ')}].`
      : `Sort the tail from index ${tailFrom}: it holds ${k} value${k === 1 ? '' : 's'}, so nothing moves. Result: [${nums.join(', ')}].`,
    { phase: 'done', pivot: pivot >= 0 ? pivot : null, tailFrom, done: true },
    'good',
  );

  return frames;
}

const SORT_STEPS = [
  { id: 'pivot', label: 'Pivot' },
  { id: 'swap', label: 'Swap' },
  { id: 'sort', label: 'Sort' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<SortSuffixState>) {
  const s = frame.state;
  const replaced = useReplacedValues(s.nums, previousFrame?.state.nums);
  const step = s.done ? 2 : s.phase === 'find-successor' ? 1 : 0;
  const tailSize = s.tailFrom === null ? null : s.nums.length - s.tailFrom;
  const story = s.done
    ? `sorted tail → [${s.nums.join(', ')}]`
    : s.successor !== null
      ? `swap ${s.pivot} ↔ ${s.successor}`
      : s.pivot !== null && s.phase === 'find-pivot'
        ? `pivot ${s.nums[s.pivot]}`
        : s.cmp !== null
          ? `look at ${s.nums[s.cmp]}`
          : 'no pivot';
  return (
    <ArrayCanvas
      steps={SORT_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'pivot', v: s.pivot == null ? '—' : String(s.nums[s.pivot]) },
        { k: 'successor', v: s.successor == null ? '—' : String(s.nums[s.successor]) },
        {
          k: 'sorted tail',
          v: tailSize == null ? '—' : `${tailSize} value${tailSize === 1 ? '' : 's'}`,
        },
        { k: 'nums', v: `[${s.nums.join(',')}]`, ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Track n={s.nums.length}>
        <Cells n={s.nums.length}>
          {s.nums.map((value, index) => {
            const scanning = s.phase === 'find-pivot' && s.pivot === null && s.cmp !== null;
            const inTail = s.done && s.tailFrom !== null && index >= s.tailFrom;
            const tone = inTail
              ? 'is-window'
              : s.done
                ? 'is-good'
                : index === s.pivot || (scanning && index === s.cmp)
                  ? 'is-now'
                  : index === s.successor
                    ? 'is-good'
                    : scanning && index === s.cmp! + 1
                      ? 'is-pick'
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
        <Hopper
          at={s.done ? null : s.cmp}
          label={s.phase === 'find-successor' ? 'succ' : 'pivot'}
        />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SortSuffixState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="pivot" v={s.pivot ?? '—'} />
      <VizStatRow k="successor" v={s.successor ?? '—'} />
      <VizStatRow k="sorted from" v={s.tailFrom ?? '—'} />
      <VizStatRow k="nums" v={`[${s.nums.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-next-permutation';
export const approachId = 'sort-suffix-after-pivot';

export const simulator: AlternativeSimulator = {
  time: 'O(n log n)',
  space: 'O(n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SortSuffixState | undefined;
    return s ? { ok: true, label: `[${s.nums.join(',')}]` } : { ok: false, label: 'no frames' };
  },
};
