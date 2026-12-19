import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

const INF = 1 << 30;

interface FloydInput {
  n: number;
  edges: [number, number, number][];
  src: number;
  dst: number;
}

interface DijkstraState {
  direct: number[][];
  /** Finished rows (one per source already run). */
  all: number[][];
  /** The source whose Dijkstra run is in progress. */
  source: number | null;
  distances: number[];
  used: boolean[];
  vertex: number | null;
  neighbor: number | null;
  picks: number;
  relaxes: number;
  src: number;
  dst: number;
  result: number | null;
}

const fmt = (d: number): string => (d >= INF ? '∞' : String(d));

function record(input: FloydInput): Frame<DijkstraState>[] {
  const n = input.n;
  const direct = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : INF)),
  );
  for (const [u, v, w] of input.edges) if (w < direct[u]![v]!) direct[u]![v] = w;
  const all: number[][] = [];
  let source: number | null = null;
  let distances: number[] = [];
  let used: boolean[] = [];
  let vertex: number | null = null;
  let neighbor: number | null = null;
  let picks = 0;
  let relaxes = 0;
  let result: number | null = null;

  const { emit, frames } = createRecorder<DijkstraState>(() => ({
    direct,
    all: all.map((row) => row.slice()),
    source,
    distances: distances.slice(),
    used: used.slice(),
    vertex,
    neighbor,
    picks,
    relaxes,
    src: input.src,
    dst: input.dst,
    result,
  }));

  emit(
    'INIT',
    `${n}×${n} direct roads`,
    `direct[from][to] = cheapest road weight (∞ where no road, 0 on the diagonal). Instead of relaxing through every k, run one Dijkstra per source — ${n} runs, each filling one row of distances.`,
  );

  for (let s = 0; s < n; s++) {
    source = s;
    distances = new Array<number>(n).fill(INF);
    used = new Array<boolean>(n).fill(false);
    distances[s] = 0;
    vertex = null;
    neighbor = null;
    emit(
      'SOURCE',
      `Dijkstra from ${s}`,
      `Source ${s}: every distance starts at ∞ except distances[${s}] = 0, and no vertex is used yet.`,
    );
    for (let round = 0; round < n; round++) {
      let pick = -1;
      for (let c = 0; c < n; c++) {
        if (!used[c] && (pick === -1 || distances[c]! < distances[pick]!)) pick = c;
      }
      neighbor = null;
      if (pick === -1 || distances[pick]! === INF) {
        vertex = pick === -1 ? null : pick;
        const left = used.map((u, i) => (u ? -1 : i)).filter((i) => i >= 0);
        emit(
          'STOP',
          `rest unreachable`,
          `The closest unused ${left.length === 1 ? 'vertex' : 'vertices'} (${left.join(', ')}) ${left.length === 1 ? 'is' : 'are'} still ∞ — no road leads there from ${s}. Break: ${left.length === 1 ? 'it stays' : 'they stay'} ∞ in row ${s}.`,
        );
        break;
      }
      used[pick] = true;
      vertex = pick;
      picks++;
      emit(
        'PICK',
        `use ${pick} (d=${distances[pick]})`,
        `Scan the unused vertices: ${pick} has the smallest distance, ${distances[pick]}. Mark it used — its distance from ${s} is final.`,
      );
      for (let nb = 0; nb < n; nb++) {
        const weight = direct[pick]![nb]!;
        if (weight === INF || distances[pick]! + weight >= distances[nb]!) continue;
        const old = distances[nb]!;
        distances[nb] = distances[pick]! + weight;
        neighbor = nb;
        relaxes++;
        emit(
          'RELAX',
          `d[${nb}] = ${distances[nb]}`,
          `Road ${pick}→${nb} (${weight}): ${distances[pick]} + ${weight} = ${distances[nb]} beats ${fmt(old)}, so distances[${nb}] = ${distances[nb]}.`,
        );
      }
    }
    all.push(distances.slice());
    vertex = null;
    neighbor = null;
    emit(
      'ROW',
      `row ${s} = [${distances.map(fmt).join(', ')}]`,
      `Dijkstra from ${s} is done: store [${distances.map(fmt).join(', ')}] as allDistances[${s}].`,
    );
  }

  source = null;
  distances = [];
  used = [];
  const d = all[input.src]![input.dst]!;
  result = d >= INF ? -1 : d;
  emit(
    'QUERY',
    `query ${input.src}→${input.dst} = ${result}`,
    d >= INF
      ? `Query ${input.src}→${input.dst}: allDistances[${input.src}][${input.dst}] is ∞ — no route — so results gets -1.`
      : `Query ${input.src}→${input.dst}: look up allDistances[${input.src}][${input.dst}] = ${d} and store it in results.`,
  );
  emit(
    'DONE',
    `dist[${input.src}][${input.dst}]=${fmt(d)}`,
    `Return [${result}] — ${n} Dijkstra runs, ${picks} vertex picks and ${relaxes} relaxations.`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DijkstraState>) {
  const s = frame.state;
  const n = s.direct.length;
  const rowOf = (r: number) =>
    r < s.all.length ? s.all[r]! : r === s.source ? s.distances : s.direct[r]!;
  const grid = Array.from({ length: n }, (_, r) => rowOf(r).map(fmt));
  const done = s.result !== null;
  const cell: [number, number] | null =
    s.source !== null && s.neighbor !== null
      ? [s.source, s.neighbor]
      : s.source !== null && s.vertex !== null
        ? [s.source, s.vertex]
        : done
          ? [s.src, s.dst]
          : null;
  const answer = s.all[s.src]?.[s.dst];
  const rail = (
    <>
      <RailGroup label="dijkstra">
        <RailStat k="source" v={s.source ?? '—'} tone={s.source !== null ? 'accent' : undefined} />
        <RailStat k="vertex" v={s.vertex ?? '—'} />
        <RailStat k="used" v={s.source !== null ? `${s.used.filter(Boolean).length}/${n}` : '—'} />
        <RailStat k="rows done" v={`${s.all.length}/${n}`} />
        <RailStat k="picks · relax" v={`${s.picks} · ${s.relaxes}`} />
      </RailGroup>
      <RailResult
        label={`dist[${s.src}][${s.dst}]`}
        value={answer === undefined ? '…' : fmt(answer)}
        tone={done ? 'good' : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <GridBoard
        grid={grid}
        cellTone={(r, c) => {
          if (r === s.source) {
            if (c === s.neighbor) return 'path';
            if (c === s.vertex) return 'active';
            return s.used[c] ? 'visited' : '';
          }
          if (done && r === s.src && c === s.dst) return 'found';
          if (r >= s.all.length) return 'blocked';
          return '';
        }}
        active={cell}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DijkstraState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="source" v={s.source ?? '—'} />
      <VizStatRow
        k="distances"
        v={s.source !== null ? `[${s.distances.map(fmt).join(', ')}]` : '—'}
      />
      <VizStatRow k="vertex" v={s.vertex ?? '—'} />
      <VizStatRow k="rows done" v={s.all.length} />
      <VizStatRow k="answer" v={s.result ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-4-floyd-city-of-blinding-lights';
export const approachId = 'all-sources-dijkstra';

export const simulator: AlternativeSimulator = {
  time: 'O(V³ + E + Q)',
  space: 'O(V² + Q)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DijkstraState | undefined;
    return { ok: true, label: `[${s?.result ?? -1}]` };
  },
};
