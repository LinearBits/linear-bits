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

interface MSInput {
  scores: number[];
  edges: [number, number][];
  adj?: number[][];
  pos?: [number, number][];
}

interface FullState {
  scores: number[];
  adj: number[][];
  pos: [number, number][];
  /** The full adjacency the code builds — nothing trimmed. */
  adjacency: number[][];
  edge: [number, number] | null;
  seq: number[];
  scored: number;
  best: number;
  bestSeq: number[];
  done: boolean;
}

function record({ scores, edges, adj, pos }: MSInput): Frame<FullState>[] {
  const n = scores.length;
  const adjacency: number[][] = Array.from({ length: n }, () => []);
  for (const [left, right] of edges) {
    adjacency[left]!.push(right);
    adjacency[right]!.push(left);
  }
  const graph = adj ?? adjacency.map((row) => row.slice());
  const layout = pos ?? circleLayout(n);
  let edge: [number, number] | null = null;
  let seq: number[] = [];
  let scored = 0;
  let best = -1;
  let bestSeq: number[] = [];
  let done = false;

  const { emit, frames } = createRecorder<FullState>(() => ({
    scores,
    adj: graph,
    pos: layout,
    adjacency,
    edge,
    seq: seq.slice(),
    scored,
    best,
    bestSeq: bestSeq.slice(),
    done,
  }));

  emit(
    'INIT',
    'best=-1',
    `best = -1 until a valid 4-node path turns up. adjacency keeps every neighbour: ${adjacency.map((row, node) => `${node}→[${row.join(',')}]`).join(' ')} — nothing is trimmed to a top 3.`,
    {},
  );

  for (const [middleLeft, middleRight] of edges) {
    edge = [middleLeft, middleRight];
    seq = [];
    emit(
      'EDGE',
      `edge ${middleLeft}-${middleRight}`,
      `Middle edge ${middleLeft}–${middleRight}: pair every neighbour of ${middleLeft} (${adjacency[middleLeft]!.length}) with every neighbour of ${middleRight} (${adjacency[middleRight]!.length}), skipping repeats.`,
      {},
    );
    let tried = 0;
    let firsts = 0;
    for (const first of adjacency[middleLeft]!) {
      if (first === middleRight) continue;
      firsts += 1;
      for (const fourth of adjacency[middleRight]!) {
        if (fourth === middleLeft || fourth === first) continue;
        tried += 1;
        scored += 1;
        const score = scores[first]! + scores[middleLeft]! + scores[middleRight]! + scores[fourth]!;
        seq = [first, middleLeft, middleRight, fourth];
        if (score > best) {
          best = score;
          bestSeq = seq.slice();
          emit(
            'IMPROVE',
            `score ${score}`,
            `Path ${seq.join('-')} scores ${scores[first]}+${scores[middleLeft]}+${scores[middleRight]}+${scores[fourth]} = ${score}, a new best.`,
            {},
          );
        } else {
          emit(
            'TRY',
            `score ${score}`,
            `Path ${seq.join('-')} scores ${score}, not more than best ${best}, so best stays.`,
            {},
          );
        }
      }
    }
    if (tried === 0) {
      seq = [];
      emit(
        'SKIP',
        'no path',
        firsts === 0
          ? `The only neighbour of ${middleLeft} is ${middleRight} itself, so edge ${middleLeft}–${middleRight} cannot be the middle of a 4-node path.`
          : `Every neighbour of ${middleRight} is ${middleLeft} or repeats the first node, so edge ${middleLeft}–${middleRight} adds no candidate.`,
        {},
      );
    }
  }

  edge = null;
  seq = bestSeq.slice();
  done = true;
  emit(
    'DONE',
    `${best}`,
    best < 0
      ? `Every edge tried, ${scored} candidates scored. No valid 4-node path exists, so return -1.`
      : `Every edge tried, ${scored} candidates scored. Return best = ${best} via ${bestSeq.join('-')}.`,
    {},
    'good',
  );
  return frames;
}

function team(s: FullState, node: number): string {
  if (s.seq.length === 4) {
    if (node === s.seq[1] || node === s.seq[2]) return 'team-1';
    if (node === s.seq[0] || node === s.seq[3]) return 'team-2';
  }
  return 'team-0';
}

function View({ frame }: PluginViewProps<FullState>) {
  const s = frame.state;
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="edge" v={s.edge ? `${s.edge[0]}-${s.edge[1]}` : '—'} />
        <RailStat k="candidate" v={s.seq.length === 4 ? s.seq.join('-') : '—'} tone="accent" />
        <RailStat k="scored" v={s.scored} />
      </RailGroup>
      <RailGroup label="neighbours">
        {s.adjacency.map((row, node) => (
          <RailStat
            key={node}
            k={`${node}`}
            v={row.length ? row.join(',') : '—'}
            tone={s.edge && (s.edge[0] === node || s.edge[1] === node) ? 'accent' : undefined}
          />
        ))}
      </RailGroup>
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

function Inspector({ frame }: InspectorProps<FullState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="edge" v={s.edge ? `${s.edge[0]}-${s.edge[1]}` : '—'} />
      <VizStatRow k="candidate" v={s.seq.length === 4 ? s.seq.join('-') : '—'} />
      <VizStatRow k="candidates scored" v={s.scored} />
      <VizStatRow k="best score" v={s.best < 0 ? '−1' : s.best} />
      <VizStatRow k="best path" v={s.bestSeq.length === 4 ? s.bestSeq.join('-') : '—'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-19-maximum-score-of-a-node-sequence';
export const approachId = 'full-neighbor-path-enumeration';

export const simulator: AlternativeSimulator = {
  time: 'O(E·Δ²)',
  space: 'O(N + E)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FullState | undefined;
    return { ok: true, label: `score ${s ? s.best : -1}` };
  },
};
