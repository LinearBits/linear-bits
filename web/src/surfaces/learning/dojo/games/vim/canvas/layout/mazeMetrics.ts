import type { MazeGrid } from '../../engine/vimMotions';

/** Cell size in px — keep in sync with MazeBoard default. */
export const MAZE_CELL_SIZE = 30;

/** Grid gap in px — matches `--space-1` (0.25rem @ 16px root) and MazeBoard inline gap. */
export const MAZE_GRID_GAP = 4;

/** MazeNode shell chrome — keep in sync with MazeNode.tsx (p-3, accent bar, pl-2, title). */
export const MAZE_NODE_CHROME = {
  /** p-3 left + accent bar + pl-2 + p-3 right */
  padX: 12 + 3 + 8 + 12,
  padTop: 12,
  /** title line (~0.6875rem) + mb-0.5 */
  title: 15,
  padBottom: 12,
} as const;

export function mazeBoardDimensions(grid: MazeGrid, cellSize = MAZE_CELL_SIZE) {
  const cols = grid.reduce((m, row) => Math.max(m, row.length), 0);
  const rows = grid.length;
  const gapX = Math.max(0, cols - 1) * MAZE_GRID_GAP;
  const gapY = Math.max(0, rows - 1) * MAZE_GRID_GAP;
  return {
    cols,
    rows,
    w: cols * cellSize + gapX,
    h: rows * cellSize + gapY,
  };
}

/** Largest cell size (flow-space px) used when the maze node fills the canvas. */
const MAX_FILL_CELL_SIZE = 160;

/** Glyph size inside a maze cell, scaled to cell dimensions. */
export function mazeCellFontSize(cellSize: number): number {
  return Math.max(18, Math.round(cellSize * 0.64));
}

/**
 * Compute the largest cell size (flow-space px) so the board fits within the maze
 * node's inner content area when the node is in fill mode.
 */
export function computeMazeFillCellSize(
  grid: MazeGrid,
  innerW: number,
  innerH: number,
  maxCell = MAX_FILL_CELL_SIZE,
  minCell = 16,
): number {
  const { cols, rows } = mazeBoardDimensions(grid, 1);
  if (cols <= 0 || rows <= 0) return minCell;

  let lo = minCell;
  let hi = maxCell;
  let best = minCell;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const gapX = Math.max(0, cols - 1) * MAZE_GRID_GAP;
    const gapY = Math.max(0, rows - 1) * MAZE_GRID_GAP;
    if (cols * mid + gapX <= innerW && rows * mid + gapY <= innerH) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  return best;
}
