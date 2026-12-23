/**
 * Language-neutral pieces shared by the three lab runtimes: the build-time read
 * of example values and the per-language numeric limits the ladder runs under.
 */
import {
  ANCHORED_N,
  BUDGET_NS,
  MAX_N,
  PER_CALL_NS,
  REP_TARGET_NS,
  SIZE_WALL_NS,
  TINY_NS,
} from './constants';

/** Only batches at least this long count as a clean reading under a fine-grained clock. */
const MIN_BATCH_NS = 1_000_000;

export type JsonShape = 'scalar' | 'string' | 'array' | 'grid' | 'fixed';

function isNumber(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * How the runtime will treat an example value: strings, flat arrays and
 * rectangular grids grow with n; scalars stay as the example's value; anything
 * else is passed as a fresh deep copy of the example on every call.
 */
export function jsonShape(value: unknown): JsonShape {
  if (typeof value === 'string') return value.length > 0 ? 'string' : 'scalar';
  if (value == null || typeof value !== 'object') return 'scalar';
  if (!Array.isArray(value)) return 'fixed';
  if (value.length > 0 && value.every(Array.isArray)) {
    const rows = value as unknown[][];
    const width = rows[0]!.length;
    if (width === 0 || rows.some((row) => row.length !== width)) return 'fixed';
    const cells = rows.flat();
    return cells.every(isNumber) || cells.every((cell) => typeof cell === 'string')
      ? 'grid'
      : 'fixed';
  }
  if (
    value.every(isNumber) ||
    value.every((item) => typeof item === 'string') ||
    value.every((item) => typeof item === 'boolean')
  ) {
    return 'array';
  }
  return 'fixed';
}

export function scalesWithN(shape: JsonShape): boolean {
  return shape === 'string' || shape === 'array' || shape === 'grid';
}

export interface LadderLimits {
  /** Element budget for one generated input (and for the staged copies). */
  cells: number;
  /** Warm-up budget before the measured ladder (JIT runtimes). */
  warmNs: number;
  /**
   * A coarse clock (a browser worker's can tick every 100 µs–1 ms) needs longer
   * batches before one reads cleanly, and more measured time per size to get one.
   */
  coarseClock?: { minBatchNs: number; repNs: number; sizeWallNs: number };
}

/** Numbers every runtime interpolates, so the ladders agree across languages. */
export function ladderNumbers(limits: LadderLimits) {
  return {
    BUDGET: BUDGET_NS,
    PER_CALL: PER_CALL_NS,
    REP: limits.coarseClock?.repNs ?? REP_TARGET_NS,
    MIN_BATCH: limits.coarseClock?.minBatchNs ?? MIN_BATCH_NS,
    SIZE_WALL: limits.coarseClock?.sizeWallNs ?? SIZE_WALL_NS,
    TINY: TINY_NS,
    ANCHORED: ANCHORED_N,
    MAX_N,
    CELLS: limits.cells,
    WARM: limits.warmNs,
    WARM_CALL: 2_000_000,
  };
}
