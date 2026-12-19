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

type Interval = [number, number];

interface MergeInput {
  intervals: Interval[];
}

interface MergeState {
  sorted: Interval[]; // intervals after sort by start
  res: Interval[]; // merged result built so far
  i: number | null; // index of current interval in `sorted`
  lastIdx: number | null; // index in `res` of the interval we compare against
  overlap: boolean | null; // did cur overlap last?
  extended: boolean; // did this step extend last[1]?
  done: boolean;
}

function fmt(iv: Interval): string {
  return `[${iv[0]!},${iv[1]!}]`;
}

function record({ intervals }: MergeInput): Frame<MergeState>[] {
  // Sort by start time (faithful to sort.Slice in the Go solution).
  const sorted: Interval[] = intervals.map((iv) => [iv[0]!, iv[1]!] as Interval);
  sorted.sort((a, b) => a[0]! - b[0]!);

  const res: Interval[] = [];

  const { emit, frames } = createPrepRecorder<MergeState>(() => ({
    sorted: sorted.map((iv) => [iv[0]!, iv[1]!] as Interval),
    res: res.map((iv) => [iv[0]!, iv[1]!] as Interval),
    i: null,
    lastIdx: null,
    overlap: null,
    extended: false,
    done: false,
  }));

  emit(
    'SORT',
    `sorted by start`,
    `Sort by start. If the next start is at or before the open end, stretch that end. Otherwise open a new interval.`,
    {},
  );

  // Seed the result with the first interval.
  res.push([sorted[0]![0], sorted[0]![1]]);
  emit(
    'SEED',
    `open ${fmt(res[0]!)}`,
    `Start the result with the first interval ${fmt(sorted[0]!)}. This is the currently "open" interval whose right edge we may stretch as later intervals arrive.`,
    { i: 0, lastIdx: 0 },
  );

  for (let i = 1; i < sorted.length; i++) {
    const lastIdx = res.length - 1;
    const last = res[lastIdx]!;
    const cur = sorted[i]!;
    const overlaps = cur![0] <= last![1];

    if (overlaps) {
      const willExtend = cur![1] > last![1];
      if (willExtend) {
        const before = last![1];
        last![1] = cur![1];
        emit(
          'EXTEND',
          `${fmt(res[lastIdx]!)}`,
          `${fmt(cur!)} overlaps the open interval because its start ${cur![0]} ≤ open end ${before}. Its end ${cur![1]} reaches further, so extend the open interval's right edge to ${cur![1]} → ${fmt(res[lastIdx]!)}.`,
          { i, lastIdx, overlap: true, extended: true },
          'good',
        );
      } else {
        emit(
          'ABSORB',
          `inside ${fmt(last!)}`,
          `${fmt(cur!)} overlaps (start ${cur![0]} ≤ open end ${last![1]}) but its end ${cur![1]} ≤ ${last![1]}, so it sits entirely inside the open interval ${fmt(last!)}. Nothing changes — just absorb it.`,
          { i, lastIdx, overlap: true, extended: false },
        );
      }
    } else {
      res.push([cur![0], cur![1]]);
      emit(
        'NEW',
        `open ${fmt(cur!)}`,
        `${fmt(cur!)} starts at ${cur![0]}, which is past the open end ${last![1]}, so there is no overlap. Close ${fmt(last!)} and open a fresh interval ${fmt(cur!)}.`,
        { i, lastIdx: res.length - 1, overlap: false, extended: false },
      );
    }
  }

  emit(
    'DONE',
    `${res.length} merged`,
    `Sweep complete. The overlapping intervals collapsed into ${res.length} disjoint interval${res.length === 1 ? '' : 's'}: ${res
      .map(fmt)
      .join(' ')}.`,
    { i: null, lastIdx: res.length - 1, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<MergeState>) {
  const s = frame.state;
  const labels = s.sorted.map(fmt);
  const pointers: ArrayPointer[] = [];
  if (s.i !== null && !s.done) {
    pointers.push({ i: s.i, label: 'cur', tone: 'accent', place: 'above' });
  }
  const curStart = s.i !== null && s.i < s.sorted.length ? s.sorted[s.i]![0] : null;
  const tone = (idx: number) => {
    if (s.i === idx && !s.done) return 'match';
    if (s.i !== null && idx < s.i) return 'dead'; // already consumed
    return '';
  };

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        sorted intervals
        {curStart !== null && !s.done && (
          <>
            {' · '}cur start = <span className="font-mono text-ink">{curStart}</span>
          </>
        )}
      </div>
      <ArrayRow values={labels} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-2', vizText.sm, 'text-ink3')}>merged result</div>
      <div className="mt-1 flex flex-wrap gap-2">
        {s.res.length === 0 ? (
          <span className={cn('font-mono', vizText.sm, 'text-ink3')}>·</span>
        ) : (
          s.res.map((iv, k) => {
            const isOpen = !s.done && k === s.res.length - 1;
            return (
              <span
                key={k}
                className={cn(
                  'rounded border px-2 py-0.5 font-mono',
                  vizText.sm,
                  isOpen ? 'border-accent text-accent' : 'border-good text-good',
                )}
              >
                {fmt(iv)}
              </span>
            );
          })
        )}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<MergeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = s.i !== null && s.i < s.sorted.length ? s.sorted[s.i]! : null;
  const last =
    s.lastIdx !== null && s.lastIdx >= 0 && s.lastIdx < s.res.length ? s.res[s.lastIdx]! : null;
  return (
    <VizInspector>
      <VizStatRow k="cur (sorted[i])" v={cur ? fmt(cur) : '—'} />
      <VizStatRow k="open interval" v={last ? fmt(last) : '—'} />
      <VizStatRow
        k="overlap?"
        v={s.overlap === null ? '—' : s.overlap ? 'yes (cur[0] ≤ end)' : 'no'}
      />
      <VizStatRow k="extended end?" v={s.extended ? 'yes' : s.overlap === false ? 'n/a' : 'no'} />
      <VizStatRow k="merged count" v={s.res.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-intervals-merge-intervals';
export const title = 'Merge Intervals';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'The intervals are [[1,3],[2,6],[8,10],[15,18]], already sorted by start. [1,3] is open. What does [2,6] do?',
    choices: [
      { label: 'Open [2,6] beside [1,3]. A later start is a new interval' },
      { label: 'Stretch [1,3] to [1,6]. 2 is before 3, and 6 reaches further', correct: true },
      { label: 'Drop [2,6]. Overlap means the later interval is discarded' },
      { label: 'Replace [1,3] with [2,6]. The later interval wins' },
    ],
    explain: '2 ≤ 3, so they overlap. The open end moves from 3 to 6.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The open interval is [1,6]. The next interval is [8,10]. What happens?',
    choices: [
      { label: 'Stretch [1,6] to [1,10]. Every later interval extends the open one' },
      { label: 'Close [1,6] and open [8,10]. 8 is past 6', correct: true },
      { label: 'Absorb [8,10]. Its start is after 1, so it is inside' },
      { label: 'Stop. The first gap ends the sweep' },
    ],
    explain: '8 is past the open end 6, so [8,10] starts a new interval.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The intervals are [1,4] and [4,5]. Do they merge?',
    choices: [
      { label: 'No. A shared endpoint is a gap, so both stay' },
      { label: 'Yes. 4 ≤ 4, so they become [1,5]', correct: true },
      { label: 'No. Only a start strictly inside the open interval merges' },
      { label: 'Yes, into [4,5]. The later interval replaces the first' },
    ],
    explain: 'Touching counts as overlap. The open end moves from 4 to 5.',
  },
  {
    id: 'medium-edge',
    difficulty: 'Medium',
    prompt:
      'The input is [[8,10],[1,9],[2,3]]. After sorting, [1,9] is open and [2,3] is next. What changes?',
    choices: [
      { label: 'The open end moves to 3. A shorter end replaces a longer one' },
      { label: 'Nothing. [2,3] sits inside [1,9]', correct: true },
      { label: '[2,3] opens a second interval because it was not first' },
      { label: '[8,10] is merged before sorting, so the result is [8,10]' },
    ],
    explain:
      'Sort first: [1,9], [2,3], [8,10]. [2,3] is inside [1,9]. Then 8 ≤ 9 stretches the end to 10.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'mi1',
      label: '[1,3] [2,6] [8,10] [15,18]',
      value: {
        intervals: [
          [1, 3],
          [2, 6],
          [8, 10],
          [15, 18],
        ] as Interval[],
      },
    },
    {
      id: 'mi2',
      label: '[1,4] [4,5]',
      value: {
        intervals: [
          [1, 4],
          [4, 5],
        ] as Interval[],
      },
      hint: 'Touching endpoints count as overlap: 4 ≤ 4, so [1,4] and [4,5] fuse into [1,5].',
    },
    {
      id: 'mi3',
      label: '[8,10] [1,9] [2,3]',
      value: {
        intervals: [
          [8, 10],
          [1, 9],
          [2, 3],
        ] as Interval[],
      },
      hint: 'Unsorted input: sorted it reads [1,9] [2,3] [8,10]. [2,3] sits inside [1,9] and changes nothing, then 8 ≤ 9 stretches the end to 10 → [1,10].',
    },
  ] satisfies SampleInput<MergeInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MergeState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    const label = s.res.map((iv) => `[${iv[0]!},${iv[1]!}]`).join(' ');
    return { ok: true, label };
  },
};
