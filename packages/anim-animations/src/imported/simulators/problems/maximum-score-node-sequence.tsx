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

interface MSInput {
  scores: number[];
  edges: [number, number][];
  /** Optional drawing overrides; both are derived from the edge list otherwise. */
  adj?: number[][];
  pos?: [number, number][];
}

interface MSState {
  scores: number[];
  adj: number[][];
  pos: [number, number][];
  edge: [number, number] | null; // edge (u, v) being scanned
  seq: number[]; // current candidate 4-node path a-u-v-b
  best: number;
  bestSeq: number[];
  /** Each node's (at most) 3 best-scoring neighbours, best first. */
  top3?: number[][];
  done: boolean;
}

function insertTop3(top: number[], node: number, scores: number[]): number[] {
  const out = [...top, node];
  for (let i = out.length - 1; i > 0; i--) {
    if (scores[out[i]!]! > scores[out[i - 1]!]!) {
      const t = out[i];
      out[i]! = out[i - 1]!;
      out[i - 1]! = t!;
    }
  }
  return out.length > 3 ? out.slice(0, 3) : out;
}

function adjacencyOf(n: number, edgeList: [number, number][]): number[][] {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [u, v] of edgeList) {
    adj[u]!.push(v);
    adj[v]!.push(u);
  }
  return adj;
}

function record({ scores, edges, adj, pos }: MSInput): Frame<MSState>[] {
  const n = scores.length;
  const graph = adj ?? adjacencyOf(n, edges);
  const layout = pos ?? circleLayout(n);
  const top3: number[][] = Array.from({ length: n }, () => []);
  const { emit, frames } = createRecorder<MSState>(() => ({
    scores: scores,
    adj: graph,
    pos: layout,
    edge: null,
    seq: [],
    best: 0,
    bestSeq: [],
    top3: top3.map((row) => row.slice()),
    done: false,
  }));

  emit(
    'INIT',
    'top-3',
    `Find a path a-u-v-b of 4 distinct nodes with the largest score sum. Each node keeps only its 3 best-scoring neighbours (enough to dodge collisions); then every edge (u, v) tries those a and b.`,
    { edge: null, seq: [], best: -1, bestSeq: [] },
  );

  for (const [u, v] of edges) {
    top3[u] = insertTop3(top3[u]!, v, scores);
    top3[v] = insertTop3(top3[v]!, u, scores);
  }
  const trimmed = graph.flatMap((row, node) => (row.length > 3 ? [node] : []));
  emit(
    'TOP3',
    'top-3 lists',
    `Feed every edge to both ends' top-3 lists: ${top3.map((row, node) => `${node}→[${row.join(',')}]`).join(' ')}. ${trimmed.length === 0 ? 'No node has more than 3 neighbours, so nothing is dropped.' : trimmed.length === 1 ? `Node ${trimmed[0]} keeps only its 3 best neighbours.` : `Nodes ${trimmed.join(', ')} keep only their 3 best neighbours.`}`,
    { edge: null, seq: [], best: -1, bestSeq: [] },
  );

  let best = -1;
  let bestSeq: number[] = [];

  for (const [u, v] of edges) {
    emit(
      'EDGE',
      `edge ${u}-${v}`,
      `Scan edge ${u}-${v} (scores ${scores[u]} and ${scores[v]}). Try each top-3 neighbour a of ${u} and b of ${v}, keeping all four distinct.`,
      { edge: [u, v], seq: [], best: best, bestSeq: bestSeq },
    );
    let tried = 0;
    for (const a of top3[u]!) {
      if (a === v) continue;
      for (const b of top3[v]!) {
        if (b === u || b === a) continue;
        tried += 1;
        const s = scores[a]! + scores[u]! + scores[v]! + scores[b]!;
        const seq = [a, u, v, b];
        if (s > best) {
          best = s;
          bestSeq = seq;
          emit(
            'IMPROVE',
            `score ${s}`,
            `Path ${a}-${u}-${v}-${b} scores ${scores[a]}+${scores[u]}+${scores[v]}+${scores[b]} = ${s}, a new best.`,
            { edge: [u, v], seq: seq, best: best, bestSeq: bestSeq },
          );
        } else {
          emit(
            'TRY',
            `score ${s}`,
            `Path ${a}-${u}-${v}-${b} scores ${s}, not better than the current best ${best}.`,
            { edge: [u, v], seq: seq, best: best, bestSeq: bestSeq },
          );
        }
      }
    }
    if (tried === 0) {
      emit(
        'SKIP',
        'no path',
        `No top-3 neighbour of ${u} and ${v} completes four distinct nodes around edge ${u}-${v}, so this edge adds no candidate.`,
        { edge: [u, v], seq: [], best: best, bestSeq: bestSeq },
      );
    }
  }

  const ans = best < 0 ? '-1 (no valid 4-node path)' : `${best} via ${bestSeq.join('-')}`;
  emit(
    'DONE',
    `${best}`,
    `All edges scanned. Maximum score = ${ans}.`,
    { edge: null, seq: bestSeq, best: best, bestSeq: bestSeq, done: true },
    'good',
  );
  return frames;
}

