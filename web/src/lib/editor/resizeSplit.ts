/** Clamp a split percentage into the usable range. */
export function clampSplitPct(pct: number, min: number, max: number, fallback = min): number {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) ? Math.max(safeMin, max) : safeMin;
  const safeFallback = Number.isFinite(fallback) ? fallback : safeMin;
  const safePct = Number.isFinite(pct) ? pct : safeFallback;
  return Math.min(safeMax, Math.max(safeMin, safePct));
}

/** Split-pane bounds for the code editor reference/draft columns. */
export const CODE_SPLIT_MIN = 28;
export const CODE_SPLIT_MAX = 72;

export function clampCodeSplitPct(pct: number): number {
  return clampSplitPct(pct, CODE_SPLIT_MIN, CODE_SPLIT_MAX, 50);
}

/** Overview layout: problem statement column width. */
export const OVERVIEW_PROBLEM_MIN = 18;
export const OVERVIEW_PROBLEM_MAX = 50;
export const OVERVIEW_PROBLEM_DEFAULT = 26;
/** Concept courses (code trace, no graph board): wider problem column by default. */
export const OVERVIEW_PROBLEM_CONCEPT_DEFAULT = 50;
export const OVERVIEW_PROBLEM_CONCEPT_MAX = 65;

export function clampConceptOverviewProblemPct(pct: number): number {
  return clampSplitPct(
    pct,
    OVERVIEW_PROBLEM_MIN,
    OVERVIEW_PROBLEM_CONCEPT_MAX,
    OVERVIEW_PROBLEM_CONCEPT_DEFAULT,
  );
}

/** Assemble practice: Blocks column width vs Rush (lg+ side-by-side). */
export const ASSEMBLE_BLOCKS_MIN = 32;
export const ASSEMBLE_BLOCKS_MAX = 62;
export const ASSEMBLE_BLOCKS_DEFAULT = 44;

export function clampAssembleBlocksPct(pct: number): number {
  return clampSplitPct(pct, ASSEMBLE_BLOCKS_MIN, ASSEMBLE_BLOCKS_MAX, ASSEMBLE_BLOCKS_DEFAULT);
}
