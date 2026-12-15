import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { ArrayRow, createRecorder, GraphBoard } from '@linear-anim/runtime';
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

const INF = 1e9;

interface DijkstraInput {
  n: number;
  /** [u, v, weight], undirected; the judge adds both directions, in this order. */
  edges: [number, number, number][];
  src: number;
  target: number;
  pos: [number, number][];
}

interface BellmanState {
  adj: number[][];
  pos: [number, number][];
  /** w[v][u] = weight of edge v–u, or -1 when no edge (for the board labels). */
  w: number[][];
  distance: number[];
  /** Last node that improved each distance — only to light the final route. */
  parent: number[];
  pass: number;
  maxPass: number;
  changed: boolean;
  checks: number;
  relaxations: number;
  active: number | null;
  edge: [number, number] | null;
  path: number[];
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

function build(input: DijkstraInput) {
  const out: [number, number][][] = Array.from({ length: input.n }, () => []);
  const adj: number[][] = Array.from({ length: input.n }, () => []);
  const w: number[][] = Array.from({ length: input.n }, () => new Array<number>(input.n).fill(-1));
  for (const [a, b, wt] of input.edges) {
    out[a]!.push([b, wt]);
    out[b]!.push([a, wt]);
    adj[a]!.push(b);
    adj[b]!.push(a);
    if (w[a]![b]! < 0 || wt < w[a]![b]!) {
      w[a]![b] = wt;
      w[b]![a] = wt;
    }
  }
  return { out, adj, w };
}

function record(input: DijkstraInput): Frame<BellmanState>[] {
  const n = input.n;
  const { out, adj, w } = build(input);
  const distance = new Array<number>(n).fill(INF);
  const parent = new Array<number>(n).fill(-1);
  const maxPass = Math.max(n - 1, 0);
  let pass = 0;
  let changed = false;
  let checks = 0;
  let relaxations = 0;
  let path: number[] = [];

  const { emit, frames } = createRecorder<BellmanState>(() => ({
    adj,
    pos: input.pos,
    w,
    distance: distance.slice(),
    parent: parent.slice(),
    pass,
    maxPass,
    changed,
    checks,
    relaxations,
    active: null,
    edge: null,
    path: path.slice(),
    src: input.src,
    target: input.target,
    done: false,
  }));

  emit(
    'INIT',
    'distance all ∞',
    `Bellman-Ford keeps no heap: distance starts at ∞ for all ${n} nodes, then whole passes over every edge relax what they can, up to ${maxPass} passes.`,
    { active: null, edge: null },
  );
  distance[input.src] = 0;
  emit('SOURCE', `distance[${input.src}]=0`, `The source ${input.src} costs nothing to reach: distance[${input.src}] = 0.`, {
    active: input.src,
    edge: null,
  });

  for (pass = 1; pass < n; pass++) {
    changed = false;
    emit(
      'PASS',
      `pass ${pass}/${maxPass}`,
      `Pass ${pass} of at most ${maxPass}: set changed = false and sweep every node's edges in index order 0..${n - 1}.`,
      { active: null, edge: null },
    );
    for (let from = 0; from < n; from++) {
      if (distance[from]! >= INF) {
        emit(
          'UNREACHED',
          `${from} is ∞`,
          `distance[${from}] is still ∞ — no route reaches ${from} yet, so its edges cannot help. Skip it this pass.`,
          { active: from, edge: null },
        );
        continue;
      }
      const kept: number[] = [];
      for (const [next, weight] of out[from]!) {
        checks++;
        const candidate = distance[from]! + weight;
        if (candidate < distance[next]!) {
          const prev = distance[next]!;
          distance[next] = candidate;
          parent[next] = from;
          changed = true;
          relaxations++;
          emit(
            'RELAX',
            `${from}→${next}: ${candidate}`,
            `Edge ${from}→${next} (weight ${weight}): ${distance[from]} + ${weight} = ${candidate} beats ${fmt(prev)}, so distance[${next}] = ${candidate} and changed = true.`,
            { active: from, edge: [from, next] },
          );
        } else {
          kept.push(next);
        }
      }
      if (kept.length > 0) {
        emit(
          'KEEP',
          `${from}: keep ${kept.join(',')}`,
          `From ${from} (distance ${distance[from]}), the ${kept.length === 1 ? 'edge' : 'edges'} to ${joinNodes(kept)} ${kept.length === 1 ? 'offers' : 'offer'} nothing cheaper than what ${kept.length === 1 ? 'it has' : 'they have'}. Keep ${kept.length === 1 ? 'it' : 'them'}.`,
          { active: from, edge: null },
        );
      }
    }
    if (!changed) {
      emit(
        'STOP',
        `pass ${pass}: no change`,
        `Pass ${pass} improved nothing, so every distance is final — break early instead of running all ${maxPass} passes.`,
        { active: null, edge: null },
      );
      break;
    }
  }

  const target = input.target;
  if (distance[target]! < INF) {
    path = [target];
    for (let at = target; parent[at]! !== -1; at = parent[at]!) path.unshift(parent[at]!);
  }
  emit(
    'DONE',
    `dist ${distList(distance)}`,
    distance[target]! < INF
      ? `Return distance = ${distList(distance)} after ${checks} edge checks and ${relaxations} relaxations. ${input.src}→${target} costs ${distance[target]} via [${path.join(' → ')}].`
      : `Return distance = ${distList(distance)} after ${checks} edge checks. Node ${target} stays ∞ — no route from ${input.src} reaches it.`,
    { active: null, edge: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<BellmanState>) {
  const s = frame.state;
  const onPath = new Set(s.done ? s.path : []);
  const pathEdges: [number, number][] =
    s.done && s.path.length > 1
      ? s.path.slice(0, -1).map((u, i) => [u, s.path[i + 1]!] as [number, number])
      : [];
  const reached = s.distance.filter((d) => d < INF).length;
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="pass" v={s.pass === 0 ? '—' : `${Math.min(s.pass, s.maxPass)}/${s.maxPass}`} />
        <RailStat k="changed" v={s.pass === 0 ? '—' : String(s.changed)} tone="accent" />
        <RailStat k="checks" v={s.checks} />
        <RailStat k="relaxed" v={s.relaxations} />
        <RailStat k="reached" v={`${reached}/${s.adj.length}`} />
      </RailGroup>
      <RailStack
        label="distance[ ]"
        items={s.distance.map((d, i) => ({
          label: `${i}: ${fmt(d)}`,
          ...(onPath.has(i)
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
        <RailResult label={`dist[${s.target}]`} value={fmt(s.distance[s.target]!)} tone="accent" />
      )}
    </>
  );
  return (
    <VizStage rail={rail} railWidth={136}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => {
          if (onPath.has(node)) return 'team-1';
          if (s.distance[node]! < INF) return 'team-2';
          return 'team-0';
        }}
        nodeBadge={(node) => {
          const d = s.distance[node];
          if (d === undefined) return null;
          const isInf = d >= INF;
          const tone = onPath.has(node)
            ? 'good'
            : node === s.active
              ? 'accent'
              : isInf
                ? 'muted'
                : 'warn';
          return { text: isInf ? '∞' : `d:${d}`, tone };
        }}
        activeNode={s.active}
        highlightEdge={s.edge}
        highlightEdges={pathEdges}
        edgeLabel={(v, u) => (s.w[v]![u]! >= 0 ? s.w[v]![u] : undefined)}
        width={360}
        height={286}
      />
      <div style={{ alignSelf: 'center' }}>
        <ArrayRow
          values={s.distance.map(fmt)}
          cellTone={(i) =>
            onPath.has(i)
              ? 'found'
              : s.edge?.[1] === i
                ? 'lo'
                : i === s.active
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

function Inspector({ frame }: InspectorProps<BellmanState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="source" v={s.src} />
      <VizStatRow k="target" v={s.target} />
      <VizStatRow k="pass" v={s.pass === 0 ? '—' : `${Math.min(s.pass, s.maxPass)} / ${s.maxPass}`} />
      <VizStatRow k="changed" v={String(s.changed)} />
      <VizStatRow k="edge checks" v={s.checks} />
      <VizStatRow k="distance" v={distList(s.distance)} />
      <VizStatRow k="route" v={s.path.length ? `[${s.path.join(' → ')}]` : '—'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-6-find-shortest-path-with-dijkstra-s';
export const approachId = 'bellman-ford-edge-relaxation';

export const simulator: AlternativeSimulator = {
  time: 'O(V·E) worst case',
  space: 'O(V)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BellmanState | undefined;
    return { ok: true, label: s ? `dist ${distList(s.distance)}` : 'dist []' };
  },
};
