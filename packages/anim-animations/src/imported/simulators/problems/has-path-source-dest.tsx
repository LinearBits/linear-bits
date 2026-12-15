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

interface HPInput {
  adj: number[][];
  pos: [number, number][];
  src: number;
  dst: number;
}

interface HPState {
  adj: number[][];
  pos: [number, number][];
  src: number;
  dst: number;
  color: number[]; // 0 unvisited, 2 queued, 1 visited
  active: number | null;
  queue: number[];
  found: boolean;
  done: boolean;
}

function record({ adj, pos, src, dst }: HPInput): Frame<HPState>[] {
  const n = adj.length;
  const color = new Array<number>(n).fill(0);
  const queue: number[] = [];
  let found = false;

  const { emit, frames } = createRecorder<HPState>(() => ({
    adj: adj,
    pos: pos,
    src: src,
    dst: dst,
    color: color.slice(),
    queue: queue.slice(),
    found: found,
    active: null,
    done: false,
  }));

  emit(
    'INIT',
    `${src} → ${dst}?`,
    src === dst
      ? `Reachability from ${src} to ${dst}: check src == dest first, before any visited array or queue is made.`
      : `Reachability from ${src} to ${dst} by BFS. We flood outward from the source one node at a time; the answer is true the moment ${dst} turns up as a neighbour, and false if the queue drains without ever seeing it.`,
    { active: null },
  );

  if (src === dst) {
    found = true;
    emit(
      'DONE',
      `true`,
      `Source and destination are the same node (${src}), so a path trivially exists. Answer: true.`,
      { active: src, done: true },
      'good',
    );
    return frames;
  }

  color[src] = 2;
  queue.push(src);
  emit('SEED', `queue [${src}]`, `Seed the queue with the source ${src} and mark it visited.`, {
    active: src,
  });

  while (queue.length > 0) {
    const v = queue.shift() as number;
    color[v] = 1;
    emit('VISIT', `visit ${v}`, `Dequeue node ${v} and scan its neighbours.`, {
      active: v,
    });

    let hit = false;
    for (const nb of adj[v]!) {
      if (nb === dst) {
        found = true;
        hit = true;
        color[dst] = 1;
        emit(
          'REACH',
          `found ${dst}`,
          `Neighbour ${dst} of ${v} is the destination — a path exists. Stop the search.`,
          { active: dst },
          'good',
        );
        break;
      }
      if (color[nb] === 0) {
        color[nb] = 2;
        queue.push(nb);
        emit(
          'ENQUEUE',
          `enqueue ${nb}`,
          `Neighbour ${nb} of ${v} is not visited — mark it visited and push it. Queue is now [${queue.join(', ')}].`,
          { active: v },
        );
      }
    }
    if (hit) break;
  }

  if (!found) {
    emit(
      'DONE',
      `false`,
      `Queue empty and ${dst} was never reached from ${src} — no path exists. Answer: false.`,
      { active: null, done: true },
      'bad',
    );
  } else {
    emit(
      'DONE',
      `true`,
      `Destination ${dst} was reached from ${src} — a path exists. Answer: true.`,
      { active: dst, done: true },
      'good',
    );
  }
  return frames;
}

function View({ frame }: PluginViewProps<HPState>) {
  const s = frame.state;
  const visited = s.color.filter((c) => c === 1).length;
  return (
    <VizStage
      rail={
        <>
          <RailStack
            label="queue"
            items={s.queue.map(String)}
            topLabel="front"
            highlightEnd="bottom"
          />
          <RailGroup label="scan">
            <RailStat k="current" v={s.active ?? '—'} tone="accent" />
            <RailStat k="visited" v={`${visited}/${s.adj.length}`} />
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
        nodeClass={(node) => `team-${s.color[node]}`}
        nodeBadge={(node) => {
          if (node === s.src) return { text: 'src', tone: 'accent' };
          if (node === s.dst) return { text: 'dst', tone: s.found ? 'good' : 'warn' };
          return null;
        }}
        activeNode={s.active}
        inspectNode={s.active === s.dst ? null : s.dst}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<HPState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const visited = s.color.filter((c) => c === 1).length;
  return (
    <VizInspector>
      <VizStatRow k="src → dst" v={`${s.src} → ${s.dst}`} />
      <VizStatRow k="current" v={s.active ?? '—'} />
      <VizStatRow k="queue" v={s.queue.length ? `[${s.queue.join(', ')}]` : '∅'} />
      <VizStatRow k="visited" v={`${visited} / ${s.adj.length}`} />
      <VizStatRow k="reached" v={s.done ? (s.found ? 'yes' : 'no') : '…'} />
    </VizInspector>
  );
}

// 6 nodes, 0→5 reachable via 0→2→4→5.
const REACH: HPInput = {
  adj: [[1, 2], [0, 3], [0, 4], [1], [2, 5], [4]],
  pos: circleLayout(6),
  src: 0,
  dst: 5,
};
// 6 nodes, two disjoint clusters: {0,1,2} and {3,4,5}. 0→5 is unreachable.
const NO_REACH: HPInput = {
  adj: [
    [1, 2],
    [0, 2],
    [0, 1],
    [4, 5],
    [3, 5],
    [3, 4],
  ],
  pos: circleLayout(6),
  src: 0,
  dst: 5,
};
// Triangle 0-1-2 plus node 3 with no edges; asking 3→3 needs the src == dst check.
const SELF: HPInput = {
  adj: [[1, 2], [0, 2], [0, 1], []],
  pos: circleLayout(4),
  src: 3,
  dst: 3,
};

export const manifestId = 'imp-0-05-has-path-from-source-to-destination';
export const title = 'Has Path from Source to Destination';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'reach', label: 'reachable · 0→5', value: REACH },
    { id: 'noreach', label: 'disjoint · 0→5', value: NO_REACH },
    {
      id: 'self',
      label: 'isolated · 3→3',
      value: SELF,
      hint: 'src equals dst, so the answer is true even though node 3 has no edges; a search that only tests neighbours never sees 3 and wrongly returns false.',
    },
  ] satisfies SampleInput<HPInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as HPState | undefined;
    if (!s) return { ok: false, label: 'no run' };
    return { ok: s.found, label: s.found ? 'path exists' : 'no path' };
  },
};
