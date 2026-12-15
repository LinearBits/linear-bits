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

interface RankInput {
  adj: number[][];
  /** Optional layout override; the cities are laid out on a circle otherwise. */
  pos?: [number, number][];
}

interface RankState {
  adj: number[][];
  pos: [number, number][];
  degrees: number[];
  /** Phase-1 vertex being scanned, or null outside phase 1. */
  scan: number | null;
  /** Phase-1 road being counted (both ends gain a degree), or null. */
  road?: [number, number] | null;
  /** Candidate pair (a, b) under consideration, or null. */
  a: number | null;
  b: number | null;
  /** Edge to highlight when the pair is directly connected. */
  edge: [number, number] | null;
  /** Rank of the current pair, if computed. */
  pairRank: number | null;
  best: number;
  bestPair: [number, number] | null;
  done: boolean;
}

function record({ adj, pos }: RankInput): Frame<RankState>[] {
  const n = adj.length;
  const layout = pos ?? circleLayout(n);
  const degrees = new Array<number>(n).fill(0);
  let best = 0;
  let bestPair: [number, number] | null = null;
  const ranks: number[] = [];

  const { emit, frames } = createRecorder<RankState>(() => ({
    adj: adj,
    pos: layout,
    degrees: degrees.slice(),
    best: best,
    bestPair: bestPair ? [bestPair[0], bestPair[1]] : null,
    scan: null,
    a: null,
    b: null,
    edge: null,
    pairRank: null,
    done: false,
  }));

  emit(
    'INIT',
    `network rank`,
    `A pair's network rank is deg(a) + deg(b), minus 1 when a and b share a road (it would count twice). First count every degree, then test every pair and keep the largest rank.`,
    { scan: null, a: null, b: null, edge: null, pairRank: null },
  );

  // The code walks the road list once; each road u-v is listed once (u < v).
  for (let u = 0; u < n; u++) {
    for (const v of adj[u]!) {
      if (v < u) continue;
      degrees[u]! += 1;
      degrees[v]! += 1;
      emit(
        'DEGREE',
        `road ${u}-${v}`,
        `Road ${u}–${v}: deg[${u}] rises to ${degrees[u]} and deg[${v}] to ${degrees[v]}, and the pair (${u}, ${v}) goes into the edges set so a later pair test can spot it.`,
        { scan: null, road: [u, v], a: null, b: null, edge: [u, v], pairRank: null },
      );
    }
  }

  for (let a = 0; a < n; a++) {
    for (let b = a + 1; b < n; b++) {
      const connected = adj[a]!.includes(b);
      const rank = degrees[a]! + degrees[b]! - (connected ? 1 : 0);
      ranks.push(rank);
      const note = connected
        ? `directly connected, so subtract 1: ${degrees[a]} + ${degrees[b]} − 1 = ${rank}.`
        : `not directly connected, so no subtraction: ${degrees[a]} + ${degrees[b]} = ${rank}.`;
      emit(
        'PAIR',
        `(${a},${b})=${rank}`,
        `Pair (${a}, ${b}): deg ${degrees[a]} and deg ${degrees[b]}; they are ${note}`,
        { scan: null, a: a, b: b, edge: connected ? [a, b] : null, pairRank: rank },
      );
      if (rank > best) {
        best = rank;
        bestPair = [a, b];
        emit(
          'BEST',
          `best ${best}`,
          `Rank ${rank} beats the previous best — pair (${a}, ${b}) is now the leader with network rank ${best}.`,
          { scan: null, a: a, b: b, edge: connected ? [a, b] : null, pairRank: rank },
        );
      }
    }
  }

  const pairText = bestPair ? `(${bestPair[0]}, ${bestPair[1]})` : 'none';
  const reaching = ranks.filter((rank) => rank === best).length;
  emit(
    'DONE',
    `max rank ${best}`,
    `Every pair checked. The maximal network rank is ${best}, ${
      reaching > 1
        ? `first reached by pair ${pairText} (${reaching} pairs reach it in all)`
        : `reached only by pair ${pairText}`
    }.`,
    {
      scan: null,
      a: bestPair ? bestPair[0] : null,
      b: bestPair ? bestPair[1] : null,
      edge: null,
      pairRank: best,
      done: true,
    },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<RankState>) {
  const s = frame.state;
  const nodeClass = (node: number) => {
    if (s.scan === node || s.road?.[0] === node || s.road?.[1] === node) return 'team-2';
    if (s.a === node || s.b === node) return 'team-1';
    return 'team-0';
  };
  const pair = s.a !== null && s.b !== null ? `(${s.a},${s.b})` : '—';
  const rail = (
    <>
      <RailGroup label="degrees">
        {s.degrees.map((d, i) => (
          <RailStat
            key={i}
            k={`${i}`}
            v={d}
            tone={s.scan === i || s.road?.[0] === i || s.road?.[1] === i ? 'accent' : undefined}
          />
        ))}
      </RailGroup>
      <RailGroup label="pair">
        <RailStat k="nodes" v={pair} tone={s.a !== null ? 'accent' : undefined} />
        <RailStat k="rank" v={s.pairRank ?? '—'} />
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
          text: `deg:${s.degrees[node]}`,
          tone: node === s.a || node === s.b ? 'accent' : 'muted',
        })}
        activeNode={s.a}
        inspectNode={s.b}
        highlightEdge={s.edge}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<RankState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const pair = s.a !== null && s.b !== null ? `(${s.a}, ${s.b})` : '—';
  return (
    <VizInspector>
      <VizStatRow k="degrees" v={`[${s.degrees.join(', ')}]`} />
      <VizStatRow k="pair" v={pair} />
      <VizStatRow k="pair rank" v={s.pairRank ?? '—'} />
      <VizStatRow k="best rank" v={s.best} />
      <VizStatRow k="best pair" v={s.bestPair ? `(${s.bestPair[0]}, ${s.bestPair[1]})` : '—'} />
    </VizInspector>
  );
}

const G5: RankInput = {
  adj: [[1, 2], [0, 2, 3], [0, 1], [1, 4], [3]],
};
const G6: RankInput = {
  adj: [[1, 2, 3], [0, 2], [0, 1, 3], [0, 2, 4], [3, 5], [4]],
};

// Cities 0, 1 and 2 tie at 2 roads, but only 1 and 2 are not joined: 2 + 2 = 4 beats the
// joined pairs 0·1 and 0·2 (3 each), so trusting the first two busiest cities answers 3.
const TIED_HUBS: RankInput = {
  adj: [[1, 2], [0, 3], [0, 4], [1], [2]],
};

export const manifestId = 'imp-17-maximal-network-rank';
export const title = 'Maximal Network Rank';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'g5', label: '5 nodes', value: G5 },
    { id: 'g6', label: '6 nodes', value: G6 },
    {
      id: 'tied-hubs',
      label: '5 nodes · tied hubs',
      value: TIED_HUBS,
      hint: 'max rank 4: cities 0, 1 and 2 each have 2 roads; 0·1 and 0·2 are joined and give 3, but 1 and 2 share no road and keep 2 + 2 = 4. Taking the first two busiest cities would answer 3.',
    },
  ] satisfies SampleInput<RankInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RankState | undefined;
    return { ok: true, label: s ? `max rank ${s.best}` : 'max rank ?' };
  },
};
