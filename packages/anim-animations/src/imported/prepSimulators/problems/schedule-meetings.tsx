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
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface Interval {
  start: number;
  end: number;
}

interface MeetingsInput {
  intervals: Interval[];
}

interface MeetingsState {
  // Intervals shown on the timeline (sorted once sorting begins).
  cells: Interval[];
  sorted: boolean; // have we committed to the sorted order yet
  i: number | null; // current meeting under inspection
  prev: number | null; // previous meeting (i-1)
  prevEnd: number | null; // sorted[i-1]!.End we are comparing against
  curStart: number | null; // sorted[i]!.Start we are comparing
  conflict: boolean; // did this step find an overlap
  result: boolean | null; // final answer once known
  done: boolean;
}

const fmt = (iv: Interval) => `[${iv.start},${iv.end}]`;

function record({ intervals }: MeetingsInput): Frame<MeetingsState>[] {
  const original = intervals.map((c) => ({ ...c }));

  const { emit, frames } = createPrepRecorder<MeetingsState>(() => ({
    cells: original.map((c) => ({ ...c })),
    sorted: false,
    i: null,
    prev: null,
    prevEnd: null,
    curStart: null,
    conflict: false,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `${original.length} meetings`,
    `Schedule meetings: can one person attend every meeting? They can if and only if no two intervals overlap. Strategy — sort by start time, then check each meeting against the one before it.`,
    {},
  );

  if (original.length <= 1) {
    const result = true;
    emit(
      'DONE',
      'true',
      `With ${original.length} meeting${original.length === 1 ? '' : 's'} there is nothing to overlap, so all meetings can be attended.`,
      { cells: original.map((c) => ({ ...c })), sorted: true, result, done: true },
      'good',
    );
    return frames;
  }

  const sorted = original.slice().sort((a, b) => a.start - b.start);
  emit(
    'SORT',
    'by start',
    `Sort the meetings by start time: ${sorted.map(fmt).join(' ')}. After sorting, if any two meetings overlap then some adjacent pair overlaps too, so one left-to-right sweep over neighbours is enough.`,
    { cells: sorted.map((c) => ({ ...c })), sorted: true },
  );

  let result = true;
  for (let i = 1; i < sorted.length; i++) {
    const prevEnd = sorted[i - 1]!.end;
    const curStart = sorted[i]!.start;
    emit(
      'COMPARE',
      `${curStart} vs ${prevEnd}`,
      `Compare meeting ${fmt(sorted[i]!)} with the previous meeting ${fmt(sorted[i - 1]!)}: does it start (${curStart}) before the previous one ends (${prevEnd})?`,
      { cells: sorted.map((c) => ({ ...c })), sorted: true, i, prev: i - 1, prevEnd, curStart },
    );

    if (curStart < prevEnd) {
      result = false;
      emit(
        'CONFLICT',
        `${curStart} < ${prevEnd}`,
        `Overlap found: ${fmt(sorted[i]!)} starts at ${curStart}, which is before ${fmt(sorted[i - 1]!)} ends at ${prevEnd}. The two meetings collide, so not all meetings can be attended — return false.`,
        {
          cells: sorted.map((c) => ({ ...c })),
          sorted: true,
          i,
          prev: i - 1,
          prevEnd,
          curStart,
          conflict: true,
          result: false,
          done: true,
        },
        'bad',
      );
      return frames;
    }

    emit(
      'OK',
      `${curStart} ≥ ${prevEnd}`,
      `No overlap: ${fmt(sorted[i]!)} starts at ${curStart}, at or after ${fmt(sorted[i - 1]!)} ends at ${prevEnd}. These two are compatible — keep sweeping.`,
      { cells: sorted.map((c) => ({ ...c })), sorted: true, i, prev: i - 1, prevEnd, curStart },
      'good',
    );
  }

  emit(
    'DONE',
    'true',
    `Every adjacent pair was compatible — no meeting starts before the previous one ends. One person can attend all ${sorted.length} meetings.`,
    { cells: sorted.map((c) => ({ ...c })), sorted: true, result, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<MeetingsState>) {
  const s = frame.state;
  const values = s.cells.map((c) => fmt(c));
  const pointers: ArrayPointer[] = [];
  const pairTone = s.conflict ? 'bad' : undefined;
  if (s.prev !== null)
    pointers.push({ i: s.prev, label: 'prev', tone: pairTone ?? 'warn', place: 'above' });
  if (s.i !== null) pointers.push({ i: s.i, label: 'i', tone: pairTone ?? 'accent', place: 'below' });

  // The adjacent pair under comparison: outlined while being checked, green once
  // compatible, tinted as a clash when they overlap (never dimmed: it is the answer).
  const checked = frame.move.type === 'OK';
  const tone = (idx: number) => {
    const inPair = idx === s.i || idx === s.prev;
    if (s.conflict) return inPair ? 'bad' : '';
    if (s.done && s.result === true) return 'found';
    if (inPair) return checked ? 'match' : 'lo';
    return '';
  };

  const verdictText =
    s.result === null ? '…checking' : s.result ? 'can attend all' : 'conflict — cannot attend all';
  const comparison =
    s.prevEnd === null || s.curStart === null
      ? null
      : s.conflict
        ? `start ${s.curStart} < end ${s.prevEnd} → overlap`
        : checked
          ? `start ${s.curStart} ≥ end ${s.prevEnd} → fits`
          : `start ${s.curStart} vs end ${s.prevEnd}`;

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        {s.sorted ? 'sorted by start' : 'original order'}
        {comparison !== null && (
          <>
            {' · '}
            <span className="font-mono text-ink">{comparison}</span>
          </>
        )}
      </div>
      <ArrayRow values={values} cellTone={tone} pointers={pointers} windowRange={null} />
      <div
        className={cn(
          'mt-1 font-mono',
          vizText.base,
          s.result === true ? 'text-good' : s.result === false ? 'text-bad' : 'text-ink3',
        )}
      >
        → {verdictText}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<MeetingsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = s.i !== null ? fmt(s.cells[s.i]!) : '—';
  const prev = s.prev !== null ? fmt(s.cells[s.prev]!) : '—';
  return (
    <VizInspector>
      <VizStatRow k="count" v={s.cells.length} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="meeting[i]" v={cur} />
      <VizStatRow k="meeting[i−1]" v={prev} />
      <VizStatRow k="start[i]" v={s.curStart ?? '—'} />
      <VizStatRow k="end[i−1]" v={s.prevEnd ?? '—'} />
      <VizStatRow k="result" v={s.result === null ? '…' : s.result ? 'true' : 'false'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-intervals-schedule-meetings';
export const title = 'Schedule meetings';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-intervals-schedule-meetings');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'sm1',
      label: '[0,30] [5,10] [15,20] → false',
      value: {
        intervals: [
          { start: 0, end: 30 },
          { start: 5, end: 10 },
          { start: 15, end: 20 },
        ],
      },
    },
    {
      id: 'sm2',
      label: '[7,10] [2,4] → true',
      value: {
        intervals: [
          { start: 7, end: 10 },
          { start: 2, end: 4 },
        ],
      },
    },
    {
      id: 'sm3',
      label: '[5,8] [1,5] [8,12] → true (back-to-back)',
      hint: 'True: sorted, the day reads [1,5] [5,8] [8,12], and 5 < 5 and 8 < 8 are both false, so a meeting may start the moment the previous one ends. Testing start <= prevEnd, or skipping the sort, wrongly answers false.',
      value: {
        intervals: [
          { start: 5, end: 8 },
          { start: 1, end: 5 },
          { start: 8, end: 12 },
        ],
      },
    },
  ] satisfies SampleInput<MeetingsInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MeetingsState | undefined;
    return s?.result ? { ok: true, label: 'can attend all' } : { ok: false, label: 'conflict' };
  },
};
