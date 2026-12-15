import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import {
  DpHeader,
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

interface RankInput {
  adj: number[][];
  pos?: [number, number][];
}

interface MatrixState {
  adj: number[][];
  pos: [number, number][];
  degree: number[];
  /** connected[left][right], filled for both directions of each road. */
  connected: boolean[][];
  /** Road being recorded in the setup loop. */
  road: [number, number] | null;
  left: number | null;
  right: number | null;
  rank: number | null;
  best: number;
  bestPair: [number, number] | null;
  pairs: number;
  done: boolean;
}

/** The road list the code receives: every edge once, smaller city first. */
function roadsOf(adj: number[][]): [number, number][] {
  const roads: [number, number][] = [];
  adj.forEach((row, u) => {
    for (const v of row) if (u < v) roads.push([u, v]);
  });
  return roads;
}

function record({ adj, pos }: RankInput): Frame<MatrixState>[] {
  const n = adj.length;
  const layout = pos ?? circleLayout(n);
  const roads = roadsOf(adj);
  const degree = new Array<number>(n).fill(0);
  const connected = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  let road: [number, number] | null = null;
  let left: number | null = null;
  let right: number | null = null;
  let rank: number | null = null;
  let best = 0;
  let bestPair: [number, number] | null = null;
  let pairs = 0;
  let done = false;

  const { emit, frames } = createRecorder<MatrixState>(() => ({
    adj,
    pos: layout,
    degree: degree.slice(),
    connected: connected.map((row) => row.slice()),
    road,
    left,
    right,
    rank,
    best,
    bestPair,
    pairs,
    done,
  }));

  emit(
    'INIT',
    `${n}×${n} matrix`,
    `Make degree[] of ${n} zeros and a ${n}×${n} connected matrix of false — ${n * n} cells up front, so every later "do these two share a road?" is a single lookup.`,
    {},
  );

  for (const [a, b] of roads) {
    road = [a, b];
    degree[a]! += 1;
    degree[b]! += 1;
    connected[a]![b] = true;
    connected[b]![a] = true;
    emit(
      'ROAD',
      `road ${a}-${b}`,
      `Road ${a}–${b}: degree[${a}] rises to ${degree[a]}, degree[${b}] to ${degree[b]}, and both connected[${a}][${b}] and connected[${b}][${a}] flip to true.`,
      {},
    );
  }
  road = null;

  for (let l = 0; l < n; l++) {
    for (let r = l + 1; r < n; r++) {
      left = l;
      right = r;
      pairs += 1;
      const joined = connected[l]![r]!;
      rank = degree[l]! + degree[r]! - (joined ? 1 : 0);
      emit(
        'PAIR',
        `(${l},${r})=${rank}`,
        joined
          ? `Pair (${l}, ${r}): degree ${degree[l]} + ${degree[r]}, and connected[${l}][${r}] is true, so their shared road counts once: rank = ${rank}.`
          : `Pair (${l}, ${r}): degree ${degree[l]} + ${degree[r]}, and connected[${l}][${r}] is false, so nothing to subtract: rank = ${rank}.`,
        {},
      );
      if (rank > best) {
        best = rank;
        bestPair = [l, r];
        emit(
          'BEST',
          `best ${best}`,
          `Rank ${rank} beats the old best, so best = ${best} with pair (${l}, ${r}).`,
          {},
        );
      }
    }
  }

  left = bestPair ? bestPair[0] : null;
  right = bestPair ? bestPair[1] : null;
  rank = best;
  done = true;
  emit(
    'DONE',
    `max rank ${best}`,
    `All ${pairs} pairs tested with one matrix lookup each. Return best = ${best}${bestPair ? `, first reached by pair (${bestPair[0]}, ${bestPair[1]})` : ''}.`,
    {},
    'good',
  );
  return frames;
}

/** The n×n connected matrix: the extra memory this method spends. */
function Matrix({ s }: { s: MatrixState }) {
  const n = s.adj.length;
  const nodes = s.adj.map((_, i) => i);
  const lit = (i: number, j: number) =>
    (s.left === i && s.right === j) ||
    (s.road !== null &&
      ((s.road[0] === i && s.road[1] === j) || (s.road[0] === j && s.road[1] === i)));
  return (
    <div className="flex flex-col" style={{ alignSelf: 'center' }} aria-label="connected matrix">
      <div className="flex" style={{ gap: 2 }}>
        <DpHeader width={26}> </DpHeader>
        {nodes.map((j) => (
          <DpHeader key={j} width={22}>
            {j}
          </DpHeader>
        ))}
      </div>
      {nodes.map((i) => (
        <div key={i} className="flex" style={{ gap: 2 }}>
          <DpHeader width={26}>{i}</DpHeader>
          {nodes.map((j) => (
            <DpHeader key={j} width={22}>
              <span
                className={
                  lit(i, j) ? 'text-accent' : s.connected[i]![j] ? 'text-ink2' : 'text-ink3'
                }
                style={lit(i, j) ? { fontWeight: 700 } : undefined}
              >
                {i === j ? '—' : s.connected[i]![j] ? '1' : '·'}
              </span>
            </DpHeader>
          ))}
        </div>
      ))}
      <DpHeader width={26 + n * 24}>
        {`${n * n} cells`}
      </DpHeader>
    </div>
  );
}

function View({ frame }: PluginViewProps<MatrixState>) {
  const s = frame.state;
  const inRoad = (node: number) => s.road !== null && (s.road[0] === node || s.road[1] === node);
  const nodeClass = (node: number) => {
    if (inRoad(node)) return 'team-2';
    if (s.left === node || s.right === node) return 'team-1';
    return 'team-0';
  };
  const pair = s.left !== null && s.right !== null ? `(${s.left},${s.right})` : '—';
  const edge: [number, number] | null =
    s.road ??
    (s.left !== null && s.right !== null && s.connected[s.left]![s.right]
      ? [s.left, s.right]
      : null);
  const rail = (
    <>
      <RailGroup label="degree">
        {s.degree.map((d, i) => (
          <RailStat key={i} k={`${i}`} v={d} tone={inRoad(i) ? 'accent' : undefined} />
        ))}
      </RailGroup>
      <RailGroup label="pair">
        <RailStat k="nodes" v={pair} tone={s.left !== null ? 'accent' : undefined} />
        <RailStat k="rank" v={s.rank ?? '—'} />
        <RailStat k="tested" v={s.pairs} />
      </RailGroup>
      <RailGroup label="best">
        <RailStat k="rank" v={s.best} tone={s.best > 0 ? 'good' : undefined} />
        <RailStat k="pair" v={s.bestPair ? `(${s.bestPair[0]},${s.bestPair[1]})` : '—'} />
      </RailGroup>
      {s.done && <RailResult label="answer" value={s.best} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail} railWidth={140}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={nodeClass}
        nodeBadge={(node) => ({
          text: `deg:${s.degree[node]}`,
          tone: node === s.left || node === s.right || inRoad(node) ? 'accent' : 'muted',
        })}
        activeNode={s.left}
        inspectNode={s.right}
        highlightEdge={edge}
      />
      <Matrix s={s} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<MatrixState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const pair = s.left !== null && s.right !== null ? `(${s.left}, ${s.right})` : '—';
  return (
    <VizInspector>
      <VizStatRow k="degree" v={`[${s.degree.join(', ')}]`} />
      <VizStatRow k="pair" v={pair} />
      <VizStatRow
        k="connected[l][r]"
        v={s.left !== null && s.right !== null ? String(s.connected[s.left]![s.right]) : '—'}
      />
      <VizStatRow k="rank" v={s.rank ?? '—'} />
      <VizStatRow k="best" v={s.best} />
    </VizInspector>
  );
}

export const manifestId = 'imp-17-maximal-network-rank';
export const approachId = 'adjacency-matrix-rank';

export const simulator: AlternativeSimulator = {
  time: 'O(N² + E)',
  space: 'O(N²)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MatrixState | undefined;
    return { ok: true, label: s ? `max rank ${s.best}` : 'max rank ?' };
  },
};
