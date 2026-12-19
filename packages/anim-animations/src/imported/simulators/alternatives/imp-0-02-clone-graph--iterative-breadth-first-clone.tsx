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

interface CGInput {
  adj: number[][];
  pos: [number, number][];
}

interface BfsCloneState {
  adj: number[][];
  pos: [number, number][];
  /** Nodes that have a copy in memo. */
  memo: boolean[];
  /** Neighbour links wired onto each copy so far. */
  wired: number[];
  queue: number[];
  /** Nodes already dequeued (their copy is fully wired). */
  finished: boolean[];
  active: number | null;
  inspect: number | null;
  edge: [number, number] | null;
  links: number;
  done: boolean;
  isNull: boolean;
}

function record({ adj, pos }: CGInput): Frame<BfsCloneState>[] {
  const n = adj.length;
  const memo = new Array<boolean>(n).fill(false);
  const wired = new Array<number>(n).fill(0);
  const finished = new Array<boolean>(n).fill(false);
  const queue: number[] = [];
  let active: number | null = null;
  let inspect: number | null = null;
  let edge: [number, number] | null = null;
  let links = 0;
  const { emit, frames } = createRecorder<BfsCloneState>(() => ({
    adj,
    pos,
    memo: memo.slice(),
    wired: wired.slice(),
    queue: queue.slice(),
    finished: finished.slice(),
    active,
    inspect,
    edge,
    links,
    done: false,
    isNull: false,
  }));

  if (n === 0) {
    emit(
      'INIT',
      'src = null',
      'adj is empty, so there is no node 0 and src is null. The guard runs before memo or the queue exist.',
      {},
    );
    emit(
      'DONE',
      'null',
      'src is null, so return nil without allocating a single copy.',
      { done: true, isNull: true },
      'good',
    );
    return frames;
  }

  memo[0] = true;
  active = 0;
  emit(
    'INIT',
    'copy 0',
    'Copy src (node 0) up front and store it in memo, so memo always maps an original node to its copy.',
    {},
  );

  queue.push(0);
  emit(
    'SEED',
    'queue [0]',
    'Put src in the queue: its copy exists, but its neighbour list is still empty.',
    {},
  );

  while (queue.length > 0) {
    const current = queue.shift()!;
    active = current;
    inspect = null;
    edge = null;
    emit(
      'DEQUEUE',
      `take ${current}`,
      `Dequeue node ${current} and fetch its copy from memo. Now wire its ${adj[current]!.length} neighbour${adj[current]!.length === 1 ? '' : 's'} onto that copy.`,
      {},
    );
    for (const neighbor of adj[current]!) {
      inspect = neighbor;
      edge = [current, neighbor];
      if (!memo[neighbor]) {
        memo[neighbor] = true;
        queue.push(neighbor);
        emit(
          'NEW',
          `copy ${neighbor}`,
          `Neighbour ${neighbor} has no copy yet: create it, store it in memo, and queue ${neighbor}. Queue is now [${queue.join(', ')}].`,
          {},
        );
      }
      wired[current]! += 1;
      links += 1;
      emit(
        'WIRE',
        `${current}→${neighbor}`,
        `Append memo[${neighbor}] to copy ${current}'s neighbours (${wired[current]}/${adj[current]!.length}). The edge points at the copy, never the original.`,
        {},
      );
    }
    finished[current] = true;
  }

  const cloned = memo.filter(Boolean).length;
  active = null;
  inspect = null;
  edge = null;
  emit(
    'DONE',
    `${cloned} cloned`,
    `Queue empty: ${cloned} copies made and ${links} neighbour links wired. Return memo[src], the copy of node 0.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<BfsCloneState>) {
  const s = frame.state;
  const cloned = s.memo.filter(Boolean).length;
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
          <RailGroup label="progress">
            <RailStat k="current" v={s.active ?? '—'} tone="accent" />
            <RailStat
              k="memo"
              v={`${cloned}/${s.adj.length}`}
              tone={s.adj.length > 0 && cloned === s.adj.length ? 'good' : undefined}
            />
            <RailStat k="links" v={s.links} />
          </RailGroup>
          {s.done && (
            <RailResult label="result" value={s.isNull ? 'null' : `${cloned} cloned`} tone="good" />
          )}
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${s.finished[node] ? 1 : s.memo[node] ? 2 : 0}`}
        nodeBadge={(node) => {
          if (!s.memo[node]) return null;
          const deg = s.adj[node]!.length;
          if (s.finished[node] || node === s.active)
            return {
              text: `${s.wired[node]}/${deg}`,
              tone: s.wired[node] === deg ? 'good' : 'accent',
            };
          return { text: `copy #${node}`, tone: 'muted' };
        }}
        activeNode={s.active}
        inspectNode={s.inspect}
        highlightEdge={s.edge}
        edgeTone="active"
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<BfsCloneState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active ?? '—'} />
      <VizStatRow k="queue" v={s.queue.length ? `[${s.queue.join(', ')}]` : '∅'} />
      <VizStatRow k="memo" v={`${s.memo.filter(Boolean).length} / ${s.adj.length}`} />
      <VizStatRow k="links wired" v={s.links} />
    </VizInspector>
  );
}

export const manifestId = 'imp-0-02-clone-graph';
export const approachId = 'iterative-breadth-first-clone';

export const simulator: AlternativeSimulator = {
  time: 'O(V + E)',
  space: 'O(V + E) including the clone',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BfsCloneState | undefined;
    if (s && s.adj.length === 0) return { ok: true, label: 'null' };
    const c = s ? s.memo.filter(Boolean).length : 0;
    return { ok: true, label: `${c} cloned` };
  },
};
