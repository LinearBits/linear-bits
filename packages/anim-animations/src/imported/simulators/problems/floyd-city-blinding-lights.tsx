import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

const INF = 1e9;

interface FloydInput {
  n: number;
  /** [from, to, weight] directed edges, 0-indexed. */
  edges: [number, number, number][];
  /** Queried shortest distance src → dst (0-indexed). */
  src: number;
  dst: number;
}

interface FloydState {
  dist: number[][];
  k: number | null;
  cell: [number, number] | null;
  src: number;
  dst: number;
  done: boolean;
}

const fmt = (d: number): string => (d >= INF ? '∞' : String(d));

function record(input: FloydInput): Frame<FloydState>[] {
  const n = input.n;
  const dist: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : INF)),
  );
  // Parallel roads keep the cheapest weight; a self-loop never beats the 0 diagonal.
  for (const [u, v, w] of input.edges) dist[u]![v] = Math.min(dist[u]![v]!, w);
  const { emit, frames } = createRecorder<FloydState>(() => ({
    dist: dist.map((r) => r.slice()),
    src: input.src,
    dst: input.dst,
    k: null,
    cell: null,
    done: false,
  }));

  emit(
    'INIT',
    `${n}×${n} matrix`,
    `Floyd-Warshall fills the ${n}×${n} all-pairs distance matrix. Start from direct road weights (∞ where no road, 0 on the diagonal); then, for each intermediate k (outer loop), let every pair i, j route via k if cheaper.`,
    { k: null, cell: null },
  );

  for (let k = 0; k < n; k++) {
    emit(
      'PHASE',
      `via k=${k}`,
      `Open intermediate node k=${k}: test whether routing any pair i → ${k} → j is shorter than the best i → j found so far.`,
      { k: k, cell: null },
    );
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const through = dist[i]![k]! + dist[k]![j]!;
        if (through < dist[i]![j]!) {
          const prev = dist[i]![j];
          dist[i]![j] = through;
          emit(
            'RELAX',
            `(${i},${j})=${through}`,
            `dist[${i}][${j}]: ${i}→${k}→${j} costs ${fmt(dist[i]![k]!)}+${fmt(dist[k]![j]!)}=${through}, beating the old ${fmt(prev!)}. Update dist[${i}][${j}] to ${through}.`,
            { k: k, cell: [i, j] },
          );
        }
      }
    }
  }

  const answer = dist[input.src]![input.dst]!;
  emit(
    'DONE',
    `dist[${input.src}][${input.dst}]=${fmt(answer)}`,
    answer >= INF
      ? `Matrix complete. dist[${input.src}][${input.dst}] is still ∞ — no route leads from ${input.src} to ${input.dst} — so the query answers -1.`
      : `Matrix complete. The queried shortest distance from ${input.src} to ${input.dst} is ${answer}.`,
    { k: null, cell: [input.src, input.dst], done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<FloydState>) {
  const s = frame.state;
  const grid = s.dist.map((row) => row.map((d) => fmt(d)));
  const ans = fmt(s.dist[s.src]![s.dst]!);
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="k" v={s.k ?? '—'} tone={s.k !== null ? 'accent' : undefined} />
        <RailStat k="cell" v={s.cell ? `(${s.cell[0]},${s.cell[1]})` : '—'} />
      </RailGroup>
      <RailResult
        label={`dist[${s.src}][${s.dst}]`}
        value={ans}
        tone={s.done ? 'good' : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <GridBoard
        grid={grid}
        cellTone={(r, c) => {
          if (s.cell && s.cell[0] === r && s.cell[1] === c) return 'active';
          if (s.done && r === s.src && c === s.dst) return 'path';
          return r === c ? 'visited' : '';
        }}
        active={s.cell}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<FloydState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="intermediate k" v={s.k ?? '—'} />
      <VizStatRow k="cell (i,j)" v={s.cell ? `(${s.cell[0]}, ${s.cell[1]})` : '—'} />
      <VizStatRow k="query" v={`dist[${s.src}][${s.dst}]`} />
      <VizStatRow k="answer" v={fmt(s.dist[s.src]![s.dst]!)} />
    </VizInspector>
  );
}

// 4 nodes. Direct 0→3 has no edge; cheapest 0→3 routes 0→1→2→3 = 3+2+4 = 9.
const G4: FloydInput = {
  n: 4,
  edges: [
    [0, 1, 3],
    [1, 2, 2],
    [2, 3, 4],
    [0, 2, 8],
    [1, 3, 12],
    [3, 0, 5],
  ],
  src: 0,
  dst: 3,
};

export const manifestId = 'imp-4-floyd-city-of-blinding-lights';
export const title = 'Floyd City of Blinding Lights';

// City 0 has no incoming road, so nothing can reach it from city 2.
const UNREACHABLE: FloydInput = {
  n: 4,
  edges: [
    [0, 1, 5],
    [0, 3, 24],
    [1, 3, 6],
    [2, 3, 4],
    [2, 1, 7],
  ],
  src: 2,
  dst: 0,
};

// The only route 1→3→2→0 runs "backwards" through the node order, so k must be the outer loop.
const LOOP_ORDER: FloydInput = {
  n: 4,
  edges: [
    [1, 3, 3],
    [3, 2, 1],
    [2, 0, 4],
  ],
  src: 1,
  dst: 0,
};

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'g4', label: '4 nodes · query 0→3', value: G4 },
    {
      id: 'unreachable',
      label: '4 nodes · query 2→0',
      value: UNREACHABLE,
      hint: 'Returns [-1] — no road enters city 0, so dist[2][0] stays ∞ and the query reports -1 instead of the sentinel.',
    },
    {
      id: 'loop-order',
      label: '4 nodes · query 1→0',
      value: LOOP_ORDER,
      hint: 'Returns [8] via 1 → 3 → 2 → 0 (3 + 1 + 4). With k as the innermost loop, dist[1][0] is decided before dist[3][0] exists and the query wrongly reports -1.',
    },
  ] satisfies SampleInput<FloydInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FloydState | undefined;
    if (!s) return { ok: true, label: '[-1]' };
    const d = s.dist[s.src]![s.dst]!;
    return { ok: true, label: `[${d >= INF ? -1 : d}]` };
  },
};
