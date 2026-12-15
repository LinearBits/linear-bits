import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface NearestBikesInput {
  grid: string[]; // each string is one row; 'X' = bike, 'Y' = worker, '.' = empty
}

interface Cell {
  r: number;
  c: number;
}

interface NearestBikesState {
  grid: string[][]; // row-major chars
  bikes: Cell[]; // collected bike positions
  workers: Cell[]; // collected worker positions
  scanned: boolean; // collection pass finished?
  cursor: Cell | null; // cell being collected during the scan pass
  worker: Cell | null; // worker under comparison
  bike: Cell | null; // bike under comparison
  pairDist: number | null; // |dr|+|dc| for the current pair
  best: number | null; // running minimum over all pairs (null = +inf)
  done: boolean;
}

const INF = Number.POSITIVE_INFINITY;

function manhattan(a: Cell, b: Cell): number {
  return Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
}

function record({ grid: rows }: NearestBikesInput): Frame<NearestBikesState>[] {
  const grid = rows.map((row) => row.split(''));
  const bikes: Cell[] = [];
  const workers: Cell[] = [];

  const { emit, frames } = createPrepRecorder<NearestBikesState>(() => ({
    grid,
    bikes: bikes.map((b) => ({ ...b })),
    workers: workers.map((w) => ({ ...w })),
    scanned: false,
    cursor: null,
    worker: null,
    bike: null,
    pairDist: null,
    best: null,
    done: false,
  }));

  emit(
    'INIT',
    'collect X/Y',
    `Nearest bikes: every 'X' is a bike and every 'Y' is a worker. We want the smallest Manhattan distance |Δr| + |Δc| over every worker-bike pair. First pass: scan the grid to collect all bike and worker cells.`,
    {},
  );

  // Pass 1 — collect bikes ('X') and workers ('Y').
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r]!.length; c++) {
      const ch = grid[r]![c];
      if (ch === 'X') {
        bikes.push({ r, c });
        emit(
          'BIKE',
          `bike (${r},${c})`,
          `Found a bike 'X' at (${r}, ${c}). Add it to the bikes list (now ${bikes.length}).`,
          { cursor: { r, c } },
        );
      } else if (ch === 'Y') {
        workers.push({ r, c });
        emit(
          'WORKER',
          `worker (${r},${c})`,
          `Found a worker 'Y' at (${r}, ${c}). Add it to the workers list (now ${workers.length}).`,
          { cursor: { r, c } },
        );
      }
    }
  }

  emit(
    'SCANNED',
    `${workers.length}W ${bikes.length}B`,
    `Scan complete: ${workers.length} worker(s) and ${bikes.length} bike(s) collected. Now compare every worker against every bike and keep the smallest distance.`,
    { scanned: true },
  );

  // Pass 2 — brute-force every worker-bike pair, tracking the running minimum.
  let best = INF;
  for (const w of workers) {
    for (const b of bikes) {
      const d = manhattan(w, b);
      const bestBefore = best === INF ? null : best;
      if (d < best) {
        best = d;
        emit(
          'IMPROVE',
          `best=${d}`,
          `Worker (${w.r}, ${w.c}) to bike (${b.r}, ${b.c}): |${w.r}−${b.r}| + |${w.c}−${b.c}| = ${d}. That beats the previous best (${bestBefore === null ? '+∞' : bestBefore}), so best becomes ${d}.`,
          { scanned: true, worker: { ...w }, bike: { ...b }, pairDist: d, best },
          'good',
        );
      } else {
        emit(
          'PAIR',
          `d=${d}`,
          `Worker (${w.r}, ${w.c}) to bike (${b.r}, ${b.c}): |${w.r}−${b.r}| + |${w.c}−${b.c}| = ${d}. That is not less than the current best (${best}), so best stays ${best}.`,
          { scanned: true, worker: { ...w }, bike: { ...b }, pairDist: d, best },
        );
      }
    }
  }

  const answer = best === INF ? -1 : best;
  emit(
    'DONE',
    `answer=${answer}`,
    answer === -1
      ? `There are no workers or no bikes, so no pair exists; the reference code returns its sentinel, the largest 64-bit integer.`
      : `Every worker-bike pair has been compared. The minimum Manhattan distance is ${answer}.`,
    { scanned: true, best: best === INF ? null : best, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<NearestBikesState>) {
  const s = frame.state;

  const sameCell = (cell: Cell | null, r: number, c: number) =>
    cell !== null && cell.r === r && cell.c === c;

  const cellTone = (r: number, c: number): string => {
    const ch = s.grid[r]![c];
    // Pair-comparison highlights take priority once scanning is done.
    if (sameCell(s.worker, r, c)) return 'active';
    if (sameCell(s.bike, r, c)) return 'path';
    if (ch === 'Y') return 'fill';
    if (ch === 'X') return 'land';
    return 'water';
  };

  const active: [number, number] | null = s.cursor
    ? [s.cursor.r, s.cursor.c]
    : s.worker
      ? [s.worker.r, s.worker.c]
      : null;

  const bestLabel = s.best === null ? (s.scanned ? '+∞' : '—') : s.best;

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        workers <span className="font-mono text-ink">{s.workers.length}</span>
        {' · '}bikes <span className="font-mono text-ink">{s.bikes.length}</span>
        {' · '}best <span className="font-mono text-ink">{bestLabel}</span>
        {s.pairDist !== null && (
          <>
            {' · '}pair d = <span className="font-mono text-ink">{s.pairDist}</span>
          </>
        )}
      </div>
      <GridBoard grid={s.grid} cellTone={cellTone} active={active} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        Y = worker · X = bike · |Δr| + |Δc| = Manhattan distance
      </div>
      {s.done && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          → nearest = {s.best === null ? -1 : s.best}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<NearestBikesState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cellStr = (cell: Cell | null) => (cell ? `(${cell.r}, ${cell.c})` : '—');
  return (
    <VizInspector>
      <VizStatRow k="workers" v={s.workers.length} />
      <VizStatRow k="bikes" v={s.bikes.length} />
      <VizStatRow k="worker" v={cellStr(s.worker)} />
      <VizStatRow k="bike" v={cellStr(s.bike)} />
      <VizStatRow k="pair dist" v={s.pairDist ?? '—'} />
      <VizStatRow k="best" v={s.best === null ? (s.scanned ? '+∞' : '—') : s.best} />
    </VizInspector>
  );
}

export const manifestId = 'prep-matrices-nearest-bikes';
export const title = 'Nearest bikes';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-matrices-nearest-bikes');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'nb1',
      label: '4×4 · two bikes',
      value: {
        grid: ['....', '.Y..', '...X', 'X...'],
      },
    },
    {
      id: 'nb2',
      label: '3×4 · two workers, two bikes',
      value: {
        grid: ['Y..X', '....', 'X.Y.'],
      },
    },
    {
      id: 'nb3',
      label: '3×6 · the middle worker is closest',
      hint: 'Expected 1: the middle worker (1,4) stands right next to the bike at (1,5). The first worker (0,0) and the last worker (2,2) are each 2 blocks from their nearest bike, so checking only one worker, or keeping only the last worker’s minimum, answers 2.',
      value: {
        grid: ['Y.....', '....YX', 'X.Y...'],
      },
    },
    {
      id: 'nb4',
      label: '4×4 · straight line beats the diagonal',
      hint: 'Expected 3: the bike at (3,0), three rows straight down, costs 3 + 0 = 3 blocks. The bike at (2,2) is closer as the crow flies (√8 ≈ 2.83) but costs 2 + 2 = 4 blocks, so picking the bike by Euclidean distance answers 4.',
      value: {
        grid: ['Y...', '....', '..X.', 'X...'],
      },
    },
  ] satisfies SampleInput<NearestBikesInput>[],
  runnerCases: [
    { id: 'nb1', inputId: 'nb1', comparator: { kind: 'exact', expected: 3 } },
    { id: 'nb2', inputId: 'nb2', comparator: { kind: 'exact', expected: 2 } },
    { id: 'nb3', inputId: 'nb3', comparator: { kind: 'exact', expected: 1 } },
    { id: 'nb4', inputId: 'nb4', comparator: { kind: 'exact', expected: 3 } },
  ],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as NearestBikesState | undefined;
    if (!s || s.best === null) return { ok: false, label: 'no pair' };
    return { ok: true, label: `nearest = ${s.best}` };
  },
};
