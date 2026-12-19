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

interface PPInput {
  adj: number[][];
  pos: [number, number][];
  src: number;
  dest: number;
}

interface PathState {
  vertex: number;
  path: number[];
  visited: boolean[];
}

interface StackFrameState {
  adj: number[][];
  pos: [number, number][];
  src: number;
  dest: number;
  /** Pending states, bottom first; each is drawn by its path. */
  stack: number[][];
  /** The state just popped (null before the first pop). */
  current: PathState | null;
  edge: [number, number] | null;
  results: number[][];
  pushes: number;
  /** Path + visited cells copied into pushed states so far. */
  copied: number;
  done: boolean;
}

const arrow = (path: readonly number[]) => path.join('→');

function record({ adj, pos, src, dest }: PPInput): Frame<StackFrameState>[] {
  const n = adj.length;
  const stack: PathState[] = [];
  const results: number[][] = [];
  let current: PathState | null = null;
  let edge: [number, number] | null = null;
  let pushes = 0;
  let copied = 0;
  const { emit, frames } = createRecorder<StackFrameState>(() => ({
    adj,
    pos,
    src,
    dest,
    stack: stack.map((state) => state.path.slice()),
    current: current
      ? { vertex: current.vertex, path: current.path.slice(), visited: current.visited.slice() }
      : null,
    edge,
    results: results.map((p) => p.slice()),
    pushes,
    copied,
    done: false,
  }));

  const visited = new Array<boolean>(n).fill(false);
  visited[src] = true;
  emit(
    'INIT',
    `from ${src}`,
    `No recursion: each stack entry carries its own vertex, path and visited copy. Start with visited = {${src}}.`,
    {},
  );
  stack.push({ vertex: src, path: [src], visited });
  pushes += 1;
  emit(
    'SEED',
    `stack [${src}]`,
    `Push the first state (${src}, [${src}]). paths starts empty.`,
    {},
  );

  while (stack.length > 0) {
    current = stack.pop()!;
    edge = null;
    emit(
      'POP',
      `pop ${arrow(current.path)}`,
      `Pop state [${arrow(current.path)}] at vertex ${current.vertex}. ${stack.length} ${stack.length === 1 ? 'state still waits' : 'states still wait'} on the stack.`,
      {},
    );
    if (current.vertex === dest) {
      results.push(current.path);
      emit(
        'FOUND',
        `path #${results.length}`,
        `Vertex ${dest} is dest: append [${arrow(current.path)}] to paths as path #${results.length}, then continue.`,
        {},
        'good',
      );
      continue;
    }
    const neighbors = adj[current.vertex]!;
    for (let i = neighbors.length - 1; i >= 0; i--) {
      const neighbor = neighbors[i]!;
      edge = [current.vertex, neighbor];
      if (current.visited[neighbor]) {
        emit(
          'SKIP',
          `skip ${neighbor}`,
          `Neighbour ${neighbor} is already in this state's path [${arrow(current.path)}], so continue — following it would repeat a node.`,
          {},
        );
        continue;
      }
      const nextVisited = current.visited.slice();
      nextVisited[neighbor] = true;
      const nextPath = [...current.path, neighbor];
      stack.push({ vertex: neighbor, path: nextPath, visited: nextVisited });
      pushes += 1;
      copied += nextPath.length + nextVisited.length;
      emit(
        'PUSH',
        `push ${arrow(nextPath)}`,
        `Copy the path and visited (${nextPath.length} + ${nextVisited.length} cells), mark ${neighbor}, and push state [${arrow(nextPath)}]. Last neighbour first, so the first is popped first.`,
        {},
      );
    }
  }

  current = null;
  edge = null;
  const count = `${results.length} path${results.length === 1 ? '' : 's'}`;
  emit(
    'DONE',
    count,
    results.length === 0
      ? `Stack empty and no state reached ${dest}: return an empty list.`
      : `Stack empty. Return ${count}: ${results.map((p) => `[${arrow(p)}]`).join(', ')}. ${pushes} ${pushes === 1 ? 'state' : 'states'} pushed, ${copied} cells copied.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<StackFrameState>) {
  const s = frame.state;
  const path = s.current?.path ?? [];
  const at = s.current ? s.current.vertex : null;
  const pending = new Set(s.stack.map((p) => p[p.length - 1]!));
  return (
    <VizStage
      rail={
        <>
          <RailStack label="stack" items={s.stack.map(arrow)} topLabel="top" />
          <RailStack
            label="found"
            items={s.results.map(arrow)}
            highlightEnd="bottom"
            topLabel="latest"
          />
          <RailGroup label="scan">
            <RailStat k="at" v={at ?? '—'} tone="accent" />
            <RailStat k="pushed" v={s.pushes} />
            <RailStat k="copied" v={s.copied} tone="warn" />
          </RailGroup>
          {s.done && (
            <RailResult
              label="paths"
              value={s.results.length}
              tone={s.results.length > 0 ? 'good' : 'bad'}
            />
          )}
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        directed
        nodeClass={(node) => `team-${path.includes(node) ? 2 : pending.has(node) ? 1 : 0}`}
        nodeBadge={(node) => {
          if (node === s.src) return { text: 'src', tone: 'accent' };
          if (node === s.dest) return { text: 'dst', tone: 'good' };
          const idx = path.indexOf(node);
          if (idx !== -1) return { text: `#${idx + 1}`, tone: 'accent' };
          return null;
        }}
        activeNode={at}
        highlightEdge={s.edge}
        highlightEdges={
          path.length > 1
            ? path.slice(0, -1).map((u, i) => [u, path[i + 1]!] as [number, number])
            : []
        }
        edgeTone="active"
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<StackFrameState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.current ? `[${s.current.path.join(' → ')}]` : '—'} />
      <VizStatRow k="stack" v={s.stack.length ? s.stack.map(arrow).join(' | ') : '∅'} />
      <VizStatRow k="paths found" v={s.results.length} />
      <VizStatRow k="cells copied" v={s.copied} />
      <VizStatRow k="source → dest" v={`${s.src} → ${s.dest}`} />
    </VizInspector>
  );
}

export const manifestId = 'imp-0-06-print-all-paths-from-source-to-destination';
export const approachId = 'explicit-path-state-stack';

export const simulator: AlternativeSimulator = {
  time: 'O(V·B)',
  space: 'O(V·B) including pending paths and results',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as StackFrameState | undefined;
    const count = s ? s.results.length : 0;
    return { ok: true, label: `${count} path${count === 1 ? '' : 's'}` };
  },
};
