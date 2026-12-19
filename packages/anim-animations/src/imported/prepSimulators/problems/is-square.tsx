import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import {
  diffMap,
  HashRow,
  MapShelf,
  type RowCell,
  type TileTone,
  type Tone,
} from './hash-family-kit';

interface Pt {
  x: number;
  y: number;
}

interface IsSquareInput {
  points: [Pt, Pt, Pt, Pt];
}

interface DistEntry {
  pair: string; // e.g. "p1·p2"
  d: number; // squared distance
}

interface IsSquareState {
  points: [Pt, Pt, Pt, Pt];
  dists: DistEntry[]; // the 6 pairwise squared distances computed so far
  active: number | null; // index in dists currently being computed/inspected
  side: number | null; // min of p1's three distances
  diag: number | null; // max of p1's three distances
  counts: [number, number][]; // value -> occurrences across the 6 distances
  sideOk: boolean | null; // counts[side] === 4
  diagOk: boolean | null; // counts[diag] === 2
  distinctOk: boolean | null; // side !== diag
  result: boolean | null;
  done: boolean;
}

const PAIR_INDICES: [number, number][] = [
  [0, 1],
  [0, 2],
  [0, 3],
  [1, 2],
  [1, 3],
  [2, 3],
];
const PT_NAME = ['p1', 'p2', 'p3', 'p4'];

