export interface GridBoardProps {
  grid: (number | string)[][];
  /** Per-cell class suffix → `.grid-cell.<tone>` (water | land | blocked | active | visited | path | fill | found | bad). */
  cellTone?: (r: number, c: number) => string;
  label?: (r: number, c: number) => string | number;
  /** Cell the algorithm is currently looking at (ring highlight). */
  active?: [number, number] | null;
  /** Explicit cell px. When omitted, size is derived from rows×cols (~280px budget). */
  cellSize?: number;
  onCellClick?: (r: number, c: number) => void;
}

const GRID_BUDGET = 280;
const CELL_MIN = 28;
const CELL_MAX = 36;

/** Fit a grid into ~280px on its longest side; clamps to density token range. */
export function resolveGridCellSize(rows: number, cols: number, explicit?: number): number {
  if (explicit != null && Number.isFinite(explicit) && explicit > 0) return explicit;
  const dim = Math.max(Number.isFinite(rows) ? rows : 0, Number.isFinite(cols) ? cols : 0, 1);
  return Math.max(CELL_MIN, Math.min(CELL_MAX, Math.floor(GRID_BUDGET / dim)));
}

/**
 * Generic grid/matrix board for grid-traversal (islands, flood fill) and 2-D DP
 * problems. Cells tint by `cellTone`; the `active` cell gets a ring.
 */
export function GridBoard({
  grid,
  cellTone,
  label,
  active = null,
  cellSize,
  onCellClick,
}: GridBoardProps) {
  const rows = grid.length;
  const cols = grid.reduce((max, row) => Math.max(max, row.length), 0);
  const Cell = onCellClick ? 'button' : 'div';
  const size = resolveGridCellSize(rows, cols, cellSize);
  return (
    <div
      className="grid-board"
      style={{ gridTemplateColumns: cols ? `repeat(${cols}, ${size}px)` : undefined }}
      role={onCellClick ? 'group' : 'img'}
      aria-label="grid board"
    >
      {grid.flatMap((row, r) =>
        row.map((v, c) => {
          const isActive = active && active[0] === r && active[1] === c;
          return (
            <Cell
              type={onCellClick ? 'button' : undefined}
              key={`${r}-${c}`}
              aria-label={
                onCellClick
                  ? `Row ${r + 1}, Column ${c + 1}: ${String(label ? label(r, c) : v)}`
                  : undefined
              }
              className={`grid-cell ${cellTone?.(r, c) ?? ''} ${isActive ? 'active' : ''} ${onCellClick ? 'nodrag' : ''}`}
              style={{
                gridColumn: c + 1,
                gridRow: r + 1,
                padding: onCellClick ? 0 : undefined,
                width: size,
                height: size,
                cursor: onCellClick ? 'pointer' : undefined,
              }}
              onClick={onCellClick ? () => onCellClick(r, c) : undefined}
            >
              {label ? label(r, c) : v}
            </Cell>
          );
        }),
      )}
    </div>
  );
}
