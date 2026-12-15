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

interface DCInput {
  adj: number[][];
  /** Optional layout override; the nodes are laid out on a circle otherwise. */
  pos?: [number, number][];
}

// color: 0 = white (unvisited) → team-0, 1 = gray (on the DFS stack) → team-2, 2 = black (done) → team-1
interface DCState {
  adj: number[][];
  pos: [number, number][];
  color: number[];
  active: number | null;
  stack: number[]; // nodes currently on the recursion stack (gray), for the inspector
  /** Edge being followed or skipped this frame (highlight only). */
  walkEdge: [number, number] | null;
  /** An edge into a grey node: the cycle witness. */
  backEdge: [number, number] | null;
  cycle: boolean;
  done: boolean;
}

function record({ adj, pos }: DCInput): Frame<DCState>[] {
  const n = adj.length;
  const layout = pos ?? circleLayout(n);
  const color = new Array<number>(n).fill(0);
  const stack: number[] = [];
  let cycle = false;

  const { emit, frames } = createRecorder<DCState>(() => ({
    adj: adj,
    pos: layout,
    color: color.slice(),
    stack: stack.slice(),
    cycle: cycle,
    active: null,
    walkEdge: null,
    backEdge: null,
    done: false,
  }));

  emit(
    'INIT',
    'all white',
    'state starts at 0 (white) for every node. DFS marks a node 1 (grey) while it is on the recursion stack and 2 (black) once finished: an edge into grey closes a cycle, an edge into black does not.',
    { active: null, backEdge: null },
  );

  const dfs = (v: number): boolean => {
    color[v] = 1; // grey: now on the recursion stack
    stack.push(v);
    emit(
      'ENTER',
      `enter ${v} (grey)`,
      `Enter node ${v} and colour it grey — it is now on the recursion stack.`,
      { active: v, backEdge: null },
    );

    for (const nb of adj[v]!) {
      if (color[nb] === 1) {
        cycle = true;
        emit(
          'BACK',
          `back edge ${v}→${nb}`,
          `Edge ${v} → ${nb} points at grey node ${nb}, which is still on the stack. That is a back edge, so the directed graph has a cycle.`,
          { active: v, backEdge: [v, nb] },
          'bad',
        );
        return true;
      }
      if (color[nb] === 2) {
        emit(
          'SKIP',
          `skip ${v}→${nb} (black)`,
          `Edge ${v} → ${nb} reaches black node ${nb}, which is already finished and off the stack, so it cannot close a cycle — skip it.`,
          { active: v, walkEdge: [v, nb], backEdge: null },
        );
        continue;
      }
      if (color[nb] === 0) {
        emit(
          'WALK',
          `walk ${v}→${nb}`,
          `From node ${v}, follow the edge to white neighbour ${nb} and recurse.`,
          { active: v, walkEdge: [v, nb], backEdge: null },
        );
        if (dfs(nb)) return true;
        emit(
          'RESUME',
          `resume ${v}`,
          `Back at node ${v} after exploring the subtree rooted at ${nb}; continue with its remaining edges.`,
          { active: v, backEdge: null },
        );
      }
    }

    color[v] = 2; // black: done
    stack.pop();
    emit(
      'LEAVE',
      `leave ${v} (black)`,
      `Node ${v} has no unexplored edges — colour it black, pop it off the stack, and back out.`,
      { active: v, backEdge: null },
    );
    return false;
  };

  for (let i = 0; i < n; i++) {
    if (color[i] === 0) {
      if (dfs(i)) break;
    }
  }

  if (cycle) {
    emit(
      'DONE',
      'cycle: true',
      'A back edge was found, so the directed graph contains a cycle. Answer: true.',
      { active: null, backEdge: null, done: true },
      'good',
    );
  } else {
    emit(
      'DONE',
      'cycle: false',
      'Every node turned black with no back edge along the way, so the directed graph is acyclic. Answer: false.',
      { active: null, backEdge: null, done: true },
      'bad',
    );
  }
  return frames;
}

function View({ frame }: PluginViewProps<DCState>) {
  const s = frame.state;
  const black = s.color.filter((c) => c === 2).length;
  const rail = (
    <>
      <RailStack label="stack (grey)" items={s.stack.map(String)} topLabel="top" />
      <RailGroup label="scan">
        <RailStat k="current" v={s.active ?? '—'} tone="accent" />
        <RailStat
          k="back edge"
          v={s.backEdge ? `${s.backEdge[0]}→${s.backEdge[1]}` : '—'}
          tone={s.backEdge ? 'bad' : undefined}
        />
        <RailStat k="finished" v={`${black} / ${s.adj.length}`} />
      </RailGroup>
      {s.done && (
        <RailResult
          label="cycle?"
          value={s.cycle ? 'true' : 'false'}
          tone={s.cycle ? 'good' : 'bad'}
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
          if (s.cycle && (s.backEdge?.[0] === node || s.backEdge?.[1] === node)) {
            return { text: 'cycle', tone: 'clash' };
          }
          if (s.color[node] === 1) return { text: 'stack', tone: 'accent' };
          if (s.color[node] === 2) return { text: 'done', tone: 'good' };
          return null;
        }}
        activeNode={s.active}
        highlightEdge={s.backEdge ?? s.walkEdge}
        edgeTone={s.backEdge ? 'clash' : 'active'}
        directed
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DCState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const black = s.color.filter((c) => c === 2).length;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active ?? '—'} />
      <VizStatRow k="stack (grey)" v={s.stack.length ? `[${s.stack.join(', ')}]` : '∅'} />
      <VizStatRow k="back edge" v={s.backEdge ? `${s.backEdge[0]}→${s.backEdge[1]}` : '—'} />
      <VizStatRow k="finished" v={`${black} / ${s.adj.length}`} />
      <VizStatRow k="cycle" v={s.done ? (s.cycle ? 'true' : 'false') : '…'} />
    </VizInspector>
  );
}

// Cyclic: 0→1→2→0 plus a tail, so DFS finds the back edge 2→0.
const CYCLIC: DCInput = {
  adj: [[1], [2], [0, 3], [4], []],
};
// Acyclic DAG: edges only go "forward", no node ever points back onto the stack.
const ACYCLIC: DCInput = {
  adj: [[1, 2], [3], [3], [4], []],
};

export const manifestId = 'imp-23-detect-cycle';
export const title = 'Detect Cycle';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'cyclic', label: 'cyclic (true)', value: CYCLIC },
    { id: 'acyclic', label: 'acyclic (false)', value: ACYCLIC },
  ] satisfies SampleInput<DCInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DCState | undefined;
    const cycle = s ? s.cycle : false;
    return { ok: true, label: `cycle: ${cycle}` };
  },
};
