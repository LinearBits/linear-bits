import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SortInput,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayBars, type BarTone } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizEmpty,
  VizInspector,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../imported/simulators/types';

interface ShakerState {
  values: number[];
  /** Unsorted span is [left, right]; everything outside it is final. */
  left: number;
  right: number;
  compare: [number, number] | null;
  swap: [number, number] | null;
  comparisons: number;
  swaps: number;
  round: number;
  /** Did this round (both sweeps) swap anything yet? */
  swapped: boolean;
  dir: 'up' | 'down' | null;
  done: boolean;
}

function record({ values: initial }: SortInput): Frame<ShakerState>[] {
  const nums = initial.slice();
  const n = nums.length;
  let left = 0;
  let right = n - 1;
  let comparisons = 0;
  let swaps = 0;
  let round = 0;
  let swapped = false;
  const { emit, frames } = createPrepRecorder<ShakerState>(() => ({
    values: nums.slice(),
    left,
    right,
    compare: null,
    swap: null,
    comparisons,
    swaps,
    round,
    swapped,
    dir: null,
    done: false,
  }));

  emit(
    'INIT',
    `[${left}, ${right}]`,
    `left = ${left}, right = ${right} bound the unsorted span. Each round sweeps up (the largest value bubbles to right) and then back down (the smallest sinks to left), so both ends lock.`,
  );

  while (left < right) {
    round += 1;
    swapped = false;
    for (let index = left; index < right; index++) {
      comparisons += 1;
      const a = nums[index]!;
      const b = nums[index + 1]!;
      if (a > b) {
        emit(
          'CMP_UP',
          `${a} > ${b}`,
          `Sweep up: compare nums[${index}] = ${a} with nums[${index + 1}] = ${b}. ${a} is bigger, so they are out of order.`,
          { compare: [index, index + 1], dir: 'up' },
        );
        nums[index] = b;
        nums[index + 1] = a;
        swaps += 1;
        swapped = true;
        emit(
          'SWAP_UP',
          `swap ${index}↔${index + 1}`,
          `Swap them: ${a} moves up to index ${index + 1}, and this round has now swapped.`,
          { values: nums.slice(), swap: [index, index + 1], dir: 'up' },
        );
      } else {
        emit(
          'CMP_UP',
          `${a} ≤ ${b}`,
          `Sweep up: compare nums[${index}] = ${a} with nums[${index + 1}] = ${b}. Already in order, so move on.`,
          { compare: [index, index + 1], dir: 'up' },
        );
      }
    }
    right -= 1;
    emit(
      'LOCK_RIGHT',
      `right → ${right}`,
      `Sweep up done: nums[${right + 1}] = ${nums[right + 1]} is the largest of the span and is now final. Shrink right to ${right}.`,
      { dir: 'up' },
    );
    for (let index = right; index > left; index--) {
      comparisons += 1;
      const a = nums[index - 1]!;
      const b = nums[index]!;
      if (a > b) {
        emit(
          'CMP_DOWN',
          `${a} > ${b}`,
          `Sweep down: compare nums[${index - 1}] = ${a} with nums[${index}] = ${b}. ${a} is bigger, so they are out of order.`,
          { compare: [index - 1, index], dir: 'down' },
        );
        nums[index - 1] = b;
        nums[index] = a;
        swaps += 1;
        swapped = true;
        emit(
          'SWAP_DOWN',
          `swap ${index - 1}↔${index}`,
          `Swap them: ${b} sinks down to index ${index - 1}, and this round has now swapped.`,
          { values: nums.slice(), swap: [index - 1, index], dir: 'down' },
        );
      } else {
        emit(
          'CMP_DOWN',
          `${a} ≤ ${b}`,
          `Sweep down: compare nums[${index - 1}] = ${a} with nums[${index}] = ${b}. Already in order, so move on.`,
          { compare: [index - 1, index], dir: 'down' },
        );
      }
    }
    left += 1;
    emit(
      'LOCK_LEFT',
      `left → ${left}`,
      `Sweep down done: nums[${left - 1}] = ${nums[left - 1]} is the smallest of the span and is now final. Move left to ${left}.`,
      { dir: 'down' },
    );
    if (!swapped) {
      emit(
        'DONE',
        'sorted ✓',
        `Round ${round} made no swap in either direction, so the array is already sorted: return early.`,
        { done: true },
        'good',
      );
      return frames;
    }
  }

  emit(
    'DONE',
    'sorted ✓',
    n < 2
      ? 'A single value is already sorted: left = 0 is not below right, so the loop never runs.'
      : `left = ${left} is no longer below right = ${right}, so the unsorted span is empty after ${round} round${round === 1 ? '' : 's'}: the array is sorted.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<ShakerState>) {
  const s = frame.state;
  const tone = (i: number): BarTone => {
    if (s.done) return 'sorted';
    if (s.swap && (s.swap[0] === i || s.swap[1] === i)) return 'swap';
    if (s.compare && (s.compare[0] === i || s.compare[1] === i)) return 'compare';
    if (i < s.left || i > s.right) return 'sorted';
    return 'idle';
  };
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="ops">
            <RailStat k="cmp" v={s.comparisons} />
            <RailStat k="swaps" v={s.swaps} />
          </RailGroup>
          <RailGroup label="round">
            <RailStat k="round" v={s.round || '—'} />
            <RailStat
              k="sweep"
              v={s.dir === 'up' ? 'up →' : s.dir === 'down' ? '← down' : '—'}
              tone="accent"
            />
            <RailStat k="span" v={s.done ? '∅' : `[${s.left}, ${s.right}]`} />
            <RailStat k="swapped" v={s.round ? (s.swapped ? 'yes' : 'no') : '—'} />
          </RailGroup>
          {s.done && <RailResult label="result" value="sorted ✓" tone="good" />}
        </>
      }
    >
      <ArrayBars values={s.values} tone={tone} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<ShakerState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="values" v={s.values.join(', ')} />
      <VizStatRow k="left / right" v={`${s.left} / ${s.right}`} />
      <VizStatRow k="round" v={s.round} />
      <VizStatRow k="comparisons" v={s.comparisons} />
      <VizStatRow k="swaps" v={s.swaps} />
    </VizInspector>
  );
}

export const manifestId = 'bubble-sort';
export const approachId = 'cocktail-shaker-passes';

export const simulator: AlternativeSimulator = {
  time: 'O(n²)',
  space: 'O(1)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ShakerState | undefined;
    const sorted = !!s && s.values.every((v, i) => i === 0 || s.values[i - 1]! <= v);
    return { ok: sorted, label: sorted ? 'sorted' : 'unsorted' };
  },
};
