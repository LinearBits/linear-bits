import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';
import { circleLayout } from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface SSGInput {
  strs: string[];
}

interface GraphState {
  strs: string[];
  /** Similarity edges stored so far (both directions). */
  adj: number[][];
  pos: [number, number][];
  phase: 'build' | 'count' | 'done';
  /** Pair being compared in the build phase. */
  pair: [number, number] | null;
  diffs: number | null;
  comparisons: number;
  edges: number;
  /** Group number (1-based) each string was claimed by, 0 = not visited. */
  group: number[];
  stack: number[];
  /** String the DFS is currently on (popped, or the start being checked). */
  cur: number | null;
  groups: number;
}

/** similarGroupPair: count differing positions, stopping as soon as a third one shows up. */
function differences(first: string, second: string): number {
  let count = 0;
  for (let index = 0; index < first.length; index++) {
    if (first[index] !== second[index]) {
      count++;
      if (count > 2) return count;
    }
  }
  return count;
}

const quote = (s: string) => `"${s}"`;

function record({ strs }: SSGInput): Frame<GraphState>[] {
  const n = strs.length;
  const pos = circleLayout(n);
  const adj: number[][] = Array.from({ length: n }, () => []);
  const group = new Array<number>(n).fill(0);
  let phase: GraphState['phase'] = 'build';
  let pair: [number, number] | null = null;
  let diffs: number | null = null;
  let comparisons = 0;
  let edges = 0;
  let stack: number[] = [];
  let cur: number | null = null;
  let groups = 0;
  const { emit, frames } = createRecorder<GraphState>(() => ({
    strs,
    adj: adj.map((row) => row.slice()),
    pos,
    phase,
    pair,
    diffs,
    comparisons,
    edges,
    group: group.slice(),
    stack: stack.slice(),
    cur,
    groups,
  }));

  emit(
    'INIT',
    `${n} empty lists`,
    `Make an empty adjacency list for each of the ${n} strings. Phase 1 compares every pair and stores an edge when they differ in 0 or 2 positions; phase 2 counts the connected pieces.`,
    {},
  );

  for (let left = 0; left < n; left++) {
    for (let right = left + 1; right < n; right++) {
      pair = [left, right];
      const d = differences(strs[left]!, strs[right]!);
      diffs = d;
      comparisons++;
      const a = strs[left]!;
      const b = strs[right]!;
      if (d === 0 || d === 2) {
        adj[left]!.push(right);
        adj[right]!.push(left);
        edges++;
        emit(
          'EDGE',
          `${a}—${b}`,
          `#${left} ${quote(a)} vs #${right} ${quote(b)}: ${d === 0 ? 'identical' : 'exactly 2 positions differ (one swap)'}, so store the edge in both lists. Edges so far: ${edges}.`,
          {},
        );
      } else {
        emit(
          'SKIP',
          `${a}≁${b}`,
          d > 2
            ? `#${left} ${quote(a)} vs #${right} ${quote(b)}: a third differing position appears, so similarGroupPair returns false early — no edge.`
            : `#${left} ${quote(a)} vs #${right} ${quote(b)}: ${d} differing position${d === 1 ? '' : 's'}, neither 0 nor 2, so they are not similar — no edge.`,
          {},
        );
      }
    }
  }

  phase = 'count';
  pair = null;
  diffs = null;
  emit(
    'COUNT',
    `${edges} edges built`,
    `All ${comparisons} pairs compared and ${edges} ${edges === 1 ? 'edge' : 'edges'} stored. Now visited starts all false and groups = 0; each DFS from an unvisited string sweeps one whole group.`,
    {},
  );

  for (let start = 0; start < n; start++) {
    cur = start;
    if (group[start]! > 0) {
      emit(
        'SEEN',
        `#${start} seen`,
        `#${start} ${quote(strs[start]!)} was already reached by group ${group[start]}'s DFS, so skip it.`,
        {},
      );
      continue;
    }
    groups++;
    group[start] = groups;
    stack = [start];
    emit(
      'GROUP',
      `group ${groups}`,
      `#${start} ${quote(strs[start]!)} is unvisited, so it opens group ${groups}: mark it visited and push it on the DFS stack.`,
      {},
    );
    while (stack.length > 0) {
      const current = stack.pop()!;
      cur = current;
      const pushed: number[] = [];
      for (const neighbor of adj[current]!) {
        if (group[neighbor] === 0) {
          group[neighbor] = groups;
          stack.push(neighbor);
          pushed.push(neighbor);
        }
      }
      emit(
        'POP',
        `pop #${current}`,
        `Pop #${current} ${quote(strs[current]!)}. ${
          pushed.length > 0
            ? `Unvisited ${pushed.length === 1 ? 'neighbour' : 'neighbours'} ${pushed.map((v) => `#${v}`).join(', ')} ${pushed.length === 1 ? 'joins' : 'join'} group ${groups} and the stack.`
            : adj[current]!.length > 0
              ? `Its neighbours are all visited already.`
              : `It has no similar strings.`
        }`,
        {},
      );
    }
  }

  phase = 'done';
  cur = null;
  stack = [];
  emit(
    'DONE',
    `${groups} groups`,
    `Every string belongs to a group: return ${groups}. Building the graph took all ${comparisons} pair comparisons up front and ${edges} stored ${edges === 1 ? 'edge' : 'edges'} of extra memory.`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<GraphState>) {
  const s = frame.state;
  const onStack = new Set(s.stack);
  return (
    <VizStage
      rail={
        <>
          <RailGroup label={s.phase === 'build' ? 'build graph' : 'count groups'}>
            <RailStat k="compared" v={s.comparisons} />
            <RailStat k="edges" v={s.edges} tone="accent" />
            {s.pair && s.diffs !== null && <RailStat k="diffs" v={s.diffs} />}
            {s.phase !== 'build' && <RailStat k="stack" v={s.stack.length} />}
          </RailGroup>
          <RailResult
            label="groups"
            value={s.phase === 'build' ? '—' : s.groups}
            tone={s.phase === 'done' ? 'good' : 'accent'}
          />
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => (s.group[node]! > 0 ? `team-${s.group[node]! % 3}` : 'unvisited')}
        nodeBadge={(node) =>
          s.group[node]! > 0
            ? {
                text: `g:${s.group[node]}`,
                tone: onStack.has(node) ? 'warn' : node === s.cur ? 'accent' : 'muted',
              }
            : null
        }
        label={(node) => s.strs[node]!}
        activeNode={s.pair ? s.pair[0] : s.cur}
        inspectNode={s.pair ? s.pair[1] : null}
        highlightEdge={s.pair}
        edgeTone={frame.move.type === 'SKIP' ? 'clash' : 'active'}
        nodeRadius={26}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<GraphState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow
        k="comparing"
        v={s.pair ? `${quote(s.strs[s.pair[0]]!)} ~ ${quote(s.strs[s.pair[1]]!)}` : '—'}
      />
      <VizStatRow k="edges stored" v={s.edges} />
      <VizStatRow k="stack" v={s.stack.map((v) => `#${v}`).join(' ') || '—'} />
      <VizStatRow k="groups" v={s.groups} />
    </VizInspector>
  );
}

export const manifestId = 'imp-9-similar-string-groups';
export const approachId = 'similarity-graph-components';

export const simulator: AlternativeSimulator = {
  time: 'O(N²·L)',
  space: 'O(N²) worst-case edges',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as GraphState | undefined;
    return { ok: true, label: `${s?.groups ?? 0} groups` };
  },
};
