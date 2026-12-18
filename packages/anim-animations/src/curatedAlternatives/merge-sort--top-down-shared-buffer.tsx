import type { Frame, InspectorProps, PluginViewProps, Verdict } from '@linear-anim/runtime';
import {
  ArrayBars,
  ArrayRow,
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  SortInspector,
  VizHint,
  VizStage,
  type ArrayPointer,
  type BarTone,
  type SortInput,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../imported/simulators/types';

interface SharedBufferState {
  values: number[];
  /** The one buffer, allocated once; null = never written yet. */
  buffer: (number | null)[];
  /** Current call's half-open range [start, end). */
  start: number | null;
  end: number | null;
  middle: number | null;
  /** Merge cursors (null outside a merge). */
  left: number | null;
  right: number | null;
  write: number | null;
  /** Slot of nums just copied back from the buffer. */
  copied: [number, number] | null;
  /** Recursion depth of the current call (sortRange(0, n) is 1). */
  depth: number;
  comparisons: number;
  writes: number;
  merges: number;
  done: boolean;
}

function record({ values: initial }: SortInput): Frame<SharedBufferState>[] {
  const nums = initial.slice();
  const n = nums.length;
  const buffer: (number | null)[] = new Array<number | null>(n).fill(null);
  const frames: Frame<SharedBufferState>[] = [];
  let comparisons = 0;
  let writes = 0;
  let merges = 0;

  const emit = (
    type: string,
    note: string,
    caption: string,
    at: Partial<SharedBufferState>,
    tone?: 'good' | 'bad',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone ? { tone } : {}) },
      state: {
        values: nums.slice(),
        buffer: buffer.slice(),
        start: null,
        end: null,
        middle: null,
        left: null,
        right: null,
        write: null,
        copied: null,
        depth: 0,
        comparisons,
        writes,
        merges,
        done: false,
        ...at,
      },
    });

  emit(
    'INIT',
    `buffer[${n}]`,
    `Allocate buffer, ${n} slots, once. Every merge below writes into its own slice of this same buffer instead of making a new array. Then call sortRange(0, ${n}).`,
    {},
  );

  const list = (from: number, to: number) => nums.slice(from, to).join(', ');

  const sortRange = (start: number, end: number, depth: number) => {
    if (end - start <= 1) {
      emit(
        'BASE',
        `[${start}, ${end}) base`,
        `sortRange(${start}, ${end}) holds one value (${nums[start]}), which is already sorted — return.`,
        { start, end, depth },
      );
      return;
    }
    const middle = start + Math.floor((end - start) / 2);
    emit(
      'SPLIT',
      `middle=${middle}`,
      `sortRange(${start}, ${end}): middle = ${middle}. Sort the left half [${start}, ${middle}) first, then the right half [${middle}, ${end}).`,
      { start, end, middle, depth },
    );
    sortRange(start, middle, depth + 1);
    sortRange(middle, end, depth + 1);

    let left = start;
    let right = middle;
    let write = start;
    merges++;
    emit(
      'MERGE',
      `merge [${start}, ${end})`,
      `Both halves are sorted: [${list(start, middle)}] and [${list(middle, end)}]. Merge them into buffer[${start}..${end - 1}]: left = ${start}, right = ${middle}, write = ${start}.`,
      { start, end, middle, left, right, write, depth },
    );

    while (left < middle && right < end) {
      comparisons++;
      const a = nums[left]!;
      const b = nums[right]!;
      writes++;
      if (a <= b) {
        buffer[write] = a;
        left++;
        write++;
        emit(
          'TAKE_L',
          `buffer[${write - 1}]=${a}`,
          a === b
            ? `${a} = ${b}: a tie takes the left front, which keeps the sort stable, so buffer[${write - 1}] = ${a}.`
            : `${a} < ${b}, so the left front goes first: buffer[${write - 1}] = ${a}.`,
          { start, end, middle, left, right, write, depth },
        );
      } else {
        buffer[write] = b;
        right++;
        write++;
        emit(
          'TAKE_R',
          `buffer[${write - 1}]=${b}`,
          `${a} > ${b}, so the right front goes first: buffer[${write - 1}] = ${b}.`,
          { start, end, middle, left, right, write, depth },
        );
      }
    }
    while (left < middle) {
      const a = nums[left]!;
      buffer[write] = a;
      writes++;
      left++;
      write++;
      emit(
        'DRAIN_L',
        `buffer[${write - 1}]=${a}`,
        `The right half is used up, so the rest of the left half follows in order: buffer[${write - 1}] = ${a}.`,
        { start, end, middle, left, right, write, depth },
      );
    }
    while (right < end) {
      const b = nums[right]!;
      buffer[write] = b;
      writes++;
      right++;
      write++;
      emit(
        'DRAIN_R',
        `buffer[${write - 1}]=${b}`,
        `The left half is used up, so the rest of the right half follows in order: buffer[${write - 1}] = ${b}.`,
        { start, end, middle, left, right, write, depth },
      );
    }

    for (let k = start; k < end; k++) nums[k] = buffer[k]!;
    emit(
      'COPY',
      `copy [${start}, ${end})`,
      end - start === n
        ? `Copy buffer[${start}..${end - 1}] back into nums: [${list(start, end)}] — the whole array is one sorted run.`
        : `Copy buffer[${start}..${end - 1}] back into nums: [${list(start, end)}] is now one sorted run, and that buffer slice is free for the next merge.`,
      { start, end, copied: [start, end - 1], depth },
    );
  };

  sortRange(0, n, 1);

  emit(
    'DONE',
    'sorted ✓',
    `sortRange(0, ${n}) has returned: nums is sorted. All ${merges} merge${merges === 1 ? '' : 's'} reused the one ${n}-slot buffer.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SharedBufferState>) {
  const s = frame.state;
  const merging = s.write !== null;
  const tone = (i: number): BarTone => {
    if (s.done) return 'sorted';
    if (s.copied) return i >= s.copied[0] && i <= s.copied[1] ? 'swap' : 'idle';
    if (s.start === null || s.end === null || i < s.start || i >= s.end) return 'idle';
    const mid = s.middle ?? s.end;
    if (merging) {
      if ((i < mid && i < s.left!) || (i >= mid && i < s.right!)) return 'idle';
      if (i === s.left || i === s.right) return 'compare';
    }
    return i < mid ? 'pivot' : 'min';
  };
  const label = (i: number) => {
    const marks = merging
      ? [
          i === s.left && s.left! < s.middle! ? 'L' : '',
          i === s.right && s.right! < s.end! ? 'R' : '',
        ].join('')
      : i === s.middle
        ? 'M'
        : '';
    return marks ? `${i} ${marks}` : i;
  };
  const bufferTone = (k: number): string => {
    if (s.done) return '';
    if (merging && k >= s.start! && k < s.write!) return k === s.write! - 1 ? 'mid' : 'found';
    if (s.copied && k >= s.copied[0] && k <= s.copied[1]) return 'found';
    return s.buffer[k] === null ? '' : 'dead';
  };
  const pointers: ArrayPointer[] =
    merging && s.write! < s.end!
      ? [{ i: s.write!, label: 'w', tone: 'accent', place: 'above' }]
      : [];
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="call">
            <RailStat
              k="range"
              v={s.start !== null && s.end !== null ? `[${s.start}, ${s.end})` : '—'}
            />
            <RailStat k="depth" v={s.depth || '—'} />
          </RailGroup>
          <RailGroup label="buffer">
            <RailStat k="slots" v={s.buffer.length} tone="accent" />
            <RailStat k="allocs" v={1} />
            <RailStat k="merges" v={s.merges} />
          </RailGroup>
          <RailGroup label="ops">
            <RailStat k="cmps" v={s.comparisons} />
            <RailStat k="writes" v={s.writes} />
          </RailGroup>
          {s.done && <RailResult label="result" value="sorted ✓" tone="good" />}
        </>
      }
    >
      <ArrayBars values={s.values} tone={tone} label={label} />
      <VizHint>shared buffer · allocated once, reused by every merge</VizHint>
      <ArrayRow
        values={s.buffer.map((v) => (v === null ? '·' : v))}
        cellTone={bufferTone}
        pointers={pointers}
        windowRange={merging ? [s.start!, s.end! - 1] : null}
      />
    </VizStage>
  );
}

function Inspector(props: InspectorProps<SharedBufferState>) {
  return (
    <SortInspector
      {...props}
      metricLabel="buffer writes"
      metricValue={(s) => s.writes}
      hideSorted
      extra={(s) => (
        <>
          <VizStatRow
            k="range"
            v={s.start !== null && s.end !== null ? `[${s.start}, ${s.end})` : '—'}
          />
          <VizStatRow
            k="buffer"
            v={`[${s.buffer.map((v) => (v === null ? '·' : v)).join(', ')}]`}
          />
        </>
      )}
    />
  );
}

function isSorted(values: number[]): boolean {
  return values.every((v, i) => i === 0 || values[i - 1]! <= v);
}

export const manifestId = 'merge-sort';
export const approachId = 'top-down-shared-buffer';

export const simulator: AlternativeSimulator = {
  time: 'O(n log n)',
  space: 'O(n)',
  record,
  View,
  Inspector,
  verdict: (frames): Verdict => {
    const s = frames[frames.length - 1]?.state as SharedBufferState | undefined;
    return s && s.done && isSorted(s.values)
      ? { ok: true, label: 'sorted' }
      : { ok: false, label: 'not sorted' };
  },
};
