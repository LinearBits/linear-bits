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

interface FSPInput {
  adj: number[][];
  pos: [number, number][];
  src: number;
  dst: number;
}

type Phase = 'forward' | 'reverse' | 'walk' | 'done';

interface TwoDistState {
  adj: number[][];
  pos: [number, number][];
  src: number;
  dst: number;
  phase: Phase;
  fromSource: number[];
  /** Empty until the second BFS starts. */
  toDest: number[];
  /** 0 unseen, 2 queued, 1 dequeued — for the BFS running now. */
  color: number[];
  queue: number[];
  active: number | null;
  inspect: number | null;
  edge: [number, number] | null;
  path: number[];
  checks: number;
  found: boolean | null;
  done: boolean;
}

function reverseOf(adj: number[][]): number[][] {
  const reverse: number[][] = adj.map(() => []);
  adj.forEach((neighbors, from) => {
    for (const to of neighbors) reverse[to]!.push(from);
  });
  return reverse;
}

function record({ adj, pos, src, dst }: FSPInput): Frame<TwoDistState>[] {
  const n = adj.length;
  let phase: Phase = 'forward';
  let fromSource: number[] = new Array<number>(n).fill(-1);
  let toDest: number[] = [];
  let color = new Array<number>(n).fill(0);
  let queue: number[] = [];
  let active: number | null = null;
  let inspect: number | null = null;
  let edge: [number, number] | null = null;
  const path: number[] = [];
  let checks = 0;
  let found: boolean | null = null;
  const { emit, frames } = createRecorder<TwoDistState>(() => ({
    adj,
    pos,
    src,
    dst,
    phase,
    fromSource: fromSource.slice(),
    toDest: toDest.slice(),
    color: color.slice(),
    queue: queue.slice(),
    active,
    inspect,
    edge,
    path: path.slice(),
    checks,
    found,
    done: false,
  }));

  /** bfsDistances(graph, start), writing into `distances` so frames see it fill. */
  const bfsDistances = (graph: number[][], start: number, distances: number[], name: string) => {
    color = new Array<number>(n).fill(0);
    queue = [start];
    distances[start] = 0;
    color[start] = 2;
    active = start;
    emit(
      'BFS_START',
      `${name}[${start}] = 0`,
      `bfsDistances from ${start}: every distance starts at -1, ${name}[${start}] = 0, and the queue holds [${start}].`,
      {},
    );
    for (let head = 0; head < queue.length; head++) {
      const vertex = queue[head]!;
      color[vertex] = 1;
      active = vertex;
      emit(
        'BFS_POP',
        `pop ${vertex}`,
        `Take node ${vertex} (${name} ${distances[vertex]}) off the queue and scan its ${graph === adj ? 'neighbours' : 'reverse edges'}.`,
        {},
      );
      for (const neighbor of graph[vertex]!) {
        if (distances[neighbor] !== -1) continue;
        distances[neighbor] = distances[vertex]! + 1;
        queue.push(neighbor);
        color[neighbor] = 2;
        emit(
          'BFS_SET',
          `${name}[${neighbor}] = ${distances[neighbor]}`,
          `${neighbor} is still -1, so ${name}[${neighbor}] = ${distances[vertex]} + 1 = ${distances[neighbor]}; queue it.`,
          {},
        );
      }
    }
    queue = queue.slice(queue.length);
  };

  emit(
    'INIT',
    `BFS from ${src}`,
    `Two distance arrays, no pred[]: first a full BFS from ${src} to get fromSource[v], the edge count from ${src} to every node.`,
    {},
  );
  bfsDistances(adj, src, fromSource, 'fromSource');
  active = null;

  if (fromSource[dst] === -1) {
    found = false;
    emit(
      'CHECK',
      `fromSource[${dst}] = -1`,
      `fromSource[${dst}] is still -1: the BFS from ${src} never reached ${dst}, so no path exists.`,
      {},
      'bad',
    );
    phase = 'done';
    emit(
      'DONE',
      'no path',
      `Return null for ${src} → ${dst} without building the reverse graph or the second BFS.`,
      { done: true },
      'bad',
    );
    return frames;
  }
  emit(
    'CHECK',
    `fromSource[${dst}] = ${fromSource[dst]}`,
    `fromSource[${dst}] = ${fromSource[dst]}, not -1, so a path exists and is ${fromSource[dst]} edge${fromSource[dst] === 1 ? '' : 's'} long. Now measure how far each node is from ${dst}.`,
    {},
  );

  phase = 'reverse';
  const reverse = reverseOf(adj);
  const symmetric = adj.every((neighbors, from) =>
    neighbors.every((to) => adj[to]!.includes(from)),
  );
  emit(
    'REVERSE',
    'reverse edges',
    symmetric
      ? `Build reverse: for every edge from→to, add to→from. Every edge here already runs both ways, so reverse holds the same edges — another O(V + E) of memory.`
      : `Build reverse: for every edge from→to, add to→from, so a BFS from ${dst} can follow edges backwards — another O(V + E) of memory.`,
    {},
  );

  toDest = new Array<number>(n).fill(-1);
  emit(
    'BFS2',
    `BFS from ${dst}`,
    `Second BFS, from ${dst} over the reverse edges: toDest[v] = how many edges v still needs to reach ${dst}.`,
    {},
  );
  bfsDistances(reverse, dst, toDest, 'toDest');

  phase = 'walk';
  color = new Array<number>(n).fill(0);
  let current = src;
  path.push(current);
  color[current] = 1;
  active = current;
  inspect = null;
  emit(
    'WALK',
    `path [${src}]`,
    src === dst
      ? `Walk from ${src}: path = [${src}]. current already equals dest, so the loop never runs.`
      : `Walk from ${src}: path = [${src}]. Each step must move one edge further from ${src} and one edge closer to ${dst}.`,
    {},
  );
  while (current !== dst) {
    for (const next of adj[current]!) {
      checks += 1;
      inspect = next;
      edge = [current, next];
      const okFrom = fromSource[next] === fromSource[current]! + 1;
      const okTo = toDest[next] === toDest[current]! - 1;
      if (okFrom && okTo) {
        current = next;
        path.push(current);
        color[current] = 1;
        active = current;
        inspect = null;
        emit(
          'STEP',
          `step to ${current}`,
          `${current}: fromSource ${fromSource[current]} = ${fromSource[current]! - 1} + 1 and toDest ${toDest[current]} = ${toDest[current]! + 1} - 1, so it lies on a shortest path. Move there; path [${path.join(' → ')}].`,
          {},
        );
        break;
      }
      const why = !okFrom
        ? `fromSource[${next}] = ${fromSource[next]}, not ${fromSource[current]! + 1}`
        : `toDest[${next}] = ${toDest[next]}, not ${toDest[current]! - 1}`;
      emit(
        'REJECT',
        `skip ${next}`,
        `Neighbour ${next} of ${current}: ${why}, so it is not on a shortest path.`,
        {},
      );
    }
  }

  phase = 'done';
  found = true;
  active = null;
  inspect = null;
  edge = null;
  const edges = path.length - 1;
  emit(
    'DONE',
    `return ${path.join('→')}`,
    src === dst
      ? `current == dest from the start, so return [${src}]: 0 edges, even though both full BFS runs were paid for.`
      : `Reached ${dst}. Shortest path [${path.join(' → ')}]: ${edges} edge${edges === 1 ? '' : 's'}, after two full BFS runs and ${checks} neighbour check${checks === 1 ? '' : 's'} on the walk.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<TwoDistState>) {
  const s = frame.state;
  const phaseLabel =
    s.phase === 'forward'
      ? `BFS from ${s.src}`
      : s.phase === 'reverse'
        ? `BFS from ${s.dst}`
        : s.phase === 'walk'
          ? 'walk'
          : 'done';
  const pathEdges =
    s.path.length > 1
      ? s.path.slice(0, -1).map((u, i) => [u, s.path[i + 1]!] as [number, number])
      : [];
  return (
    <VizStage
      rail={
        <>
          {s.phase === 'walk' || s.phase === 'done' ? (
            <RailStack label="path" items={s.path.map(String)} />
          ) : (
            <RailStack
              label="queue"
              items={s.queue.map(String)}
              topLabel="front"
              highlightEnd="bottom"
            />
          )}
          <RailGroup label="scan">
            <RailStat k="phase" v={phaseLabel} tone="accent" />
            <RailStat k="node" v={s.active ?? '—'} />
            <RailStat
              k={`from[${s.dst}]`}
              v={s.fromSource[s.dst]! < 0 ? '—' : s.fromSource[s.dst]}
            />
            <RailStat
              k={`to[${s.src}]`}
              v={s.toDest.length && s.toDest[s.src]! >= 0 ? s.toDest[s.src] : '—'}
            />
            <RailStat k="arrays" v={s.toDest.length ? '2 + reverse' : '1'} tone="warn" />
          </RailGroup>
          {s.done && (
            <RailResult
              label="path"
              value={s.path.length ? s.path.join(' → ') : 'null'}
              tone={s.path.length ? 'good' : 'bad'}
            />
          )}
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${s.color[node]}`}
        nodeBadge={(node) => {
          const d = s.fromSource[node]!;
          if (d < 0) return null;
          const tone = s.path.includes(node) ? 'good' : node === s.active ? 'accent' : 'muted';
          return { text: `s:${d}`, tone };
        }}
        nodeSubtitle={(node) => {
          const t = s.toDest[node];
          return t === undefined || t < 0 ? null : `t:${t}`;
        }}
        activeNode={s.active}
        inspectNode={s.inspect}
        highlightEdge={s.edge}
        highlightEdges={pathEdges}
        edgeTone="active"
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<TwoDistState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="src → dst" v={`${s.src} → ${s.dst}`} />
      <VizStatRow k="fromSource" v={`[${s.fromSource.join(', ')}]`} />
      <VizStatRow k="toDest" v={s.toDest.length ? `[${s.toDest.join(', ')}]` : '—'} />
      <VizStatRow k="path" v={s.path.length ? `[${s.path.join(' → ')}]` : '—'} />
      <VizStatRow k="walk checks" v={s.checks} />
    </VizInspector>
  );
}

export const manifestId = 'imp-0-03-find-shortest-path-with-bfs';
export const approachId = 'two-distance-path-reconstruction';

export const simulator: AlternativeSimulator = {
  time: 'O(V + E)',
  space: 'O(V + E) for reverse edges and distances',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as TwoDistState | undefined;
    if (!s) return { ok: false, label: 'no run' };
    if (s.path.length === 0) return { ok: true, label: 'null (no path)' };
    return { ok: true, label: `[${s.path.join(', ')}]` };
  },
};
