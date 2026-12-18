import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder, GraphBoard } from '@linear-anim/runtime';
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
import type { AlternativeSimulator } from '../types';

const EDGE_WEIGHT = 6;
/** Stand-in for maxDistance (∞) in the recorded state. */
const INF = -1;

interface BSRInput {
  adj: number[][];
  pos: [number, number][];
  start: number;
}

interface BellmanState {
  adj: number[][];
  pos: [number, number][];
  /** 0-based start node (shown as start + 1). */
  start: number;
  /** The 1-based edge list the code scans, each undirected edge once. */
  edges: [number, number][];
  /** distance per 0-based node; INF = still maxDistance. */
  distance: number[];
  pass: number;
  /** Index into edges of the edge being relaxed, or null. */
  edgeAt: number | null;
  changed: boolean;
  /** Edge checks so far (two per edge per pass). */
  checks: number;
  relaxations: number;
  /** 0-based node whose distance just dropped. */
  lowered: number | null;
  result: number[] | null;
  done: boolean;
}

/** Each undirected edge once, 1-based, in adjacency order from its lower end. */
function edgeList(adj: number[][]): [number, number][] {
  const edges: [number, number][] = [];
  adj.forEach((neighbors, from) => {
    for (const to of neighbors) if (from < to) edges.push([from + 1, to + 1]);
  });
  return edges;
}

const fmt = (d: number) => (d === INF ? '∞' : String(d));

