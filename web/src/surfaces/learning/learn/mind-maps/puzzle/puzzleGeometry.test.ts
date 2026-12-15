import { describe, expect, it } from 'vitest';
import {
  PUZZLE_BLEED,
  PUZZLE_JOINT_DEPTH,
  puzzleJointOffset,
  puzzlePath,
  puzzleRimPath,
} from './puzzleGeometry';

const W = 300;
const H = 200;

describe('puzzlePath', () => {
  it('draws a closed rounded rectangle when there are no joints', () => {
    const d = puzzlePath(W, H, []);
    expect(d.startsWith('M 16 0')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    // Four corner arcs only.
    expect(d.match(/A 16 16/g)).toHaveLength(4);
  });

  it('adds three arcs (fillet, knob, fillet) per joint', () => {
    const flat = puzzlePath(W, H, []);
    const one = puzzlePath(W, H, [{ side: 'top', at: 0.5, kind: 'tab' }]);
    expect((one.match(/ A /g) ?? []).length - (flat.match(/ A /g) ?? []).length).toBe(3);
  });

  it('keeps tab and socket variants distinct on the same edge', () => {
    const tab = puzzlePath(W, H, [{ side: 'bottom', at: 0.5, kind: 'tab' }]);
    const socket = puzzlePath(W, H, [{ side: 'bottom', at: 0.5, kind: 'socket' }]);
    expect(tab).not.toBe(socket);
  });

  it('clamps joints so they never collide with the rounded corners', () => {
    const nearCorner = puzzlePath(W, H, [{ side: 'top', at: 0, kind: 'tab' }]);
    const centered = puzzlePath(W, H, [{ side: 'top', at: 0.5, kind: 'tab' }]);
    expect(nearCorner).not.toBe(centered);
    // Path stays parseable: still closes and keeps its corner arcs.
    expect(nearCorner.endsWith('Z')).toBe(true);
    expect(nearCorner.match(/A 16 16/g)).toHaveLength(4);
  });

  it('orders multiple joints along reversed edges without breaking the walk', () => {
    const d = puzzlePath(W, H, [
      { side: 'bottom', at: 0.25, kind: 'socket' },
      { side: 'bottom', at: 0.75, kind: 'tab' },
      { side: 'left', at: 0.5, kind: 'socket' },
    ]);
    expect(d.endsWith('Z')).toBe(true);
    expect((d.match(/ A /g) ?? []).length).toBeGreaterThanOrEqual(9);
  });
});

describe('puzzleRimPath', () => {
  it('traces an open seam starting at the joint entry point', () => {
    const d = puzzleRimPath(W, H, { side: 'right', at: 0.5, kind: 'tab' });
    expect(d.startsWith('M ')).toBe(true);
    expect(d.endsWith('Z')).toBe(false);
  });
});

describe('puzzleJointOffset', () => {
  it('reports a centred joint at the middle of its edge', () => {
    expect(puzzleJointOffset(W, H, { side: 'right', at: 0.5, kind: 'tab' })).toBe(H / 2);
    expect(puzzleJointOffset(W, H, { side: 'top', at: 0.5, kind: 'socket' })).toBe(W / 2);
  });

  it('reports the clamped position so a facing socket can match it', () => {
    const offset = puzzleJointOffset(W, H, { side: 'left', at: 0, kind: 'tab' });
    expect(offset).toBeGreaterThan(0);
    expect(offset).toBe(puzzleJointOffset(W, H, { side: 'right', at: 0, kind: 'socket' }));
  });

  it('keeps the bleed wide enough for any tab', () => {
    expect(PUZZLE_BLEED).toBeGreaterThanOrEqual(PUZZLE_JOINT_DEPTH);
  });
});
