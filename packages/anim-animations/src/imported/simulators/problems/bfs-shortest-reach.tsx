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

const EDGE_WEIGHT = 6;

interface BSRInput {
  adj: number[][];
  pos: [number, number][];
  start: number;
}

interface BSRState {
  adj: number[][];
  pos: [number, number][];
  start: number;
  color: number[]; // 0 unvisited, 2 queued, 1 visited
  dist: number[]; // -1 = unreachable
  active: number | null;
  queue: number[];
  done: boolean;
}

function record({ adj, pos, start }: BSRInput): Frame<BSRState>[] {
  const n = adj.length;
  const color = new Array<number>(n).fill(0);
  const dist = new Array<number>(n).fill(-1);
  const queue: number[] = [];

  const { emit, frames } = createRecorder<BSRState>(() => ({
    adj,
    pos,
    start,
    color: color.slice(),
    dist: dist.slice(),
    active: null,
    queue: queue.slice(),
    done: false,
  }));

  emit(
    'INIT',
    `BFS from ${start + 1}`,
    'Build adj from the edge list (each edge both ways), then fill dist with -1. Each edge counts 6, the first visit sets a distance, unreached nodes stay -1, and the start is left out.',
    { active: null },
  );

  dist[start] = 0;
  color[start] = 2;
  queue.push(start);
  emit(
    'SEED',
    `dist[${start + 1}] = 0`,
    `Set dist[${start + 1}] = 0 for the source and seed the queue with it.`,
    { active: start },
  );

  while (queue.length > 0) {
    const v = queue.shift() as number;
    color[v] = 1;
    emit(
      'VISIT',
      `visit ${v + 1}`,
      `Dequeue node ${v + 1} (distance ${dist[v]}) and mark it visited — its shortest distance is now final.`,
      { active: v },
    );

    for (const nb of adj[v]!) {
      if (dist[nb] === -1) {
        dist[nb] = dist[v]! + EDGE_WEIGHT;
        color[nb] = 2;
        queue.push(nb);
        emit(
          'RELAX',
          `dist[${nb + 1}] = ${dist[nb]}`,
          `Neighbour ${nb + 1} of ${v + 1} is unreached — set dist[${nb + 1}] = ${dist[v]} + ${EDGE_WEIGHT} = ${dist[nb]}, mark it queued, and push it. Queue is now [${queue.map((q) => q + 1).join(', ')}].`,
          { active: v },
        );
      }
    }
  }

  const reachable = dist.filter((d, i) => i !== start && d >= 0).length;
  const unreachable = dist.filter((d, i) => i !== start && d < 0).length;
  emit(
    'DONE',
    `${reachable} reached`,
    `Queue empty. From node ${start + 1}: ${reachable} node(s) reached, ${unreachable} left at −1 (unreachable). Return the distances to every other node in node order, skipping node ${start + 1}: [${others(dist, start).join(', ')}].`,
    { active: null, done: true },
    'good',
  );
  return frames;
}

/** The returned list: every node's distance in node order, the start left out. */
function others(dist: readonly number[], start: number): number[] {
  return dist.filter((_, i) => i !== start);
}

function distLabel(s: BSRState, node: number): string {
  if (node === s.start) return `${node + 1}·0`;
  return `${node + 1}·${s.dist[node]}`;
}

function View({ frame }: PluginViewProps<BSRState>) {
  const s = frame.state;
  const reachable = s.done ? s.dist.filter((d, i) => i !== s.start && d >= 0).length : null;
  return (
    <VizStage
      rail={
        <>
          <RailStack
            label="queue"
            items={s.queue.map((q) => q + 1)}
            bottomLabel="front"
            highlightEnd="bottom"
          />
          <RailGroup label="scan">
            <RailStat k="src" v={s.start + 1} />
            <RailStat k="cur" v={s.active === null ? '—' : s.active + 1} tone="accent" />
          </RailGroup>
          <RailGroup label="dist">
            {s.dist.map((d, i) => (
              <RailStat
                key={i}
                k={`n${i + 1}`}
                v={d}
                tone={i === s.start ? 'accent' : d >= 0 ? 'good' : undefined}
              />
            ))}
          </RailGroup>
          {reachable !== null && <RailResult label="reached" value={reachable} tone="good" />}
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${s.color[node]}`}
        label={(node) => String(node + 1)}
        nodeBadge={(node) => ({
          text: s.dist[node] >= 0 ? `d:${s.dist[node]}` : '−1',
          tone: node === s.start ? 'accent' : s.dist[node] >= 0 ? 'good' : 'muted',
        })}
        activeNode={s.active}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<BSRState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="source" v={s.start + 1} />
      <VizStatRow k="current" v={s.active === null ? '—' : s.active + 1} />
      <VizStatRow
        k="queue"
        v={s.queue.length ? `[${s.queue.map((q) => q + 1).join(', ')}]` : '∅'}
      />
      <div className="mt-1 border-t border-[var(--border)] pt-1">
        {s.dist.map((d, i) => (
          <VizStatRow key={i} k={`dist[${i + 1}]`} v={d < 0 ? '−1' : d} />
        ))}
      </div>{' '}
    </VizInspector>
  );
}

// Nodes labelled 1..6; node 5 (label 6) is isolated → unreachable.
const G6: BSRInput = {
  adj: [[1, 2], [0, 3], [0, 3], [1, 2, 4], [3], []],
  pos: circleLayout(6),
  start: 0,
};
// Branching path 1–2, 2–3, 2–4, 3–5 (labels); label 6 is isolated → unreachable.
const G6b: BSRInput = {
  adj: [[1], [0, 2, 3], [1, 4], [1], [2], []],
  pos: circleLayout(6),
  start: 0,
};
// The G6 graph searched from label 3 (row 2): the start is not node 1, so the
// start's slot is not the first one, and edges must be followed both ways.
const G6FromThree: BSRInput = { ...G6, start: 2 };

export const manifestId = 'imp-0-01-bfs-shortest-reach';
export const title = 'BFS Shortest Reach';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'g6', label: '6 nodes', value: G6 },
    { id: 'g6b', label: '6 nodes · branching path', value: G6b },
    {
      id: 'g6-start3',
      label: '6 nodes · start at node 3',
      value: G6FromThree,
      hint: 'Expected [6, 12, 6, 12, -1]: from node 3 (row 2 of adj), nodes 1 and 4 are one edge away, 2 and 5 two edges, node 6 is unreachable, and node 3 itself is left out. Dropping the first slot instead of the start’s, or following each edge only from its lower-numbered end, fails here.',
    },
  ] satisfies SampleInput<BSRInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BSRState | undefined;
    if (!s) return { ok: false, label: 'no run' };
    const reached = s.dist.filter((d, i) => i !== s.start && d >= 0).length;
    return { ok: true, label: `[${others(s.dist, s.start).join(', ')}] · ${reached} reached` };
  },
};
