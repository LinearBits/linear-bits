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

export interface DBInput {
  /** Each bomb is [x, y, radius]. */
  bombs: [number, number, number][];
}

interface DBState {
  adj: number[][];
  pos: [number, number][];
  start: number; // bomb that begins the chain reaction
  detonated: boolean[]; // already exploded (colour team-1)
  active: number | null; // bomb exploding right now (colour team-2)
  edge: [number, number] | null; // trigger edge being followed
  count: number; // detonated so far in this chain
  answer: number; // max over all starting bombs
  res: number; // best chain size found so far (the code's res)
  done: boolean;
}

/** Build the directed trigger graph: edge i→j when bomb j's centre is within bomb i's radius. */
export function buildAdj(bombs: [number, number, number][]): number[][] {
  const n = bombs.length;
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const dx = bombs[i]![0] - bombs[j]![0];
      const dy = bombs[i]![1] - bombs[j]![1];
      const r = bombs[i]![2];
      if (dx * dx + dy * dy <= r * r) adj[i]!.push(j);
    }
  }
  return adj;
}

/**
 * Map one axis to compact coordinates: gaps wider than the largest blast radius
 * shrink to it, so one far-off bomb cannot squeeze the rest into a pile.
 */
function squeezeAxis(values: number[], cap: number): Map<number, number> {
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  const out = new Map<number, number>();
  let at = 0;
  sorted.forEach((v, i) => {
    if (i > 0) at += Math.min(v - sorted[i - 1]!, cap);
    out.set(v, at);
  });
  return out;
}

/**
 * Lay the bombs out with one scale on both axes (the picture keeps its shape),
 * inside a 352×286 budget with a 30px rim, centred in GraphBoard's 300×220 box
 * when the drawing is smaller than it.
 */
export function scalePositions(bombs: [number, number, number][]): [number, number][] {
  const cap = Math.max(1, ...bombs.map((b) => b[2]));
  const xs = squeezeAxis(
    bombs.map((b) => b[0]),
    cap,
  );
  const ys = squeezeAxis(
    bombs.map((b) => b[1]),
    cap,
  );
  const spanX = Math.max(...xs.values());
  const spanY = Math.max(...ys.values());
  const rim = 30;
  const s = Math.min(
    spanX > 0 ? (352 - 2 * rim) / spanX : Infinity,
    spanY > 0 ? (286 - 2 * rim) / spanY : Infinity,
  );
  const scale = Number.isFinite(s) ? s : 0;
  const offset = (span: number, box: number) =>
    span * scale + 2 * rim <= box ? (box - span * scale) / 2 : rim;
  const ox = offset(spanX, 300);
  const oy = offset(spanY, 220);
  return bombs.map(
    (b) =>
      [Math.round(ox + xs.get(b[0])! * scale), Math.round(oy + ys.get(b[1])! * scale)] as [
        number,
        number,
      ],
  );
}

/** Count the reachable set from `start` (the chain reaction), returning size and visit order. */
function reachFrom(
  adj: number[][],
  start: number,
): { count: number; order: number[]; edges: [number, number][] } {
  const visited = new Array<boolean>(adj.length).fill(false);
  const order: number[] = [];
  const edges: [number, number][] = [];
  const dfs = (u: number, via: [number, number] | null): void => {
    visited[u] = true;
    order.push(u);
    if (via) edges.push(via);
    for (const v of adj[u]!) {
      if (!visited[v]) dfs(v, [u, v]);
    }
  };
  dfs(start, null);
  return { count: order.length, order, edges };
}

