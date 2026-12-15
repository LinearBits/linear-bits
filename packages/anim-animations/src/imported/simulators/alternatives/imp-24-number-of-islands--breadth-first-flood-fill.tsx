import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder, GridBoard } from '@linear-anim/runtime';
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

interface IslandInput {
  grid: string[][];
}

type Cell = [number, number];

interface BfsIslandState {
  grid: string[][];
  /** Cells sunk to '0' (the code overwrites grid; the board keeps the original). */
  sunk: boolean[][];
  queue: Cell[];
  peak: number;
  cur: Cell | null;
  count: number;
  done: boolean;
}

const islandsLabel = (count: number) => `${count} island${count === 1 ? '' : 's'}`;
const at = ([r, c]: Cell) => `(${r}, ${c})`;
const joinCells = (cells: readonly Cell[]) =>
  cells.length === 1
    ? at(cells[0]!)
    : `${cells.slice(0, -1).map(at).join(', ')} and ${at(cells[cells.length - 1]!)}`;

/** dirs in the reference order: down, up, right, left. */
const DIRS: Cell[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function record({ grid }: IslandInput): Frame<BfsIslandState>[] {
  const m = grid.length;
  const n = grid[0]!.length;
  const sunk = Array.from({ length: m }, () => new Array<boolean>(n).fill(false));
  const isLand = (r: number, c: number) =>
    r >= 0 && r < m && c >= 0 && c < n && grid[r]![c] === '1' && !sunk[r]![c];
  let queue: Cell[] = [];
  let peak = 0;
  let count = 0;

  const { emit, frames } = createRecorder<BfsIslandState>(() => ({
    grid,
    sunk: sunk.map((row) => row.slice()),
    queue: queue.map(([r, c]) => [r, c] as Cell),
    peak,
    cur: null,
    count,
    done: false,
  }));

  emit(
    'INIT',
    `${m}×${n} grid`,
    `cnt = 0. Scan the ${m}×${n} grid row by row. Each '1' the scan meets is a new island, and a queue spreads from it ring by ring, sinking land to '0' as soon as it is queued.`,
    { cur: null },
  );

  for (let r = 0; r < m; r++) {
    for (let c = 0; c < n; c++) {
      if (!isLand(r, c)) {
        if (grid[r]![c] === '0') {
          emit('WATER', `(${r},${c}) water`, `Cell (${r}, ${c}) is water, not '1' — continue.`, {
            cur: [r, c],
          });
        }
        continue;
      }
      count++;
      emit(
        'ISLAND',
        `island #${count}`,
        `Cell (${r}, ${c}) is still '1' — no earlier queue reached it — so cnt becomes ${count}.`,
        { cur: [r, c] },
      );
      sunk[r]![c] = true;
      queue = [[r, c]];
      peak = Math.max(peak, queue.length);
      emit(
        'SEED',
        `seed (${r},${c})`,
        `Sink (${r}, ${c}) to '0' right away and start the queue with it, so no other cell can queue it again.`,
        { cur: [r, c] },
      );
      while (queue.length > 0) {
        const cur = queue[0]!;
        queue = queue.slice(1);
        const fresh = DIRS.map(([dr, dc]) => [cur[0] + dr, cur[1] + dc] as Cell).filter(
          ([nr, nc]) => isLand(nr, nc),
        );
        emit(
          'VISIT',
          `dequeue (${cur[0]},${cur[1]})`,
          fresh.length
            ? `Dequeue ${at(cur)} and look down, up, right, left: ${joinCells(fresh)} ${fresh.length === 1 ? 'is' : 'are'} still land.`
            : `Dequeue ${at(cur)} and look down, up, right, left: no neighbour is still land, so nothing joins the queue.`,
          { cur },
        );
        for (const [dr, dc] of DIRS) {
          const nr = cur[0] + dr;
          const nc = cur[1] + dc;
          if (!isLand(nr, nc)) continue;
          sunk[nr]![nc] = true;
          queue = [...queue, [nr, nc]];
          peak = Math.max(peak, queue.length);
          emit(
            'ENQUEUE',
            `queue (${nr},${nc})`,
            `Neighbour (${nr}, ${nc}) of ${at(cur)} is land: sink it to '0' and append it to the queue (now ${queue.length} waiting).`,
            { cur },
          );
        }
      }
    }
  }

  emit(
    'DONE',
    islandsLabel(count),
    `Whole grid scanned and every island sunk: return cnt = ${count}. The queue never held more than ${peak} cell${peak === 1 ? '' : 's'} at once.`,
    { cur: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<BfsIslandState>) {
  const s = frame.state;
  const queued = new Set(s.queue.map(([r, c]) => `${r},${c}`));
  const cellTone = (r: number, c: number) => {
    if (queued.has(`${r},${c}`)) return 'fill';
    if (s.sunk[r]![c]) return 'visited';
    return s.grid[r]![c] === '1' ? 'land' : 'water';
  };
  return (
    <VizStage
      rail={
        <>
          <RailStack
            label="queue"
            bottomLabel="front"
            highlightEnd="bottom"
            items={s.queue.map(([r, c]) => `(${r},${c})`)}
          />
          <RailGroup label="progress">
            <RailStat k="cell" v={s.cur ? `(${s.cur[0]},${s.cur[1]})` : '—'} />
            <RailStat k="queued" v={s.queue.length} />
            <RailStat k="peak" v={s.peak} />
          </RailGroup>
          <RailResult label="islands" value={s.count} tone={s.done ? 'good' : 'accent'} />
        </>
      }
    >
      <GridBoard grid={s.grid.map((row) => row.slice())} cellTone={cellTone} active={s.cur} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<BfsIslandState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="cell" v={s.cur ? at(s.cur) : '—'} />
      <VizStatRow k="queue" v={s.queue.length ? s.queue.map(at).join(' ') : '∅'} />
      <VizStatRow k="peak queue" v={s.peak} />
      <VizStatRow k="islands" v={s.count} />
    </VizInspector>
  );
}

export const manifestId = 'imp-24-number-of-islands';
export const approachId = 'breadth-first-flood-fill';

export const simulator: AlternativeSimulator = {
  time: 'O(rows·columns)',
  space: 'O(rows·columns)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as BfsIslandState | undefined;
    return { ok: true, label: islandsLabel(s ? s.count : 0) };
  },
};
