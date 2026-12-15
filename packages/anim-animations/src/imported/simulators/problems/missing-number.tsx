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

interface MissInput {
  nums: number[];
}

interface MissState {
  values: number[];
  index: number | null;
  expectedTotal: number;
  remaining: number;
  result: number | null;
  done: boolean;
}

function record({ nums }: MissInput): Frame<MissState>[] {
  const values = nums.slice();
  const expectedTotal = (values.length * (values.length + 1)) / 2;
  let remaining = expectedTotal;
  let result: number | null = null;

  const { emit, frames } = createRecorder<MissState>(() => ({
    values,
    index: null,
    expectedTotal,
    remaining,
    result,
    done: false,
  }));

  emit(
    'TOTAL',
    `total=${expectedTotal}`,
    `An array of length n = ${values.length} holds all but one of the ${values.length + 1} numbers 0 through ${values.length}. Their Gauss total is n(n+1)/2 = ${values.length}×${values.length + 1}/2 = ${expectedTotal}.`,
  );

  for (let index = 0; index < values.length; index++) {
    const value = values[index]!;
    const before = remaining;
    remaining -= value;
    emit(
      'SUBTRACT',
      `${before}-${value}=${remaining}`,
      `Subtract nums[${index}] = ${value} from the remaining total: ${before} - ${value} = ${remaining}.`,
      { index },
    );
  }

  result = remaining;
  emit(
    'DONE',
    `missing ${result}`,
    `Every present value has been removed from the full 0..n total, so the remainder ${result} is the missing number.`,
    { index: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<MissState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.index !== null && !s.done) {
    pointers.push({ i: s.index, label: 'subtract', tone: 'warn', place: 'above' });
  }
  const tone = (i: number) => {
    if (s.done || (s.index !== null && i < s.index)) return 'dead';
    return s.index === i ? 'mid' : '';
  };
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="Gauss subtraction">
            <RailStat k="0..n total" v={s.expectedTotal} tone="accent" />
            <RailStat k="remaining" v={s.remaining} tone={s.done ? 'good' : 'warn'} />
            <RailStat k="index" v={s.index ?? '—'} />
          </RailGroup>
          <RailResult label="missing" value={s.result ?? '…'} tone={s.done ? 'good' : 'accent'} />
        </>
      }
    >
      <ArrayRow values={s.values} cellTone={tone} pointers={pointers} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<MissState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="input" v={`[${s.values.join(',')}]`} />
      <VizStatRow k="n" v={s.values.length} />
      <VizStatRow k="0..n total" v={s.expectedTotal} />
      <VizStatRow k="index" v={s.index ?? '—'} />
      <VizStatRow k="value" v={s.index !== null ? s.values[s.index] : '—'} />
      <VizStatRow k="remaining" v={s.remaining} />
      <VizStatRow k="result" v={s.result !== null ? s.result : '…subtracting'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-52-missing-number';
export const title = 'Missing Number';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'm1', label: '[3,0,1]', value: { nums: [3, 0, 1] } },
    { id: 'm2', label: '[0,1]', value: { nums: [0, 1] } },
    { id: 'm3', label: '[9,6,4,2,3,5,7,0,1]', value: { nums: [9, 6, 4, 2, 3, 5, 7, 0, 1] } },
    {
      id: 'm4',
      label: '[1]',
      value: { nums: [1] },
      hint: 'missing 0: with n = 1 the full total 0 + 1 = 1 minus the lone value 1 leaves 0. Zero is a real answer — a scan that only looks for a gap between sorted neighbors and otherwise answers n returns 1 here.',
    },
  ] satisfies SampleInput<MissInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MissState | undefined;
    return s && s.result !== null
      ? { ok: true, label: `missing ${s.result}` }
      : { ok: false, label: '—' };
  },
};
