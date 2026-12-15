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

interface MinMaxState {
  values: number[];
  left: number | null;
  right: number | null;
  index: number | null;
  minimum: number | null;
  maximum: number | null;
  /** Swap just made this step (both ends may be the same slot). */
  swap: [number, number] | null;
  /** Slots [0, lockedLeft) and (lockedRight, n-1] hold their final values. */
  lockedLeft: number;
  lockedRight: number;
  passes: number;
  comparisons: number;
  swaps: number;
  done: boolean;
}

function record({ values: initial }: SortInput): Frame<MinMaxState>[] {
  const nums = initial.slice();
  const n = nums.length;
  const frames: Frame<MinMaxState>[] = [];
  let lockedLeft = 0;
  let lockedRight = n - 1;
  let passes = 0;
  let comparisons = 0;
  let swaps = 0;

  const emit = (
    type: string,
    note: string,
    caption: string,
    at: Partial<MinMaxState>,
    tone?: 'good' | 'bad',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone ? { tone } : {}) },
      state: {
        values: nums.slice(),
        left: null,
        right: null,
        index: null,
        minimum: null,
        maximum: null,
        swap: null,
        lockedLeft,
        lockedRight,
        passes,
        comparisons,
        swaps,
        done: false,
        ...at,
      },
    });

  emit(
    'INIT',
    `left=0, right=${n - 1}`,
    `Bidirectional selection: left = 0 and right = ${n - 1}. Each pass finds both the smallest and the largest value between them, so two slots lock per pass instead of one.`,
    { left: 0, right: n - 1 },
  );

  let left = 0;
  let right = n - 1;
  for (; left < right; left++, right--) {
    passes++;
    let minimum = left;
    let maximum = left;
    emit(
      'PASS',
      `min=max=${left}`,
      `Pass ${passes} over [${left}, ${right}]: start with both minimum and maximum at index ${left} (value ${nums[left]}).`,
      { left, right, minimum, maximum },
    );
    for (let index = left + 1; index <= right; index++) {
      comparisons++;
      const value = nums[index]!;
      if (value < nums[minimum]!) {
        const old = nums[minimum]!;
        minimum = index;
        emit(
          'NEW_MIN',
          `min=${index}`,
          `${value} at index ${index} is smaller than the minimum so far (${old}), so minimum = ${index}.`,
          { left, right, index, minimum, maximum },
        );
      } else {
        emit(
          'CMP_MIN',
          `${value} ≥ ${nums[minimum]}`,
          `Is ${value} at index ${index} smaller than the minimum ${nums[minimum]}? No — minimum stays at ${minimum}.`,
          { left, right, index, minimum, maximum },
        );
      }
      comparisons++;
      if (value > nums[maximum]!) {
        const old = nums[maximum]!;
        maximum = index;
        emit(
          'NEW_MAX',
          `max=${index}`,
          `Second test for index ${index}: ${value} is larger than the maximum so far (${old}), so maximum = ${index}.`,
          { left, right, index, minimum, maximum },
        );
      } else {
        emit(
          'CMP_MAX',
          `${value} ≤ ${nums[maximum]}`,
          `Second test for index ${index}: is ${value} larger than the maximum ${nums[maximum]}? No — maximum stays at ${maximum}.`,
          { left, right, index, minimum, maximum },
        );
      }
    }

    const minValue = nums[minimum]!;
    if (minimum !== left) {
      nums[minimum] = nums[left]!;
      nums[left] = minValue;
      swaps++;
    }
    lockedLeft = left + 1;
    emit(
      'SWAP_MIN',
      minimum === left ? `${minValue} stays` : `swap ${left}↔${minimum}`,
      minimum === left
        ? `The minimum ${minValue} is already at index ${left}; the swap leaves it there. Index ${left} is final.`
        : `Swap the minimum ${minValue} from index ${minimum} into index ${left}. Index ${left} is final.`,
      { left, right, minimum: left, maximum, swap: [left, minimum] },
    );

    if (maximum === left) {
      maximum = minimum;
      emit(
        'REPAIR',
        `max=${maximum}`,
        `The maximum used to sit at index ${left}, and that swap just moved it to index ${minimum}. Point maximum at ${minimum} before the second swap.`,
        { left, right, maximum },
      );
    }

    const maxValue = nums[maximum]!;
    if (maximum !== right) {
      nums[maximum] = nums[right]!;
      nums[right] = maxValue;
      swaps++;
    }
    lockedRight = right - 1;
    emit(
      'SWAP_MAX',
      maximum === right ? `${maxValue} stays` : `swap ${right}↔${maximum}`,
      maximum === right
        ? `The maximum ${maxValue} is already at index ${right}; the swap leaves it there. Index ${right} is final.`
        : `Swap the maximum ${maxValue} from index ${maximum} into index ${right}. Index ${right} is final.`,
      { left, right, maximum: right, swap: [right, maximum] },
    );

    if (left + 1 < right - 1) {
      emit(
        'NARROW',
        `left=${left + 1}, right=${right - 1}`,
        `Both ends are locked. Step left to ${left + 1} and right to ${right - 1}; the unsorted middle shrinks by two.`,
        { left: left + 1, right: right - 1 },
      );
    }
  }

  lockedLeft = n;
  lockedRight = -1;
  emit(
    'DONE',
    'sorted ✓',
    left === right
      ? `left = right = ${left}: the single middle value is the only one left, so it is already in place. Sorted in ${passes} pass${passes === 1 ? '' : 'es'}.`
      : `left (${left}) has crossed right (${right}), so the loop ends: every slot is locked. Sorted in ${passes} pass${passes === 1 ? '' : 'es'}.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<MinMaxState>) {
  const s = frame.state;
  const tone = (i: number): BarTone => {
    if (s.done || i < s.lockedLeft || i > s.lockedRight) {
      return s.swap && (s.swap[0] === i || s.swap[1] === i) ? 'swap' : 'sorted';
    }
    if (s.swap && (s.swap[0] === i || s.swap[1] === i)) return 'swap';
    if (i === s.minimum) return 'min';
    if (i === s.maximum) return 'pivot';
    if (i === s.index) return 'compare';
    return 'idle';
  };
  const label = (i: number) => {
    const marks = [i === s.left ? 'L' : '', i === s.right ? 'R' : ''].join('');
    return marks ? `${i} ${marks}` : i;
  };
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="pass">
            <RailStat k="pass" v={s.passes} />
            <RailStat k="min@" v={s.minimum ?? '—'} tone="accent" />
            <RailStat k="max@" v={s.maximum ?? '—'} tone="warn" />
            <RailStat
              k="locked"
              v={Math.min(s.values.length, s.lockedLeft + (s.values.length - 1 - s.lockedRight))}
              tone={s.lockedLeft > 0 ? 'good' : undefined}
            />
          </RailGroup>
          <RailGroup label="stats">
            <RailStat k="cmps" v={s.comparisons} />
            <RailStat k="swaps" v={s.swaps} />
          </RailGroup>
          {s.done && <RailResult label="result" value="sorted ✓" tone="good" />}
        </>
      }
    >
      <ArrayBars values={s.values} tone={tone} label={label} />
    </VizStage>
  );
}

function Inspector(props: InspectorProps<MinMaxState>) {
  return (
    <SortInspector
      {...props}
      sortedLabel="locked ends"
      sortedValue={(s) => (s.done ? 'all' : `[0, ${s.lockedLeft}) + (${s.lockedRight}, end]`)}
      extra={(s) => (
        <>
          <VizStatRow k="minimum" v={s.minimum ?? '—'} />
          <VizStatRow k="maximum" v={s.maximum ?? '—'} />
        </>
      )}
    />
  );
}

function isSorted(values: number[]): boolean {
  return values.every((v, i) => i === 0 || values[i - 1]! <= v);
}

export const manifestId = 'selection-sort';
export const approachId = 'bidirectional-min-max-selection';

export const simulator: AlternativeSimulator = {
  time: 'O(n²)',
  space: 'O(1)',
  record,
  View,
  Inspector,
  verdict: (frames): Verdict => {
    const s = frames[frames.length - 1]?.state as MinMaxState | undefined;
    return s && s.done && isSorted(s.values)
      ? { ok: true, label: 'sorted' }
      : { ok: false, label: 'not sorted' };
  },
};
