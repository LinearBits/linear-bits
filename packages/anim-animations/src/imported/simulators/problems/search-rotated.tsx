import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
  vizText,
} from '@linear-anim/runtime';

interface RotInput {
  values: number[];
  target: number;
}

interface RotState {
  values: number[];
  target: number;
  lo: number;
  hi: number;
  mid: number | null;
  found: number | null;
  dead: boolean[];
  done: boolean;
}

function record({ values, target }: RotInput): Frame<RotState>[] {
  const dead = new Array<boolean>(values.length).fill(false);
  let lo = 0;
  let hi = values.length - 1;
  let found: number | null = null;

  const { emit, frames } = createRecorder<RotState>(() => ({
    values: values,
    target: target,
    lo: lo,
    hi: hi,
    found: found,
    dead: dead.slice(),
    mid: null,
    done: false,
  }));
  const emitDone = (
    type: string,
    note: string,
    caption: string,
    partial: Partial<RotState>,
    tone?: 'good' | 'bad',
  ) => emit(type, note, caption, { ...partial, done: true }, tone);

  emit(
    'INIT',
    `lo=0 hi=${hi}`,
    `Search for ${target} in a sorted array that was rotated at an unknown pivot. At each step one half [lo..mid] or [mid..hi] is still in sorted order — decide which, and whether the target lies inside it.`,
    { mid: null },
  );

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    emit('MID', `mid=${mid}`, `Middle of the live window: mid=${mid}, value ${values[mid]}.`, {
      mid: mid,
    });
    if (values[mid] === target) {
      found = mid;
      emitDone(
        'FOUND',
        `found @${mid}`,
        `values[${mid}] = ${target}. Found at index ${mid}.`,
        { mid: mid },
        'good',
      );
      return frames;
    }
    if (values[lo]! <= values[mid]!) {
      // left half [lo..mid] is sorted
      if (values[lo]! <= target && target < values[mid]!) {
        for (let i = mid; i <= hi; i++) dead[i] = true;
        hi = mid - 1;
        emit(
          'LEFT',
          `hi=${hi}`,
          `[${lo}..${mid}] is sorted and ${values[lo]} ≤ ${target} < ${values[mid]}, so the target is in the left half. Set hi = ${hi}.`,
          { mid: mid },
        );
      } else {
        for (let i = lo; i <= mid; i++) dead[i] = true;
        lo = mid + 1;
        emit(
          'RIGHT',
          `lo=${lo}`,
          `The sorted left half ends at ${values[mid]} and doesn't contain ${target}, so search the right half. Set lo = ${lo}.`,
          { mid: mid },
        );
      }
    } else {
      // right half [mid..hi] is sorted
      if (values[mid]! < target && target <= values[hi]!) {
        for (let i = lo; i <= mid; i++) dead[i] = true;
        lo = mid + 1;
        emit(
          'RIGHT',
          `lo=${lo}`,
          `[${mid}..${hi}] is sorted and ${values[mid]} < ${target} ≤ ${values[hi]}, so the target is in the right half. Set lo = ${lo}.`,
          { mid: mid },
        );
      } else {
        const sortedEnd = hi;
        for (let i = mid; i <= hi; i++) dead[i] = true;
        hi = mid - 1;
        emit(
          'LEFT',
          `hi=${hi}`,
          `[${mid}..${sortedEnd}] is sorted but ${target} is outside it, so search the left half. Set hi = ${hi}.`,
          { mid: mid },
        );
      }
    }
  }

  emitDone(
    'MISS',
    'absent',
    `lo passed hi with no match — ${target} is not in the array. Return -1.`,
    { mid: null },
    'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<RotState>) {
  const s = frame.state;
  const live = s.lo <= s.hi;
  const pointers: ArrayPointer[] = [];
  if (s.mid !== null) pointers.push({ i: s.mid, label: 'mid', tone: 'warn', place: 'above' });
  if (live) {
    pointers.push({ i: s.lo, label: 'low', tone: 'accent', place: 'below' });
    pointers.push({ i: s.hi, label: 'high', tone: 'bad', place: 'below' });
  }
  const tone = (i: number) => {
    if (s.found === i) return 'found';
    if (s.mid === i) return 'mid';
    if (s.dead[i]) return 'dead';
    return '';
  };
  const resultValue = s.found !== null ? `index ${s.found}` : s.done ? '-1' : '…';
  const resultTone = s.found !== null ? 'good' : s.done ? 'bad' : 'accent';
  const rail = (
    <>
      <RailGroup label="window">
        <RailStat k="low" v={s.lo} tone="accent" />
        <RailStat k="high" v={s.hi} tone="bad" />
        <RailStat k="mid" v={s.mid ?? '—'} tone="warn" />
      </RailGroup>
      <RailResult label="result" value={resultValue} tone={resultTone} />
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className={cn(vizText.sm, 'text-ink3')}>
        rotated · target = <span className="font-mono text-ink">{s.target}</span>
      </div>
      <ArrayRow values={s.values} cellTone={tone} pointers={pointers} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<RotState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="target" v={s.target} />
      <VizStatRow k="low" v={s.lo} />
      <VizStatRow k="high" v={s.hi} />
      <VizStatRow k="mid" v={s.mid ?? '—'} />
      <VizStatRow
        k="result"
        v={s.found !== null ? `index ${s.found}` : s.done ? '-1 (absent)' : '…searching'}
      />
    </VizInspector>
  );
}

export const manifestId = 'imp-46-search-in-rotated-sorted-array';
export const title = 'Search in Rotated Sorted Array';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: 'r1',
      label: '[4,5,6,7,0,1,2], t=0',
      value: { values: [4, 5, 6, 7, 0, 1, 2], target: 0 },
    },
    {
      id: 'r2',
      label: '[4,5,6,7,0,1,2], t=3',
      value: { values: [4, 5, 6, 7, 0, 1, 2], target: 3 },
    },
    {
      id: 'r3',
      label: '[6,7,0,1,2,4,5], t=7',
      value: { values: [6, 7, 0, 1, 2, 4, 5], target: 7 },
      hint: 'Expected 1: the first probe reads 1, so the right half 1, 2, 4, 5 is the sorted one; 7 is outside it, the search turns left and finds 7 at index 1.',
    },
    {
      id: 'r4',
      label: '[3,1], t=1',
      value: { values: [3, 1], target: 1 },
      hint: 'Expected 1: mid = 0 and nums[0] <= nums[0], so the one-cell left half [3] is the sorted one; 1 is not in it, lo moves to 1 and finds it. A strict < test turns left instead and returns -1.',
    },
  ] satisfies SampleInput<RotInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RotState | undefined;
    return s && s.found !== null
      ? { ok: true, label: `index ${s.found}` }
      : { ok: false, label: '-1 (absent)' };
  },
};
