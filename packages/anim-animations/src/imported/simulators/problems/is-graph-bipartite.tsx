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

interface BipInput {
  adj: number[][];
  pos: [number, number][];
}

interface BipState {
  adj: number[][];
  pos: [number, number][];
  color: number[]; // 0 unvisited, 1 team-1, 2 team-2
  active: number | null;
  inspect: number | null;
  clashEdge: [number, number] | null;
  queue: number[];
  bipartite: boolean | null;
  done: boolean;
}

function record({ adj, pos }: BipInput): Frame<BipState>[] {
  const n = adj.length;
  const color = new Array<number>(n).fill(0);
  const queue: number[] = [];
  let bipartite: boolean | null = null;

  const { emit, frames } = createRecorder<BipState>(() => ({
    adj,
    pos,
    color: color.slice(),
    active: null,
    inspect: null,
    clashEdge: null,
    queue: queue.slice(),
    bipartite,
    done: false,
  }));

  emit(
    'INIT',
    'two colours',
    'Try to 2-colour the graph: every edge must join two differently coloured nodes. We BFS from each component, painting each neighbour the opposite colour of its parent. A same-colour edge proves the graph is not bipartite.',
    { active: null, inspect: null, clashEdge: null },
  );

  for (let i = 0; i < n; i++) {
    if (color[i] !== 0) continue;
    color[i] = 1;
    queue.push(i);
    emit(
      'SEED',
      `paint ${i} team-1`,
      `Node ${i} is uncoloured, so start a new BFS here: paint it team-1 and queue it.`,
      { active: i, inspect: null, clashEdge: null },
    );

    while (queue.length > 0) {
      const v = queue.shift() as number;
      emit(
        'VISIT',
        `expand ${v}`,
        `Dequeue node ${v} (team-${color[v]}) and inspect its neighbours.`,
        { active: v, inspect: null, clashEdge: null },
      );

      for (const nb of adj[v]!) {
        if (color[nb] === 0) {
          color[nb] = 3 - color[v]!;
          queue.push(nb);
          emit(
            'PAINT',
            `paint ${nb} team-${color[nb]}`,
            `Neighbour ${nb} is uncoloured — paint it team-${color[nb]}, the opposite of node ${v}, and queue it.`,
            { active: v, inspect: nb, clashEdge: null },
          );
        } else if (color[nb] === color[v]) {
          bipartite = false;
          emit(
            'CLASH',
            `edge ${v}-${nb} clashes`,
            `Edge ${v}-${nb} joins two team-${color[v]} nodes — a same-colour edge. The graph cannot be 2-coloured, so it is NOT bipartite.`,
            { active: v, inspect: nb, clashEdge: [v, nb] },
            'bad',
          );
          emit(
            'DONE',
            'not bipartite',
            'Result: the graph is NOT bipartite (false).',
            { active: null, inspect: null, clashEdge: [v, nb], bipartite, done: true },
            'bad',
          );
          return frames;
        } else {
          emit(
            'OK',
            `edge ${v}-${nb} ok`,
            `Neighbour ${nb} is already team-${color[nb]}, opposite to node ${v} — this edge is consistent.`,
            { active: v, inspect: nb, clashEdge: null },
          );
        }
      }
    }
  }

  bipartite = true;
  emit(
    'DONE',
    'bipartite',
    'Every edge joins opposite colours. The graph IS bipartite (true).',
    { active: null, inspect: null, clashEdge: null, bipartite, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<BipState>) {
  const s = frame.state;
  const painted = s.color.filter((c) => c !== 0).length;
  const rail = (
    <>
      <RailStack label="queue" items={s.queue.map(String)} highlightEnd="bottom" topLabel="front" />
      <RailGroup label="scan">
        <RailStat k="current" v={s.active ?? '—'} tone="accent" />
        <RailStat k="painted" v={`${painted}/${s.adj.length}`} />
      </RailGroup>
      {s.bipartite !== null && (
        <RailResult
          label="bipartite"
          value={s.bipartite ? 'true' : 'false'}
          tone={s.bipartite ? 'good' : 'bad'}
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
          const c = s.color[node];
          if (c === 1) return { text: 'A', tone: 'accent' };
          if (c === 2) return { text: 'B', tone: 'good' };
          return null;
        }}
        activeNode={s.active}
        inspectNode={s.inspect}
        highlightEdge={s.clashEdge}
        edgeTone={s.clashEdge ? 'clash' : 'active'}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<BipState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const painted = s.color.filter((c) => c !== 0).length;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active ?? '—'} />
      <VizStatRow k="queue" v={s.queue.length ? `[${s.queue.join(', ')}]` : '∅'} />
      <VizStatRow k="painted" v={`${painted} / ${s.adj.length}`} />
      <VizStatRow k="bipartite" v={s.bipartite === null ? '?' : String(s.bipartite)} />
    </VizInspector>
  );
}

// Even cycle 0-1-2-3-0 (4-cycle): 2-colourable → bipartite.
const EVEN_CYCLE: BipInput = {
  adj: [
    [1, 3],
    [0, 2],
    [1, 3],
    [0, 2],
  ],
  pos: circleLayout(4),
};

// Triangle 0-1-2 (odd cycle): NOT bipartite.
const TRIANGLE: BipInput = {
  adj: [
    [1, 2],
    [0, 2],
    [0, 1],
  ],
  pos: circleLayout(3),
};

// Two components: edge 0-1 (fine) and triangle 2-3-4 (odd cycle). A BFS seeded
// only at node 0 never reaches the triangle and would wrongly answer true.
const SECOND_COMPONENT: BipInput = {
  adj: [[1], [0], [3, 4], [2, 4], [2, 3]],
  pos: circleLayout(5),
};

export const manifestId = 'imp-7-is-graph-bipartite';
export const title = 'Is Graph Bipartite?';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'even-cycle', label: '4-cycle (bipartite)', value: EVEN_CYCLE },
    { id: 'triangle', label: 'triangle (not)', value: TRIANGLE },
    {
      id: 'second-component',
      label: 'edge + separate triangle (not)',
      value: SECOND_COMPONENT,
      hint: 'Expected false. BFS from node 0 only reaches node 1, so the outer loop must seed node 2; its triangle 2-3-4 paints 3 and 4 both team-2 and edge 3-4 clashes. Seeding only node 0 wrongly answers true.',
    },
  ] satisfies SampleInput<BipInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BipState | undefined;
    const ok = s?.bipartite === true;
    return { ok, label: ok ? 'bipartite' : 'not bipartite' };
  },
};