function sqDist(a: Pt, b: Pt): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function record({ points }: IsSquareInput): Frame<IsSquareState>[] {
  const dists: DistEntry[] = [];
  const { emit, frames } = createPrepRecorder<IsSquareState>(() => ({
    points,
    dists: dists.map((e) => ({ ...e })),
    active: null,
    side: null,
    diag: null,
    counts: [],
    sideOk: null,
    diagOk: null,
    distinctOk: null,
    result: null,
    done: false,
  }));

  const fmtPts = points.map((p, i) => `${PT_NAME[i]!}(${p.x},${p.y})`).join(' ');
  emit(
    'INIT',
    '4 points',
    `Is Square: decide whether the four points ${fmtPts}, given in any order, form a square. A square has 4 equal sides and 2 equal diagonals, so we compute all 6 pairwise squared distances and tally them. Squared distance avoids floating-point square roots — equality is exact. Time O(1), Space O(1).`,
    {},
  );

  const measure = (k: number, sideSoFar: number | null, diagSoFar: number | null) => {
    const [a, b] = PAIR_INDICES[k]!;
    const d = sqDist(points[a]!, points[b]!);
    dists.push({ pair: `${PT_NAME[a]!}·${PT_NAME[b]!}`, d });
    const why =
      k < 3
        ? `If the points form a square, ${PT_NAME[a]!}'s three distances are two sides and one diagonal, in some order.`
        : 'Add it to the list; the tally comes once all six are known.';
    emit(
      'DIST',
      `d${k + 1}=${d}`,
      `d${k + 1} = dist(${PT_NAME[a]!}, ${PT_NAME[b]!}) = ${d}. ${why}`,
      { dists: dists.map((e) => ({ ...e })), active: k, side: sideSoFar, diag: diagSoFar },
    );
  };

  // d1, d2, d3 all start at p1.
  for (let k = 0; k < 3; k++) measure(k, null, null);
  const [d1, d2, d3] = [dists[0]!.d, dists[1]!.d, dists[2]!.d];
  const side = Math.min(d1, d2, d3);
  const diag = Math.max(d1, d2, d3);
  if (side === 0) {
    emit(
      'DEGENERATE',
      'side=0',
      `side = min(${d1}, ${d2}, ${d3}) = 0, so p1 coincides with another point. A square cannot have repeated corners, so we return false immediately.`,
      { dists: dists.map((e) => ({ ...e })), side, diag, result: false, done: true },
      'bad',
    );
    return frames;
  }
  emit(
    'PICK',
    `side=${side} diag=${diag}`,
    `side = min(${d1}, ${d2}, ${d3}) = ${side} and diag = max(${d1}, ${d2}, ${d3}) = ${diag}. Taking the smallest and largest works whatever order the points arrive in; in a square side must appear 4 times and diag 2 times.`,
    { dists: dists.map((e) => ({ ...e })), side, diag },
  );

  // d4, d5, d6: the pairs that do not involve p1.
  for (let k = 3; k < PAIR_INDICES.length; k++) measure(k, side, diag);

  // Tally counts across all 6 distances.
  const countMap = new Map<number, number>();
  for (const e of dists) countMap.set(e.d, (countMap.get(e.d) ?? 0) + 1);
  const counts: [number, number][] = [...countMap.entries()];
  emit(
    'COUNT',
    'tally',
    `Tally how many times each squared distance occurs across all 6 pairs: ${counts
      .map(([v, c]) => `${v}×${c}`)
      .join(
        ', ',
      )}. A square produces exactly two distinct values — the side (4 copies) and the diagonal (2 copies).`,
    { dists: dists.map((e) => ({ ...e })), side, diag, counts },
  );

  // Three checks, mirroring `counts[side] == 4 && counts[diag] == 2 && side != diag`.
  const times = (c: number) => (c === 1 ? 'once' : `${c} times`);
  const sideCount = countMap.get(side) ?? 0;
  const sideOk = sideCount === 4;
  emit(
    'CHECK',
    `counts[${side}]=${sideCount}`,
    `Check 1 — sides: side = ${side} must occur exactly 4 times (the four edges). It occurs ${times(sideCount)}, so this check is ${sideOk ? 'satisfied' : 'NOT satisfied'}.`,
    { dists: dists.map((e) => ({ ...e })), side, diag, counts, sideOk },
    sideOk ? 'good' : 'bad',
  );

  const diagCount = countMap.get(diag) ?? 0;
  const diagOk = diagCount === 2;
  emit(
    'CHECK',
    `counts[${diag}]=${diagCount}`,
    `Check 2 — diagonals: diag = ${diag} must occur exactly 2 times (the two diagonals). It occurs ${times(diagCount)}, so this check is ${diagOk ? 'satisfied' : 'NOT satisfied'}.`,
    { dists: dists.map((e) => ({ ...e })), side, diag, counts, sideOk, diagOk },
    diagOk ? 'good' : 'bad',
  );

  const distinctOk = side !== diag;
  emit(
    'CHECK',
    `${side}${distinctOk ? '≠' : '='}${diag}`,
    `Check 3 — distinctness: side = ${side} and diag = ${diag} must differ, because a square corner is closer to its two neighbours than to the opposite corner. They are ${
      distinctOk ? 'different' : 'equal'
    }, so this check is ${distinctOk ? 'satisfied' : 'NOT satisfied'}.`,
    { dists: dists.map((e) => ({ ...e })), side, diag, counts, sideOk, diagOk, distinctOk },
    distinctOk ? 'good' : 'bad',
  );

  const result = sideOk && diagOk && distinctOk;
  const failed = [
    sideOk ? null : `side ${side} occurs ${times(sideCount)}, not 4`,
    diagOk ? null : `diag ${diag} occurs ${times(diagCount)}, not 2`,
    distinctOk ? null : 'side equals diag',
  ].filter(Boolean);
  emit(
    'DONE',
    result ? 'square' : 'not a square',
    result
      ? `All three checks pass: side = ${side} appears 4 times, diag = ${diag} appears 2 times, and they differ. The four points form a square → true.`
      : `${failed.length === 1 ? 'A check failed' : 'Checks failed'} (${failed.join('; ')}), so the four points do not form a square → false.`,
    {
      dists: dists.map((e) => ({ ...e })),
      side,
      diag,
      counts,
      sideOk,
      diagOk,
      distinctOk,
      result,
      done: true,
    },
    result ? 'good' : 'bad',
  );
  return frames;
}

const SQUARE_STEPS = [
  { id: 'from-p1', label: 'From p1' },
  { id: 'pick', label: 'Min · max' },
  { id: 'rest', label: 'Others' },
  { id: 'tally', label: 'Tally' },
  { id: 'check', label: 'Check' },
] as const;

const mark = (ok: boolean | null) => (ok === null ? '·' : ok ? '✓' : '✗');

