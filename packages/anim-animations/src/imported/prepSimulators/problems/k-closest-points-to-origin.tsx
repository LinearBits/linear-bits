import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { createPrepRecorder, railItem } from '@linear-anim/runtime';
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

interface KClosestInput {
  points: [number, number][];
  k: number;
}

interface Pt {
  x: number;
  y: number;
  d2: number; // squared distance to origin: x*x + y*y
}

interface KClosestState {
  points: Pt[]; // current order (mutated as we sort)
  k: number;
  i: number | null; // selection-sort outer boundary
  j: number | null; // scanning index looking for a smaller d2
  minIdx: number | null; // index of smallest d2 found in [i, n)
  compareIdx: number | null; // index currently compared against minIdx
  sortedUpto: number; // cells [0, sortedUpto) are locked in place
  answerCount: number; // once done, the first `answerCount` points are the result
  done: boolean;
}

function record({ points, k }: KClosestInput): Frame<KClosestState>[] {
  const pts: Pt[] = points.map(([x, y]) => ({ x, y, d2: x * x + y * y }));
  const n = pts.length;

  const { emit, frames } = createPrepRecorder<KClosestState>(() => ({
    points: pts.map((p) => ({ ...p })),
    k,
    i: null,
    j: null,
    minIdx: null,
    compareIdx: null,
    sortedUpto: 0,
    answerCount: 0,
    done: false,
  }));

  emit(
    'INIT',
    `k=${k}`,
    `K Closest Points to Origin: return the ${k} point${k === 1 ? '' : 's'} nearest (0,0). Ordering by distance only needs the squared distance x² + y² (no square root), so we sort by that and take the first ${k}. The code calls the library sort (O(n log n)); the frames replay that ordering one smallest-remaining pick at a time.`,
    {},
  );

  const sq = (v: number) => (v < 0 ? `(${v})²` : `${v}²`);
  for (let idx = 0; idx < n; idx++) {
    const p = pts[idx]!;
    emit(
      'DIST',
      `d²=${p.d2}`,
      `Point (${p.x}, ${p.y}): its squared distance is ${sq(p.x)} + ${sq(p.y)} = ${p.d2}. We compare these squared values directly — the square root would not change the ordering.`,
      { j: idx },
    );
  }

  // Selection sort by d2 ascending — deterministic and easy to animate as the
  // sort the Go `sort.Slice` performs (same result: points ordered by d²).
  for (let i = 0; i < n; i++) {
    let minIdx = i;
    emit(
      'SELECT',
      `min@${i}`,
      `Find the smallest remaining squared distance from position ${i} onward. Start by assuming position ${i} (d²=${pts[i]!.d2}) is the minimum.`,
      { i, minIdx, sortedUpto: i },
    );
    for (let j = i + 1; j < n; j++) {
      emit(
        'COMPARE',
        `${pts[j]!.d2} vs ${pts[minIdx]!.d2}`,
        `Compare position ${j} (d²=${pts[j]!.d2}) against the current minimum at ${minIdx} (d²=${pts[minIdx]!.d2}). ${pts[j]!.d2 < pts[minIdx]!.d2 ? `Smaller — ${j} becomes the new minimum.` : `Not smaller — keep ${minIdx}.`}`,
        { i, j, minIdx, compareIdx: j, sortedUpto: i },
      );
      if (pts[j]!.d2 < pts[minIdx]!.d2) minIdx = j;
    }
    if (minIdx !== i) {
      const tmp = pts[i]!;
      pts[i]! = pts[minIdx]!;
      pts[minIdx]! = tmp;
      emit(
        'SWAP',
        `swap ${i}↔${minIdx}`,
        `The nearest remaining point (d²=${pts[i]!.d2}) was at ${minIdx}; swap it into position ${i}. Positions 0..${i} are now sorted by distance.`,
        { i, minIdx, sortedUpto: i + 1 },
      );
    } else {
      emit(
        'LOCK',
        `lock ${i}`,
        `Position ${i} already holds the nearest remaining point (d²=${pts[i]!.d2}). Lock it in place; positions 0..${i} are sorted.`,
        { i, minIdx: i, sortedUpto: i + 1 },
      );
    }
  }

  emit(
    'DONE',
    `${k} closest`,
    `The points are sorted by squared distance, so the first ${k} — ${pts
      .slice(0, k)
      .map((p) => `(${p.x},${p.y})`)
      .join(
        ', ',
      )} — ${k === 1 ? 'is the point' : `are the ${k} points`} closest to the origin (any order is accepted). The library sort takes O(n log n) time.`,
    { sortedUpto: n, answerCount: k, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<KClosestState>) {
  const s = frame.state;
  const values = s.points.map((p) => p.d2);
  const pointers: ArrayPointer[] = [];
  if (s.i !== null) pointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });
  if (s.j !== null && s.i !== null)
    pointers.push({ i: s.j, label: 'j', tone: 'warn', place: 'above' });
  if (s.minIdx !== null) pointers.push({ i: s.minIdx, label: 'min', tone: 'good', place: 'below' });

  const tone = (i: number) => {
    if (s.done && i < s.answerCount) return 'found';
    if (!s.done && i < s.sortedUpto) return 'found';
    if (i === s.compareIdx) return 'match';
    if (i === s.minIdx && s.i !== null) return 'lo';
    return '';
  };

  const pointLabels = s.points.map((p, i) => {
    const active = !s.done && i === s.compareIdx;
    const locked = s.done ? i < s.answerCount : i < s.sortedUpto;
    return railItem(`(${p.x},${p.y})`, active ? 'accent' : locked ? 'good' : undefined);
  });

  const answerPoints = s.done ? s.points.slice(0, s.answerCount).map((p) => `(${p.x},${p.y})`) : [];

  const rail = (
    <>
      <RailStack label="points" items={pointLabels} />
      <RailGroup label="scan">
        <RailStat k="k" v={s.k} />
        <RailStat k="i" v={s.i ?? '—'} tone="accent" />
        <RailStat k="j" v={s.j !== null && s.i !== null ? s.j : '—'} tone="warn" />
        <RailStat k="sorted" v={s.sortedUpto} />
      </RailGroup>
      {s.done && <RailResult label="closest" value={answerPoints.join(', ')} tone="good" />}
    </>
  );

  return (
    <VizStage rail={rail}>
      <ArrayRow values={values} cellTone={tone} pointers={pointers} windowRange={null} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<KClosestState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = (idx: number | null) =>
    idx !== null && idx >= 0 && idx < s.points.length
      ? `(${s.points[idx]!.x},${s.points[idx]!.y}) d²=${s.points[idx]!.d2}`
      : '—';
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="i (boundary)" v={s.i ?? '—'} />
      <VizStatRow k="j (scan)" v={s.j ?? '—'} />
      <VizStatRow k="min point" v={cur(s.minIdx)} />
      <VizStatRow k="sorted upto" v={s.sortedUpto} />
      <VizStatRow k="result" v={s.done ? `${s.answerCount} closest` : '…sorting'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-k-closest-points-to-origin';
export const title = 'K Closest Points to Origin';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-math-k-closest-points-to-origin');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'kc1',
      label: '[[1,3],[-2,2]], k=1',
      value: {
        points: [
          [1, 3],
          [-2, 2],
        ],
        k: 1,
      },
    },
    {
      id: 'kc2',
      label: '[[3,3],[5,-1],[-2,4]], k=2',
      value: {
        points: [
          [3, 3],
          [5, -1],
          [-2, 4],
        ],
        k: 2,
      },
    },
    {
      id: 'kc3',
      label: '[[3,4],[-2,2],[0,-3],[5,0],[1,1]], k=2',
      value: {
        points: [
          [3, 4],
          [-2, 2],
          [0, -3],
          [5, 0],
          [1, 1],
        ],
        k: 2,
      },
      hint: '(1,1) and (-2,2): squared distances 2 and 8 beat 9, 25 and 25. Ranking by |x| + |y| would wrongly keep (0,-3), whose 3 is below the 4 of (-2,2).',
    },
  ] satisfies SampleInput<KClosestInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as KClosestState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    const closest = s.points.slice(0, s.answerCount).map((p) => `(${p.x},${p.y})`);
    return { ok: true, label: closest.join(', ') };
  },
};
