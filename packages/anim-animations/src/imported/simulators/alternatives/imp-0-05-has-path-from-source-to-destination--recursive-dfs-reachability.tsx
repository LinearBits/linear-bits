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

interface HPInput {
  adj: number[][];
  pos: [number, number][];
  src: number;
  dst: number;
}

interface DfsReachState {
  adj: number[][];
  pos: [number, number][];
  src: number;
  dst: number;
  visited: boolean[];
  /** Open visit() calls, outermost first. */
  stack: number[];
  maxDepth: number;
  calls: number;
  active: number | null;
  inspect: number | null;
  edge: [number, number] | null;
  found: boolean;
  done: boolean;
}

function record({ adj, pos, src, dst }: HPInput): Frame<DfsReachState>[] {
  const n = adj.length;
  const visited = new Array<boolean>(n).fill(false);
  const stack: number[] = [];
  let maxDepth = 0;
  let calls = 0;
  let active: number | null = null;
  let inspect: number | null = null;
  let edge: [number, number] | null = null;
  let found = false;
  const { emit, frames } = createRecorder<DfsReachState>(() => ({
    adj,
    pos,
    src,
    dst,
    visited: visited.slice(),
    stack: stack.slice(),
    maxDepth,
    calls,
    active,
    inspect,
    edge,
    found,
    done: false,
  }));

  if (src === dst) {
    active = src;
    emit(
      'INIT',
      `${src} == ${dst}`,
      `Reachability from ${src} to ${dst}: check src == dest first — they are the same node, so no search is needed.`,
      {},
    );
    found = true;
    emit(
      'DONE',
      'true',
      `Node ${src} trivially reaches itself, so return true before allocating visited.`,
      { done: true },
      'good',
    );
    return frames;
  }

  emit(
    'INIT',
    `${src} → ${dst}?`,
    `src ≠ dest, so allocate visited (all false) and start a recursive DFS at ${src}. The call stack replaces BFS's queue.`,
    {},
  );

  const visit = (vertex: number): boolean => {
    stack.push(vertex);
    calls += 1;
    maxDepth = Math.max(maxDepth, stack.length);
    visited[vertex] = true;
    active = vertex;
    inspect = null;
    edge = null;
    emit(
      'ENTER',
      `visit(${vertex})`,
      `visit(${vertex}): mark ${vertex} visited. Call depth is now ${stack.length}.`,
      {},
    );
    for (const neighbor of adj[vertex]!) {
      active = vertex;
      inspect = neighbor;
      edge = [vertex, neighbor];
      if (neighbor === dst) {
        found = true;
        emit(
          'REACH',
          `found ${dst}`,
          `Neighbour ${neighbor} of ${vertex} is dest, so visit(${vertex}) returns true at once.`,
          {},
          'good',
        );
        stack.pop();
        return true;
      }
      if (visited[neighbor]) {
        emit(
          'SEEN',
          `seen ${neighbor}`,
          `Neighbour ${neighbor} is already visited, so the && short-circuits and visit(${neighbor}) is not called.`,
          {},
        );
        continue;
      }
      emit(
        'DESCEND',
        `call visit(${neighbor})`,
        `Neighbour ${neighbor} is unvisited, so call visit(${neighbor}) and wait for its answer.`,
        {},
      );
      if (visit(neighbor)) {
        active = vertex;
        inspect = neighbor;
        edge = [vertex, neighbor];
        emit(
          'BUBBLE',
          `visit(${vertex}) = true`,
          `visit(${neighbor}) returned true, so visit(${vertex}) returns true as well — the answer climbs the call stack.`,
          {},
          'good',
        );
        stack.pop();
        return true;
      }
    }
    active = vertex;
    inspect = null;
    edge = null;
    emit(
      'FAIL',
      `visit(${vertex}) = false`,
      `Every neighbour of ${vertex} is done and none led to ${dst}, so visit(${vertex}) returns false.`,
      {},
    );
    stack.pop();
    return false;
  };

  const answer = visit(src);
  active = answer ? dst : null;
  inspect = null;
  edge = null;
  emit(
    'DONE',
    answer ? 'true' : 'false',
    answer
      ? `visit(${src}) returned true: ${dst} is reachable from ${src}. ${calls} call${calls === 1 ? '' : 's'}, max depth ${maxDepth}.`
      : `visit(${src}) returned false: ${dst} is not reachable from ${src}. ${calls} call${calls === 1 ? '' : 's'}, max depth ${maxDepth}.`,
    { done: true },
    answer ? 'good' : 'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DfsReachState>) {
  const s = frame.state;
  const visited = s.visited.filter(Boolean).length;
  return (
    <VizStage
      rail={
        <>
          <RailStack label="calls" items={s.stack.map((v) => `visit(${v})`)} topLabel="top" />
          <RailGroup label="scan">
            <RailStat k="current" v={s.active ?? '—'} tone="accent" />
            <RailStat k="visited" v={`${visited}/${s.adj.length}`} />
            <RailStat k="depth" v={`${s.stack.length} (max ${s.maxDepth})`} tone="warn" />
          </RailGroup>
          {s.done && (
            <RailResult
              label="reached"
              value={s.found ? 'true' : 'false'}
              tone={s.found ? 'good' : 'bad'}
            />
          )}
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${s.stack.includes(node) ? 2 : s.visited[node] ? 1 : 0}`}
        nodeBadge={(node) => {
          if (node === s.src) return { text: 'src', tone: 'accent' };
          if (node === s.dst) return { text: 'dst', tone: s.found ? 'good' : 'warn' };
          return null;
        }}
        activeNode={s.active}
        inspectNode={s.inspect ?? (s.active === s.dst ? null : s.dst)}
        highlightEdge={s.edge}
        edgeTone={s.found ? 'good' : 'active'}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DfsReachState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="src → dst" v={`${s.src} → ${s.dst}`} />
      <VizStatRow k="current" v={s.active ?? '—'} />
      <VizStatRow
        k="call stack"
        v={s.stack.length ? s.stack.map((v) => `visit(${v})`).join(' → ') : '—'}
      />
      <VizStatRow k="calls made" v={s.calls} />
      <VizStatRow k="reached" v={s.done ? (s.found ? 'yes' : 'no') : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-0-05-has-path-from-source-to-destination';
export const approachId = 'recursive-dfs-reachability';

export const simulator: AlternativeSimulator = {
  time: 'O(V + E)',
  space: 'O(V)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DfsReachState | undefined;
    if (!s) return { ok: false, label: 'no run' };
    return { ok: s.found, label: s.found ? 'path exists' : 'no path' };
  },
};
