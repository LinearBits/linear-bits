import { describe, expect, it } from 'vitest';
import {
  applyStageModeFlags,
  consoleBoardNeedsRedock,
  hasSavedConsoleLayout,
  shouldMergeLiveBoard,
} from './consoleBoardPolicy';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';

function node(kind: string, extras: Record<string, unknown> = {}): PanelFlowNode {
  return {
    id: kind,
    type: 'panel',
    position: { x: 0, y: 0 },
    data: { kind, title: kind, maximized: true, ...extras },
  } as unknown as PanelFlowNode;
}

describe('consoleBoardPolicy', () => {
  it('mutes host-only channels and clears maximize in stage mode', () => {
    const nodes = [node('interview-session'), node('whiteboard'), node('code')];
    const next = applyStageModeFlags(nodes);
    const session = next.find((n) => n.id === 'interview-session');
    const board = next.find((n) => n.id === 'whiteboard');
    expect(session?.data).toMatchObject({ unplugged: true, maximized: false });
    expect(board?.data).toMatchObject({ maximized: false });
  });

  it('detects saved layouts from mute list or maximized kind', () => {
    expect(hasSavedConsoleLayout({ mutedChannels: [], maximizedKind: null })).toBe(false);
    expect(hasSavedConsoleLayout({ mutedChannels: ['session'], maximizedKind: null })).toBe(true);
    expect(hasSavedConsoleLayout({ mutedChannels: [], maximizedKind: 'whiteboard' })).toBe(true);
  });

  it('flags scattered boards for re-dock, leaves docked grids alone', () => {
    const band = { width: 1200, height: 640 };
    // A clean 2-column dock with an 8px gutter: never re-docks.
    const tiled = [
      { x: 8, y: 8, w: 592, h: 624 },
      { x: 608, y: 8, w: 584, h: 300 },
      { x: 608, y: 316, w: 584, h: 316 },
    ];
    expect(consoleBoardNeedsRedock(tiled, band)).toBe(false);
    // Materially overlapping panels (stale Yjs / pre-console geometry).
    const overlapping = [
      { x: 0, y: 0, w: 600, h: 400 },
      { x: 300, y: 100, w: 600, h: 400 },
    ];
    expect(consoleBoardNeedsRedock(overlapping, band)).toBe(true);
    // A panel escaped past the band edge where the pinned viewport can't reach.
    const escaped = [
      { x: 8, y: 8, w: 400, h: 300 },
      { x: 1400, y: 8, w: 400, h: 300 },
    ];
    expect(consoleBoardNeedsRedock(escaped, band)).toBe(true);
    // Edge-kissing tiles and sub-quarter overlaps stay put.
    const touching = [
      { x: 0, y: 0, w: 600, h: 400 },
      { x: 600, y: 0, w: 600, h: 400 },
    ];
    expect(consoleBoardNeedsRedock(touching, band)).toBe(false);
    // No band measured yet: only overlap can trip the heal.
    expect(consoleBoardNeedsRedock(escaped, null)).toBe(false);
  });

  it('only lets the host merge prep into the live board once', () => {
    expect(
      shouldMergeLiveBoard({ alreadyMerged: false, isHost: true, canModifyCanvas: true }),
    ).toBe(true);
    expect(shouldMergeLiveBoard({ alreadyMerged: true, isHost: true, canModifyCanvas: true })).toBe(
      false,
    );
    expect(
      shouldMergeLiveBoard({ alreadyMerged: false, isHost: false, canModifyCanvas: true }),
    ).toBe(false);
    expect(
      shouldMergeLiveBoard({ alreadyMerged: false, isHost: true, canModifyCanvas: false }),
    ).toBe(false);
  });
});
