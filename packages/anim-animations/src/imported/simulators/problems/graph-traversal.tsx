import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createRecorder } from '@linear-anim/runtime';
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
import { circleLayout } from '@linear-anim/runtime';

interface GTInput {
  adj: number[][];
  pos: [number, number][];
}

interface GTState {
  adj: number[][];
  pos: [number, number][];
  color: number[]; // 0 unvisited, 2 queued, 1 visited
  active: number | null;
  queue: number[];
  order: number[];
  /** What the recursive graphTraversalDFS returns for the same graph. */
  dfs: number[];
  done: boolean;
}

/** Recursive DFS order from node 0: stamp on entry, neighbours in list order. */
function dfsOrder(adj: number[][]): number[] {
  const seen = new Array<boolean>(adj.length).fill(false);
  const out: number[] = [];
  const visit = (v: number) => {
    if (seen[v]) return;
    seen[v] = true;
    out.push(v);
    for (const nb of adj[v] ?? []) visit(nb);
  };
  if (adj.length > 0) visit(0);
  return out;
}

function record({ adj, pos }: GTInput): Frame<GTState>[] {
  const n = adj.length;
  const color = new Array<number>(n).fill(0);
  const queue: number[] = [];
  const order: number[] = [];
  const dfs = dfsOrder(adj);

  const { emit, frames } = createRecorder<GTState>(() => ({
    adj,
    pos,
    color: color.slice(),
    active: null,
    queue: queue.slice(),
    order: order.slice(),
    dfs,
    done: false,
  }));

  emit(
    'INIT',
    `BFS from 0`,
    `Breadth-first traversal from node 0. visited starts as {0}; we drain a FIFO queue, recording a node then queueing its unseen neighbours, so nodes come out in order of distance from the source.`,
    { active: null },
  );

  color[0] = 2;
  queue.push(0);
  emit('SEED', `queue [0]`, `Seed the queue with the source node 0 (already in visited).`, {
    active: 0,
  });

  while (queue.length > 0) {
    const v = queue.shift() as number;
    color[v] = 1;
    order.push(v);
    emit(
      'VISIT',
      `visit ${v}`,
      `Dequeue node ${v} and append it to the traversal order (now [${order.join(', ')}]).`,
      { active: v },
    );

    for (const nb of adj[v]!) {
      if (color[nb] === 0) {
        color[nb] = 2;
        queue.push(nb);
        emit(
          'ENQUEUE',
          `enqueue ${nb}`,
          `Neighbour ${nb} of ${v} is not in visited — add it to visited and push it. Queue is now [${queue.join(', ')}].`,
          { active: v },
        );
      }
    }
  }

  emit(
    'DONE',
    `order ${order.length}`,
    `Queue empty — every node reachable from 0 is visited (${order.length} of ${n}). BFS order: [${order.join(', ')}]; graphTraversalDFS returns [${dfs.join(', ')}] for the same graph.`,
    { active: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<GTState>) {
  const s = frame.state;
  return (
    <VizStage
      rail={
        <>
          <RailStack
            label="queue"
            items={s.queue.map(String)}
            topLabel="front"
            highlightEnd="bottom"
          />
          <RailStack label="order" items={s.order.map(String)} />
          <RailGroup label="scan">
            <RailStat k="current" v={s.active ?? '—'} tone="accent" />
            <RailStat k="visited" v={`${s.order.length}/${s.adj.length}`} />
          </RailGroup>
          {s.done && <RailResult label="order" value={`[${s.order.join(', ')}]`} tone="good" />}
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${s.color[node]}`}
        nodeBadge={(node) => {
          const idx = s.order.indexOf(node);
          return idx !== -1 ? { text: `#${idx + 1}`, tone: 'good' } : null;
        }}
        activeNode={s.active}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<GTState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active ?? '—'} />
      <VizStatRow k="queue" v={s.queue.length ? `[${s.queue.join(', ')}]` : '∅'} />
      <VizStatRow k="order" v={`[${s.order.join(', ')}]`} />
      <VizStatRow k="visited" v={`${s.order.length} / ${s.adj.length}`} />
    </VizInspector>
  );
}

const G6: GTInput = {
  adj: [
    [1, 2],
    [0, 3, 4],
    [0, 4],
    [1, 5],
    [1, 2, 5],
    [3, 4],
  ],
  pos: circleLayout(6),
};
const G5: GTInput = {
  adj: [[1, 2], [0, 3], [0, 3, 4], [1, 2], [2]],
  pos: circleLayout(5),
};
// Triangle 0-1-2 plus a separate edge 3-4 that node 0 cannot reach.
const SPLIT: GTInput = {
  adj: [[1, 2], [0, 2], [0, 1], [4], [3]],
  pos: circleLayout(5),
};

export const manifestId = 'imp-0-04-graph-traversal';
export const title = 'Graph Traversal';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'g6', label: '6 nodes', value: G6 },
    { id: 'g5', label: '5 nodes', value: G5 },
    {
      id: 'split',
      label: '5 nodes · two components',
      value: SPLIT,
      hint: 'Nodes 3 and 4 are not connected to 0, so both traversals return [0, 1, 2]; unreachable nodes never appear.',
    },
  ] satisfies SampleInput<GTInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as GTState | undefined;
    if (!s) return { ok: false, label: 'no run' };
    return { ok: true, label: `BFS [${s.order.join(', ')}] · DFS [${s.dfs.join(', ')}]` };
  },
};
