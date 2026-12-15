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

interface GTInput {
  adj: number[][];
  pos: [number, number][];
}

type Phase = 'dfs' | 'bfs';

interface FrontierState {
  adj: number[][];
  pos: [number, number][];
  phase: Phase;
  visited: boolean[];
  /** DFS: the explicit stack (bottom first). BFS: the current frontier. */
  pending: number[];
  /** BFS only: the next frontier being built. */
  next: number[];
  dfsOrder: number[];
  bfsOrder: number[];
  level: number;
  /** DFS stack entries popped but already visited. */
  stale: number;
  active: number | null;
  inspect: number | null;
  edge: [number, number] | null;
  done: boolean;
}

function record({ adj, pos }: GTInput): Frame<FrontierState>[] {
  const n = adj.length;
  let phase: Phase = 'dfs';
  let visited = new Array<boolean>(n).fill(false);
  let pending: number[] = [];
  let next: number[] = [];
  const dfsOrder: number[] = [];
  const bfsOrder: number[] = [];
  let level = 0;
  let stale = 0;
  let pushedOnce = false;
  let active: number | null = null;
  let inspect: number | null = null;
  let edge: [number, number] | null = null;
  const { emit, frames } = createRecorder<FrontierState>(() => ({
    adj,
    pos,
    phase,
    visited: visited.slice(),
    pending: pending.slice(),
    next: next.slice(),
    dfsOrder: dfsOrder.slice(),
    bfsOrder: bfsOrder.slice(),
    level,
    stale,
    active,
    inspect,
    edge,
    done: false,
  }));

  // ---- graphTraversalDFS: explicit stack ----
  emit(
    'INIT',
    'DFS: stack',
    'graphTraversalDFS first, with no recursion: an empty visited set, and an explicit stack stands in for the call stack.',
    {},
  );
  pending = [0];
  emit('D_SEED', 'stack [0]', 'Push src (node 0) onto the stack. order starts empty.', {});

  while (pending.length > 0) {
    const node = pending.pop()!;
    active = node;
    inspect = null;
    edge = null;
    emit(
      'D_POP',
      `pop ${node}`,
      `Pop node ${node} off the top of the stack${pending.length ? ` (left: [${pending.join(', ')}])` : ''}.`,
      {},
    );
    if (visited[node]) {
      stale += 1;
      emit(
        'D_SKIP',
        `stale ${node}`,
        `Node ${node} was pushed twice and is already visited, so continue. Stale pops so far: ${stale}.`,
        {},
      );
      continue;
    }
    visited[node] = true;
    dfsOrder.push(node);
    emit(
      'D_VISIT',
      `visit ${node}`,
      `Mark ${node} visited and append it: order = [${dfsOrder.join(', ')}].`,
      {},
    );
    const neighbors = adj[node]!;
    for (let i = neighbors.length - 1; i >= 0; i--) {
      const neighbor = neighbors[i]!;
      if (visited[neighbor]) continue;
      pending.push(neighbor);
      inspect = neighbor;
      edge = [node, neighbor];
      const firstPush = !pushedOnce;
      pushedOnce = true;
      emit(
        'D_PUSH',
        `push ${neighbor}`,
        firstPush
          ? `Neighbour ${neighbor} is unvisited, so push it. Neighbours go on last-to-first, so the first one ends on top. Stack: [${pending.join(', ')}].`
          : `Neighbour ${neighbor} is unvisited, so push it. Stack: [${pending.join(', ')}].`,
        {},
      );
    }
  }
  active = null;
  inspect = null;
  edge = null;
  emit(
    'D_DONE',
    `DFS [${dfsOrder.join(', ')}]`,
    `Stack empty: graphTraversalDFS returns [${dfsOrder.join(', ')}], the same order the recursive version gives.`,
    {},
    'good',
  );

  // ---- graphTraversalBFS: frontier by frontier ----
  phase = 'bfs';
  visited = new Array<boolean>(n).fill(false);
  visited[0] = true;
  pending = [0];
  next = [];
  emit(
    'B_INIT',
    'BFS: frontier [0]',
    'Now graphTraversalBFS: visited = {0}, frontier = [0]. Instead of a queue, it handles one whole level at a time.',
    {},
  );

  while (pending.length > 0) {
    next = [];
    active = null;
    inspect = null;
    edge = null;
    emit(
      'B_LEVEL',
      `level ${level}`,
      `Level ${level}: frontier = [${pending.join(', ')}]. Start an empty next list for the level after it.`,
      {},
    );
    for (const node of pending) {
      active = node;
      inspect = null;
      edge = null;
      bfsOrder.push(node);
      emit('B_TAKE', `take ${node}`, `Append ${node} to order: [${bfsOrder.join(', ')}].`, {});
      for (const neighbor of adj[node]!) {
        if (visited[neighbor]) continue;
        visited[neighbor] = true;
        next.push(neighbor);
        inspect = neighbor;
        edge = [node, neighbor];
        emit(
          'B_ADD',
          `next += ${neighbor}`,
          `Neighbour ${neighbor} is not in visited: mark it and add it to next = [${next.join(', ')}].`,
          {},
        );
      }
    }
    active = null;
    inspect = null;
    edge = null;
    const leaving = pending;
    pending = next;
    level += 1;
    emit(
      'B_SWAP',
      next.length ? `frontier [${next.join(', ')}]` : 'frontier []',
      next.length
        ? `Level [${leaving.join(', ')}] is done; frontier = next = [${next.join(', ')}].`
        : `Level [${leaving.join(', ')}] added nothing new, so frontier = next is empty and the loop ends.`,
      {},
    );
    next = [];
  }

  emit(
    'DONE',
    `BFS [${bfsOrder.join(', ')}]`,
    `graphTraversalBFS returns [${bfsOrder.join(', ')}] after ${level} level${level === 1 ? '' : 's'}. Both traversals reach ${bfsOrder.length} of ${n} nodes; DFS gave [${dfsOrder.join(', ')}].`,
    { done: true },
    'good',
  );
  return frames;
}

