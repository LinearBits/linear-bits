import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  dualInterlockJoints,
  dualSeamOffsets,
  PanelPuzzleChrome,
  puzzlePath,
  type PuzzleJoint,
} from './puzzleChrome';

const tab: PuzzleJoint = { side: 'right', offset: 88, kind: 'tab' };
const socket: PuzzleJoint = { side: 'left', offset: 88, kind: 'socket' };

describe('puzzlePath', () => {
  it('carves a refined tab bulge past the right edge', () => {
    const d = puzzlePath(200, 160, [tab]);
    expect(d).toContain('A 8 8');
    expect(d).toContain('A 5 5');
    // Tab knob arcs sit outside the right edge (x > 200).
    expect(d).toMatch(/20[1-9]\./);
  });

  it('carves a refined socket notch into the left edge', () => {
    const d = puzzlePath(200, 160, [socket]);
    expect(d).toContain('A 8 8');
    // Socket arcs sit inside the left edge (x > 0).
    expect(d).toMatch(/\b[1-9]\./);
  });

  it('supports dual joints on the same side', () => {
    const dual: PuzzleJoint[] = [
      { side: 'right', offset: 60, kind: 'tab' },
      { side: 'right', offset: 120, kind: 'socket' },
    ];
    const d = puzzlePath(200, 200, dual);
    // One outward tip and one inward carve on the right edge.
    expect(d).toMatch(/20[1-9]\./);
    expect(d).toMatch(/19[0-9]\./);
  });

  it('supports multiple joints on different sides', () => {
    const leftSocket: PuzzleJoint = { side: 'left', offset: 80, kind: 'socket' };
    const rightTab: PuzzleJoint = { side: 'right', offset: 80, kind: 'tab' };
    const bottomTab: PuzzleJoint = { side: 'bottom', offset: 100, kind: 'tab' };
    const d = puzzlePath(200, 160, [leftSocket, rightTab]);
    expect(d).toMatch(/20[1-9]\./);
    const withBottom = puzzlePath(200, 160, [leftSocket, bottomTab]);
    // Bottom tab knob sits past the bottom edge (y > 160).
    expect(withBottom).toMatch(/16[1-9]\./);
  });
});

describe('dualSeamOffsets', () => {
  it('places two locks in the golden band of a tall seam', () => {
    const [a, b] = dualSeamOffsets(600);
    expect(a).toBeGreaterThan(50);
    expect(b).toBeLessThan(550);
    expect(b - a).toBeGreaterThan(80);
    expect(a).toBeLessThan(600 * 0.4);
    expect(b).toBeGreaterThan(600 * 0.55);
  });
});

describe('dualInterlockJoints', () => {
  it('alternates tab/socket polarity across the seam', () => {
    const { source, target } = dualInterlockJoints('right', 'left', [120, 360]);
    expect(source).toEqual([
      { side: 'right', kind: 'tab', offset: 120 },
      { side: 'right', kind: 'socket', offset: 360 },
    ]);
    expect(target).toEqual([
      { side: 'left', kind: 'socket', offset: 120 },
      { side: 'left', kind: 'tab', offset: 360 },
    ]);
  });
});

describe('PanelPuzzleChrome', () => {
  it('marks docked chrome with locked joint rims', () => {
    const html = renderToStaticMarkup(
      <PanelPuzzleChrome width={200} height={160} joints={[tab]} parted={false} />,
    );
    expect(html).toContain('puzzle-node-chrome--fill is-docked');
    expect(html).toContain('puzzle-node-chrome--outline is-docked');
    expect(html).toContain('puzzle-node-chrome__rim is-locked');
    expect(html).not.toContain('is-open');
  });

  it('marks parted chrome with open joint rims', () => {
    const html = renderToStaticMarkup(
      <PanelPuzzleChrome width={200} height={160} joints={[socket]} parted />,
    );
    expect(html).toContain('puzzle-node-chrome--fill is-parted');
    expect(html).toContain('puzzle-node-chrome--outline is-parted');
    expect(html).toContain('puzzle-node-chrome__rim is-open');
    expect(html).not.toContain('is-locked');
  });
});
