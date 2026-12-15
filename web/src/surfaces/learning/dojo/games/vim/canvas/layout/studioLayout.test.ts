import { describe, it, expect } from 'vitest';
import {
  buildStudioLayout,
  computeResponsiveStudioMetrics,
  LAYOUT_CANVAS_H,
  LAYOUT_CANVAS_W,
  STUDIO_INSET_BOTTOM,
  STUDIO_INSET_TOP,
  STUDIO_MAZE_HEIGHT,
  STUDIO_MAZE_WIDTH,
} from './studioLayout';
import { resolveStudioChrome } from './studioFit';
import { MAZE_NODE_ID, STUDIO_INSET_X } from './orbitSlots';

describe('computeResponsiveStudioMetrics', () => {
  it('fills the usable container area between chrome gutters', () => {
    const chrome = resolveStudioChrome(1280);
    const metrics = computeResponsiveStudioMetrics(900, 800, 1280);
    expect(metrics.availW).toBe(900 - chrome.x * 2);
    expect(metrics.availH).toBe(800 - chrome.top - chrome.bottom);
    expect(metrics.mazeW).toBe(metrics.availW - 2 * STUDIO_INSET_X);
    expect(metrics.mazeH).toBe(metrics.availH - STUDIO_INSET_TOP - STUDIO_INSET_BOTTOM);
  });

  it('uses larger bottom chrome on phones for the keyboard HUD', () => {
    const desktop = computeResponsiveStudioMetrics(900, 800, 1280);
    const phone = computeResponsiveStudioMetrics(390, 640, 390);
    const phoneChrome = resolveStudioChrome(390);
    expect(phone.availH).toBe(640 - phoneChrome.top - phoneChrome.bottom);
    expect(phone.mazeH).toBeLessThan(desktop.mazeH);
  });

  it('shrinks when the parent container shrinks', () => {
    const large = computeResponsiveStudioMetrics(900, 800, 1280);
    const small = computeResponsiveStudioMetrics(640, 560, 640);
    expect(small.availW).toBeLessThan(large.availW);
    expect(small.availH).toBeLessThan(large.availH);
    expect(small.mazeH).toBeLessThan(large.mazeH);
  });
});

describe('buildStudioLayout', () => {
  it('lays out the maze as the studio’s only node', () => {
    const nodes = buildStudioLayout({ mazeW: STUDIO_MAZE_WIDTH, mazeH: STUDIO_MAZE_HEIGHT });
    expect(nodes).toHaveLength(1);
    expect(nodes[0]!.id).toBe(MAZE_NODE_ID);
  });

  it('places the maze at the top-left insets and spans the studio width', () => {
    const [maze] = buildStudioLayout({ mazeW: STUDIO_MAZE_WIDTH, mazeH: STUDIO_MAZE_HEIGHT });
    expect(maze!.position).toEqual({ x: STUDIO_INSET_X, y: STUDIO_INSET_TOP });
    expect(maze!.width).toBe(LAYOUT_CANVAS_W - 2 * STUDIO_INSET_X);
  });

  it('fills the virtual canvas height exactly', () => {
    const [maze] = buildStudioLayout({ mazeW: STUDIO_MAZE_WIDTH, mazeH: STUDIO_MAZE_HEIGHT });
    expect(maze!.position.y + maze!.height! + STUDIO_INSET_BOTTOM).toBe(LAYOUT_CANVAS_H);
  });
});
