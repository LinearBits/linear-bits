import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface Interval {
  start: number;
  end: number;
}

interface CountRangeInput {
  intervals: Interval[];
}

interface CountRangeState {
  sorted: Interval[]; // intervals after sorting by start
  i: number | null; // start of current merged group
  j: number | null; // probe scanning forward for mergeable neighbours
  groupStart: number | null; // running start of the merged group
  groupEnd: number | null; // running (extended) end of the merged group
  merged: [number, number][]; // finalized merged spans so far
  rangeSum: number; // running sum of covered integers
  lastSpan: number | null; // span just added to rangeSum
  done: boolean;
}

function record({ intervals }: CountRangeInput): Frame<CountRangeState>[] {
  const sorted = intervals.slice().sort((a, b) => a.start - b.start);
  const merged: [number, number][] = [];

  const { emit, frames } = createPrepRecorder<CountRangeState>(() => ({
    sorted,
    i: null,
    j: null,
    groupStart: null,
    groupEnd: null,
    merged: merged.map((m) => [m[0]!, m[1]!] as [number, number]),
    rangeSum: 0,
    lastSpan: null,
    done: false,
  }));

  const fmt = (iv: Interval) => `[${iv.start},${iv.end}]`;

  if (sorted.length === 0) {
    emit(
      'DONE',
      'empty',
      'No intervals were given, so the covered range sums to 0.',
      { done: true, rangeSum: 0 },
      'bad',
    );
    return frames;
  }

  emit(
    'INIT',
    `n=${sorted.length}`,
    'Sort by start. Extend a group while the next start is at most one past its end. Add end - start + 1 once per group. A span nested inside the group does not add again.',
    {},
  );

  emit(
    'SORTED',
    sorted.map(fmt).join(' '),
    `Sorted by start: ${sorted.map(fmt).join(', ')}. Every group of touching/overlapping intervals now forms one contiguous run, so a single forward sweep can merge each group.`,
    {},
  );

  let rangeSum = 0;
  let i = 0;
  while (i < sorted.length) {
    const start = sorted[i]!.start;
    let end = sorted[i]!.end;

    emit(
      'OPEN',
      `group ${fmt(sorted[i]!)}`,
      `Open a new merged group at index ${i}: ${fmt(sorted[i]!)}. Track its start=${start} and a running end=${end} that we will extend over any touching neighbours.`,
      { i, j: null, groupStart: start, groupEnd: end },
    );

    let j = i + 1;
    while (j < sorted.length && sorted[j]!.start <= end + 1) {
      const before = end;
      if (sorted[j]!.end > end) end = sorted[j]!.end;
      emit(
        'MERGE',
        end > before ? `extend end→${end}` : `end stays ${end}`,
        end > before
          ? `${fmt(sorted[j]!)} starts at ${sorted[j]!.start} ≤ end+1 (${before}+1), so it touches or overlaps the group. Merge it: end becomes max(${before}, ${sorted[j]!.end}) = ${end}.`
          : `${fmt(sorted[j]!)} starts at ${sorted[j]!.start} ≤ end+1 (${before}+1), so it belongs to the group, but it ends inside it: end stays max(${before}, ${sorted[j]!.end}) = ${end}.`,
        { i, j, groupStart: start, groupEnd: end },
      );
      j++;
    }

    if (j < sorted.length) {
      emit(
        'STOP',
        `gap before ${fmt(sorted[j]!)}`,
        `${fmt(sorted[j]!)} starts at ${sorted[j]!.start} > end+1 (${end}+1), leaving a gap. The current group [${start},${end}] is complete.`,
        { i, j, groupStart: start, groupEnd: end },
      );
    }

    const span = end - start + 1;
    rangeSum += span;
    merged.push([start, end]);
    emit(
      'COUNT',
      `+${span} → ${rangeSum}`,
      `Group [${start},${end}] covers end−start+1 = ${end}−${start}+1 = ${span} integers. Add to the running total: rangeSum = ${rangeSum}.`,
      { i, j: null, groupStart: start, groupEnd: end, rangeSum, lastSpan: span },
      'good',
    );

    i = j;
  }

  emit(
    'DONE',
    `${rangeSum} covered`,
    `Swept all intervals. The merged groups ${merged.map((m) => `[${m[0]!},${m[1]!}]`).join(', ')} cover ${rangeSum} distinct integers in total.`,
    { i: null, j: null, groupStart: null, groupEnd: null, rangeSum, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<CountRangeState>) {
  const s = frame.state;
  const values = s.sorted.map((iv) => `[${iv.start},${iv.end}]`);
  const pointers: ArrayPointer[] = [];
  if (s.i !== null) pointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });
  if (s.j !== null && s.j < s.sorted.length)
    pointers.push({ i: s.j, label: 'j', tone: 'warn', place: 'below' });

  const inGroup = (idx: number) => {
    if (s.groupStart === null || s.groupEnd === null) return false;
    const iv = s.sorted[idx]!;
    return iv!.start <= s.groupEnd && iv!.end >= s.groupStart;
  };
  const tone = (idx: number) =>
    s.done ? 'found' : s.i === idx ? 'match' : inGroup(idx) ? 'in-window' : '';

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        rangeSum = <span className="font-mono text-ink">{s.rangeSum}</span>
        {s.groupStart !== null && s.groupEnd !== null && !s.done && (
          <>
            {' · '}group ={' '}
            <span className="font-mono text-ink">
              [{s.groupStart},{s.groupEnd}]
            </span>
          </>
        )}
      </div>
      <ArrayRow values={values} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        merged {s.merged.length ? s.merged.map((m) => `[${m[0]!},${m[1]!}]`).join(' ') : '·'}
      </div>
      {s.lastSpan !== null && !s.done && (
        <div className={cn('mt-1 font-mono text-good', vizText.sm)}>+{s.lastSpan} integers</div>
      )}
      {s.done && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>→ {s.rangeSum} covered</div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<CountRangeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const group =
    s.groupStart !== null && s.groupEnd !== null ? `[${s.groupStart}, ${s.groupEnd}]` : '—';
  const probe =
    s.j !== null && s.j >= 0 && s.j < s.sorted.length
      ? `[${s.sorted[s.j]!.start},${s.sorted[s.j]!.end}]`
      : '—';
  return (
    <VizInspector>
      <VizStatRow k="n (intervals)" v={s.sorted.length} />
      <VizStatRow k="i (group head)" v={s.i ?? '—'} />
      <VizStatRow k="j (probe)" v={s.j ?? '—'} />
      <VizStatRow k="probe interval" v={probe} />
      <VizStatRow k="merged group" v={group} />
      <VizStatRow k="groups merged" v={s.merged.length} />
      <VizStatRow k="rangeSum" v={s.rangeSum} />
    </VizInspector>
  );
}

export const manifestId = 'prep-intervals-count-intervals-range';
export const title = 'Count intervals range';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The intervals are [1,3] [2,6] [8,10] [9,11]. How many integers are covered?',
    choices: [
      {
        label: '10. [1,3] and [2,6] become [1,6], then [8,10] and [9,11] become [8,11]',
        correct: true,
      },
      { label: '14. Each interval length is added, including the overlap' },
      { label: '4. Only the gaps between intervals are counted' },
      { label: '11. The covered set runs from 1 through 11 with no gap' },
    ],
    explain: '[1,6] covers 6 integers and [8,11] covers 4. The integer 7 is the gap between them.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The first group is [1,6], and [8,10] [9,11] remain. What is added?',
    choices: [
      { label: '6 for [1,6], then 4 for [8,11]. The total is 10', correct: true },
      { label: '6, then 3 and 3 for the last two intervals' },
      { label: '6 only. A later overlap is discarded' },
      { label: '4 for [8,11], forgetting the first group' },
    ],
    explain:
      'Each finished group contributes end - start + 1 once. [9,11] extends 10 to 11 before that addition.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just after [2,6] joins [1,3], does [8,10] join the group?',
    choices: [
      { label: 'No. The group is [1,6], and 8 is past 7', correct: true },
      { label: 'Yes. Later intervals always join, so the group runs through 11' },
      { label: 'No, and [2,6] should have stayed separate because it only overlaps' },
      { label: 'The sweep is finished. Two intervals are the whole input' },
    ],
    explain:
      'A neighbor joins only when its start is at most one past the running end. 8 is two past 6.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The intervals are [5,5] [1,6] [2,3] [10,12], and each length is added. What is missed?',
    choices: [
      {
        label: 'After sorting, [1,6] absorbs [2,3] and [5,5]; [10,12] adds 3 -> total 9',
        correct: true,
      },
      { label: 'Nothing. The lengths 1 + 6 + 2 + 3 = 12 are the covered count' },
      { label: 'The scan can open on [5,5] and still cover 1 through 6' },
      { label: '[10,12] should be discarded because it follows a nested span' },
    ],
    explain:
      'Sort by start first. A span that ends inside the open group does not extend it and is not counted twice.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'The intervals are sorted by start, then each one is absorbed once. What is the cost?',
    choices: [
      { label: 'O(n log n) time and O(n) space', correct: true },
      { label: 'O(n) time and O(n) space — the sort is free' },
      { label: 'O(n log n) time and O(1) space — only two indices are stored' },
      { label: 'O(n^2) time and O(n) space — every pair is compared' },
    ],
    explain: 'Sorting dominates. The merged groups are stored, and each interval is absorbed once.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'cir1',
      label: '[1,3] [2,6] [8,10] [9,11]',
      value: {
        intervals: [
          { start: 1, end: 3 },
          { start: 2, end: 6 },
          { start: 8, end: 10 },
          { start: 9, end: 11 },
        ],
      },
    },
    {
      id: 'cir2',
      label: '[1,2] [3,4] [6,7]',
      value: {
        intervals: [
          { start: 1, end: 2 },
          { start: 3, end: 4 },
          { start: 6, end: 7 },
        ],
      },
    },
    {
      id: 'cir3',
      label: '[5,5] [1,6] [2,3] [10,12]',
      value: {
        intervals: [
          { start: 5, end: 5 },
          { start: 1, end: 6 },
          { start: 2, end: 3 },
          { start: 10, end: 12 },
        ],
      },
      hint: 'Unsorted, with nested spans: sorted it reads [1,6] [2,3] [5,5] [10,12]. [2,3] and [5,5] sit inside [1,6], so the groups are [1,6] and [10,12]: 6 + 3 = 9.',
    },
  ] satisfies SampleInput<CountRangeInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CountRangeState | undefined;
    const v = s?.rangeSum ?? 0;
    return { ok: true, label: `${v} covered` };
  },
};
