/**
 * Play-surface width for dojo board grids. Set on `.dojo-board-surface` /
 * `.dojo-arena__canvas` via container queries — never use bare `%` here.
 */
export const DOJO_STAGE_W = 'var(--dojo-stage-w, 100cqw)';

/**
 * A column's ceiling. `--dojo-cell-scale` (1 unless a layout sets it) lets a
 * bigger stage, like the arena's, grow every board's cells without each game
 * restating its caps.
 */
function cellCap(maxRem: number): string {
  return `calc(${maxRem}rem * var(--dojo-cell-scale, 1))`;
}

/** Even column width: `(stageW × pct/100)` capped at `maxRem`. */
export function dojoColumnShare(count: number, pctOfStage: number, maxRem: number): string {
  const pct = (pctOfStage / count).toFixed(2);
  return `min(calc(${pct} * ${DOJO_STAGE_W} / 100), ${cellCap(maxRem)})`;
}

/** Column width after fixed chrome (gaps + padding) is subtracted from the stage. */
export function dojoColumnBudget(count: number, chromePx: number, maxRem: number): string {
  return `min(calc((${DOJO_STAGE_W} - ${chromePx}px) / ${count}), ${cellCap(maxRem)})`;
}

/** Grid padding (8px) plus `gapPx` between each column pair. */
export function dojoGridChromePx(count: number, gapPx = 4): number {
  return (count - 1) * gapPx + 8;
}

/** Tighter gap used by bisect-style boards (`gap-x-0.5` = 2px). */
export function dojoGridChromePxTight(count: number, gapPx = 2, paddingPx = 8): number {
  return (count - 1) * gapPx + paddingPx;
}
