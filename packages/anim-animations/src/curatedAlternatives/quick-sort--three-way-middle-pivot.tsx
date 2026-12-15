import type { Frame, InspectorProps, PluginViewProps, Verdict } from '@linear-anim/runtime';
import {
  ArrayBars,
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  SortInspector,
  VizStage,
  type BarTone,
  type SortInput,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../imported/simulators/types';

interface ThreeWayState {
  values: number[];
  /** Current call's inclusive range. */
  left: number | null;
  right: number | null;
  pivot: number | null;
  /** Index the pivot value was read from (middle of the range). */
  pivotAt: number | null;
  less: number | null;
  scan: number | null;
  greater: number | null;
  final: boolean[];
  depth: number;
  comparisons: number;
  swaps: number;
  done: boolean;
}

function record({ values: initial }: SortInput): Frame<ThreeWayState>[] {
  const nums = initial.slice();
  const n = nums.length;
  const frames: Frame<ThreeWayState>[] = [];
  const final = new Array<boolean>(n).fill(false);
  let comparisons = 0;
  let swaps = 0;

  const emit = (
    type: string,
    note: string,
    caption: string,
    at: Partial<ThreeWayState>,
    tone?: 'good' | 'bad',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone ? { tone } : {}) },
      state: {
        values: nums.slice(),
        left: null,
        right: null,
        pivot: null,
        pivotAt: null,
        less: null,
        scan: null,
        greater: null,
        final: final.slice(),
        depth: 0,
        comparisons,
        swaps,
        done: false,
        ...at,
      },
    });

  const swap = (a: number, b: number) => {
    const value = nums[a]!;
    nums[a] = nums[b]!;
    nums[b] = value;
    if (a !== b) swaps++;
  };

  emit(
    'INIT',
    `sortRange(0, ${n - 1})`,
    `Three-way quick sort: call sortRange(0, ${n - 1}). Each call splits its range into < pivot, = pivot and > pivot, so every copy of the pivot value is placed in one pass.`,
    {},
  );

  const sortRange = (left: number, right: number, depth: number) => {
    if (left >= right) {
      if (left === right) {
        final[left] = true;
        emit(
          'BASE',
          `[${left}] fixed`,
          `sortRange(${left}, ${right}) holds one value (${nums[left]}): nothing to partition — return. Index ${left} is final.`,
          { left, right, depth },
        );
      }
      return;
    }
    const pivotAt = left + Math.floor((right - left) / 2);
    const pivot = nums[pivotAt]!;
    const range = { left, right, pivot, pivotAt, depth };
    emit(
      'PIVOT',
      `pivot=${pivot}`,
      `sortRange(${left}, ${right}): the middle index ${pivotAt} holds ${pivot}, so pivot = ${pivot}.${depth === 1 ? ' A middle pivot avoids the worst case on already-sorted or reversed input.' : ''}`,
      range,
    );

    let less = left;
    let scan = left;
    let greater = right;
    emit(
      'BOUNDS',
      `less=scan=${left}, greater=${right}`,
      `less = scan = ${left}, greater = ${right}. Left of less is < ${pivot}, [less, scan) is = ${pivot}, right of greater is > ${pivot}; scan..greater is still unread.`,
      { ...range, less, scan, greater },
    );

    while (scan <= greater) {
      const value = nums[scan]!;
      comparisons++;
      if (value < pivot) {
        const to = less;
        const from = scan;
        swap(less, scan);
        less++;
        scan++;
        emit(
          'LESS',
          `${value} < ${pivot}`,
          from === to
            ? `${value} < ${pivot}: it already sits at the edge of the < zone, so the swap keeps it at ${to}. less and scan both step right.`
            : `${value} < ${pivot}: swap it with the first = value at ${to}, growing the < zone. less and scan both step right.`,
          { ...range, less, scan, greater },
        );
        continue;
      }
      comparisons++;
      if (value > pivot) {
        const into = greater;
        swap(scan, greater);
        greater--;
        emit(
          'GREATER',
          `${value} > ${pivot}`,
          into === scan
            ? `${value} > ${pivot}: it is already the last unread slot, so it stays at ${into} and greater steps left.`
            : `${value} > ${pivot}: swap it to index ${into} at the back and step greater left. The value that came back (${nums[scan]}) is unread, so scan stays.`,
          { ...range, less, scan, greater },
        );
      } else {
        scan++;
        emit(
          'EQUAL',
          `${value} = ${pivot}`,
          `nums[${scan - 1}] = ${value} equals the pivot: leave it in the = zone and step scan right to ${scan}.`,
          { ...range, less, scan, greater },
        );
      }
    }

    for (let k = less; k <= greater; k++) final[k] = true;
    const block = greater - less + 1;
    const sides = [
      [left, less - 1],
      [greater + 1, right],
    ]
      .filter(([a, b]) => a! <= b!)
      .map(([a, b]) => `[${a}, ${b}]`);
    const next = sides.length
      ? `next sort ${sides.join(' and ')}.`
      : 'both sides are empty.';
    emit(
      'SEAT',
      `= block [${less}, ${greater}]`,
      `scan (${scan}) passed greater (${greater}), so the loop ends. ${block === 1 ? `Index ${less} holds` : `Indices ${less}..${greater} hold`} ${pivot} in final position; ${next}`,
      { ...range, less, scan, greater },
    );

    sortRange(left, less - 1, depth + 1);
    sortRange(greater + 1, right, depth + 1);
  };

  sortRange(0, n - 1, 1);

  emit(
    'DONE',
    'sorted ✓',
    `sortRange(0, ${n - 1}) has returned: every range was split around its pivot, so the array is sorted.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<ThreeWayState>) {
  const s = frame.state;
  const partitioning = s.less !== null && s.scan !== null && s.greater !== null;
  const tone = (i: number): BarTone => {
    if (s.done || s.final[i]) return 'sorted';
    if (s.left === null || s.right === null || i < s.left || i > s.right) return 'idle';
    if (!partitioning) return i === s.pivotAt ? 'pivot' : 'idle';
    if (i < s.less!) return 'min';
    if (i < s.scan!) return 'pivot';
    if (i > s.greater!) return 'swap';
    return i === s.scan ? 'compare' : 'idle';
  };
  const label = (i: number) => {
    if (!partitioning) return i;
    const marks = [
      i === s.less ? 'lt' : '',
      i === s.scan ? 's' : '',
      i === s.greater ? 'gt' : '',
    ]
      .filter(Boolean)
      .join('·');
    return marks ? `${i} ${marks}` : i;
  };
  const fixed = s.final.filter(Boolean).length;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="call">
            <RailStat
              k="range"
              v={s.left !== null && s.right !== null ? `[${s.left},${s.right}]` : '—'}
            />
            <RailStat k="pivot" v={s.pivot ?? '—'} tone="accent" />
            <RailStat k="depth" v={s.depth || '—'} />
          </RailGroup>
          <RailGroup label="zones">
            <RailStat k="less" v={s.less ?? '—'} />
            <RailStat k="scan" v={s.scan ?? '—'} />
            <RailStat k="greater" v={s.greater ?? '—'} />
          </RailGroup>
          <RailGroup label="stats">
            <RailStat k="cmps" v={s.comparisons} />
            <RailStat k="swaps" v={s.swaps} />
            <RailStat
              k="fixed"
              v={`${fixed}/${s.values.length}`}
              tone={s.done ? 'good' : undefined}
            />
          </RailGroup>
          {s.done && <RailResult label="result" value="sorted ✓" tone="good" />}
        </>
      }
    >
      <ArrayBars values={s.values} tone={tone} label={label} />
    </VizStage>
  );
}

function Inspector(props: InspectorProps<ThreeWayState>) {
  return (
    <SortInspector
      {...props}
      hideSorted
      extra={(s) => (
        <>
          <VizStatRow
            k="range"
            v={s.left !== null && s.right !== null ? `[${s.left}, ${s.right}]` : '—'}
          />
          <VizStatRow k="pivot" v={s.pivot ?? '—'} />
          <VizStatRow k="finalized" v={`${s.final.filter(Boolean).length} / ${s.values.length}`} />
        </>
      )}
    />
  );
}

function isSorted(values: number[]): boolean {
  return values.every((v, i) => i === 0 || values[i - 1]! <= v);
}

export const manifestId = 'quick-sort';
export const approachId = 'three-way-middle-pivot';

export const simulator: AlternativeSimulator = {
  time: 'O(n log n) average; O(n²) worst',
  space: 'O(log n) average; O(n) worst stack',
  record,
  View,
  Inspector,
  verdict: (frames): Verdict => {
    const s = frames[frames.length - 1]?.state as ThreeWayState | undefined;
    return s && s.done && isSorted(s.values)
      ? { ok: true, label: 'sorted' }
      : { ok: false, label: 'not sorted' };
  },
};
