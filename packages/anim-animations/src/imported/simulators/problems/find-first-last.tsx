import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createRecorder } from '@linear-anim/runtime';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

interface FllInput {
  values: number[];
  target: number;
}

type Phase = 'first' | 'last';

interface FllState {
  values: number[];
  target: number;
  phase: Phase;
  lo: number;
  hi: number;
  mid: number | null;
  dead: boolean[];
  first: number | null;
  last: number | null;
  done: boolean;
}

function record({ values, target }: FllInput): Frame<FllState>[] {
  const n = values.length;
  const dead = new Array<boolean>(n).fill(false);
  let phase: Phase = 'first';
  let lo = 0;
  let hi = n - 1;
  let first: number | null = null;
  let last: number | null = null;

  const { emit, frames } = createRecorder<FllState>(() => ({
    values,
    target,
    phase,
    lo,
    hi,
    mid: null,
    dead: dead.slice(),
    first,
    last,
    done: false,
  }));

  if (n === 0) {
    emit(
      'INIT',
      `target=${target}`,
      'The first search finds the leftmost index at least the target. The second finds the first index past it. Both read values[mid], so the length is checked first.',
      { mid: null },
    );
    emit(
      'MISS',
      `empty`,
      `The array is empty, so ${target} cannot occur. Return [-1, -1] before any search reads values[0].`,
      { mid: null, done: true },
      'bad',
    );
    return frames;
  }

  emit(
    'INIT',
    `target=${target}`,
    'The first search finds the leftmost index at least the target. The second finds the first index past it, and the last position is one before that.',
    { mid: null },
  );

  // ---- Phase 1: lower bound — leftmost index whose value == target ----
  emit(
    'FIRST',
    `search lower bound`,
    `Phase 1 — find the first index whose value is ≥ ${target} (the FIRST position of ${target}, if it occurs) in [0, ${n - 1}]. Whenever values[mid] ≥ ${target}, mid could be it, so hi = mid; otherwise lo = mid + 1.`,
    { mid: null },
  );
  lo = 0;
  hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    emit('MID', `mid=${mid}`, `Lower-bound search: mid=${mid}, value ${values[mid]}.`, { mid });
    if (values[mid]! < target) {
      for (let i = lo; i <= mid; i++) dead[i] = true;
      lo = mid + 1;
      emit(
        'RIGHT',
        `lo=${lo}`,
        `values[${mid}] = ${values[mid]} < ${target}, so the first ${target} (if any) is strictly to the right. Set lo = ${lo}.`,
        { mid },
      );
    } else {
      for (let i = mid + 1; i <= hi; i++) dead[i] = true;
      hi = mid;
      emit(
        'LEFT',
        `hi=${hi}`,
        `values[${mid}] = ${values[mid]} ≥ ${target}, so index ${mid} could be the first one — keep it and discard everything to the right. Set hi = ${hi}.`,
        { mid },
      );
    }
  }
  if (values[lo] === target) {
    first = lo;
    emit(
      'FOUND',
      `first=${first}`,
      `Converged at index ${lo} with value ${values[lo]} = ${target}. The FIRST position is ${first}.`,
      { mid: lo },
    );
  } else {
    emit(
      'MISS',
      `absent`,
      `Converged at index ${lo} with value ${values[lo]} ≠ ${target}. The target ${target} is not in the array, so the answer is [-1, -1].`,
      { mid: lo, done: true },
      'bad',
    );
    return frames;
  }

  // ---- Phase 2: upper bound — first index whose value is > target, over [0, n) ----
  phase = 'last';
  dead.fill(false);
  lo = 0;
  hi = n;
  emit(
    'LAST',
    `search upper bound`,
    `Phase 2 — find the first index whose value is > ${target}, over the half-open range [0, ${n}): it may be ${n}, one past the end. Whenever values[mid] ≤ ${target}, mid cannot be it, so lo = mid + 1; otherwise mid could be it, so hi = mid.`,
    { phase: 'last', mid: null },
  );
  while (lo < hi) {
    const mid = lo + ((hi - lo) >> 1);
    emit('MID', `mid=${mid}`, `Upper-bound search: mid=${mid}, value ${values[mid]}.`, { mid });
    if (values[mid]! <= target) {
      for (let i = lo; i <= mid; i++) dead[i] = true;
      lo = mid + 1;
      emit(
        'RIGHT',
        `lo=${lo}`,
        `values[${mid}] = ${values[mid]} ≤ ${target}, so the first value above ${target} is strictly to the right. Set lo = ${lo}.`,
        { mid },
      );
    } else {
      for (let i = mid + 1; i < hi; i++) dead[i] = true;
      hi = mid;
      emit(
        'LEFT',
        `hi=${hi}`,
        `values[${mid}] = ${values[mid]} > ${target}, so index ${mid} could be the first value above ${target} — keep it and discard everything to its right. Set hi = ${hi}.`,
        { mid },
      );
    }
  }
  last = lo - 1;
  emit(
    'DONE',
    `[${first}, ${last}]`,
    lo === n
      ? `The range closed at index ${lo}, one past the end: no value exceeds ${target}. The last ${target} is therefore index ${last}. Final answer: [${first}, ${last}].`
      : `The range closed at index ${lo}, the first value above ${target} (${values[lo]}), so the last ${target} sits one step left, at index ${last}. Final answer: [${first}, ${last}].`,
    { mid: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<FllState>) {
  const s = frame.state;
  const live = s.lo <= s.hi && !s.done;
  const pointers: ArrayPointer[] = [];
  if (s.mid !== null) pointers.push({ i: s.mid, label: 'mid', tone: 'warn', place: 'above' });
  if (live || s.done) {
    // `hi` may sit one past the end (upper-bound search); only cells get markers.
    const onCell = (i: number) => i >= 0 && i < s.values.length;
    if (onCell(s.lo)) pointers.push({ i: s.lo, label: 'low', tone: 'accent', place: 'below' });
    if (onCell(s.hi)) pointers.push({ i: s.hi, label: 'high', tone: 'bad', place: 'below' });
  }
  const tone = (i: number) => {
    if (
      s.done &&
      s.phase === 'last' &&
      s.first !== null &&
      s.last !== null &&
      i >= s.first &&
      i <= s.last
    )
      return 'found';
    if (s.phase === 'last' && s.first === i) return 'found';
    if (s.mid === i) return 'mid';
    if (s.dead[i]) return 'dead';
    return '';
  };
  const result =
    s.first === null ? '[-1, -1]' : s.last === null ? `[${s.first}, …]` : `[${s.first}, ${s.last}]`;
  const resultTone = s.done ? (s.last !== null ? 'good' : 'bad') : 'accent';
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="range">
            <RailStat k="low" v={s.lo} tone="accent" />
            <RailStat k="high" v={s.hi} tone="bad" />
            <RailStat k="mid" v={s.mid ?? '—'} tone="warn" />
          </RailGroup>
          <RailGroup label="phase">
            <RailStat k="phase" v={s.phase === 'first' ? 'lower' : 'upper'} />
            <RailStat k="target" v={s.target} />
          </RailGroup>
          <RailGroup label="bounds">
            <RailStat k="first" v={s.first ?? '—'} tone={s.first !== null ? 'good' : undefined} />
            <RailStat k="last" v={s.last ?? '—'} tone={s.last !== null ? 'good' : undefined} />
          </RailGroup>
          <RailResult label="answer" value={result} tone={resultTone} />
        </>
      }
    >
      <ArrayRow values={s.values} cellTone={tone} pointers={pointers} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<FllState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const result =
    s.first === null
      ? '[-1, -1]'
      : s.last === null
        ? `first ${s.first}, last …`
        : `[${s.first}, ${s.last}]`;
  return (
    <VizInspector>
      <VizStatRow k="target" v={s.target} />
      <VizStatRow k="phase" v={s.phase === 'first' ? 'lower bound' : 'upper bound'} />
      <VizStatRow k="low" v={s.lo} />
      <VizStatRow k="high" v={s.hi} />
      <VizStatRow k="mid" v={s.mid ?? '—'} />
      <VizStatRow k="first" v={s.first ?? '—'} />
      <VizStatRow k="last" v={s.last ?? '—'} />
      <VizStatRow k="result" v={result} />
    </VizInspector>
  );
}

export const manifestId = 'imp-53-find-first-and-last-position-of-element-in-sorte';
export const title = 'Find First and Last Position of Element in Sorted Array';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'f1', label: '[5,7,7,8,8,10], t=8', value: { values: [5, 7, 7, 8, 8, 10], target: 8 } },
    { id: 'f2', label: '[5,7,7,8,8,10], t=6', value: { values: [5, 7, 7, 8, 8, 10], target: 6 } },
    {
      id: 'f3',
      label: '[5,7,7,8,8,10], t=10',
      value: { values: [5, 7, 7, 8, 8, 10], target: 10 },
      hint: '[5, 5]: 10 is the last element, so nothing is above it and the upper-bound search must be allowed to stop at n = 6. Capping it at n − 1 stops at 5 and prints [5, 4].',
    },
    {
      id: 'f4',
      label: '[], t=0',
      value: { values: [], target: 0 },
      hint: '[-1, -1]: an empty array holds nothing, and a search that reads values[0] before checking the length crashes.',
    },
  ] satisfies SampleInput<FllInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FllState | undefined;
    if (s && s.first !== null && s.last !== null)
      return { ok: true, label: `[${s.first}, ${s.last}]` };
    return { ok: false, label: '[-1, -1]' };
  },
};
