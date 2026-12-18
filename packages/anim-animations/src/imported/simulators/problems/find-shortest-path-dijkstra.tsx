import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, GraphBoard } from '@linear-anim/runtime';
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

const INF = 1e9;

interface DijkstraInput {
  n: number;
  /**
   * [u, v, weight], undirected, weight ≥ 0. The judge builds the same undirected
   * adjacency (both directions, in this order) before calling the solution, which
   * returns dist for every node; `target` only picks the route this animation traces.
   */
  edges: [number, number, number][];
  src: number;
  target: number;
  pos: [number, number][];
}

/** One min-heap entry: a tentative distance pushed for a node. */
type HeapEntry = [number, number];

interface DijkstraState {
  adj: number[][];
  pos: [number, number][];
  /** w[v][u] = weight of edge v–u, or -1 when no edge. */
  w: number[][];
  dist: number[];
  settled: boolean[];
  parent: number[];
  heap: HeapEntry[];
  active: number | null;
  edge: [number, number] | null;
  path: number[];
  pathEdge: [number, number] | null;
  src: number;
  target: number;
  done: boolean;
}

const fmt = (d: number): string => (d >= INF ? '∞' : String(d));
const distList = (dist: readonly number[]) => `[${dist.map(fmt).join(', ')}]`;
const joinNodes = (nodes: readonly number[]) =>
  nodes.length === 1
    ? String(nodes[0])
    : `${nodes.slice(0, -1).join(', ')} and ${nodes[nodes.length - 1]}`;

function build(input: DijkstraInput): { adj: number[][]; w: number[][] } {
  const adj: number[][] = Array.from({ length: input.n }, () => []);
  const w: number[][] = Array.from({ length: input.n }, () => new Array<number>(input.n).fill(-1));
  for (const [a, b, wt] of input.edges) {
    adj[a]!.push(b);
    adj[b]!.push(a);
    if (w[a]![b]! < 0 || wt < w[a]![b]!) {
      w[a]![b] = wt;
      w[b]![a] = wt;
    }
  }
  return { adj, w };
}