function nodeTone(s: FrontierState, node: number): number {
  if (s.phase === 'dfs') {
    if (s.visited[node]) return 1;
    return s.pending.includes(node) ? 2 : 0;
  }
  if (s.bfsOrder.includes(node)) return 1;
  return s.visited[node] ? 2 : 0;
}

function View({ frame }: PluginViewProps<FrontierState>) {
  const s = frame.state;
  const order = s.phase === 'dfs' ? s.dfsOrder : s.bfsOrder;
  return (
    <VizStage
      rail={
        <>
          {s.phase === 'dfs' ? (
            <RailStack label="stack" items={s.pending.map(String)} topLabel="top" />
          ) : (
            <>
              <RailStack label="frontier" items={s.pending.map(String)} highlightEnd="none" />
              <RailStack label="next" items={s.next.map(String)} highlightEnd="bottom" />
            </>
          )}
          <RailGroup label="scan">
            <RailStat k="phase" v={s.phase === 'dfs' ? 'DFS' : 'BFS'} tone="accent" />
            <RailStat k="current" v={s.active ?? '—'} />
            {s.phase === 'dfs' ? (
              <RailStat k="stale pops" v={s.stale} tone="warn" />
            ) : (
              <RailStat k="level" v={s.level} />
            )}
          </RailGroup>
          <RailGroup label="orders">
            <RailStat k="DFS" v={`[${s.dfsOrder.join(', ')}]`} wrap />
            <RailStat k="BFS" v={s.phase === 'bfs' ? `[${s.bfsOrder.join(', ')}]` : '—'} wrap />
          </RailGroup>
          {s.done && <RailResult label="order" value={`[${s.bfsOrder.join(', ')}]`} tone="good" />}
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${nodeTone(s, node)}`}
        nodeBadge={(node) => {
          const idx = order.indexOf(node);
          return idx !== -1 ? { text: `#${idx + 1}`, tone: 'good' } : null;
        }}
        activeNode={s.active}
        inspectNode={s.inspect}
        highlightEdge={s.edge}
        edgeTone="active"
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<FrontierState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="phase" v={s.phase === 'dfs' ? 'graphTraversalDFS' : 'graphTraversalBFS'} />
      <VizStatRow k="current" v={s.active ?? '—'} />
      <VizStatRow k={s.phase === 'dfs' ? 'stack' : 'frontier'} v={`[${s.pending.join(', ')}]`} />
      <VizStatRow k="DFS order" v={`[${s.dfsOrder.join(', ')}]`} />
      <VizStatRow k="BFS order" v={`[${s.bfsOrder.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'imp-0-04-graph-traversal';
export const approachId = 'iterative-frontier-traversals';

export const simulator: AlternativeSimulator = {
  time: 'O(V + E)',
  space: 'O(V + E) worst-case pending frontier',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FrontierState | undefined;
    if (!s) return { ok: false, label: 'no run' };
    return { ok: true, label: `BFS [${s.bfsOrder.join(', ')}] · DFS [${s.dfsOrder.join(', ')}]` };
  },
};
