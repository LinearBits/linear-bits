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

interface BinaryInsertState {
  values: number[];
  /** The slot being inserted this round (`index` in the code). */
  index: number | null;
  /** The key held aside in `value`. */
  value: number | null;
  /** Half-open search window [left, right) inside the sorted prefix. */
  left: number | null;
  right: number | null;
  middle: number | null;
  /** Slots moved one to the right by the last `copy`. */
  shifted: [number, number] | null;
  /** Where the key was just written. */
  placed: number | null;
  /** Slots [0, sortedUpto) are sorted. */
  sortedUpto: number;
  comparisons: number;
  moves: number;
  done: boolean;
}

function record({ values: initial }: SortInput): Frame<BinaryInsertState>[] {
  const nums = initial.slice();
  const n = nums.length;
  const frames: Frame<BinaryInsertState>[] = [];
  let sortedUpto = Math.min(1, n);
  let comparisons = 0;
  let moves = 0;

  const emit = (
    type: string,
    note: string,
    caption: string,
    at: Partial<BinaryInsertState>,
    tone?: 'good' | 'bad',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone ? { tone } : {}) },
      state: {
        values: nums.slice(),
        index: null,
        value: null,
        left: null,
        right: null,
        middle: null,
        shifted: null,
        placed: null,
        sortedUpto,
        comparisons,
        moves,
        done: false,
        ...at,
      },
    });

  emit(
    'INIT',
    `n=${n}`,
    `Binary-position insertion: nums[0] alone is a sorted prefix. Each next value finds its slot in that prefix by binary search, then the larger values shift right in one block.`,
    {},
  );

  for (let index = 1; index < n; index++) {
    const value = nums[index]!;
    emit(
      'KEY',
      `value=${value}`,
      `Hold value = nums[${index}] = ${value}. It must go somewhere in the sorted prefix nums[0..${index - 1}].`,
      { index, value },
    );

    let left = 0;
    let right = index;
    emit(
      'BOUNDS',
      `[0, ${index})`,
      `Search window left = 0, right = ${index}: the slot for ${value} is somewhere in 0..${index}.`,
      { index, value, left, right },
    );

    while (left < right) {
      const middle = left + Math.floor((right - left) / 2);
      emit(
        'PROBE',
        `middle=${middle}`,
        `middle = ${left} + (${right} − ${left}) / 2 = ${middle}, which holds ${nums[middle]}.`,
        { index, value, left, right, middle },
      );
      comparisons++;
      if (nums[middle]! <= value) {
        left = middle + 1;
        emit(
          'GO_RIGHT',
          `left=${left}`,
          nums[middle]! === value
            ? `${nums[middle]} = ${value}: equal values stay in front, which keeps the sort stable, so the slot is after index ${middle}: left = ${left}.`
            : `${nums[middle]} ≤ ${value}, so the slot is after index ${middle}: left = ${left}.`,
          { index, value, left, right, middle },
        );
      } else {
        right = middle;
        emit(
          'GO_LEFT',
          `right=${right}`,
          `${nums[middle]} > ${value}, so the slot is at or before index ${middle}: right = ${right}.`,
          { index, value, left, right, middle },
        );
      }
    }

    const count = index - left;
    for (let k = index; k > left; k--) nums[k] = nums[k - 1]!;
    moves += count;
    emit(
      'SHIFT',
      count ? `shift ${count}` : 'no shift',
      count
        ? `left = right = ${left}: that is the slot. copy moves nums[${left}..${index - 1}] one step right (${count} value${count === 1 ? '' : 's'}); slot ${left} keeps a stale copy until ${value} is written.`
        : `left = right = ${index}: ${value} is not smaller than anything before it, so the copy moves nothing.`,
      { index, value, left, right: left, shifted: count ? [left + 1, index] : null },
    );

    nums[left] = value;
    sortedUpto = index + 1;
    emit(
      'PLACE',
      `nums[${left}]=${value}`,
      `Write ${value} into nums[${left}]. The sorted prefix now covers the first ${index + 1} values.`,
      { index, value, placed: left },
    );
  }

  sortedUpto = n;
  emit(
    'DONE',
    'sorted ✓',
    `Every value has been inserted: ${comparisons} comparisons from binary search, but still ${moves} single-slot moves from shifting.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<BinaryInsertState>) {
  const s = frame.state;
  const inWindow = (i: number) => s.left !== null && s.right !== null && i >= s.left && i < s.right;
  const tone = (i: number): BarTone => {
    if (s.done) return 'sorted';
    if (i === s.placed) return 'swap';
    if (s.shifted && i >= s.shifted[0] && i <= s.shifted[1]) return 'swap';
    if (s.shifted && i === s.left) return 'pivot';
    if (i === s.middle) return 'compare';
    if (!s.shifted && i === s.index) return 'pivot';
    if (inWindow(i)) return 'min';
    if (i < s.sortedUpto) return 'sorted';
    return 'idle';
  };
  const label = (i: number) => {
    const marks = [
      i === s.left ? 'L' : '',
      i === s.middle ? 'M' : '',
      i === s.right && !s.shifted ? 'R' : '',
    ].join('');
    return marks ? `${i} ${marks}` : i;
  };
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="search">
            <RailStat k="value" v={s.value ?? '—'} tone="accent" />
            <RailStat
              k="window"
              v={s.left !== null && s.right !== null ? `[${s.left}, ${s.right})` : '—'}
            />
            <RailStat k="middle" v={s.middle ?? '—'} />
          </RailGroup>
          <RailGroup label="cost">
            <RailStat k="cmps" v={s.comparisons} />
            <RailStat k="moves" v={s.moves} tone="warn" />
            <RailStat k="sorted" v={s.sortedUpto} tone={s.sortedUpto > 0 ? 'good' : undefined} />
          </RailGroup>
          {s.done && <RailResult label="result" value="sorted ✓" tone="good" />}
        </>
      }
    >
      <ArrayBars values={s.values} tone={tone} label={label} />
    </VizStage>
  );
}

function Inspector(props: InspectorProps<BinaryInsertState>) {
  return (
    <SortInspector
      {...props}
      metricLabel="moves"
      metricValue={(s) => s.moves}
      sortedLabel="sorted prefix"
      sortedValue={(s) => s.sortedUpto}
      extra={(s) => <VizStatRow k="value" v={s.value ?? '—'} />}
    />
  );
}

function isSorted(values: number[]): boolean {
  return values.every((v, i) => i === 0 || values[i - 1]! <= v);
}

export const manifestId = 'insertion-sort';
export const approachId = 'binary-position-insertion';

export const simulator: AlternativeSimulator = {
  time: 'O(n²)',
  space: 'O(1)',
  record,
  View,
  Inspector,
  verdict: (frames): Verdict => {
    const s = frames[frames.length - 1]?.state as BinaryInsertState | undefined;
    return s && s.done && isSorted(s.values)
      ? { ok: true, label: 'sorted' }
      : { ok: false, label: 'not sorted' };
  },
};