function team(s: MSState, node: number): string {
  if (s.seq.length === 4) {
    if (node === s.seq[1] || node === s.seq[2]) return 'team-1'; // the edge endpoints u, v
    if (node === s.seq[0] || node === s.seq[3]) return 'team-2'; // the extensions a, b
  }
  return 'team-0';
}

function View({ frame }: PluginViewProps<MSState>) {
  const s = frame.state;
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="edge" v={s.edge ? `${s.edge[0]}-${s.edge[1]}` : '—'} />
        <RailStat k="candidate" v={s.seq.length === 4 ? s.seq.join('-') : '—'} tone="accent" />
      </RailGroup>
      {s.top3 && s.top3.some((row) => row.length > 0) && (
        <RailGroup label="top-3">
          {s.top3.map((row, node) => (
            <RailStat
              key={node}
              k={`${node}`}
              v={row.length ? row.join(',') : '—'}
              tone={s.edge && (s.edge[0] === node || s.edge[1] === node) ? 'accent' : undefined}
            />
          ))}
        </RailGroup>
      )}
      <RailResult
        label="best"
        value={
          s.best < 0
            ? '−1'
            : `${s.best}${s.bestSeq.length === 4 ? ` [${s.bestSeq.join('-')}]` : ''}`
        }
        tone={s.done ? 'good' : s.best >= 0 ? 'accent' : 'bad'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => team(s, node)}
        label={(node) => String(node)}
        nodeBadge={(node) => ({
          text: `★${s.scores[node]}`,
          tone: s.seq.includes(node) ? 'accent' : 'muted',
        })}
        activeNode={s.seq.length === 4 ? s.seq[1]! : null}
        inspectNode={s.seq.length === 4 ? s.seq[2]! : null}
        highlightEdge={s.edge}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<MSState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="edge" v={s.edge ? `${s.edge[0]}-${s.edge[1]}` : '—'} />
      <VizStatRow k="candidate" v={s.seq.length === 4 ? s.seq.join('-') : '—'} />
      <VizStatRow k="best score" v={s.best < 0 ? '−1' : s.best} />
      <VizStatRow k="best path" v={s.bestSeq.length === 4 ? s.bestSeq.join('-') : '—'} />
    </VizInspector>
  );
}

function build(scores: number[], edgeList: [number, number][]): MSInput {
  return { scores, edges: edgeList };
}

const G5 = build(
  [5, 2, 9, 8, 4],
  [
    [0, 1],
    [1, 2],
    [2, 3],
    [0, 2],
    [1, 3],
    [2, 4],
  ],
);
const G4 = build(
  [5, 2, 9, 1],
  [
    [0, 1],
    [1, 2],
    [2, 3],
    [0, 3],
  ],
);

export const manifestId = 'imp-19-maximum-score-of-a-node-sequence';
export const title = 'Maximum Score of a Node Sequence';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'g5', label: '5 nodes', value: G5 },
    { id: 'g4', label: '4 nodes', value: G4 },
  ] satisfies SampleInput<MSInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MSState | undefined;
    return { ok: true, label: `score ${s ? s.best : -1}` };
  },
};
