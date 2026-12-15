import type { Frame, InspectorProps, PluginViewProps, Verdict } from '@linear-anim/runtime';
import {
  ArrayBars,
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  SortInspector,
  VizHint,
  VizStage,
  type BarTone,
  type SortInput,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../imported/simulators/types';

interface MinHeapState {
  /** The output array, filled left to right. */
  values: number[];
  /** The separate min-heap (a copy of the input), shrinking as it is drained. */
  heap: number[];
  root: number | null;
  child: number | null;
  swap: [number, number] | null;
  /** nums[0, written) hold their final values. */
  written: number;
  justWrote: number | null;
  /** Largest input value, so both bar rows share one scale. */
  scale: number;
  phase: 'build' | 'extract' | 'done';
  comparisons: number;
  swaps: number;
}

function record({ values: initial }: SortInput): Frame<MinHeapState>[] {
  const nums = initial.slice();
  const frames: Frame<MinHeapState>[] = [];
  const scale = Math.max(1, ...initial);
  let heap: number[] = [];
  let written = 0;
  let phase: MinHeapState['phase'] = 'build';
  let comparisons = 0;
  let swaps = 0;

  const emit = (
    type: string,
    note: string,
    caption: string,
    at: Partial<MinHeapState>,
    tone?: 'good' | 'bad',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone ? { tone } : {}) },
      state: {
        values: nums.slice(),
        heap: heap.slice(),
        root: null,
        child: null,
        swap: null,
        written,
        justWrote: null,
        scale,
        phase,
        comparisons,
        swaps,
        ...at,
      },
    });

  const prefix = () => (phase === 'build' ? 'B_' : 'E_');

  const siftMinDown = (start: number) => {
    let root = start;
    for (;;) {
      const left = 2 * root + 1;
      const right = left + 1;
      let smallest = root;
      if (left < heap.length) {
        comparisons++;
        const before = heap[smallest]!;
        if (heap[left]! < before) smallest = left;
        emit(
          `${prefix()}CMP`,
          `${before} ? L ${heap[left]}`,
          heap[left]! < before
            ? `Compare root ${before} at heap[${root}] with its left child ${heap[left]} at heap[${left}]: the child is smaller, so smallest = ${left}.`
            : `Compare root ${before} at heap[${root}] with its left child ${heap[left]} at heap[${left}]: the child is not smaller, so smallest stays ${root}.`,
          { root, child: left },
        );
      }
      if (right < heap.length) {
        comparisons++;
        const before = heap[smallest]!;
        const was = smallest;
        if (heap[right]! < before) smallest = right;
        emit(
          `${prefix()}CMP`,
          `${before} ? R ${heap[right]}`,
          heap[right]! < before
            ? `Compare the smallest so far, ${before} at heap[${was}], with the right child ${heap[right]} at heap[${right}]: it is smaller, so smallest = ${right}.`
            : `Compare the smallest so far, ${before} at heap[${was}], with the right child ${heap[right]} at heap[${right}]: smallest stays ${was}.`,
          { root, child: right },
        );
      }
      if (smallest === root) return;
      const value = heap[root]!;
      heap[root] = heap[smallest]!;
      heap[smallest] = value;
      swaps++;
      emit(
        `${prefix()}SWAP`,
        `swap ${root}↔${smallest}`,
        `Swap ${heap[root]} up into heap[${root}] and ${value} down into heap[${smallest}]; keep sifting ${value} from index ${smallest}.`,
        { root, child: smallest, swap: [root, smallest] },
      );
      root = smallest;
    }
  };

  heap = nums.slice();
  emit(
    'INIT',
    `heap = copy(${nums.length})`,
    `Copy all ${nums.length} values into a separate heap array — the extra O(n) memory this method pays. nums itself is only written to, smallest value first.`,
    {},
  );

  for (let parent = Math.floor(heap.length / 2) - 1; parent >= 0; parent--) {
    emit(
      'HEAPIFY',
      `sift @${parent}`,
      `Build the min-heap bottom-up: sift heap[${parent}] = ${heap[parent]} down until it is no larger than its children.`,
      { root: parent },
    );
    siftMinDown(parent);
  }

  phase = 'extract';
  emit(
    'READY',
    `min = ${heap[0]}`,
    `The min-heap is built: heap[0] = ${heap[0]} is the smallest value. Now fill nums from index 0 by taking the root each time.`,
    { root: heap.length ? 0 : null },
  );

  for (let index = 0; index < nums.length; index++) {
    const min = heap[0]!;
    nums[index] = min;
    written = index + 1;
    emit(
      'TAKE',
      `nums[${index}] = ${min}`,
      index === 0
        ? `nums[0] = heap[0] = ${min}: the smallest value goes straight to its final slot, so the output comes out ascending with no reversal.`
        : `nums[${index}] = heap[0] = ${min}: the smallest value left goes to its final slot.`,
      { root: 0, justWrote: index },
    );

    const last = heap.length - 1;
    const moved = heap[last]!;
    heap[0] = moved;
    heap = heap.slice(0, last);
    emit(
      'REFILL',
      heap.length ? `root = ${moved}` : 'heap empty',
      heap.length > 1
        ? `Move the last heap value ${moved} into the root and shrink the heap to ${heap.length}. The root is now out of place, so sift it down.`
        : heap.length === 1
          ? `Move the last heap value ${moved} into the root and shrink the heap to 1. One value has no children, so the sift returns at once.`
          : `That was the last heap value: the heap shrinks to 0, so there is nothing left to sift.`,
      { root: heap.length ? 0 : null },
    );
    if (heap.length > 0) siftMinDown(0);
  }

  phase = 'done';
  emit(
    'DONE',
    'sorted ✓',
    `All ${nums.length} values have been taken from the heap in ascending order — nums is sorted.`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<MinHeapState>) {
  const s = frame.state;
  const outTone = (i: number): BarTone => {
    if (s.phase === 'done') return 'sorted';
    if (i === s.justWrote) return 'swap';
    if (i < s.written) return 'sorted';
    return 'idle';
  };
  const heapTone = (i: number): BarTone => {
    if (s.swap && (s.swap[0] === i || s.swap[1] === i)) return 'swap';
    if (i === s.child) return 'compare';
    if (i === s.root) return s.child === null ? 'pivot' : 'compare';
    return 'idle';
  };
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="phase">
            <RailStat k="phase" v={s.phase} tone={s.phase === 'done' ? 'good' : 'accent'} />
            <RailStat k="heap" v={s.heap.length} />
            <RailStat k="extra" v={`${s.values.length} slots`} tone="warn" />
          </RailGroup>
          <RailGroup label="ops">
            <RailStat k="cmps" v={s.comparisons} />
            <RailStat k="swaps" v={s.swaps} />
            <RailStat k="written" v={s.written} tone={s.written ? 'good' : undefined} />
          </RailGroup>
          {s.phase === 'done' && <RailResult label="result" value="sorted ✓" tone="good" />}
        </>
      }
    >
      <VizHint>nums · output, written left to right</VizHint>
      <ArrayBars values={s.values} tone={outTone} max={s.scale} height={130} />
      <VizHint>
        {s.heap.length ? `min-heap copy · ${s.heap.length} left` : 'min-heap copy · empty'}
      </VizHint>
      <ArrayBars values={s.heap} tone={heapTone} max={s.scale} height={110} />
    </VizStage>
  );
}

function Inspector(props: InspectorProps<MinHeapState>) {
  return (
    <SortInspector
      {...props}
      sortedLabel="written"
      sortedValue={(s) => s.written}
      extra={(s) => (
        <>
          <VizStatRow k="phase" v={s.phase} />
          <VizStatRow k="heap" v={`[${s.heap.join(', ')}]`} />
        </>
      )}
    />
  );
}

function isSorted(values: number[]): boolean {
  return values.every((v, i) => i === 0 || values[i - 1]! <= v);
}

export const manifestId = 'heap-sort';
export const approachId = 'auxiliary-min-heap-extraction';

export const simulator: AlternativeSimulator = {
  time: 'O(n log n)',
  space: 'O(n)',
  record,
  View,
  Inspector,
  verdict: (frames): Verdict => {
    const s = frames[frames.length - 1]?.state as MinHeapState | undefined;
    return s && s.phase === 'done' && isSorted(s.values)
      ? { ok: true, label: 'sorted' }
      : { ok: false, label: 'not sorted' };
  },
};
