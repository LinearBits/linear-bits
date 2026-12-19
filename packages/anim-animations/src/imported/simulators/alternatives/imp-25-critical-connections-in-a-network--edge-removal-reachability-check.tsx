import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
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
import { circleLayout } from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';
import { BridgeOverlay, simulator as tarjanReplay } from '../problems/critical-connections';

interface CCInput {
  adj: number[][];
  pos?: [number, number][];
}

interface RemovalState {
  adj: number[][];
  pos: [number, number][];
  connections: [number, number][];
  /** Index of the connection left out of this DFS, or null outside the loop. */
  excluded: number | null;
  visited: boolean[];
  stack: number[];
  node: number | null;
  /** Full DFS runs started so far, and nodes popped across all of them. */
  runs: number;
  pops: number;
  bridges: [number, number][];
  /** Set on the check frame: did the DFS reach the far end? */
  reached: boolean | null;
  done: boolean;
}

/** The connection list the code receives: every edge once, smaller node first. */
function connectionsOf(adj: number[][]): [number, number][] {
  const connections: [number, number][] = [];
  adj.forEach((row, u) => {
    for (const v of row) if (u < v) connections.push([u, v]);
  });
  return connections;
}

function record({ adj, pos }: CCInput): Frame<RemovalState>[] {
  const n = adj.length;
  const layout = pos ?? circleLayout(n);
  const connections = connectionsOf(adj);
  const adjacency: { node: number; edge: number }[][] = Array.from({ length: n }, () => []);
  connections.forEach(([left, right], index) => {
    adjacency[left]!.push({ node: right, edge: index });
    adjacency[right]!.push({ node: left, edge: index });
  });
  const bridges: [number, number][] = [];
  let excluded: number | null = null;
  let visited = new Array<boolean>(n).fill(false);
  let stack: number[] = [];
  let node: number | null = null;
  let runs = 0;
  let pops = 0;
  let reached: boolean | null = null;
  let done = false;

  const { emit, frames } = createRecorder<RemovalState>(() => ({
    adj,
    pos: layout,
    connections,
    excluded,
    visited: visited.slice(),
    stack: stack.slice(),
    node,
    runs,
    pops,
    bridges: bridges.map((b) => [b[0], b[1]] as [number, number]),
    reached,
    done,
  }));

  emit(
    'INIT',
    `${connections.length} connections`,
    `Every neighbour entry carries its connection index (0–${connections.length - 1}), so one DFS can ignore exactly one edge. bridges starts empty; each connection gets its own full DFS.`,
    {},
  );

  connections.forEach(([start, target], index) => {
    excluded = index;
    visited = new Array<boolean>(n).fill(false);
    stack = [start];
    visited[start] = true;
    node = null;
    reached = null;
    runs += 1;
    emit(
      'EXCLUDE',
      `drop ${start}-${target}`,
      `Run ${runs}: leave out connection ${index} (${start}–${target}). Start a DFS at ${start} with a fresh visited[] and ask: can ${target} still be reached?`,
      {},
    );

    while (stack.length > 0) {
      const current = stack.pop()!;
      node = current;
      pops += 1;
      const pushed: number[] = [];
      let skippedExcluded = false;
      for (const neighbor of adjacency[current]!) {
        if (neighbor.edge === excluded || visited[neighbor.node]) {
          if (neighbor.edge === excluded) skippedExcluded = true;
          continue;
        }
        visited[neighbor.node] = true;
        stack.push(neighbor.node);
        pushed.push(neighbor.node);
      }
      const pushText = pushed.length ? `push ${pushed.join(', ')}` : 'no new neighbour to push';
      emit(
        'POP',
        `pop ${current}`,
        `Pop ${current}: ${pushText}${skippedExcluded ? ` (the left-out edge ${start}–${target} is skipped)` : ''}. Visited so far: ${visited.filter(Boolean).length} of ${n}.`,
        {},
      );
    }

    node = null;
    reached = visited[target]!;
    if (!reached) {
      bridges.push([start, target]);
      emit(
        'BRIDGE',
        `bridge ${start}-${target}`,
        `The DFS ran dry without reaching ${target}: without ${start}–${target} the network splits, so it is a bridge. bridges = ${bridges.length}.`,
        {},
      );
    } else {
      emit(
        'KEEP',
        `keep ${start}-${target}`,
        `visited[${target}] is true: ${target} is still reachable without ${start}–${target}, so another route covers it — not a bridge.`,
        {},
      );
    }
  });

  excluded = null;
  stack = [];
  reached = null;
  done = true;
  const list = bridges.length ? bridges.map((b) => `(${b[0]}, ${b[1]})`).join(', ') : 'none';
  emit(
    'DONE',
    `${bridges.length} ${bridges.length === 1 ? 'bridge' : 'bridges'}`,
    `${runs} full DFS runs, ${pops} pops in all. Return bridges: ${list}.`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<RemovalState>) {
  const s = frame.state;
  const cut = s.excluded !== null ? s.connections[s.excluded]! : null;
  const rail = (
    <>
      <RailGroup label="run">
        <RailStat
          k="left out"
          v={cut ? `${cut[0]}-${cut[1]}` : '—'}
          tone={cut ? 'warn' : undefined}
        />
        <RailStat k="runs" v={`${s.runs} / ${s.connections.length}`} />
        <RailStat k="pops" v={s.pops} />
      </RailGroup>
      <RailStack label="stack" items={s.stack.map(String)} topLabel="top" />
      {(s.done || s.bridges.length > 0) && (
        <RailResult
          label="bridges"
          value={s.bridges.length ? s.bridges.map((b) => `(${b[0]},${b[1]})`).join(' ') : 'none'}
          tone={s.done ? (s.bridges.length > 0 ? 'good' : 'bad') : 'accent'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <div style={{ position: 'relative', width: 'max-content', alignSelf: 'center' }}>
        <GraphBoard
          adj={s.adj}
          pos={s.pos}
          nodeClass={(node) =>
            s.excluded === null
              ? 'team-0'
              : node === s.node
                ? 'team-1'
                : s.visited[node]
                  ? 'team-2'
                  : 'team-0'
          }
          nodeBadge={(node) => {
            if (!cut) return null;
            if (node === cut[1]) {
              return {
                text: 'target',
                tone: s.reached === false ? 'clash' : s.visited[node] ? 'good' : 'accent',
              };
            }
            if (node === cut[0]) return { text: 'start', tone: 'accent' };
            return null;
          }}
          activeNode={s.node}
          highlightEdge={cut}
          edgeTone="warn"
        />
        <BridgeOverlay s={s} />
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<RemovalState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cut = s.excluded !== null ? s.connections[s.excluded]! : null;
  return (
    <VizInspector>
      <VizStatRow k="excluded" v={cut ? `${s.excluded} (${cut[0]}-${cut[1]})` : '—'} />
      <VizStatRow k="node" v={s.node ?? '—'} />
      <VizStatRow k="stack" v={`[${s.stack.join(', ')}]`} />
      <VizStatRow k="visited" v={`[${s.visited.map((v) => (v ? 1 : 0)).join(', ')}]`} />
      <VizStatRow
        k="bridges"
        v={s.bridges.length ? s.bridges.map((b) => `(${b[0]},${b[1]})`).join(' ') : '∅'}
      />
    </VizInspector>
  );
}

const key = (b: readonly [number, number]) => `${Math.min(b[0], b[1])}-${Math.max(b[0], b[1])}`;

export const manifestId = 'imp-25-critical-connections-in-a-network';
export const approachId = 'edge-removal-reachability-check';

export const simulator: AlternativeSimulator = {
  time: 'O(E·(V + E))',
  space: 'O(V + E)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RemovalState | undefined;
    const own = `[${(s?.bridges ?? []).map((b) => `[${b[0]}, ${b[1]}]`).join(', ')}]`;
    if (!s || !tarjanReplay.verdict) return { ok: true, label: own };
    // Bridges may come back in any order. This method finds them in connection
    // order, Tarjan's replay in DFS order; when both hold the same set, label it
    // the way the problem's own tab does so the two tabs read as one answer.
    const tarjanFrames = tarjanReplay.record({ adj: s.adj, pos: s.pos });
    const tarjan = (tarjanFrames[tarjanFrames.length - 1]?.state as { bridges: [number, number][] })
      .bridges;
    const same =
      tarjan.length === s.bridges.length &&
      tarjan.map(key).sort().join() === s.bridges.map(key).sort().join();
    return { ok: true, label: same ? tarjanReplay.verdict(tarjanFrames).label : own };
  },
};
