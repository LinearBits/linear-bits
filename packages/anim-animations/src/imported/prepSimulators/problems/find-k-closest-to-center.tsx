import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import {
  ChipList,
  HashRow,
  type RowCell,
  type RowLink,
  type RowPointer,
  type Tone,
} from './hash-family-kit';

type Point = [number, number];

interface KClosestInput {
  pairs: Point[];
  k: number;
}

interface KClosestState {
  k: number;
  order: Point[]; // current arrangement of points (sorted view as it forms)
  dist: number[]; // distSq aligned with `order`
  sortedUpto: number; // indices [0, sortedUpto) are locked into final sorted position
  i: number | null; // slot being filled this pass (selection sort)
  j: number | null; // candidate index under comparison
  best: number | null; // index of current minimum-distance candidate
  resultUpto: number; // once chosen, [0, resultUpto) is the answer slice
  done: boolean;
}

function distSq(p: Point): number {
  return p[0]! * p[0]! + p[1]! * p[1]!;
}

function fmtPt(p: Point): string {
  return `(${p[0]!},${p[1]!})`;
}

function record({ pairs, k }: KClosestInput): Frame<KClosestState>[] {
  const order: Point[] = pairs.map((p) => [p[0]!, p[1]!] as Point);
  const dist = order.map(distSq);
  const n = order.length;
  const kClamped = Math.min(k, n);

  const { emit, frames } = createPrepRecorder<KClosestState>(() => ({
    k: kClamped,
    order: order.map((p) => [p[0]!, p[1]!] as Point),
    dist: dist.slice(),
    sortedUpto: 0,
    i: null,
    j: null,
    best: null,
    resultUpto: 0,
    done: false,
  }));

  emit('INIT', `k=${kClamped}`, 'Order the points by x² + y² and keep the first k.', {
    sortedUpto: 0,
  });

  // Selection sort by squared distance — each pass exposes a "find the next
  // closest" decision so the animation teaches the sort, matching the Go
  // solution's sort.Slice(distSq i < distSq j) ordering.
  for (let i = 0; i < n; i++) {
    let best = i;
    emit(
      'PASS',
      `pass ${i}`,
      `Looking for the closest remaining point to place at position ${i}. Start by assuming ${fmtPt(order[i]!)} (dist² = ${dist[i]!}) is the closest.`,
      { sortedUpto: i, i, j: i, best },
    );
    for (let j = i + 1; j < n; j++) {
      emit(
        'COMPARE',
        `${dist[j]!} vs ${dist[best]!}`,
        `Compare ${fmtPt(order[j]!)} (dist² = ${dist[j]!}) against the current closest ${fmtPt(order[best]!)} (dist² = ${dist[best]!}). ${
          dist[j]! < dist[best]!
            ? `${dist[j]!} < ${dist[best]!}, so this one is nearer.`
            : `${dist[j]!} ≥ ${dist[best]!}, so keep the current closest.`
        }`,
        { sortedUpto: i, i, j, best },
      );
      if (dist[j]! < dist[best]!) {
        best = j;
        emit(
          'NEWMIN',
          `best=${best}`,
          `${fmtPt(order[best]!)} is the new closest remaining point (dist² = ${dist[best]!}).`,
          { sortedUpto: i, i, j, best },
        );
      }
    }
    if (best !== i) {
      const tmpP = order[i]!;
      order[i]! = order[best]!;
      order[best]! = tmpP;
      const tmpD = dist[i]!;
      dist[i]! = dist[best]!;
      dist[best]! = tmpD;
      emit(
        'SWAP',
        `place ${fmtPt(order[i]!)}`,
        `Move the closest remaining point ${fmtPt(order[i]!)} (dist² = ${dist[i]!}) into position ${i}. Positions 0…${i} are now in sorted order.`,
        { sortedUpto: i + 1, i, j: null, best: null },
      );
    } else {
      emit(
        'LOCK',
        `lock ${fmtPt(order[i]!)}`,
        `${fmtPt(order[i]!)} (dist² = ${dist[i]!}) was already the closest remaining point, so it stays at position ${i}. Positions 0…${i} are sorted.`,
        { sortedUpto: i + 1, i, j: null, best: null },
      );
    }
  }

  emit(
    'SLICE',
    `take ${kClamped}`,
    `Sorted by squared distance: ${dist.join(', ')}. The first ${kClamped} — ${order
      .slice(0, kClamped)
      .map(fmtPt)
      .join(
        ', ',
      )} — ${kClamped === 1 ? 'is the point' : `are the ${kClamped} points`} closest to the origin.`,
    { sortedUpto: n, resultUpto: kClamped, done: true },
    'good',
  );

  return frames;
}

