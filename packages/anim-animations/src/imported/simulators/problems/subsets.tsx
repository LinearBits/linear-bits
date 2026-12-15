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
  RailStack,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';

interface SubsetsInput {
  nums: number[];
}

interface SubsetsState {
  nums: number[];
  cur: number[]; // the subset being built (a path through the value pool)
  pick: number | null; // index of the value just included
  results: number[][];
  done: boolean;
}

function record({ nums }: SubsetsInput): Frame<SubsetsState>[] {
  const cur: number[] = [];
  const results: number[][] = [];

  const { emit, frames } = createRecorder<SubsetsState>(() => ({
    nums: nums.slice(),
    cur: cur.slice(),
    results: results.map((r) => r.slice()),
    pick: null,
    done: false,
  }));

  const fmt = (xs: number[]) => `[${xs.join(', ')}]`;

  emit(
    'INIT',
    `2^${nums.length} subsets`,
    `Record a copy of the path first. Include each later element, recurse, and undo it.`,
    { pick: null },
  );

  const btSubsets = (idx: number) => {
    results.push(cur.slice());
    emit(
      'RECORD',
      `+${fmt(cur)}`,
      `Every call records its path first — add the subset ${fmt(cur)} (${results.length} so far).`,
      { pick: null },
      'good',
    );
    for (let i = idx; i < nums.length; i++) {
      cur.push(nums[i]!);
      emit(
        'CHOOSE',
        `pick ${nums[i]}`,
        `Include nums[${i}] = ${nums[i]} and recurse on indices past ${i}. cur = ${fmt(cur)}.`,
        { pick: i },
      );
      btSubsets(i + 1);
      cur.pop();
      emit(
        'BACKTRACK',
        `undo ${nums[i]}`,
        i + 1 < nums.length
          ? `Backtrack: drop nums[${i}] = ${nums[i]} so nums[${i + 1}] = ${nums[i + 1]} can take its place next. cur = ${fmt(cur)}.`
          : `Backtrack: drop nums[${i}] = ${nums[i]}; no later element is left at this level, so this call returns. cur = ${fmt(cur)}.`,
        { pick: i },
      );
    }
  };

  btSubsets(0);
  emit(
    'DONE',
    `${results.length} subsets`,
    `All include/skip branches explored — ${results.length} subsets of ${fmt(nums)}.`,
    { pick: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SubsetsState>) {
  const s = frame.state;
  const inCur = new Set(s.cur);
  const pointers: ArrayPointer[] = [];
  if (s.pick !== null) pointers.push({ i: s.pick, label: 'pick', tone: 'warn', place: 'above' });
  const tone = (i: number) => {
    if (s.pick === i) return 'mid';
    if (inCur.has(s.nums[i]!)) return 'match';
    return '';
  };
  const rail = (
    <>
      <RailStack label="cur subset" items={s.cur.map(String)} />
      <RailStack
        label="results"
        items={s.results.map((r) => `[${r.join(', ')}]`)}
        highlightEnd="bottom"
        topLabel="latest"
      />
      <RailGroup label="progress">
        <RailStat k="found" v={s.results.length} tone="accent" />
        <RailStat k="target" v={2 ** s.nums.length} />
      </RailGroup>
      {s.done && <RailResult label="subsets" value={s.results.length} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <ArrayRow values={s.nums} cellTone={tone} pointers={pointers} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<SubsetsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="nums" v={`[${s.nums.join(', ')}]`} />
      <VizStatRow k="current" v={`[${s.cur.join(', ')}]`} />
      <VizStatRow k="found" v={s.results.length} />
      <VizStatRow k="target 2^n" v={2 ** s.nums.length} />
    </VizInspector>
  );
}

export const manifestId = 'imp-26-subsets';
export const title = 'Subsets';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: '123',
      label: 'nums=[1,2,3]',
      value: { nums: [1, 2, 3] },
      hint: 'All 2³ = 8 subsets: [], [1], [1,2], [1,2,3], [1,3], [2], [2,3], [3] — any order is accepted.',
    },
    {
      id: '12',
      label: 'nums=[1,2]',
      value: { nums: [1, 2] },
      hint: 'All 2² = 4 subsets: [], [1], [1,2], [2] — the empty set counts.',
    },
    {
      id: 'mixed5',
      label: 'nums=[4,-1,0,7,2]',
      value: { nums: [4, -1, 0, 7, 2] },
      hint: 'All 2⁵ = 32 subsets, from [] to the full [4,-1,0,7,2]; negatives and 0 are ordinary values, and every recorded row must be its own copy of the path.',
    },
  ] satisfies SampleInput<SubsetsInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SubsetsState | undefined;
    return { ok: true, label: `${s ? s.results.length : 0} subsets` };
  },
};