function record(input: DijkstraInput): Frame<DijkstraState>[] {
  const n = input.n;
  const { adj, w } = build(input);
  const pos = input.pos;
  const dist = new Array<number>(n).fill(INF);
  const settled = new Array<boolean>(n).fill(false);
  const parent = new Array<number>(n).fill(-1);
  const heap: HeapEntry[] = [];
  let path: number[] = [];
  const { emit, frames } = createRecorder<DijkstraState>(() => ({
    adj,
    pos,
    w,
    dist: dist.slice(),
    settled: settled.slice(),
    parent: parent.slice(),
    heap: heap.map((entry) => [entry[0], entry[1]] as HeapEntry),
    src: input.src,
    target: input.target,
    active: null,
    edge: null,
    path: path.slice(),
    pathEdge: null,
    done: false,
  }));

  // Smallest distance first; equal distances leave in push order.
  const push = (entry: HeapEntry) => {
    let at = heap.length;
    while (at > 0 && heap[at - 1]![0] > entry[0]) at--;
    heap.splice(at, 0, entry);
  };

  dist[input.src] = 0;
  push([0, input.src]);
  emit(
    'INIT',
    `dist[${input.src}]=0`,
    `Dijkstra from source ${input.src} on an undirected graph with nonnegative weights. Set dist[${input.src}] = 0 and every other distance to ∞, and start the min-heap with (0, ${input.src}).`,
    { active: null, edge: null, pathEdge: null },
  );

  while (heap.length > 0) {
    const [d, u] = heap.shift() as HeapEntry;
    if (d > dist[u]!) {
      emit(
        'STALE',
        `stale (${d}, ${u})`,
        `Pop (${d}, ${u}) — stale: dist[${u}] is already ${fmt(dist[u]!)}, found after this entry was pushed. Skip it.`,
        { active: u, edge: null, pathEdge: null },
      );
      continue;
    }
    settled[u] = true;
    emit(
      'SETTLE',
      `settle ${u} (${d})`,
      `Pop (${d}, ${u}), the smallest entry in the heap. It matches dist[${u}], so ${u} is settled: no route can reach it for less than ${d}.`,
      { active: u, edge: null, pathEdge: null },
    );

    const done: number[] = [];
    for (const v of adj[u]!) {
      const weight = w[u]![v]!;
      const cand = d + weight;
      if (settled[v] && v !== u) {
        if (!done.includes(v)) done.push(v);
        continue;
      }
      if (cand < dist[v]!) {
        const prev = dist[v]!;
        dist[v] = cand;
        parent[v] = u;
        push([cand, v]);
        emit(
          'RELAX',
          `${u}–${v}: ${cand}`,
          `Relax edge ${u}–${v} (weight ${weight}): ${d} + ${weight} = ${cand} beats ${v}'s ${fmt(prev)}. Set dist[${v}] = ${cand}, parent[${v}] = ${u}, and push (${cand}, ${v}).`,
          { active: u, edge: [u, v], pathEdge: null },
        );
      } else {
        emit(
          'KEEP',
          `${u}–${v}: keep ${fmt(dist[v]!)}`,
          `Edge ${u}–${v} (weight ${weight}) offers ${d} + ${weight} = ${cand}, no better than ${v}'s ${fmt(dist[v]!)}. Keep it and push nothing.`,
          { active: u, edge: [u, v], pathEdge: null },
        );
      }
    }
    if (done.length > 0) {
      emit(
        'SKIP',
        `${joinNodes(done)} settled`,
        `${done.length === 1 ? 'Neighbor' : 'Neighbors'} ${joinNodes(done)} ${done.length === 1 ? 'is' : 'are'} already settled, so ${d} + weight cannot improve ${done.length === 1 ? 'it' : 'them'}.`,
        { active: u, edge: null, pathEdge: null },
      );
    }
  }

  const target = input.target;
  if (dist[target]! >= INF) {
    emit(
      'DONE',
      `dist ${distList(dist)}`,
      `The heap is empty, so every reachable node is settled: dist = ${distList(dist)}. Node ${target} stays at ∞ — no route from ${input.src} reaches it.`,
      { active: null, edge: null, pathEdge: null, done: true },
      'good',
    );
    return frames;
  }

  // Walk parents back from the target so the winning route lights up.
  path = [target];
  emit(
    'REBUILD',
    `path tail ${target}`,
    `dist is final. The code returns only dist; to show the winning route, trace ${target} back through the node that last relaxed each distance (parent[]).`,
    {
      active: target,
      path: path.slice(),
      pathEdge: null,
      edge: null,
    },
  );
  for (let at = target; parent[at]! !== -1; at = parent[at]!) {
    const p = parent[at]!;
    path.unshift(p);
    emit(
      'REBUILD',
      `parent ${at} ← ${p}`,
      `parent[${at}] = ${p}, so step back along the shortest-path tree. Route so far: [${path.join(' → ')}].`,
      { active: p, path: path.slice(), pathEdge: [p, at], edge: null },
    );
  }

  const direct = w[input.src]![target]!;
  const detour =
    direct > dist[target]! && path.length > 2
      ? ` — the ${path.length - 1}-edge detour beats the direct edge of weight ${direct}`
      : '';
  emit(
    'DONE',
    `dist ${distList(dist)}`,
    `Heap empty: return dist = ${distList(dist)}. The cheapest route ${input.src}→${target} is [${path.join(' → ')}] costing ${fmt(dist[target]!)}${detour}.`,
    { active: null, edge: null, path: path.slice(), pathEdge: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DijkstraState>) {
  const s = frame.state;
  const settledCount = s.settled.filter(Boolean).length;
  const onPath = new Set(s.path);
  const pathEdges: [number, number][] =
    s.done && s.path.length > 1
      ? s.path.slice(0, -1).map((u, i) => [u, s.path[i + 1]!] as [number, number])
      : [];
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="active" v={s.active ?? '—'} tone="accent" />
        <RailStat k="settled" v={`${settledCount}/${s.adj.length}`} />
      </RailGroup>
      <RailStack
        label="min-heap"
        bottomLabel="next"
        highlightEnd="bottom"
        items={s.heap.map(([d, v]) =>
          d > s.dist[v]! ? { label: `(${d}, ${v}) stale`, tone: 'warn' as const } : `(${d}, ${v})`,
        )}
      />
      <RailStack
        label="dist[ ]"
        items={s.dist.map((d, i) => ({
          label: `${i}: ${fmt(d)}`,
          ...(onPath.has(i) && s.path.length > 0
            ? { tone: 'good' as const }
            : s.settled[i]
              ? { tone: 'good' as const }
              : i === s.active
                ? { tone: 'accent' as const }
                : {}),
        }))}
      />
      {s.done ? (
        <RailResult
          label="route"
          value={
            <span style={{ whiteSpace: 'nowrap' }}>
              {s.path.length ? s.path.join('→') : 'none'}
            </span>
          }
          tone={s.path.length ? 'good' : 'bad'}
        />
      ) : (
        <RailResult label={`dist[${s.target}]`} value={fmt(s.dist[s.target]!)} tone="accent" />
      )}
    </>
  );
  return (
    <VizStage rail={rail} railWidth={136}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => {
          if (onPath.has(node) && s.path.length > 0) return 'team-1';
          if (s.settled[node]) return 'team-2';
          return 'team-0';
        }}
        nodeBadge={(node) => {
          const d = s.dist[node];
          if (d === undefined) return null;
          const isInf = d >= INF;
          const tone =
            onPath.has(node) && s.path.length > 0
              ? 'good'
              : s.settled[node]
                ? 'good'
                : node === s.active
                  ? 'accent'
                  : isInf
                    ? 'muted'
                    : 'warn';
          return { text: isInf ? '∞' : `d:${d}`, tone };
        }}
        activeNode={s.active}
        highlightEdge={s.pathEdge ?? s.edge}
        highlightEdges={pathEdges}
        edgeLabel={(v, u) => (s.w[v]![u]! >= 0 && s.w[v]![u]! < INF ? s.w[v]![u] : undefined)}
        width={360}
        height={286}
      />
      <div style={{ alignSelf: 'center' }}>
        <ArrayRow
          values={s.dist.map(fmt)}
          cellTone={(i) =>
            onPath.has(i) && s.path.length > 0
              ? 'found'
              : s.edge?.[1] === i
                ? 'lo'
                : s.settled[i]
                  ? 'hi'
                  : ''
          }
          label={(i) => `dist[${i}]`}
          pointerSpace={false}
        />
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DijkstraState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const settledCount = s.settled.filter(Boolean).length;
  return (
    <VizInspector>
      <VizStatRow k="source" v={s.src} />
      <VizStatRow k="target" v={s.target} />
      <VizStatRow k="active" v={s.active ?? '—'} />
      <VizStatRow k="settled" v={`${settledCount} / ${s.adj.length}`} />
      <VizStatRow
        k="heap"
        v={s.heap.length ? s.heap.map(([d, v]) => `(${d}, ${v})`).join(' ') : '∅'}
      />
      <VizStatRow k="dist" v={distList(s.dist)} />
      <VizStatRow k="route" v={s.path.length ? `[${s.path.join(' → ')}]` : '—'} />
    </VizInspector>
  );
}

/*
 * Layout for the "detour wins" story (360 × 286 board):
 *   cheap route over the top:     0 → 1 → 2 → 3 → 5  (cost 8)
 *   alternate hub in the middle:  1/2 → 4 → 5
 *   expensive direct underneath:  0 ──────────→ 5  (cost 10)
 * 0 and 5 sit in the bottom corners, so the weight-10 edge runs along the floor
 * and no two edges cross — every weight label sits on its own edge, clear of the others.
 */
const G6: DijkstraInput = {
  n: 6,
  edges: [
    [0, 1, 2],
    [0, 5, 10],
    [1, 2, 2],
    [1, 4, 5],
    [2, 3, 1],
    [3, 5, 3],
    [4, 5, 1],
    [2, 4, 6],
  ],
  src: 0,
  target: 5,
  pos: [
    [33, 240], // 0 source
    [97, 48], // 1
    [180, 48], // 2
    [263, 48], // 3
    [180, 150], // 4 alternate
    [327, 240], // 5 target
  ],
};

/*
 * Source 4 is the last index, so a single relaxation pass in index order finds
 * almost nothing. Top row 4 – 2 – 0, bottom row 1 – 3: node 1 is cheapest via
 * 2, 0 and 3 (cost 4) although 4–1 (6) and 2–1 (4) reach it first, which leaves
 * three stale heap entries behind.
 */
const SRC4: DijkstraInput = {
  n: 5,
  edges: [
    [4, 2, 1],
    [2, 0, 1],
    [4, 1, 6],
    [2, 1, 4],
    [0, 3, 1],
    [1, 3, 1],
    [2, 3, 5],
  ],
  src: 4,
  target: 1,
  pos: [
    [308, 44], // 0
    [110, 242], // 1 target
    [176, 44], // 2
    [242, 242], // 3
    [44, 44], // 4 source
  ],
};

export const manifestId = 'imp-6-find-shortest-path-with-dijkstra-s';
export const title = "Find Shortest Path with Dijkstra's";

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'g6', label: '6 nodes · detour wins', value: G6 },
    {
      id: 'src4-stale',
      label: 'source 4 · stale entries',
      value: SRC4,
      hint: 'Expected [2, 4, 1, 3, 0]. From source 4, node 1 is cheapest through 2, 0 and 3 (1 + 1 + 1 + 1 = 4), not by the direct edge of weight 6, and node 3 costs 3 through 0 instead of 6 through 2. Freezing a node when it is first pushed leaves both at 6, and one relaxation pass in index order fails because the source is the last node.',
    },
  ] satisfies SampleInput<DijkstraInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DijkstraState | undefined;
    return { ok: true, label: s ? `dist ${distList(s.dist)}` : 'dist []' };
  },
};
