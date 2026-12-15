import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailStack,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';
import { circleLayout } from '@linear-anim/runtime';

interface PPInput {
  adj: number[][];
  pos: [number, number][];
  src: number;
  dest: number;
}

interface PPState {
  adj: number[][];
  pos: [number, number][];
  src: number;
  dest: number;
  path: number[]; // current DFS path (nodes coloured team-2)
  visited: boolean[];
  edge: [number, number] | null; // edge just traversed / backtracked over
  results: number[][]; // every source→dest path found so far
  done: boolean;
}

function record({ adj, pos, src, dest }: PPInput): Frame<PPState>[] {
  const n = adj.length;
  const visited = new Array<boolean>(n).fill(false);
  const path: number[] = [src];
  const results: number[][] = [];
  const { emit, frames } = createRecorder<PPState>(() => ({
    adj: adj,
    pos: pos,
    src: src,
    dest: dest,
    path: path.slice(),
    visited: visited.slice(),
    results: results.map((p) => p.slice()),
    edge: null,
    done: false,
  }));

  visited[src] = true;
  emit(
    'INIT',
    `start ${src}`,
    `Enumerate every directed path from ${src} to ${dest} with no repeated node: DFS pushes each node onto path and marks it visited; at ${dest} it snapshots the path, then pops and unmarks to try other branches.`,
    { edge: null },
  );

  const dfs = (v: number): void => {
    if (v === dest) {
      results.push(path.slice());
      emit(
        'FOUND',
        `path #${results.length}`,
        `Reached destination ${dest}. Record the completed path [${path.join(' → ')}] — that is path #${results.length}.`,
        { edge: null },
        'good',
      );
      return;
    }
    for (const nb of adj[v]!) {
      if (visited[nb]) {
        emit(
          'SKIP',
          `skip ${nb}`,
          `Neighbour ${nb} of ${v} is already on the current path [${path.join(' → ')}] — following ${v}→${nb} would repeat a node, so skip it.`,
          { edge: [v, nb] },
        );
      } else {
        visited[nb] = true;
        path.push(nb);
        emit(
          'ENTER',
          `${v}→${nb}`,
          `From node ${v}, follow the edge to unvisited neighbour ${nb}. The current path grows to [${path.join(' → ')}].`,
          { edge: [v, nb] },
        );
        dfs(nb);
        path.pop();
        visited[nb] = false;
        emit(
          'BACKTRACK',
          `pop ${nb}`,
          nb === dest
            ? `Path banked, so pop the destination ${dest}. The path shrinks back to [${path.join(' → ')}] and ${dest} can end another path.`
            : `Exhausted everything reachable through ${nb}; backtrack by popping it. The path shrinks back to [${path.join(' → ')}] and ${nb} becomes available again.`,
          { edge: [v, nb] },
        );
      }
    }
  };

  dfs(src);

  const list = results.map((p) => `[${p.join('→')}]`).join(', ');
  const count = `${results.length} path${results.length === 1 ? '' : 's'}`;
  emit(
    'DONE',
    count,
    results.length === 0
      ? `Search complete. No path leads from ${src} to ${dest}, so the answer is an empty list.`
      : `Search complete. Found ${count} from ${src} to ${dest}, none repeating a node: ${list}.`,
    { edge: null, done: true },
    'good',
  );
  return frames;
}

function nodeColor(s: PPState, node: number): number {
  if (s.path.includes(node)) return 2; // on current DFS path
  if (s.visited[node]) return 1; // visited but not on path
  return 0; // unvisited
}

function View({ frame }: PluginViewProps<PPState>) {
  const s = frame.state;
  const pathItems = s.path.map(String);
  const resultItems = s.results.map((p) => p.join('→'));
  return (
    <VizStage
      rail={
        <>
          <RailStack label="path" items={pathItems} />
          <RailStack label="found" items={resultItems} highlightEnd="bottom" topLabel="latest" />
          <RailGroup label="scan">
            <RailStat k="src" v={s.src} />
            <RailStat k="dst" v={s.dest} />
            <RailStat k="at" v={s.path.length ? s.path[s.path.length - 1] : '—'} tone="accent" />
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
        nodeClass={(node) => `team-${nodeColor(s, node)}`}
        nodeBadge={(node) => {
          if (node === s.src) return { text: 'src', tone: 'accent' };
          if (node === s.dest) return { text: 'dst', tone: 'good' };
          const idx = s.path.indexOf(node);
          if (idx !== -1) return { text: `#${idx + 1}`, tone: 'accent' };
          return null;
        }}
        activeNode={s.path.length ? s.path[s.path.length - 1]! : null}
        highlightEdge={s.edge}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<PPState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const head = s.path.length ? s.path[s.path.length - 1] : '—';
  return (
    <VizInspector>
      <VizStatRow k="at node" v={head} />
      <VizStatRow k="path" v={s.path.length ? `[${s.path.join(' → ')}]` : '∅'} />
      <VizStatRow k="paths found" v={s.results.length} />
      <VizStatRow k="source → dest" v={`${s.src} → ${s.dest}`} />
    </VizInspector>
  );
}

// Directed DAG: 0 is the source, 5 the destination.
// 0→1, 0→2, 1→3, 2→3, 2→4, 3→5, 4→5
// Paths: 0→1→3→5, 0→2→3→5, 0→2→4→5  (3 paths)
const DAG6: PPInput = {
  adj: [[1, 2], [3], [3, 4], [5], [5], []],
  pos: circleLayout(6),
  src: 0,
  dest: 5,
};

// Smaller diamond: 0→1, 0→2, 1→3, 2→3  -> 0→1→3, 0→2→3 (2 paths)
const DAG4: PPInput = {
  adj: [[1, 2], [3], [3], []],
  pos: circleLayout(4),
  src: 0,
  dest: 3,
};

// Directed cycle 0→1→2→0 (and 0→2→0) in front of 3→4: only on-path marks stop the loop.
// Paths: 0→1→2→3→4, 0→1→3→4, 0→2→3→4  (3 paths)
const CYC5: PPInput = {
  adj: [[1, 2], [2, 3], [0, 3], [4], []],
  pos: circleLayout(5),
  src: 0,
  dest: 4,
};

export const manifestId = 'imp-0-06-print-all-paths-from-source-to-destination';
export const title = 'Print All Paths from Source to Destination';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'dag6', label: '6 nodes', value: DAG6 },
    { id: 'dag4', label: '4 nodes', value: DAG4 },
    {
      id: 'cyc5',
      label: '5 nodes · cycle 0→1→2→0',
      value: CYC5,
      hint: 'Edge 2→0 closes a cycle; skipping nodes already on the path keeps the search finite and gives 3 paths: [0,1,2,3,4], [0,1,3,4], [0,2,3,4].',
    },
    {
      id: 'same',
      label: '6 nodes · 3→3',
      value: { ...DAG6, src: 3, dest: 3 },
      hint: 'src equals dest: the one-node path [3] is recorded before any edge is followed, so the answer is [[3]].',
    },
  ] satisfies SampleInput<PPInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PPState | undefined;
    const count = s ? s.results.length : 0;
    return { ok: true, label: `${count} path${count === 1 ? '' : 's'}` };
  },
};