function record({ adj, pos, start }: BSRInput): Frame<BellmanState>[] {
  const n = adj.length;
  const edges = edgeList(adj);
  // Indexed 1..n like the Go code; slot 0 unused.
  const distance = new Array<number>(n + 1).fill(INF);
  let pass = 0;
  let edgeAt: number | null = null;
  let changed = false;
  let checks = 0;
  let relaxations = 0;
  let lowered: number | null = null;
  let result: number[] | null = null;
  const { emit, frames } = createRecorder<BellmanState>(() => ({
    adj,
    pos,
    start,
    edges,
    distance: distance.slice(1),
    pass,
    edgeAt,
    changed,
    checks,
    relaxations,
    lowered,
    result: result ? result.slice() : null,
    done: false,
  }));
  const s = start + 1;

  emit(
    'INIT',
    `${edges.length} edges`,
    `Bellman-Ford: no queue. Every node starts at maxDistance (∞), and each pass relaxes all ${edges.length} edges [${edges.map((e) => e.join('-')).join(', ')}] in both directions, weight 6.`,
    {},
  );

  distance[s] = 0;
  lowered = start;
  emit(
    'SEED',
    `distance[${s}] = 0`,
    `Set distance[${s}] = 0 for the source; every other node is still ∞.`,
    {},
  );
  lowered = null;

  for (pass = 1; pass < n; pass++) {
    changed = false;
    edgeAt = null;
    emit(
      'PASS',
      `pass ${pass}`,
      `Pass ${pass} of at most ${n - 1}: reset changed = false and scan every edge again.`,
      {},
    );
    for (let e = 0; e < edges.length; e++) {
      const [from, to] = edges[e]!;
      edgeAt = e;
      checks += 2;
      let moved = false;
      if (
        distance[from] !== INF &&
        (distance[to] === INF || distance[from]! + EDGE_WEIGHT < distance[to]!)
      ) {
        const before = distance[to]!;
        distance[to] = distance[from]! + EDGE_WEIGHT;
        changed = true;
        relaxations += 1;
        moved = true;
        lowered = to - 1;
        emit(
          'RELAX',
          `distance[${to}] = ${distance[to]}`,
          `Edge ${from}-${to}: distance[${from}] + 6 = ${distance[to]} beats distance[${to}] = ${fmt(before)}, so lower distance[${to}] to ${distance[to]} and set changed.`,
          {},
        );
        lowered = null;
      }
      if (
        distance[to] !== INF &&
        (distance[from] === INF || distance[to]! + EDGE_WEIGHT < distance[from]!)
      ) {
        const before = distance[from]!;
        distance[from] = distance[to]! + EDGE_WEIGHT;
        changed = true;
        relaxations += 1;
        moved = true;
        lowered = from - 1;
        emit(
          'RELAX_BACK',
          `distance[${from}] = ${distance[from]}`,
          `Edge ${from}-${to}, other direction: distance[${to}] + 6 = ${distance[from]} beats distance[${from}] = ${fmt(before)}, so lower distance[${from}] to ${distance[from]}.`,
          {},
        );
        lowered = null;
      }
      if (!moved) {
        const why =
          distance[from] === INF && distance[to] === INF
            ? `both ends are still ∞, so neither side can be relaxed yet`
            : `distance[${from}] = ${fmt(distance[from]!)} and distance[${to}] = ${fmt(distance[to]!)} differ by at most 6, so neither side improves`;
        emit('CHECK', `edge ${from}-${to}`, `Edge ${from}-${to}: ${why}.`, {});
      }
    }
    edgeAt = null;
    if (!changed) {
      emit(
        'STOP',
        `stable after ${pass}`,
        `Pass ${pass} lowered nothing, so every distance is final — break out early instead of running all ${n - 1} passes.`,
        {},
      );
      break;
    }
  }
  if (pass >= n) pass = n - 1;

  result = [];
  for (let vertex = 1; vertex <= n; vertex++) {
    if (vertex === s) {
      emit(
        'SKIP_START',
        `skip ${vertex}`,
        `Vertex ${vertex} is the start, so it is left out of the answer.`,
        {},
      );
      continue;
    }
    if (distance[vertex] === INF) {
      result.push(-1);
      emit(
        'UNREACHED',
        `${vertex}: -1`,
        `distance[${vertex}] is still maxDistance — no edge chain reaches it — so append -1. Result: [${result.join(', ')}].`,
        {},
      );
    } else {
      result.push(distance[vertex]!);
      emit(
        'APPEND',
        `${vertex}: ${distance[vertex]}`,
        `Append distance[${vertex}] = ${distance[vertex]}. Result: [${result.join(', ')}].`,
        {},
      );
    }
  }

  const reached = result.filter((d) => d >= 0).length;
  emit(
    'DONE',
    `${reached} reached`,
    `Return [${result.join(', ')}]: ${reached} reached, ${result.length - reached} at -1. It took ${checks} edge checks over ${pass} ${pass === 1 ? 'pass' : 'passes'}, where BFS touches each edge once.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<BellmanState>) {
  const s = frame.state;
  const edge = s.edgeAt === null ? null : s.edges[s.edgeAt]!;
  const lit: [number, number] | null = edge ? [edge[0] - 1, edge[1] - 1] : null;
  const reached = s.distance.filter((d, i) => i !== s.start && d !== INF).length;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="relax">
            <RailStat
              k="pass"
              v={s.pass === 0 ? '—' : `${s.pass}/${s.adj.length - 1}`}
              tone="accent"
            />
            <RailStat k="edge" v={edge ? `${edge[0]}-${edge[1]}` : '—'} />
            <RailStat
              k="changed"
              v={s.changed ? 'yes' : 'no'}
              tone={s.changed ? 'good' : undefined}
            />
            <RailStat k="checks" v={s.checks} tone="warn" />
            <RailStat k="lowered" v={s.relaxations} />
          </RailGroup>
          <RailGroup label="distance">
            {s.distance.map((d, i) => (
              <RailStat
                key={i}
                k={`n${i + 1}`}
                v={fmt(d)}
                tone={i === s.start ? 'accent' : i === s.lowered ? 'good' : undefined}
              />
            ))}
          </RailGroup>
          {s.result && <RailStack label="result" items={s.result} highlightEnd="top" />}
          {s.done && <RailResult label="reached" value={reached} tone="good" />}
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${node === s.lowered ? 2 : s.distance[node] !== INF ? 1 : 0}`}
        label={(node) => String(node + 1)}
        nodeBadge={(node) => ({
          text: s.distance[node] === INF ? '∞' : `d:${s.distance[node]}`,
          tone:
            node === s.start
              ? 'accent'
              : node === s.lowered
                ? 'good'
                : s.distance[node] !== INF
                  ? 'good'
                  : 'muted',
        })}
        activeNode={s.lowered}
        highlightEdge={lit}
        edgeTone={s.lowered !== null ? 'good' : 'active'}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<BellmanState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const edge = s.edgeAt === null ? null : s.edges[s.edgeAt]!;
  return (
    <VizInspector>
      <VizStatRow k="start" v={s.start + 1} />
      <VizStatRow k="pass" v={s.pass || '—'} />
      <VizStatRow k="edge" v={edge ? `${edge[0]}-${edge[1]}` : '—'} />
      <VizStatRow k="changed" v={s.changed ? 'true' : 'false'} />
      <VizStatRow k="edge checks" v={s.checks} />
      <VizStatRow k="result" v={s.result ? `[${s.result.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-0-01-bfs-shortest-reach';
export const approachId = 'bellman-ford-relaxation';

export const simulator: AlternativeSimulator = {
  time: 'O(V·E) worst case',
  space: 'O(V)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BellmanState | undefined;
    if (!s || !s.result) return { ok: false, label: 'no run' };
    const reached = s.result.filter((d) => d >= 0).length;
    return { ok: true, label: `[${s.result.join(', ')}] · ${reached} reached` };
  },
};
