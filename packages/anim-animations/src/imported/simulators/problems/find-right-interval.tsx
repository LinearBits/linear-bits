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
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

interface FriInput {
  intervals: [number, number][];
}

interface FriState {
  intervals: [number, number][];
  starts: number[]; // sorted ascending
  origIdx: number[]; // original index of each sorted start
  cur: number; // interval being processed
  key: number; // current interval's end
  lo: number;
  hi: number;
  mid: number | null;
  below: number; // last sorted slot whose start is still < key (-1: none yet)
  res: number; // sorted slot of the right interval once picked (-1: none)
  answers: (number | null)[];
  done: boolean;
}

function record({ intervals }: FriInput): Frame<FriState>[] {
  const n = intervals.length;

  // sort starts ascending, remembering each start's original interval index
  const order = intervals.map((iv, i) => ({ start: iv[0], i })).sort((a, b) => a.start - b.start);
  const starts = order.map((o) => o.start);
  const origIdx = order.map((o) => o.i);
  const answers: (number | null)[] = new Array<number | null>(n).fill(null);

  let cur = -1;
  let key = 0;
  let lo = 0;
  let hi = 0;
  let mid: number | null = null;
  let below = -1;
  let res = -1;

  const { emit, frames } = createRecorder<FriState>(() => ({
    intervals: intervals,
    starts: starts,
    origIdx: origIdx,
    cur: cur,
    key: key,
    lo: lo,
    hi: hi,
    mid: mid,
    below: below,
    res: res,
    answers: answers.slice(),
    done: false,
  }));

  emit(
    'INIT',
    `${n} intervals`,
    `For each interval, find the interval whose start is the smallest value ≥ this interval's end. Sort the starts ascending (shown below, each labelled with its original index) and binary-search them for the last start still below the end: the right interval starts in the very next slot, and that slot's label is the answer.`,
    {},
  );

  for (let p = 0; p < n; p++) {
    cur = p;
    key = intervals[p]![1];
    lo = 0;
    hi = n - 1;
    mid = null;
    below = -1;
    res = -1;
    emit(
      'INTERVAL',
      `interval ${p} → end ${key}`,
      `Interval ${p} = [${intervals[p]![0]}, ${intervals[p]![1]}]. Binary-search the sorted starts for the largest start < ${key} (its end); the right interval starts one slot later.`,
      {},
    );

    while (lo <= hi) {
      mid = (lo + hi) >> 1;
      emit('MID', `mid=${mid}`, `Look at the middle start: starts[${mid}] = ${starts[mid]}.`, {});
      if (starts[mid]! < key) {
        below = mid;
        lo = mid + 1;
        emit(
          'RIGHT',
          `below=${mid}`,
          `${starts[mid]} < ${key}: this start is still short of the end — remember slot ${mid} (below = ${mid}) and look right for a larger start that is still short. Set lo = ${lo}.`,
          {},
        );
      } else {
        hi = mid - 1;
        emit(
          'LEFT',
          `hi=${hi}`,
          `${starts[mid]} ≥ ${key}: this start already reaches the end, so the largest start below ${key} lies further left. Set hi = ${hi}.`,
          {},
        );
      }
    }

    mid = null;
    const slot = below + 1;
    if (slot >= n) {
      answers[p] = -1;
      emit(
        'NONE',
        `interval ${p} → -1`,
        `Every start is below ${key}: the largest one sits in the last slot, so no slot follows it and interval ${p} has no right interval. Answer = -1.`,
        {},
      );
    } else {
      res = slot;
      answers[p]! = origIdx[slot]!;
      emit(
        'PICK',
        `interval ${p} → ${origIdx[slot]}`,
        below === -1
          ? `No start is below ${key}, so the right interval starts in slot 0: starts[0] = ${starts[0]}, which belongs to original interval ${origIdx[0]}. Answer for interval ${p} = ${origIdx[0]}.`
          : `The largest start below ${key} is starts[${below}] = ${starts[below]}, so the right interval starts one slot later: starts[${slot}] = ${starts[slot]}, which belongs to original interval ${origIdx[slot]}. Answer for interval ${p} = ${origIdx[slot]}.`,
        {},
      );
    }
  }

  cur = -1;
  mid = null;
  emit(
    'DONE',
    'finished',
    `Every interval resolved. Right-interval indices = [${answers.map((a) => a ?? -1).join(', ')}].`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<FriState>) {
  const s = frame.state;
  const live = s.lo <= s.hi && s.cur >= 0 && !s.done;
  const pointers: ArrayPointer[] = [];
  if (s.mid !== null) pointers.push({ i: s.mid, label: 'mid', tone: 'warn', place: 'above' });
  if (live) {
    pointers.push({ i: s.lo, label: 'low', tone: 'accent', place: 'below' });
    pointers.push({ i: s.hi, label: 'high', tone: 'bad', place: 'below' });
  }
  const tone = (i: number) => {
    if (s.res === i && (s.lo > s.hi || s.done)) return 'found';
    if (s.mid === i) return 'mid';
    return '';
  };
  const header =
    s.cur >= 0
      ? `interval ${s.cur} = [${s.intervals[s.cur]![0]}, ${s.intervals[s.cur]![1]}] · need start ≥ ${s.key}`
      : 'sorted starts (labelled by original interval index)';

  const answeredItems = s.answers
    .map((a, i) => (a !== null ? `[${i}]→${a}` : null))
    .filter((x): x is string => x !== null);

  const rail = (
    <>
      <RailGroup label="binary search">
        <RailStat
          k="interval"
          v={s.cur >= 0 ? `[${s.intervals[s.cur]![0]},${s.intervals[s.cur]![1]}]` : '—'}
        />
        <RailStat k="end" v={s.cur >= 0 ? s.key : '—'} tone="accent" />
        <RailStat k="low" v={s.lo} />
        <RailStat k="high" v={s.hi} />
        <RailStat k="mid" v={s.mid ?? '—'} tone="warn" />
        <RailStat k="below" v={s.below >= 0 ? s.below : '—'} />
      </RailGroup>
      <RailStack label="answers" items={answeredItems} />
      {s.done && (
        <RailResult
          label="result"
          value={`[${s.answers.map((a) => a ?? -1).join(', ')}]`}
          tone="good"
        />
      )}
    </>
  );

  return (
    <VizStage rail={rail}>
      <div className="text-ink3 text-sm mb-1">{header}</div>
      <ArrayRow
        values={s.starts}
        cellTone={tone}
        pointers={pointers}
        label={(i) => `→${s.origIdx[i]}`}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<FriState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow
        k="interval"
        v={s.cur >= 0 ? `[${s.intervals[s.cur]![0]}, ${s.intervals[s.cur]![1]}]` : '—'}
      />
      <VizStatRow k="end (key)" v={s.cur >= 0 ? s.key : '—'} />
      <VizStatRow k="low" v={s.lo} />
      <VizStatRow k="high" v={s.hi} />
      <VizStatRow k="mid" v={s.mid ?? '—'} />
      <VizStatRow k="below (last start < end)" v={s.below >= 0 ? s.below : '—'} />
      <VizStatRow k="result" v={s.answers.map((a) => (a === null ? '·' : a)).join(', ')} />
    </VizInspector>
  );
}

export const manifestId = 'imp-50-find-right-interval';
export const title = 'Find Right Interval';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: 'fri1',
      label: '[[3,4],[2,3],[1,2]] → [-1,0,1]',
      value: {
        intervals: [
          [3, 4],
          [2, 3],
          [1, 2],
        ],
      },
    },
    {
      id: 'fri2',
      label: '[[1,4],[2,3],[3,4]] → [-1,2,-1]',
      value: {
        intervals: [
          [1, 4],
          [2, 3],
          [3, 4],
        ],
      },
    },
    {
      id: 'fri3',
      label: '[[1,1],[3,4]] → [0,-1]',
      value: {
        intervals: [
          [1, 1],
          [3, 4],
        ],
      },
      hint: 'Expected [0, -1]: [1, 1] starts exactly where it ends, so it is its own right interval (an interval may answer with its own index); no start reaches 4.',
    },
  ] satisfies SampleInput<FriInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FriState | undefined;
    const ans = s ? s.answers.map((a) => a ?? -1) : [];
    return { ok: true, label: `[${ans.join(', ')}]` };
  },
};
