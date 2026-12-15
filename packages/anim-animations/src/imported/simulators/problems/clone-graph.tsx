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
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';
import { circleLayout } from '@linear-anim/runtime';

interface CGInput {
  adj: number[][];
  pos: [number, number][];
}

interface CGState {
  adj: number[][];
  pos: [number, number][];
  color: number[]; // 0 not cloned, 1 cloned, 2 currently cloning
  active: number | null;
  inspect: number | null;
  highlightEdge: [number, number] | null;
  cloned: number;
  done: boolean;
}

function record({ adj, pos }: CGInput): Frame<CGState>[] {
  const n = adj.length;
  const color = new Array<number>(n).fill(0);
  let cloned = 0;

  const { emit, frames } = createRecorder<CGState>(() => ({
    adj,
    pos,
    color: color.slice(),
    active: null,
    inspect: null,
    highlightEdge: null,
    cloned,
    done: false,
  }));

  emit(
    'INIT',
    'DFS clone',
    n === 0
      ? 'adj is empty, so src is null. The nil check runs first, before memo is made.'
      : 'Store each copy before walking its neighbors. An edge back to a stored node reuses that copy. An empty graph returns null.',
    { active: null, inspect: null, highlightEdge: null },
  );

  const dfs = (v: number) => {
    color[v] = 2;
    emit(
      'ENTER',
      `clone ${v}`,
      `First visit to node ${v} — create its clone and memoise it before recursing, so a cycle back to ${v} reuses this copy.`,
      { active: v, inspect: null, highlightEdge: null },
    );
    color[v] = 1;
    cloned += 1;

    for (const nb of adj[v]!) {
      if (color[nb] === 0) {
        emit(
          'DESCEND',
          `edge ${v}→${nb}`,
          `Node ${v} has neighbour ${nb}, which is not cloned yet — recurse into ${nb} to build its copy.`,
          { active: v, inspect: nb, highlightEdge: [v, nb] },
        );
        dfs(nb);
        emit(
          'RETURN',
          `wire ${v}-${nb}`,
          `Back at node ${v}: attach the freshly cloned ${nb} to ${v}'s neighbour list.`,
          { active: v, inspect: nb, highlightEdge: [v, nb] },
        );
      } else {
        emit(
          'MEMO',
          `reuse ${nb}`,
          `Neighbour ${nb} is already cloned — reuse the memoised copy and add it to node ${v}'s neighbours (no re-visit).`,
          { active: v, inspect: nb, highlightEdge: [v, nb] },
        );
      }
    }
  };

  if (n === 0) {
    emit(
      'DONE',
      'null',
      'The graph is empty, so src is null — return null without allocating a single copy.',
      { active: null, inspect: null, highlightEdge: null, done: true },
      'good',
    );
    return frames;
  }

  dfs(0);

  emit(
    'DONE',
    `${cloned} cloned`,
    `DFS finished — all ${cloned} node${cloned === 1 ? '' : 's'} cloned and every edge rewired onto the copies.`,
    { active: null, inspect: null, highlightEdge: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<CGState>) {
  const s = frame.state;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="progress">
            <RailStat k="current" v={s.active ?? '—'} tone="accent" />
            <RailStat
              k="cloned"
              v={`${s.cloned}/${s.adj.length}`}
              tone={s.cloned === s.adj.length ? 'good' : undefined}
            />
          </RailGroup>
          {s.done && (
            <RailResult
              label="result"
              value={s.adj.length === 0 ? 'null' : `${s.cloned} cloned`}
              tone="good"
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
          if (s.color[node] === 1) return { text: `copy #${node}`, tone: 'good' };
          if (s.color[node] === 2) return { text: 'copying…', tone: 'accent' };
          return null;
        }}
        activeNode={s.active}
        inspectNode={s.inspect}
        highlightEdge={s.highlightEdge}
        edgeTone="active"
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<CGState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active ?? '—'} />
      <VizStatRow k="cloned" v={`${s.cloned} / ${s.adj.length}`} />
    </VizInspector>
  );
}

// 5-node undirected graph with a cycle, to show memoised reuse.
const G5: CGInput = {
  adj: [
    [1, 2],
    [0, 2, 3],
    [0, 1, 4],
    [1, 4],
    [2, 3],
  ],
  pos: circleLayout(5),
};

// 4-node square: 0-1-2-3-0.
const G4: CGInput = {
  adj: [
    [1, 3],
    [0, 2],
    [1, 3],
    [0, 2],
  ],
  pos: circleLayout(4),
};

export const manifestId = 'imp-0-02-clone-graph';
export const title = 'Clone Graph';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'g5', label: '5 nodes', value: G5 },
    { id: 'g4', label: '4 nodes', value: G4 },
    {
      id: 'empty',
      label: 'empty graph',
      value: { adj: [], pos: [] },
      hint: 'adj = [] has no node 0, so src is null and the answer is null — nothing to copy.',
    },
  ] satisfies SampleInput<CGInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CGState | undefined;
    if (s && s.adj.length === 0) return { ok: true, label: 'null' };
    const c = s ? s.cloned : 0;
    return { ok: true, label: `${c} cloned` };
  },
};
