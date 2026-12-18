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

interface TSInput {
  adj: number[][];
  pos: [number, number][];
}

// color: 0 = still waiting on an incoming edge → team-0, 2 = in the queue → team-2,
// 1 = appended to the order → team-1
interface KahnState {
  adj: number[][];
  pos: [number, number][];
  indegree: number[];
  color: number[];
  queue: number[];
  order: number[];
  /** Edges counted or released so far (the extra pass this method makes). */
  edgeWork: number;
  active: number | null;
  edge: [number, number] | null;
  done: boolean;
}

const list = (values: readonly number[]) => `[${values.join(', ')}]`;
const joinNodes = (nodes: readonly number[]) =>
  nodes.length === 1
    ? String(nodes[0])
    : `${nodes.slice(0, -1).join(', ')} and ${nodes[nodes.length - 1]}`;

/** Every node exactly once and every edge u → v with u placed before v. */
function isTopologicalOrder(adj: readonly number[][], order: readonly number[]): boolean {
  if (order.length !== adj.length) return false;
  const at = new Array<number>(adj.length).fill(-1);
  order.forEach((node, index) => {
    at[node] = index;
  });
  if (at.some((index) => index < 0)) return false;
  return adj.every((next, u) => next.every((v) => at[u]! < at[v]!));
}

function record({ adj, pos }: TSInput): Frame<KahnState>[] {
  const n = adj.length;
  const indegree = new Array<number>(n).fill(0);
  const color = new Array<number>(n).fill(0);
  let queue: number[] = [];
  const order: number[] = [];
  let edgeWork = 0;

  const { emit, frames } = createRecorder<KahnState>(() => ({
    adj,
    pos,
    indegree: indegree.slice(),
    color: color.slice(),
    queue: queue.slice(),
    order: order.slice(),
    edgeWork,
    active: null,
    edge: null,
    done: false,
  }));

  emit(
    'INIT',
    `indegree ${list(indegree)}`,
    `No recursion here: count each node's incoming edges first. indegree starts as ${n} zeros; a node may be output once nothing points to it any more.`,
    { active: null, edge: null },
  );

  for (let from = 0; from < n; from++) {
    const next = adj[from]!;
    if (next.length === 0) continue;
    for (const neighbor of next) {
      indegree[neighbor]!++;
      edgeWork++;
    }
    emit(
      'COUNT',
      `${from} → ${list(next)}`,
      `Node ${from} points to ${joinNodes(next)}, so indegree[${next.join('], indegree[')}] ${next.length === 1 ? 'goes' : 'each go'} up by 1. indegree is now ${list(indegree)}.`,
      { active: from, edge: null },
    );
  }

  for (let vertex = 0; vertex < n; vertex++) {
    if (indegree[vertex] === 0) {
      color[vertex] = 2;
      queue.push(vertex);
    }
  }
  emit(
    'SEED',
    `queue ${list(queue)}`,
    queue.length > 0
      ? `Nodes ${list(queue)} have indegree 0 — nothing must come before them — so they start the queue.`
      : 'No node has indegree 0, so the queue starts empty.',
    { active: null, edge: null },
  );

  while (queue.length > 0) {
    const vertex = queue[0]!;
    queue = queue.slice(1);
    color[vertex] = 1;
    order.push(vertex);
    emit(
      'TAKE',
      `take ${vertex}`,
      `Dequeue node ${vertex} and append it to the order: ${list(order)}. Every node pointing to it is already placed.`,
      { active: vertex, edge: null },
    );
    for (const neighbor of adj[vertex]!) {
      indegree[neighbor]!--;
      edgeWork++;
      if (indegree[neighbor] === 0) {
        color[neighbor] = 2;
        queue.push(neighbor);
        emit(
          'FREE',
          `${vertex}→${neighbor} · ${neighbor} free`,
          `Edge ${vertex}→${neighbor} is used up: indegree[${neighbor}] drops to 0, so nothing still blocks ${neighbor} — enqueue it.`,
          { active: vertex, edge: [vertex, neighbor] },
        );
      } else {
        emit(
          'LOWER',
          `${vertex}→${neighbor} · ${neighbor} needs ${indegree[neighbor]}`,
          `Edge ${vertex}→${neighbor} is used up: indegree[${neighbor}] drops to ${indegree[neighbor]}, so ${neighbor} still waits.`,
          { active: vertex, edge: [vertex, neighbor] },
        );
      }
    }
  }

  if (order.length !== n) {
    emit(
      'DONE',
      'cycle — no order',
      `The queue emptied after only ${order.length} of ${n} nodes: the rest sit on a cycle, so no topological order exists.`,
      { active: null, edge: null, done: true },
      'bad',
    );
    return frames;
  }
  emit(
    'DONE',
    `order ${list(order)}`,
    `All ${n} nodes were output, each after every node pointing to it: return ${list(order)}. Each of the ${edgeWork / 2} edges was touched twice — once to count, once to release.`,
    { active: null, edge: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<KahnState>) {
  const s = frame.state;
  const rail = (
    <>
      <RailStack
        label="queue"
        bottomLabel="front"
        highlightEnd="bottom"
        items={s.queue.map(String)}
      />
      <RailStack label="order" items={s.order.map(String)} highlightEnd="none" />
      <RailGroup label="scan">
        <RailStat k="current" v={s.active ?? '—'} tone="accent" />
        <RailStat k="indegree" v={list(s.indegree)} />
        <RailStat k="edge work" v={s.edgeWork} />
        <RailStat k="placed" v={`${s.order.length}/${s.adj.length}`} />
      </RailGroup>
      {s.done && (
        <RailResult
          label="topo order"
          value={s.order.length === s.adj.length ? list(s.order) : 'none'}
          tone={s.order.length === s.adj.length ? 'good' : 'bad'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${s.color[node]}`}
        nodeBadge={(node) => {
          if (s.color[node] === 1) return { text: `#${s.order.indexOf(node) + 1}`, tone: 'good' };
          const deg = s.indegree[node];
          if (deg === undefined) return null;
          const tone = s.color[node] === 2 ? 'accent' : deg === 0 ? 'good' : 'warn';
          return { text: `in:${deg}`, tone };
        }}
        activeNode={s.active}
        highlightEdge={s.edge}
        edgeTone="active"
        directed
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<KahnState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active ?? '—'} />
      <VizStatRow k="indegree" v={list(s.indegree)} />
      <VizStatRow k="queue" v={s.queue.length ? list(s.queue) : '∅'} />
      <VizStatRow k="order" v={s.order.length ? list(s.order) : '∅'} />
      <VizStatRow k="edge work" v={s.edgeWork} />
    </VizInspector>
  );
}

export const manifestId = 'imp-0-08-topological-sort-with-dfs';
export const approachId = 'indegree-queue-topological-sort';

export const simulator: AlternativeSimulator = {
  time: 'O(V + E)',
  space: 'O(V)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as KahnState | undefined;
    const ok = !!s && isTopologicalOrder(s.adj, s.order);
    return { ok, label: `order [${(s?.order ?? []).join(', ')}]` };
  },
};
