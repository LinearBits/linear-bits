import type { Frame, Tone } from '../core/types';
import { traverseBreadthFirst } from './breadthFirst';
import { createRecorder } from './createRecorder';

export interface GridRecordState {
  grid: number[][];
  rows: number;
  cols: number;
  cur: [number, number] | null;
  visited: boolean[][];
  dist: number[][];
  done: boolean;
  result: unknown;
}

export function createGridRecorder(grid: number[][], overrides?: Partial<GridRecordState>) {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  return createRecorder<GridRecordState>(() => ({
    grid: grid.map((r) => r.slice()),
    rows,
    cols,
    cur: null,
    visited: Array.from({ length: rows }, () => new Array(cols).fill(false)),
    dist: Array.from({ length: rows }, () => new Array(cols).fill(-1)),
    done: false,
    result: null,
    ...overrides,
  }));
}

export type GridEmit = (
  type: string,
  note: string,
  caption: string,
  partial?: Partial<GridRecordState>,
  tone?: Tone,
) => void;

/** Grid BFS from (sr, sc) — `passable` gates movement; `onCell` handles each dequeued cell. */
export function recordGridBfs(
  grid: number[][],
  start: [number, number],
  options: {
    initCaption: string;
    passable: (r: number, c: number, val: number) => boolean;
    onCell?: (
      r: number,
      c: number,
      emit: GridEmit,
      ctx: { visited: boolean[][]; dist: number[][]; queue: [number, number][] },
    ) => boolean;
    onFinish?: (emit: GridEmit) => void;
  },
): Frame<GridRecordState>[] {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const [sr, sc] = start;
  if (rows === 0 || cols === 0 || sr < 0 || sc < 0 || sr >= rows || sc >= cols) return [];
  const cloneMatrix = <T>(matrix: T[][]) => matrix.map((row) => row.slice());
  const visited = Array.from({ length: rows }, () => new Array(cols).fill(false));
  const dist = Array.from({ length: rows }, () => new Array(cols).fill(-1));
  const queue: [number, number][] = [[sr, sc]];
  visited[sr]![sc] = true;
  dist[sr]![sc] = 0;

  const { emit, frames } = createRecorder<GridRecordState>(() => ({
    grid: cloneMatrix(grid),
    rows,
    cols,
    cur: [sr, sc],
    visited: cloneMatrix(visited),
    dist: cloneMatrix(dist),
    done: false,
    result: null,
  }));
  emit('INIT', `start=(${sr},${sc})`, options.initCaption, { cur: [sr, sc] });

  const dirs = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ] as const;

  traverseBreadthFirst(queue, {
    onDequeue([r, c]) {
      emit('VISIT', `(${r},${c})`, `Process cell (${r}, ${c}) with value ${grid[r]?.[c] ?? '?'}.`, {
        cur: [r, c],
      });
      return options.onCell?.(r, c, emit, { visited, dist, queue });
    },
    *neighbors([r, c]): IterableIterator<[number, number]> {
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nc >= 0 && nr < rows && nc < cols && visited[nr]) yield [nr, nc];
      }
    },
    visited: ([r, c]) => visited[r]![c]!,
    passable([r, c]) {
      const value = grid[r]?.[c];
      return value !== undefined && options.passable(r, c, value);
    },
    discover([r, c], [nr, nc]) {
      visited[nr]![nc] = true;
      const distRow = dist[nr];
      const srcDist = dist[r]?.[c];
      if (distRow && srcDist !== undefined) distRow[nc] = srcDist + 1;
    },
    onEnqueue(_, [nr, nc]) {
      const newDist = dist[nr]?.[nc];
      emit('ENQUEUE', `→(${nr},${nc})`, `Move to (${nr}, ${nc}), dist=${newDist ?? '?'}.`, {
        cur: [nr, nc],
      });
    },
  });

  options.onFinish?.(emit);
  return frames;
}

/** Fill a DP table row-by-row, emitting one frame per cell update. */
export function recordDpFill<T extends Record<string, unknown>>(
  makeBase: () => T,
  fill: (
    emit: (type: string, note: string, caption: string, partial?: Partial<T>, tone?: Tone) => void,
  ) => void,
): Frame<T>[] {
  const { emit, frames } = createRecorder(makeBase);
  fill(emit);
  return frames;
}
