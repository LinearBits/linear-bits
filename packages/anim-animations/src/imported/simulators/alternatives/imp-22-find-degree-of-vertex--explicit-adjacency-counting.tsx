import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import { circleLayout } from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface DegInput {
  adj: number[][];
  pos?: [number, number][];
  query: number;
}

interface CountState {
  adj: number[][];
  pos: [number, number][];
  query: number;
  degree: number;
  /** Neighbours the loop has stepped over so far. */
  counted: number[];
  edge: [number, number] | null;
  answer: number | null;
}

function record({ adj, pos, query }: DegInput): Frame<CountState>[] {
  const layout = pos ?? circleLayout(adj.length);
  const row = adj[query]!;
  let degree = 0;
  const counted: number[] = [];
  let edge: [number, number] | null = null;
  let answer: number | null = null;

  const { emit, frames } = createRecorder<CountState>(() => ({
    adj,
    pos: layout,
    query,
    degree,
    counted: counted.slice(),
    edge,
    answer,
  }));

  emit(
    'INIT',
    'degree=0',
    `Start degree at 0, then walk row adj[${query}] = [${row.join(', ')}] one entry at a time instead of asking for its length.`,
    {},
  );

  row.forEach((neighbor, index) => {
    degree += 1;
    counted.push(neighbor);
    edge = [query, neighbor];
    emit(
      'STEP',
      `degree=${degree}`,
      `Entry ${index} is neighbour ${neighbor}, the edge ${query}–${neighbor}. The loop ignores the value and just adds one: degree = ${degree}.`,
      {},
    );
  });

  edge = null;
  answer = degree;
  emit(
    'DONE',
    `deg(${query})=${degree}`,
    `The loop ran ${degree} ${degree === 1 ? 'time' : 'times'}, once per entry, so return degree = ${degree} — the same as len(adj[${query}]), found by counting.`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<CountState>) {
  const s = frame.state;
  const nodeClass = (node: number) => {
    if (node === s.query) return 'team-2';
    if (s.counted.includes(node)) return 'team-1';
    return 'team-0';
  };
  const row = s.adj[s.query] ?? [];
  const rail = (
    <>
      <RailGroup label="loop">
        <RailStat k="vertex" v={s.query} tone="accent" />
        <RailStat k="steps" v={`${s.counted.length} / ${row.length}`} />
        <RailStat k="degree" v={s.degree} tone="accent" />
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
              text: s.answer !== null ? `deg:${s.answer}` : `count:${s.degree}`,
              tone: s.answer !== null ? 'good' : 'accent',
            };
          }
          const at = s.counted.indexOf(node);
          return at >= 0 ? { text: `+${at + 1}`, tone: 'muted' } : null;
        }}
        activeNode={s.query}
        inspectNode={s.edge ? s.edge[1] : null}
        highlightEdge={s.edge}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<CountState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="vertex" v={s.query} />
      <VizStatRow k={`adj[${s.query}]`} v={`[${(s.adj[s.query] ?? []).join(', ')}]`} />
      <VizStatRow k="stepped over" v={`[${s.counted.join(', ')}]`} />
      <VizStatRow k="degree" v={s.degree} />
      <VizStatRow k="answer" v={s.answer ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-22-find-degree-of-vertex';
export const approachId = 'explicit-adjacency-counting';

export const simulator: AlternativeSimulator = {
  time: 'O(deg(v))',
  space: 'O(1)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CountState | undefined;
    return { ok: true, label: s ? `deg(${s.query}) = ${s.answer}` : 'deg = ?' };
  },
};
