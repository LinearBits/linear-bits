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

interface DCInput {
  adj: number[][];
  pos?: [number, number][];
}

interface KahnState {
  adj: number[][];
  pos: [number, number][];
  indegree: number[];
  /** Every vertex ever queued, in order; queue[head:] is still waiting. */
  queue: number[];
  head: number;
  processed: number;
  vertex: number | null;
  edge: [number, number] | null;
  cycle: boolean | null;
}

function record({ adj, pos }: DCInput): Frame<KahnState>[] {
  const n = adj.length;
  const layout = pos ?? circleLayout(n);
  const indegree = new Array<number>(n).fill(0);
  const queue: number[] = [];
  let head = 0;
  let processed = 0;
  let vertex: number | null = null;
  let edge: [number, number] | null = null;
  let cycle: boolean | null = null;

  const { emit, frames } = createRecorder<KahnState>(() => ({
    adj,
    pos: layout,
    indegree: indegree.slice(),
    queue: queue.slice(),
    head,
    processed,
    vertex,
    edge,
    cycle,
  }));

  emit(
    'INIT',
    'indegree=0',
    `These graphs are directed, so the replay runs detectCycleDirected (Kahn). indegree starts at 0 for all ${n} vertices; peeling off vertices with no incoming edge leaves only cycles behind.`,
    {},
  );

  adj.forEach((neighbors, from) => {
    for (const neighbor of neighbors) {
      indegree[neighbor]! += 1;
      edge = [from, neighbor];
      emit(
        'COUNT',
        `in[${neighbor}]=${indegree[neighbor]}`,
        `Edge ${from} → ${neighbor} points into ${neighbor}, so indegree[${neighbor}] rises to ${indegree[neighbor]}.`,
        {},
      );
    }
  });
  edge = null;

  indegree.forEach((degree, v) => {
    if (degree === 0) {
      queue.push(v);
      emit(
        'SEED',
        `queue ${v}`,
        `indegree[${v}] is 0: nothing must come before ${v}, so it joins the queue.`,
        {},
      );
    }
  });
  if (queue.length === 0) {
    emit(
      'EMPTY',
      'queue empty',
      `No vertex has indegree 0 — every vertex waits on another — so the queue starts empty and nothing can be removed.`,
      {},
    );
  }

  for (head = 0; head < queue.length; head++) {
    const current = queue[head]!;
    vertex = current;
    processed += 1;
    edge = null;
    emit(
      'POP',
      `take ${current}`,
      `Take ${current} from the queue and remove it: processed = ${processed}. Its outgoing edges no longer count against anyone.`,
      {},
    );
    for (const neighbor of adj[current]!) {
      indegree[neighbor]! -= 1;
      edge = [current, neighbor];
      emit(
        'RELAX',
        `in[${neighbor}]=${indegree[neighbor]}`,
        `Drop edge ${current} → ${neighbor}: indegree[${neighbor}] falls to ${indegree[neighbor]}.`,
        {},
      );
      if (indegree[neighbor] === 0) {
        queue.push(neighbor);
        emit(
          'PUSH',
          `queue ${neighbor}`,
          `indegree[${neighbor}] hit 0 — all of its prerequisites are gone — so ${neighbor} joins the queue.`,
          {},
        );
      }
    }
  }

  vertex = null;
  edge = null;
  cycle = processed !== n;
  const left = indegree.flatMap((d, v) => (d > 0 ? [v] : []));
  emit(
    'DONE',
    `cycle: ${cycle}`,
    cycle
      ? `Only ${processed} of ${n} vertices could be removed; ${left.join(', ')} never reached indegree 0 because a cycle feeds them. processed != ${n}, so return true.`
      : `All ${n} vertices were removed, so no cycle held any back. processed == ${n}, so return false.`,
    {},
    cycle ? 'good' : 'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<KahnState>) {
  const s = frame.state;
  const waiting = s.queue.slice(s.head + (s.vertex !== null ? 1 : 0));
  const removed = new Set(s.queue.slice(0, s.head + (s.vertex !== null ? 1 : 0)));
  const nodeClass = (node: number) => {
    if (removed.has(node)) return 'team-1';
    if (waiting.includes(node)) return 'team-2';
    return 'team-0';
  };
  const rail = (
    <>
      <RailStack label="queue" items={waiting.map(String)} topLabel="front" />
      <RailGroup label="kahn">
        <RailStat k="current" v={s.vertex ?? '—'} tone="accent" />
        <RailStat k="processed" v={`${s.processed} / ${s.adj.length}`} />
      </RailGroup>
      {s.cycle !== null && (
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
        nodeClass={nodeClass}
        nodeBadge={(node) => {
          if (s.cycle && !removed.has(node)) return { text: 'cycle', tone: 'clash' };
          return {
            text: `in:${s.indegree[node]}`,
            tone: removed.has(node) ? 'good' : s.indegree[node] === 0 ? 'accent' : 'muted',
          };
        }}
        activeNode={s.vertex}
        inspectNode={s.edge ? s.edge[1] : null}
        highlightEdge={s.edge}
        directed
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<KahnState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="indegree" v={`[${s.indegree.join(', ')}]`} />
      <VizStatRow k="queue" v={`[${s.queue.join(', ')}]`} />
      <VizStatRow k="head" v={s.head} />
      <VizStatRow k="processed" v={s.processed} />
      <VizStatRow k="cycle" v={s.cycle === null ? '…' : String(s.cycle)} />
    </VizInspector>
  );
}

export const manifestId = 'imp-23-detect-cycle';
export const approachId = 'union-find-and-kahn-elimination';

export const simulator: AlternativeSimulator = {
  time: 'O(V + E)',
  space: 'O(V)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as KahnState | undefined;
    return { ok: true, label: `cycle: ${s?.cycle ?? false}` };
  },
};
