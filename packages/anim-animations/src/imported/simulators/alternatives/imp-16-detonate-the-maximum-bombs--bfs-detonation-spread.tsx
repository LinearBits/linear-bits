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
import type { AlternativeSimulator } from '../types';
import { buildAdj, scalePositions, type DBInput } from '../problems/detonate-maximum-bombs';

interface SpreadState {
  adj: number[][];
  pos: [number, number][];
  start: number | null;
  /** visited[]: queued or already counted in this flood. */
  visited: boolean[];
  /** Bombs dequeued (counted) in this flood. */
  counted: boolean[];
  queue: number[];
  current: number | null;
  /** The blast edge that queued `current`. */
  edge: [number, number] | null;
  reached: number;
  maximum: number;
  done: boolean;
}

function record({ bombs }: DBInput): Frame<SpreadState>[] {
  const n = bombs.length;
  const adj = buildAdj(bombs);
  const pos = scalePositions(bombs);
  let start: number | null = null;
  let visited = new Array<boolean>(n).fill(false);
  let counted = new Array<boolean>(n).fill(false);
  let via = new Array<number | null>(n).fill(null);
  let queue: number[] = [];
  let current: number | null = null;
  let reached = 0;
  let maximum = 0;

  const { emit, frames } = createRecorder<SpreadState>(() => ({
    adj,
    pos,
    start,
    visited: visited.slice(),
    counted: counted.slice(),
    queue: queue.slice(),
    current,
    edge: current !== null && via[current] !== null ? [via[current]!, current] : null,
    reached,
    maximum,
    done: false,
  }));

  const edges = adj.reduce((sum, list) => sum + list.length, 0);
  emit(
    'INIT',
    `${n} bombs · ${edges} edges`,
    `Draw an edge from → to when bomb "to" sits within bomb "from"'s radius (squared distances, so reach is one-way). Then run a BFS from every bomb and keep the largest count.`,
  );

  for (let s = 0; s < n; s++) {
    start = s;
    visited = new Array<boolean>(n).fill(false);
    counted = new Array<boolean>(n).fill(false);
    via = new Array<number | null>(n).fill(null);
    visited[s] = true;
    queue = [s];
    reached = 0;
    current = null;
    emit(
      'START',
      `start ${s}`,
      `Flood from bomb ${s}: a fresh visited array with only bomb ${s} marked, queue = [${s}], reached = 0.`,
    );

    while (queue.length > 0) {
      const popped = queue.shift()!;
      current = popped;
      reached += 1;
      counted[popped] = true;
      const fresh: number[] = [];
      const seen: number[] = [];
      for (const neighbor of adj[popped]!) {
        if (!visited[neighbor]) {
          visited[neighbor] = true;
          via[neighbor] = popped;
          queue.push(neighbor);
          fresh.push(neighbor);
        } else {
          seen.push(neighbor);
        }
      }
      const blast =
        adj[popped]!.length === 0
          ? `Its blast reaches no other bomb.`
          : `${fresh.length > 0 ? `Its blast queues ${fresh.join(', ')}` : 'Its blast queues nothing new'}${seen.length > 0 ? ` (${seen.join(', ')} already visited)` : ''}.`;
      emit(
        'POP',
        `pop ${popped}`,
        `Dequeue bomb ${popped}: it detonates, so reached = ${reached}. ${blast}`,
      );
    }

    current = null;
    if (reached > maximum) {
      const previous = maximum;
      maximum = reached;
      emit(
        'BEST',
        `maximum = ${maximum}`,
        `The queue is empty: bomb ${s} sets off ${reached} bomb${reached === 1 ? '' : 's'}, more than maximum = ${previous}, so maximum = ${maximum}.`,
        {},
        'good',
      );
    } else {
      emit(
        'KEEP',
        `keep ${maximum}`,
        `The queue is empty: bomb ${s} sets off ${reached} bomb${reached === 1 ? '' : 's'}, not more than maximum = ${maximum}, so maximum stays.`,
      );
    }
  }

  start = null;
  emit(
    'DONE',
    `max ${maximum}`,
    `Every bomb has been tried as the first detonation (${n} BFS runs). Return maximum = ${maximum}.`,
    { done: true },
    'good',
  );
  return frames;
}

function nodeColor(s: SpreadState, node: number): number {
  if (s.current === node) return 2;
  if (s.counted[node]) return 1;
  return 0;
}

function View({ frame }: PluginViewProps<SpreadState>) {
  const s = frame.state;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="flood">
            <RailStat k="start" v={s.start ?? '—'} />
            <RailStat k="reached" v={s.reached} tone="accent" />
            <RailStat k="maximum" v={s.maximum} tone={s.maximum > 0 ? 'good' : undefined} />
          </RailGroup>
          <RailStack label="queue" items={s.queue} topLabel="front" highlightEnd="bottom" />
          {s.done ? (
            <RailResult label="max" value={s.maximum} tone="good" />
          ) : (
            <RailResult label="reached" value={s.reached} tone="accent" />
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
          if (node === s.start) return { text: 'start', tone: 'accent' };
          if (s.counted[node]) return { text: '💥', tone: 'warn' };
          if (s.visited[node]) return { text: 'queued', tone: 'muted' };
          return null;
        }}
        activeNode={s.current}
        highlightEdge={s.edge}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<SpreadState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="start bomb" v={s.start ?? '—'} />
      <VizStatRow k="dequeued" v={s.current ?? '—'} />
      <VizStatRow k="queue" v={s.queue.length ? `[${s.queue.join(', ')}]` : '∅'} />
      <VizStatRow k="reached" v={s.reached} />
      <VizStatRow k="maximum" v={s.maximum} />
    </VizInspector>
  );
}

export const manifestId = 'imp-16-detonate-the-maximum-bombs';
export const approachId = 'bfs-detonation-spread';

export const simulator: AlternativeSimulator = {
  time: 'O(N³)',
  space: 'O(N²)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SpreadState | undefined;
    return { ok: true, label: `max ${s ? s.maximum : 0}` };
  },
};
