import { describe, expect, it } from 'vitest';
import {
  applyPuzzleSeamLayout,
  flushVerticalPair,
  nearSeamHome,
  SEAM_SNAP_DISTANCE,
} from './studioPuzzleSeam';

describe('applyPuzzleSeamLayout', () => {
  it('docks landscape columns flush with dual seam locks', () => {
    const side = { x: 10, y: 10, w: 400, h: 600 };
    const ws = { x: 416, y: 10, w: 500, h: 600 };
    const { docked, seamOffsets } = applyPuzzleSeamLayout(side, ws);
    expect(docked).toBe(true);
    expect(seamOffsets).toHaveLength(2);
    expect(seamOffsets[1]! - seamOffsets[0]!).toBeGreaterThan(80);
    expect(ws.x).toBe(410);
    expect(ws.w).toBe(506);
    expect(side.x + side.w).toBe(ws.x);
  });

  it('docks portrait rows flush with dual seam locks', () => {
    const side = { x: 10, y: 10, w: 800, h: 260 };
    const ws = { x: 10, y: 276, w: 800, h: 400 };
    const { docked, seamOffsets } = applyPuzzleSeamLayout(side, ws);
    expect(docked).toBe(true);
    expect(ws.y).toBe(270);
    expect(ws.h).toBe(406);
    expect(side.y + side.h).toBe(ws.y);
    expect(seamOffsets).toHaveLength(2);
    expect(seamOffsets[0]).toBeLessThan(seamOffsets[1]!);
  });
});

describe('flushVerticalPair', () => {
  it('expands top downward and returns dual lock offsets', () => {
    const top = { x: 10, y: 10, w: 600, h: 300 };
    const bottom = { x: 210, y: 320, w: 200, h: 160 };
    const { topOffsets, bottomOffsets } = flushVerticalPair(top, bottom);
    expect(top.y + top.h).toBe(bottom.y);
    expect(topOffsets).toHaveLength(2);
    expect(bottomOffsets).toHaveLength(2);
    expect(bottomOffsets[1]! - bottomOffsets[0]!).toBeGreaterThan(40);
  });

  it('aligns dual joints on the horizontal overlap (right-hand hero)', () => {
    // Hero is the right column; widget sits under it.
    const top = { x: 400, y: 10, w: 400, h: 300 };
    const bottom = { x: 480, y: 320, w: 200, h: 160 };
    const { topOffsets, bottomOffsets } = flushVerticalPair(top, bottom);
    expect(top.y + top.h).toBe(bottom.y);
    // Overlap [480, 680] — top offsets are shifted by +80 vs bottom.
    expect(topOffsets[0]! - bottomOffsets[0]!).toBe(80);
    expect(topOffsets[1]! - bottomOffsets[1]!).toBe(80);
  });
});

describe('nearSeamHome', () => {
  const home = { x: 100, y: 50, w: 400, h: 500 };

  it('treats positions inside the snap radius as near home', () => {
    expect(nearSeamHome({ x: 100 + SEAM_SNAP_DISTANCE, y: 50 }, home)).toBe(true);
    expect(nearSeamHome({ x: 100 + SEAM_SNAP_DISTANCE + 1, y: 50 }, home)).toBe(false);
  });
});
