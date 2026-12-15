import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';

interface ApInput {
  values: number[];
}

interface ApState {
  values: number[];
  diff: number;
  lo: number;
  hi: number;
  mid: number | null;
  expected: number | null;
  result: number | null;
  dead: boolean[];
  done: boolean;
}

function record({ values }: ApInput): Frame<ApState>[] {
  const n = values.length;
  const dead = new Array<boolean>(n).fill(false);
  const diff = (values[n - 1]! - values[0]!) / n;
  let lo = 0;
  let hi = n - 1;

  const { emit, frames } = createRecorder<ApState>(() => ({
    values: values,
    diff: diff,
    lo: lo,
    hi: hi,
    dead: dead.slice(),
    mid: null,
    expected: null,
    result: null,
    done: false,
  }));
  const emitDone = (
    type: string,
    note: string,
    caption: string,
    partial: Partial<ApState>,
    tone?: 'good' | 'bad',
  ) => emit(type, note, caption, { ...partial, done: true }, tone);

  // Show negatives with a real minus sign, and wrapped in parentheses where they multiply.
  const num = (x: number) => (x < 0 ? `−${-x}` : `${x}`);
  const factor = (x: number) => (x < 0 ? `(${num(x)})` : num(x));
  const first = values[0]!;

  emit(
    'INIT',
    `d=${diff}`,
    `The complete progression would step by d = (${num(values[n - 1]!)} − ${factor(first)}) / ${n} = ${num(diff)}. Cell i should hold ${num(first)} + i·${factor(diff)}. Binary-search the first index whose value has slipped off that expected line — the gap sits just before it.`,
    { mid: null, expected: null, result: null },
  );

  while (lo <= hi) {
    const mid = lo + ((hi - lo) >> 1);
    const expected = values[0]! + mid * diff;
    if (values[mid] === expected) {
      // progression still intact up to mid → the break is to the right
      for (let i = lo; i <= mid; i++) dead[i] = true;
      lo = mid + 1;
      emit(
        'RIGHT',
        `lo=${lo}`,
        diff === 0
          ? `arr[${mid}] = ${values[mid]} matches the expected ${expected} — with d = 0 every cell does — so the search keeps moving right: set lo = ${lo}.`
          : `arr[${mid}] = ${values[mid]} matches the expected ${expected}, so every term up to index ${mid} is on the line. The missing term is further right: set lo = ${lo}.`,
        { mid: mid, expected: expected, result: null },
      );
    } else {
      // arr[mid] is already shifted → the break is at or before mid
      for (let i = mid; i <= hi; i++) dead[i] = true;
      hi = mid - 1;
      emit(
        'LEFT',
        `hi=${hi}`,
        `arr[${mid}] = ${values[mid]} but the line expects ${expected}, so the gap is at or before index ${mid}. Set hi = ${hi}.`,
        { mid: mid, expected: expected, result: null },
      );
    }
  }

  const result = first + lo * diff;
  emitDone(
    'DONE',
    `missing=${result}`,
    lo === n
      ? `No cell ever left the line — d = 0, so every term equals ${num(first)} — and lo ran past the last index to ${lo}. The missing term is ${num(first)} + ${lo}·0 = ${num(result)}.`
      : `lo settled at index ${lo}: the first slot whose value drifted off the line. The missing term is ${num(first)} + ${lo}·${factor(diff)} = ${num(result)}.`,
    { mid: null, expected: null, result: result },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<ApState>) {
  const s = frame.state;
  const live = s.lo <= s.hi;
  const pointers: ArrayPointer[] = [];
  if (s.mid !== null) pointers.push({ i: s.mid, label: 'mid', tone: 'warn', place: 'above' });
  if (live) {
    pointers.push({ i: s.lo, label: 'low', tone: 'accent', place: 'below' });
    pointers.push({ i: s.hi, label: 'high', tone: 'bad', place: 'below' });
  }
  const tone = (i: number) => {
    if (s.mid === i) return 'mid';
    if (s.dead[i]) return 'dead';
    return '';
  };
  const rail = (
    <>
      <RailGroup label="search">
        <RailStat k="d" v={s.diff} />
        <RailStat k="low" v={s.lo} tone="accent" />
        <RailStat k="high" v={s.hi} tone="bad" />
        <RailStat k="mid" v={s.mid ?? '—'} tone="warn" />
        <RailStat k="exp" v={s.expected ?? '—'} />
      </RailGroup>
      {s.result !== null && <RailResult label="missing" value={s.result} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <ArrayRow values={s.values} cellTone={tone} pointers={pointers} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<ApState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="diff" v={s.diff} />
      <VizStatRow k="low" v={s.lo} />
      <VizStatRow k="high" v={s.hi} />
      <VizStatRow k="mid" v={s.mid ?? '—'} />
      <VizStatRow k="arr[mid]" v={s.mid !== null ? s.values[s.mid] : '—'} />
      <VizStatRow k="expected" v={s.expected ?? '—'} />
      <VizStatRow k="missing" v={s.result ?? '…searching'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-51-missing-number-in-arithmetic-progression';
export const title = 'Missing Number in Arithmetic Progression';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'ap1', label: '[5,7,11,13] (d=2)', value: { values: [5, 7, 11, 13] } },
    { id: 'ap2', label: '[15,13,12] (d=-1)', value: { values: [15, 13, 12] } },
    {
      id: 'ap3',
      label: '[10,20,30,50,60] (d=10)',
      value: { values: [10, 20, 30, 50, 60] },
      hint: 'missing = 40: with one term gone, the ends 10 and 60 are five steps apart, so d = (60 − 10) / 5 = 10 and index 3 is the first cell off the line. Dividing by 4 instead gives d = 12 and the wrong answer 22.',
    },
    {
      id: 'ap4',
      label: '[7,7,7] (d=0)',
      value: { values: [7, 7, 7] },
      hint: 'missing = 7: d = (7 − 7) / 3 = 0, so every cell sits on the line, lo runs past the end to 3, and the answer is 7 + 3·0 = 7.',
    },
  ] satisfies SampleInput<ApInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ApState | undefined;
    return s && s.result !== null
      ? { ok: true, label: `missing = ${s.result}` }
      : { ok: false, label: '—' };
  },
};
