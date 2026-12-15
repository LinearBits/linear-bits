import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface SwimInput {
  grid: number[][];
}

interface ProbeState {
  grid: number[][];
  low: number;
  high: number | null;
  /** Water level being tested by canReachAtElevation, or null between probes. */
  middle: number | null;
  /** BFS bookkeeping for the current probe ("r,c" keys). */
  visited: string[];
  queue: string[];
  cur: [number, number] | null;
  /** Result of the last finished probe. */
  reached: boolean | null;
  probes: number;
  /** Cells dequeued across every probe so far — the repeated work. */
  pops: number;
  answer: number | null;
}

const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

const key = (r: number, c: number) => `${r},${c}`;
const cellName = (r: number, c: number) => `(${r}, ${c})`;

function record({ grid }: SwimInput): Frame<ProbeState>[] {
  const n = grid.length;
  let low = grid[0]![0]!;
  let high: number | null = null;
  let middle: number | null = null;
  let visited = new Set<string>();
  let queue: [number, number][] = [];
  let cur: [number, number] | null = null;
  let reached: boolean | null = null;
  let probes = 0;
  let pops = 0;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<ProbeState>(() => ({
    grid,
    low,
    high,
    middle,
    visited: [...visited],
    queue: queue.map(([r, c]) => key(r, c)),
    cur,
    reached,
    probes,
    pops,
    answer,
  }));

  const start = grid[0]![0]!;
  const target = grid[n - 1]![n - 1]!;
  if (target > low) low = target;
  emit(
    'INIT',
    `low = ${low}`,
    `low starts at max(start ${start}, target ${target}) = ${low}: the water must cover both end tiles, so no level below ${low} can work.`,
    {},
  );

  let top = start;
  for (const row of grid) for (const elevation of row) if (elevation > top) top = elevation;
  high = top;
  emit(
    'HIGH',
    `high = ${high}`,
    `high = the tallest tile, ${high}: at that level every cell is flooded, so a path surely exists. The answer lies in [${low}, ${high}].`,
    {},
  );

  const canReachAtElevation = (elevation: number): boolean => {
    visited = new Set<string>();
    queue = [];
    cur = null;
    if (start > elevation) {
      emit(
        'START_DRY',
        `start ${start} > ${elevation}`,
        `The start tile ${start} is above level ${elevation}, so the swimmer cannot even begin. Return false.`,
        {},
        'bad',
      );
      return false;
    }
    queue = [[0, 0]];
    visited.add(key(0, 0));
    emit(
      'SEED',
      `queue = [(0, 0)]`,
      `BFS at level ${elevation}: queue the start (0, 0) and mark it visited. Only tiles with elevation ≤ ${elevation} may be entered.`,
      {},
    );
    while (queue.length > 0) {
      const [r, c] = queue.shift()!;
      cur = [r, c];
      pops += 1;
      if (r === n - 1 && c === n - 1) {
        emit(
          'REACH',
          `reached ${cellName(r, c)}`,
          `Dequeue the target ${cellName(r, c)}: it is reachable with water at level ${elevation}. Return true.`,
          {},
          'good',
        );
        return true;
      }
      const added: string[] = [];
      for (const [dr, dc] of DIRECTIONS) {
        const nr = r + dr;
        const nc = c + dc;
        if (
          nr >= 0 &&
          nr < n &&
          nc >= 0 &&
          nc < n &&
          !visited.has(key(nr, nc)) &&
          grid[nr]![nc]! <= elevation
        ) {
          visited.add(key(nr, nc));
          queue.push([nr, nc]);
          added.push(`${cellName(nr, nc)}=${grid[nr]![nc]}`);
        }
      }
      emit(
        'POP',
        `pop ${cellName(r, c)}`,
        `Dequeue ${cellName(r, c)}, elevation ${grid[r]![c]}. ${
          added.length > 0
            ? `Flooded new neighbours ${added.join(', ')} join the queue.`
            : `No new neighbour is at or below ${elevation}.`
        }`,
        {},
      );
    }
    cur = null;
    emit(
      'STUCK',
      `level ${elevation} blocked`,
      `The queue is empty and the target was never dequeued: at level ${elevation} the flooded tiles reachable from (0, 0) (${visited.size}) do not touch it. Return false.`,
      {},
      'bad',
    );
    return false;
  };

  while (low < high) {
    middle = low + Math.floor((high - low) / 2);
    reached = null;
    visited = new Set<string>();
    queue = [];
    cur = null;
    emit(
      'PROBE',
      `middle = ${middle}`,
      `low ${low} < high ${high}, so test the middle level ${low} + (${high} - ${low}) / 2 = ${middle}: can the swimmer get across when every tile ≤ ${middle} is flooded?`,
      {},
    );
    probes += 1;
    const ok = canReachAtElevation(middle);
    reached = ok;
    if (ok) {
      high = middle;
      emit(
        'SHRINK',
        `high = ${middle}`,
        `Level ${middle} works, so the answer is ${middle} or lower: high = ${middle}. Range now [${low}, ${high}].`,
        {},
      );
    } else {
      low = middle + 1;
      emit(
        'RAISE',
        `low = ${low}`,
        `Level ${middle} is too low, so the answer is above it: low = ${middle} + 1 = ${low}. Range now [${low}, ${high}].`,
        {},
      );
    }
  }

  middle = null;
  cur = null;
  answer = low;
  emit(
    'DONE',
    `answer = ${low}`,
    probes === 0
      ? `low = high = ${low} before any probe, so return ${low}: no level below ${low} can cover both end tiles, and ${low} floods them all.`
      : `low meets high at ${low}: return ${low}, the least time to swim across, after ${probes} BFS ${probes === 1 ? 'probe' : 'probes'} that dequeued ${pops} cells in all.`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<ProbeState>) {
  const s = frame.state;
  const n = s.grid.length;
  const visited = new Set(s.visited);
  const queued = new Set(s.queue);
  const level = s.middle;
  const cellTone = (r: number, c: number) => {
    if (s.answer !== null) {
      return r === n - 1 && c === n - 1 ? 'path' : s.grid[r]![c]! <= s.answer ? 'land' : '';
    }
    if (s.cur && s.cur[0] === r && s.cur[1] === c) {
      return frame.move.type === 'REACH' ? 'found' : 'active';
    }
    if (queued.has(key(r, c))) return 'fill';
    if (visited.has(key(r, c))) return 'visited';
    if (level !== null && s.grid[r]![c]! <= level) return 'land';
    return '';
  };
  const rail = (
    <>
      <RailGroup label="search">
        <RailStat k="low" v={s.low} />
        <RailStat k="high" v={s.high ?? '…'} />
        <RailStat k="level" v={level ?? '—'} tone="accent" />
      </RailGroup>
      <RailGroup label="work">
        <RailStat k="probes" v={s.probes} />
        <RailStat k="dequeued" v={s.pops} />
        <RailStat k="queue" v={s.queue.length} />
      </RailGroup>
      <RailResult
        label="answer"
        value={s.answer === null ? '—' : s.answer}
        tone={s.answer !== null ? 'good' : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <GridBoard grid={s.grid} cellTone={cellTone} active={s.cur} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<ProbeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="low / high" v={`${s.low} / ${s.high ?? '…'}`} />
      <VizStatRow k="level tested" v={s.middle ?? '—'} />
      <VizStatRow k="cell" v={s.cur ? cellName(s.cur[0], s.cur[1]) : '—'} />
      <VizStatRow k="last probe" v={s.reached === null ? '—' : s.reached ? 'reached' : 'blocked'} />
      <VizStatRow k="probes / dequeued" v={`${s.probes} / ${s.pops}`} />
      <VizStatRow k="answer" v={s.answer ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-5-swim-in-rising-water';
export const approachId = 'binary-search-reachability';

export const simulator: AlternativeSimulator = {
  time: 'O(N² log H)',
  space: 'O(N²)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ProbeState | undefined;
    return { ok: true, label: `answer = ${s?.answer ?? 0}` };
  },
};