function record({ bombs }: DBInput): Frame<DBState>[] {
  const n = bombs.length;
  const adj = buildAdj(bombs);
  const pos = scalePositions(bombs);

  // Find the best starting bomb (the chain we animate blast by blast) and the answer.
  let best = 0;
  let bestStart = 0;
  const counts: number[] = [];
  for (let i = 0; i < n; i++) {
    const { count } = reachFrom(adj, i);
    counts.push(count);
    if (count > best) {
      best = count;
      bestStart = i;
    }
  }
  const tied = counts.flatMap((c, i) => (c === best && i !== bestStart ? [i] : []));
  let detonated = new Array<boolean>(n).fill(false);
  let start = 0;
  let res = 0;

  const { emit, frames } = createRecorder<DBState>(() => ({
    adj: adj,
    pos: pos,
    start: start,
    detonated: detonated.slice(),
    answer: best,
    res: res,
    active: null,
    edge: null,
    count: 0,
    done: false,
  }));

  emit(
    'INIT',
    `chain from ${bestStart}`,
    `Bomb i reaches bomb j when the squared distance is at most the squared radius of i, so reach is one-way. Flood from every start and keep the largest set; this replay plays the winning chain from bomb ${bestStart} blast by blast.`,
    { active: null, edge: null, count: 0 },
  );

  for (let i = 0; i < n; i++) {
    start = i;
    detonated = new Array<boolean>(n).fill(false);
    let count = 0;
    if (i === bestStart) {
      // Replay the best chain as a DFS, emitting a frame per detonation.
      const visited = new Array<boolean>(n).fill(false);
      const dfs = (u: number, via: [number, number] | null): void => {
        visited[u] = true;
        detonated[u] = true;
        count += 1;
        emit(
          via ? 'DETONATE' : 'IGNITE',
          via ? `${via[0]}→${u}` : `ignite ${u}`,
          via
            ? `Bomb ${via[0]}'s blast reaches bomb ${u}: it detonates too. Chain size is now ${count}.`
            : `Manually detonate bomb ${i} to ignite the chain. Chain size is ${count}.`,
          { active: u, edge: via, count: count },
        );
        for (const v of adj[u]!) {
          if (!visited[v]) dfs(v, [u, v]);
        }
      };
      dfs(i, null);
    } else {
      const { order } = reachFrom(adj, i);
      for (const u of order) detonated[u] = true;
      count = order.length;
      emit(
        'FLOOD',
        `flood ${i}: ${count}`,
        `A fresh flood from bomb ${i} detonates ${count} bomb${count === 1 ? '' : 's'} (${order.join(', ')}). ${
          count > res
            ? `That beats res = ${res}.`
            : `That is not more than res = ${res}, so res stays.`
        }`,
        { active: i, edge: null, count: count },
      );
    }
    if (count > res) {
      const previous = res;
      res = count;
      emit(
        'BEST',
        `res = ${res}`,
        `The chain from bomb ${i} detonated ${count} bomb${count === 1 ? '' : 's'}, more than res = ${previous}, so res = ${res}.`,
        { active: i, edge: null, count: count },
        'good',
      );
    }
  }

  start = bestStart;
  detonated = new Array<boolean>(n).fill(false);
  for (const u of reachFrom(adj, bestStart).order) detonated[u] = true;
  emit(
    'DONE',
    `max ${best}`,
    `The chain starting at bomb ${bestStart} detonates ${best} bomb${best === 1 ? '' : 's'}, the largest of the ${n} floods${
      tied.length > 0
        ? ` (bomb${tied.length === 1 ? '' : 's'} ${tied.join(', ')} ${tied.length === 1 ? 'ties' : 'tie'} it)`
        : '; every other start detonates fewer'
    }. The answer is ${best}.`,
    { active: null, edge: null, count: best, done: true },
    'good',
  );
  return frames;
}

function nodeColor(s: DBState, node: number): number {
  if (s.active === node) return 2; // exploding right now
  if (s.detonated[node]) return 1; // already detonated
  return 0; // intact
}

function View({ frame }: PluginViewProps<DBState>) {
  const s = frame.state;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="chain">
            <RailStat k="start" v={s.start} />
            <RailStat k="detonated" v={s.count} tone="accent" />
            <RailStat k="res" v={s.res} tone={s.res > 0 ? 'good' : undefined} />
          </RailGroup>
          {s.done ? (
            <RailResult label="max" value={s.answer} tone="good" />
          ) : (
            <RailResult label="chain" value={s.count} tone="accent" />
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
          if (s.detonated[node]) return { text: '💥', tone: 'warn' };
          return null;
        }}
        activeNode={s.active}
        highlightEdge={s.edge}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DBState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="exploding" v={s.active ?? '—'} />
      <VizStatRow k="chain size" v={s.count} />
      <VizStatRow k="start bomb" v={s.start} />
      <VizStatRow k="res (best so far)" v={s.res} />
      <VizStatRow k="max detonated" v={s.done ? s.answer : '—'} />
    </VizInspector>
  );
}

// Four equal-radius bombs whose neighbours reach each other both ways, plus one isolated bomb.
// Any of bombs 0–3 detonates all four; bomb 4 is out of range. Max = 4.
const BOMBS5: DBInput = {
  bombs: [
    [10, 10, 5],
    [13, 13, 5],
    [16, 16, 5],
    [19, 19, 5],
    [40, 40, 1],
  ],
};

// One big bomb reaching two neighbours, which reach nothing new. Max = 3.
const BOMBS4: DBInput = {
  bombs: [
    [0, 0, 6],
    [4, 0, 1],
    [0, 4, 1],
    [20, 20, 1],
  ],
};

// The outer bombs both reach the small middle one, which reaches nobody, and they are 10 apart
// with radius 6, so no chain crosses: max 2, although the three form one undirected component.
const ONE_WAY: DBInput = {
  bombs: [
    [0, 0, 6],
    [5, 0, 1],
    [10, 0, 6],
  ],
};

export const manifestId = 'imp-16-detonate-the-maximum-bombs';
export const title = 'Detonate the Maximum Bombs';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'bombs5', label: '5 bombs', value: BOMBS5 },
    { id: 'bombs4', label: '4 bombs', value: BOMBS4 },
    {
      id: 'one-way',
      label: '3 bombs · one-way reach',
      value: ONE_WAY,
      hint: 'max 2: bombs 0 and 2 each reach the small bomb 1 (distance² 25 ≤ 36), but bomb 1 (radius 1) reaches neither and they are 10 apart, so treating reach as two-way would wrongly answer 3.',
    },
  ] satisfies SampleInput<DBInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DBState | undefined;
    return { ok: true, label: `max ${s ? s.answer : 0}` };
  },
};