function View({ frame, previousFrame }: PluginViewProps<IsSquareState>) {
  const s = frame.state;
  const move = frame.move.type;
  const diff = diffMap(s.counts, previousFrame?.state.counts);
  const countOf = (d: number) => s.counts.find(([v]) => v === d)?.[1] ?? 0;
  // Which of the three checks this frame ran: the last one with a verdict.
  const check = s.distinctOk !== null ? 3 : s.diagOk !== null ? 2 : s.sideOk !== null ? 1 : 0;
  const degenerate = move === 'DEGENERATE';
  const step = s.done
    ? degenerate
      ? 1
      : SQUARE_STEPS.length
    : move === 'CHECK'
      ? 4
      : move === 'COUNT'
        ? 3
        : move === 'PICK'
          ? 1
          : move === 'DIST' && (s.active ?? 0) >= 3
            ? 2
            : 0;
  const pair = s.active !== null ? PAIR_INDICES[s.active] : undefined;
  const zeroAt = degenerate ? s.dists.findIndex((e) => e.d === 0) : -1;
  const story = degenerate
    ? 'side = 0 → not a square'
    : s.done
      ? s.result
        ? 'square → true'
        : 'not a square → false'
      : move === 'DIST' && s.active !== null && s.dists[s.active]
        ? `d${s.active + 1} = |${s.dists[s.active]!.pair}|² = ${s.dists[s.active]!.d}`
        : move === 'PICK'
          ? `side ${s.side ?? '—'} · diag ${s.diag ?? '—'}`
          : move === 'COUNT'
            ? fit(
                `tally ${s.counts.map(([v, c]) => `${v}×${c}`).join(' · ')}`,
                `${s.counts.length} distinct d²`,
              )
            : check === 3
              ? `${s.side ?? '—'} ${s.distinctOk ? '≠' : '='} ${s.diag ?? '—'} ${mark(s.distinctOk)}`
              : check === 2 && s.diag !== null
                ? `diag ${s.diag} ×${countOf(s.diag)} ${s.diagOk ? '= 2 ✓' : '≠ 2 ✗'}`
                : check === 1 && s.side !== null
                  ? `side ${s.side} ×${countOf(s.side)} ${s.sideOk ? '= 4 ✓' : '≠ 4 ✗'}`
                  : '4 points · 6 pairs';
  // A distance's verdict once the checks start: its side / diagonal check, or
  // a value that is neither (it alone rules out a square).
  const verdict = (d: number): Tone | '' => {
    if (s.side !== null && d === s.side) return s.sideOk === null ? '' : s.sideOk ? 'good' : 'bad';
    if (s.diag !== null && d === s.diag) return s.diagOk === null ? '' : s.diagOk ? 'good' : 'bad';
    return 'bad';
  };
  const role = (d: number) =>
    s.side !== null && d === s.side ? 'side' : s.diag !== null && d === s.diag ? 'diag' : 'other';
  const points: RowCell[] = s.points.map((p, index) => {
    let tone: Tone | '' = '';
    if (s.done && !degenerate) tone = s.result ? 'good' : '';
    else if (degenerate)
      tone = index === 0 || (zeroAt >= 0 && PAIR_INDICES[zeroAt]![1] === index) ? 'bad' : '';
    else if (pair && move === 'DIST' && (index === pair[0] || index === pair[1])) tone = 'look';
    return { value: `(${p.x},${p.y})`, index: PT_NAME[index] ?? `p${index + 1}`, tone };
  });
  const distances: RowCell[] = PAIR_INDICES.map(([a, b], k) => {
    const entry = s.dists[k];
    const index = `${PT_NAME[a]}·${PT_NAME[b]}`;
    if (!entry) return { value: '·', index, tone: 'dim' };
    let tone: Tone | '' = '';
    if (degenerate) tone = k === zeroAt ? 'bad' : '';
    else if (s.done && s.result) tone = 'good';
    else if (check > 0) tone = verdict(entry.d);
    else if (k === s.active && move === 'DIST') tone = 'now';
    else tone = 'mem';
    const labelled = s.side !== null && s.diag !== null && !degenerate;
    return {
      value: entry.d,
      index,
      tone,
      ...(labelled
        ? {
            sub: role(entry.d),
            subTone:
              check > 0 || (s.done && s.result)
                ? tone
                : role(entry.d) === 'other'
                  ? ('bad' as const)
                  : k === s.active
                    ? ('now' as const)
                    : ('mem' as const),
          }
        : {}),
    };
  });
  const tileTone = (d: number): TileTone | undefined => {
    if (s.done && s.result) return 'hit';
    if (check > 0) {
      const v = verdict(d);
      return v === 'good' ? 'hit' : v === 'bad' ? 'miss' : undefined;
    }
    return diff.added.has(d) ? 'new' : undefined;
  };
  const probe =
    move !== 'CHECK'
      ? null
      : check === 3
        ? {
            k: `${s.side ?? '—'} ≠ ${s.diag ?? '—'}`,
            state: s.distinctOk ? ('hit' as const) : ('miss' as const),
          }
        : check === 2 && s.diag !== null
          ? {
              k: s.diag,
              state: s.diagOk ? ('hit' as const) : ('miss' as const),
              note: `×${countOf(s.diag)} · need 2`,
            }
          : check === 1 && s.side !== null
            ? {
                k: s.side,
                state: s.sideOk ? ('hit' as const) : ('miss' as const),
                note: `×${countOf(s.side)} · need 4`,
              }
            : null;
  return (
    <ArrayCanvas
      className="hk-board hk-dense"
      steps={SQUARE_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'side', v: s.side !== null ? String(s.side) : '—' },
        { k: 'diag', v: s.diag !== null ? String(s.diag) : '—' },
        { k: 'checks', v: `${mark(s.sideOk)} ${mark(s.diagOk)} ${mark(s.distinctOk)}` },
        {
          k: 'square',
          v: s.result === null ? '…' : String(s.result),
          ...(s.done ? { tone: s.result ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <HashRow label="points" cells={points} />
      <HashRow
        label="dist²"
        cells={distances}
        pointers={[{ at: move === 'DIST' ? s.active : null, label: 'now' }]}
      />
      <MapShelf
        label="counts"
        kv="d² → times"
        empty="tallied after all 6"
        probe={probe}
        tiles={s.counts.map(([d, n]) => ({
          id: String(d),
          k: d,
          v: n,
          pips: n,
          tone: tileTone(d),
          tag:
            s.side !== null && d === s.side
              ? 'side'
              : s.diag !== null && d === s.diag
                ? 'diag'
                : undefined,
        }))}
      />
    </ArrayCanvas>
  );
}

/** The long form of a headline, or a short fallback once it outgrows the strip. */
function fit(long: string, short: string): string {
  return long.length <= 30 ? long : short;
}

function Inspector({ frame }: InspectorProps<IsSquareState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const fmtCheck = (v: boolean | null) => (v === null ? '…' : v ? '✓' : '✗');
  return (
    <VizInspector>
      <VizStatRow k="distances" v={`${s.dists.length}/6`} />
      <VizStatRow k="side" v={s.side ?? '—'} />
      <VizStatRow k="diag" v={s.diag ?? '—'} />
      <VizStatRow k="distinct values" v={s.counts.length || '—'} />
      <VizStatRow k="side×4" v={fmtCheck(s.sideOk)} />
      <VizStatRow k="diag×2" v={fmtCheck(s.diagOk)} />
      <VizStatRow k="side≠diag" v={fmtCheck(s.distinctOk)} />
      <VizStatRow
        k="result"
        v={s.result === null ? (s.done ? 'none' : '…') : s.result ? 'square' : 'not a square'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-intervals-is-square';
export const title = 'Is square';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-intervals-is-square');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'sq1',
      label: 'square (0,0)(0,2)(2,2)(2,0)',
      value: {
        points: [
          { x: 0, y: 0 },
          { x: 0, y: 2 },
          { x: 2, y: 2 },
          { x: 2, y: 0 },
        ],
      },
    },
    {
      id: 'sq2',
      label: 'rectangle (not square)',
      value: {
        points: [
          { x: 0, y: 0 },
          { x: 0, y: 1 },
          { x: 3, y: 1 },
          { x: 3, y: 0 },
        ],
      },
    },
    {
      id: 'sq3',
      label: 'tilted square, corners out of order',
      hint: 'Square → true: (1,0) and (2,3) are opposite corners, so d1 = 10 is a diagonal. side = min(10, 5, 5) = 5 appears 4 times and diag = 10 appears twice. Code that assumes p1→p2 is a side rejects this square.',
      value: {
        points: [
          { x: 1, y: 0 },
          { x: 2, y: 3 },
          { x: 3, y: 1 },
          { x: 0, y: 2 },
        ],
      },
    },
    {
      id: 'sq4',
      label: 'rhombus (four equal sides, not a square)',
      hint: 'Not a square → false: all four sides have squared length 5, but the diagonals are 16 and 4, so diag = 16 appears only once. A check on the four sides alone would accept it.',
      value: {
        points: [
          { x: 0, y: 1 },
          { x: 2, y: 2 },
          { x: 4, y: 1 },
          { x: 2, y: 0 },
        ],
      },
    },
  ] satisfies SampleInput<IsSquareInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as IsSquareState | undefined;
    return s?.result ? { ok: true, label: 'square' } : { ok: false, label: 'not a square' };
  },
};
