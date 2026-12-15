/**
 * The two-pointer walk shared by the landing demo and the onboarding room console.
 *
 * The frames are COMPUTED by running the algorithm, not hand-drawn, so every
 * caption under the cells is true for its move. The array [2, 7, 11, 15] and
 * target 9 match the sorted rods and the caliper's target readout in the Two
 * Sum II memory room painting.
 */
export const WALK_CELLS = [2, 7, 11, 15] as const;
export const WALK_TARGET = 9;

export type WalkVerdict = 'lt' | 'gt' | 'hit';
export type WalkFrame = Readonly<{
  l: number;
  r: number;
  sum: number;
  verdict: WalkVerdict;
}>;

function twoPointerWalk(cells: readonly number[], target: number): WalkFrame[] {
  const frames: WalkFrame[] = [];
  let l = 0;
  let r = cells.length - 1;
  while (l < r) {
    const sum = (cells[l] ?? 0) + (cells[r] ?? 0);
    if (sum === target) {
      frames.push({ l, r, sum, verdict: 'hit' });
      break;
    }
    if (sum < target) {
      frames.push({ l, r, sum, verdict: 'lt' });
      l += 1;
    } else {
      frames.push({ l, r, sum, verdict: 'gt' });
      r -= 1;
    }
  }
  return frames;
}

export const WALK_FRAMES: readonly WalkFrame[] = twoPointerWalk(WALK_CELLS, WALK_TARGET);

/** The overshoot frame right before the target hit — the situation the recall question asks about. */
export const WALK_TOO_BIG_FRAME: WalkFrame = WALK_FRAMES[1] ??
  WALK_FRAMES.find((frame) => frame.verdict === 'gt') ??
  WALK_FRAMES[0] ?? { l: 0, r: 0, sum: 0, verdict: 'hit' };

export const WALK_VERDICT_COPY: Readonly<Record<WalkVerdict, string>> = {
  lt: 'sum < target → move L right',
  gt: 'sum > target → move R left',
  hit: 'sum = target → done, one pass',
};

/** One line naming what has to stay true — the thing the room encodes. */
export const WALK_INVARIANT = 'Sorted order decides which pointer moves.';
