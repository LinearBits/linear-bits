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
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';
import { circleLayout } from '@linear-anim/runtime';

interface DegInput {
  adj: number[][];
  /** Optional layout override; the vertices are laid out on a circle otherwise. */
  pos?: [number, number][];
  /** The vertex whose degree we report as the answer. */
  query: number;
}

interface DegState {
  adj: number[][];
  pos: [number, number][];
  query: number;
  /** Entries of row `query` counted so far. */
  count: number;
  /** Neighbours whose entries have been counted. */
  counted: number[];
  /** Vertex whose row is being read. */
  current: number | null;
  /** Row entry being counted, as the edge [query, u]. */
  edge: [number, number] | null;
  answer: number | null;
  done: boolean;
}

function record({ adj, pos, query }: DegInput): Frame<DegState>[] {
  const layout = pos ?? circleLayout(adj.length);
  const row = adj[query]!;
  let count = 0;
  const counted: number[] = [];

  const { emit, frames } = createRecorder<DegState>(() => ({
    adj: adj,
    pos: layout,
    query: query,
    count: count,
    counted: counted.slice(),
    current: null,
    edge: null,
    answer: null,
    done: false,
  }));

  emit(
    'INIT',
    `degree of ${query}`,
    "The degree is the length of that vertex's neighbor row. The other rows store the same edges from the other end.",
    { current: null, edge: null, answer: null },
  );

  emit(
    'ROW',
    `row ${query}`,
    `Open row ${query}: [${row.join(', ')}]. Each entry is one edge touching vertex ${query}.`,
    { current: query, edge: null, answer: null },
  );

  for (const u of row) {
    count += 1;
    counted.push(u);
    emit(
      'EDGE',
      `${query}-${u}`,
      `Entry ${u} is the edge ${query}–${u}, so the count rises to ${count}.`,
      { current: query, edge: [query, u], answer: null },
    );
  }

  emit(
    'DONE',
    `deg(${query})=${count}`,
    `Row ${query} holds ${count} ${count === 1 ? 'entry' : 'entries'}, so deg(${query}) = len(adj[${query}]) = ${count}.`,
    { current: query, edge: null, answer: count, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DegState>) {
  const s = frame.state;
  const nodeClass = (node: number) => {
    if (s.current === node) return 'team-2';
    if (s.counted.includes(node)) return 'team-1';
    return 'team-0';
  };
  const rail = (
    <>
      <RailGroup label="row">
        <RailStat
          k="vertex"
          v={s.current ?? '—'}
          tone={s.current !== null ? 'accent' : undefined}
        />
        <RailStat k="count" v={s.current !== null ? s.count : '—'} tone="accent" />
      </RailGroup>
      {s.answer !== null && <RailResult label={`deg(${s.query})`} value={s.answer} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={nodeClass}
        nodeBadge={(node) => {
          if (node === s.query) {
            return {
              text: s.answer !== null ? `deg:${s.answer}` : 'query',
              tone: s.answer !== null ? 'good' : 'accent',
            };
          }
          return null;
        }}
        activeNode={s.current}
        inspectNode={s.edge ? s.edge[1] : null}
        highlightEdge={s.edge}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DegState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="query" v={s.query} />
      <VizStatRow k={`adj[${s.query}]`} v={`[${(s.adj[s.query] ?? []).join(', ')}]`} />
      <VizStatRow k="counted" v={`[${s.counted.join(', ')}]`} />
      <VizStatRow k="count" v={s.count} />
      <VizStatRow k="answer" v={s.answer ?? '—'} />
    </VizInspector>
  );
}

const G6: DegInput = {
  adj: [[1, 2, 3], [0, 2], [0, 1, 3, 4], [0, 2], [2, 5], [4]],
  query: 2,
};
const G5: DegInput = {
  adj: [[1], [0, 2, 3], [1, 3], [1, 2, 4], [3]],
  query: 3,
};

export const manifestId = 'imp-22-find-degree-of-vertex';
export const title = 'Find Degree of Vertex';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'g6', label: '6 nodes', value: G6 },
    { id: 'g5', label: '5 nodes', value: G5 },
  ] satisfies SampleInput<DegInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DegState | undefined;
    return { ok: true, label: s ? `deg(${s.query}) = ${s.answer}` : 'deg = ?' };
  },
};
