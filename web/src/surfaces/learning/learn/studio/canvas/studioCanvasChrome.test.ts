import { describe, expect, it } from 'vitest';
import {
  STUDIO_EDGE_PAD,
  STUDIO_MODES_DOCK_RESERVE,
  studioBentoChromeInset,
  studioContentRect,
  studioPanelHidesHeader,
  withStudioMaximize,
} from './studioCanvasChrome';

describe('studioPanelHidesHeader', () => {
  it('always shows the problem header so pager and layout tools stay reachable', () => {
    expect(studioPanelHidesHeader('problem', false)).toBe(false);
    expect(studioPanelHidesHeader('problem', true)).toBe(false);
  });

  it('hides overview / recall / run headers, but not when collapsed', () => {
    expect(studioPanelHidesHeader('overview', false)).toBe(true);
    expect(studioPanelHidesHeader('overview', true)).toBe(false);
    expect(studioPanelHidesHeader('recall', false)).toBe(true);
    expect(studioPanelHidesHeader('run', false)).toBe(true);
    expect(studioPanelHidesHeader('run', true)).toBe(false);
    expect(studioPanelHidesHeader('viz', false)).toBe(false);
  });
});

describe('studio canvas chrome inset', () => {
  it('fills edge-to-edge by default so the spine can overlay', () => {
    const inset = studioBentoChromeInset({ width: 1200, height: 800 });
    expect(inset.top).toBe(STUDIO_EDGE_PAD);
    expect(inset.right).toBe(STUDIO_EDGE_PAD);
    expect(inset.bottom).toBe(STUDIO_EDGE_PAD);
    expect(inset.left).toBe(STUDIO_EDGE_PAD);
  });

  it('opts into a modes-dock layout reserve when requested', () => {
    const inset = studioBentoChromeInset({ width: 1200, height: 800 }, { reserveModesDock: true });
    expect(inset.bottom).toBe(STUDIO_EDGE_PAD + STUDIO_MODES_DOCK_RESERVE);
    const content = studioContentRect({ width: 1200, height: 800 }, { reserveModesDock: true });
    expect(content.y + content.h).toBe(800 - STUDIO_EDGE_PAD - STUDIO_MODES_DOCK_RESERVE);
  });
});

describe('studio panel maximize', () => {
  const size = { width: 1200, height: 800 };
  const content = studioContentRect(size);

  it('fills the full stage band', () => {
    expect(content.x).toBe(STUDIO_EDGE_PAD);
    expect(content.y).toBe(STUDIO_EDGE_PAD);
    expect(content.w).toBe(size.width - STUDIO_EDGE_PAD * 2);
    expect(content.y + content.h).toBe(size.height - STUDIO_EDGE_PAD);
  });

  it('keeps a maximized panel inside short phone canvases', () => {
    for (const compact of [
      { width: 320, height: 320 },
      { width: 700, height: 220 },
    ]) {
      const rect = studioContentRect(compact);
      expect(rect.x + rect.w).toBeLessThanOrEqual(compact.width);
      expect(rect.y + rect.h).toBeLessThanOrEqual(compact.height);
    }
  });

  it('expands the target panel and hides siblings', () => {
    const nodes = [
      {
        id: 'problem',
        position: { x: 12, y: 100 },
        width: 280,
        height: 600,
        data: { kind: 'problem' },
      },
      {
        id: 'workspace',
        position: { x: 300, y: 100 },
        width: 600,
        height: 600,
        data: { kind: 'viz' },
      },
    ];

    const next = withStudioMaximize(nodes, 'workspace', content);
    const workspace = next.find((n) => n.id === 'workspace')!;
    const problem = next.find((n) => n.id === 'problem')!;

    expect(workspace.hidden).toBe(false);
    expect(workspace.position).toEqual({ x: content.x, y: content.y });
    expect(workspace.width).toBe(content.w);
    expect(workspace.height).toBe(content.h);
    expect((workspace.data as { maximized?: boolean }).maximized).toBe(true);
    expect(problem.hidden).toBe(true);
  });
});