const CLOSEST_STEPS = [
  { id: 'find', label: 'Find closest' },
  { id: 'lock', label: 'Lock slot' },
  { id: 'take', label: 'Take k' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<KClosestState>) {
  const s = frame.state;
  const move = frame.move.type;
  const placing = move === 'SWAP' || move === 'LOCK';
  const step = s.done ? 2 : placing ? 1 : 0;
  const pt = (index: number | null) => {
    const p = index !== null ? s.order[index] : undefined;
    return p ? fmtPt(p) : '…';
  };
  const d = (index: number | null) => (index !== null ? (s.dist[index] ?? null) : null);
  const dj = d(s.j);
  const db = d(s.best);
  const nearer = dj !== null && db !== null && dj < db;
  // A SWAP pulls the pass's closest point (the previous frame's best) into the slot.
  const from = move === 'SWAP' ? (previousFrame?.state.best ?? null) : null;

  const story = s.done
    ? `take the first ${s.k}`
    : move === 'PASS' && s.i !== null
      ? `slot ${s.i}: start with ${pt(s.i)}`
      : move === 'COMPARE' && dj !== null && db !== null
        ? `${pt(s.j)} d² ${dj} ${nearer ? '<' : '≥'} ${db}`
        : move === 'NEWMIN'
          ? `new min ${pt(s.best)} · d² ${db ?? '…'}`
          : move === 'SWAP' && s.i !== null
            ? `place ${pt(s.i)} at slot ${s.i}`
            : move === 'LOCK' && s.i !== null
              ? `${pt(s.i)} stays at slot ${s.i}`
              : `k = ${s.k} · sort by x² + y²`;

  const cells: RowCell[] = s.order.map((p, index) => {
    let tone: Tone | '' = '';
    if (s.done) tone = index < s.resultUpto ? 'good' : 'dim';
    else if (index < s.sortedUpto) tone = 'mem';
    else if (index === s.best) tone = 'now';
    else if (index === s.j) tone = 'look';
    return { value: fmtPt(p), tone, sub: `d²${s.dist[index] ?? 0}`, subTone: tone };
  });

  const together = s.j !== null && s.j === s.best;
  const pointers: RowPointer[] = s.done
    ? []
    : [
        { at: s.best, label: 'min', ...(together ? { side: 'left' as const } : {}) },
        { at: s.j, label: 'j', ...(together ? { side: 'right' as const } : {}) },
      ];

  const links: RowLink[] =
    move === 'COMPARE' && s.j !== null && s.best !== null && dj !== null && db !== null
      ? [
          {
            from: s.j,
            to: s.best,
            tone: nearer ? 'good' : 'bad',
            label: `${dj} ${nearer ? '<' : '≥'} ${db}`,
          },
        ]
      : move === 'SWAP' && s.i !== null && from !== null && from !== s.i
        ? [{ from, to: s.i, tone: 'now', label: 'swap' }]
        : [];

  const kept = Math.min(s.sortedUpto, s.k);

  return (
    <ArrayCanvas
      className="hk-board"
      steps={CLOSEST_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'k', v: String(s.k) },
        { k: 'slot', v: s.i !== null && !s.done ? String(s.i) : '—' },
        { k: 'best d²', v: db !== null ? String(db) : '—' },
        { k: 'closest', v: `${kept}/${s.k}`, ...(s.done ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <HashRow
        cells={cells}
        linkGutter
        pointers={pointers}
        links={links}
        spans={
          s.done && s.resultUpto > 0
            ? [{ l: 0, r: s.resultUpto - 1, tone: 'good' as const, label: `k = ${s.k}` }]
            : []
        }
      />
      <ChipList
        label="closest k"
        items={s.order.slice(0, kept).map((p, index) => ({
          id: `${index}:${fmtPt(p)}`,
          v: fmtPt(p),
          tone: s.done ? 'hit' : placing && index === s.i ? 'new' : 'pick',
        }))}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<KClosestState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const at = (idx: number | null) =>
    idx !== null && idx >= 0 && idx < s.order.length
      ? `(${s.order[idx]![0]},${s.order[idx]![1]})`
      : '—';
  const distAt = (idx: number | null) =>
    idx !== null && idx >= 0 && idx < s.dist.length ? s.dist[idx]! : '—';
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="i (slot)" v={s.i ?? '—'} />
      <VizStatRow k="j (scan)" v={s.j ?? '—'} />
      <VizStatRow k="point[j]" v={at(s.j)} />
      <VizStatRow k="dist²[j]" v={distAt(s.j)} />
      <VizStatRow k="closest so far" v={at(s.best)} />
      <VizStatRow k="dist² best" v={distAt(s.best)} />
      <VizStatRow k="sorted prefix" v={s.sortedUpto} />
      <VizStatRow
        k="result"
        v={
          s.done
            ? `[${s.order
                .slice(0, s.resultUpto)
                .map((p) => `(${p[0]!},${p[1]!})`)
                .join(', ')}]`
            : '…'
        }
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-hash-maps-find-k-closest-to-center';
export const title = 'find K closest to center';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'The points are (1, 3), (-2, 2), (5, 8), and (0, 1), and k is 2. Which points are kept?',
    choices: [
      { label: '(0, 1) and (-2, 2). Their squared distances are 1 and 8', correct: true },
      { label: '(1, 3) and (-2, 2). The first two listed points are the answer' },
      { label: '(0, 1) and (1, 3). A smaller x is closer than a smaller squared distance' },
      { label: '(5, 8). The farthest point is the one to keep' },
    ],
    explain: 'Squared distances are 10, 8, 89, and 1. The first two places are (0, 1) and (-2, 2).',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The order is (0, 1), (-2, 2), (1, 3), (5, 8), and k is 2. What is kept?',
    choices: [
      { label: '(0, 1) and (-2, 2). The other two stay outside the answer', correct: true },
      { label: '(1, 3) and (5, 8). The last k places are the closest' },
      { label: 'Only (0, 1). k counts passes, not points' },
      { label: 'All four points. Sorting is the whole answer' },
    ],
    explain: 'The nearest points come first. The answer is the prefix of length k.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '(0, 1) has been placed first. What stays true?',
    choices: [
      {
        label: 'Index 0 stays (0, 1), and the next pass scans the remaining 3 points',
        correct: true,
      },
      { label: 'The order restarts. Placing one point does not lock it' },
      { label: '(0, 1) is compared again. Every pass scans the whole list' },
      { label: 'Both points are already returned. One placed point finishes k = 2' },
    ],
    explain: 'A finished place holds a point closer than everything still unsorted.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The points are (3, 3), (5, -1), and (-2, 4), and k is 2. What is the answer?',
    choices: [
      { label: '(3, 3) and (-2, 4). Squared distances are 18 and 20', correct: true },
      { label: 'Any two points. All three have |x| + |y| = 6, so they are equally close' },
      { label: '(5, -1) and (-2, 4). A negative coordinate is closer to the origin' },
      { label: '(3, 3) and (5, -1). The first two listed points win the tie' },
    ],
    explain:
      'Adding the absolute coordinates ties every point at 6. Squaring separates them into 18, 26, and 20.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'The points are ordered by squared distance and the ordered copy is kept. What is the cost?',
    choices: [
      { label: 'O(n log n) time and O(n) space', correct: true },
      { label: 'O(1) time and O(1) space — only a constant number of points are compared' },
      { label: 'O(n) time and O(1) space — every subset of size k is tried' },
      { label: 'O(n²) time and O(1) space — the square root is computed for every pair' },
    ],
    explain: 'Ordering the points dominates, and the ordered copy uses linear extra space.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'kc1',
      label: '[(1,3),(-2,2),(5,8),(0,1)] k=2',
      value: {
        pairs: [
          [1, 3],
          [-2, 2],
          [5, 8],
          [0, 1],
        ],
        k: 2,
      },
    },
    {
      id: 'kc2',
      label: '[(3,3),(5,-1),(-2,4)] k=2',
      hint: 'All three points have |x| + |y| = 6, but x² + y² gives 18, 26 and 20, so the 2 closest are (3,3) and (-2,4).',
      value: {
        pairs: [
          [3, 3],
          [5, -1],
          [-2, 4],
        ],
        k: 2,
      },
    },
    {
      id: 'kc3',
      label: '[(-5,0),(1,1),(0,-2),(3,-4),(-1,0)] k=3',
      hint: 'A negative x is not a small distance: x² + y² gives 25, 2, 4, 25 and 1, so the 3 closest are (-1,0), (1,1) and (0,-2) in any order; (-5,0) and (3,-4) both sit at distance 5.',
      value: {
        pairs: [
          [-5, 0],
          [1, 1],
          [0, -2],
          [3, -4],
          [-1, 0],
        ],
        k: 3,
      },
    },
  ] satisfies SampleInput<KClosestInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as KClosestState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    const result = s.order.slice(0, s.resultUpto).map((p) => `(${p[0]!},${p[1]!})`);
    return { ok: true, label: result.join(', ') || '∅' };
  },
};
