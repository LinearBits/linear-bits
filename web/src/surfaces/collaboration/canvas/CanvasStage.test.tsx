/**
 * Characterization tests for CanvasStage pure helpers (#33).
 * Full stage mount is heavy in jsdom — lock drop-target behavior instead.
 */
import { describe, expect, it } from 'vitest';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { layoutConsolePanels } from '@/surfaces/career/interview/console/consoleLayout';
import { consoleColumnTarget, CONSOLE_COL_EPS } from './consoleColumnTarget';
import {
  applyStageModeFlags,
  hasSavedConsoleLayout,
  shouldMergeLiveBoard,
} from './consoleBoardPolicy';

function channelNode(
  id: string,
  kind: string,
  x: number,
  y: number,
  w = 200,
  h = 120,
  data: Record<string, unknown> = {},
): PanelFlowNode {
  return {
    id,
    type: 'panel',
    position: { x, y },
    width: w,
    height: h,
    data: { kind, title: kind, ...data },
  };
}

describe('CanvasStage — consoleColumnTarget', () => {
  it('returns the channel panel under the pointer', () => {
    const nodes = [
      channelNode('board', 'whiteboard', 0, 0),
      channelNode('code', 'collab-code', 220, 0),
    ];
    expect(consoleColumnTarget(nodes, 'drag', { x: 40, y: 40 }, null)?.id).toBe('board');
    expect(consoleColumnTarget(nodes, 'drag', { x: 260, y: 40 }, null)?.id).toBe('code');
  });

  it('skips the dragged node and hidden panels', () => {
    const nodes = [
      channelNode('board', 'whiteboard', 0, 0),
      { ...channelNode('hidden', 'whiteboard', 0, 0), hidden: true },
    ];
    expect(consoleColumnTarget(nodes, 'board', { x: 40, y: 40 }, null)).toBeNull();
    expect(consoleColumnTarget(nodes, 'drag', { x: 40, y: 40 }, null)?.id).toBe('board');
  });

  it('rejects hits outside the active column when colX is set', () => {
    const nodes = [channelNode('board', 'whiteboard', 0, 0)];
    expect(consoleColumnTarget(nodes, 'drag', { x: 40, y: 40 }, 0)?.id).toBe('board');
    expect(consoleColumnTarget(nodes, 'drag', { x: 40, y: 40 }, CONSOLE_COL_EPS + 10)).toBeNull();
  });

  it('ignores non-channel panels', () => {
    const nodes: PanelFlowNode[] = [
      {
        id: 'viz',
        type: 'panel',
        position: { x: 0, y: 0 },
        width: 200,
        height: 120,
        data: { kind: 'viz', title: 'Viz' },
      },
    ];
    expect(consoleColumnTarget(nodes, 'drag', { x: 40, y: 40 }, null)).toBeNull();
  });
});

describe('CanvasStage — applyStageModeFlags', () => {
  const stageNodes = () => [
    channelNode('board', 'whiteboard', 0, 0, 200, 120, { maximized: true }),
    channelNode('code', 'collab-code', 220, 0),
    channelNode('notes', 'notes', 440, 0),
    channelNode('eval', 'interview-evaluation', 440, 140),
  ];

  it('mutes host-only channels and clears every maximize', () => {
    const next = applyStageModeFlags(stageNodes());
    const byId = new Map(next.map((n) => [n.id, n.data as Record<string, unknown>]));
    expect(byId.get('board')).toMatchObject({ maximized: false });
    expect(byId.get('board')!.unplugged).toBeFalsy();
    expect(byId.get('code')!.unplugged).toBeFalsy();
    expect(byId.get('notes')).toMatchObject({ unplugged: true });
    expect(byId.get('eval')).toMatchObject({ unplugged: true });
  });

  it('leaves non-channel nodes untouched', () => {
    const viz = channelNode('viz', 'viz', 0, 0, 200, 120, { maximized: true });
    expect(applyStageModeFlags([viz])[0]).toBe(viz);
  });

  it('tiles whiteboard AND code side by side under the board preset (G9)', () => {
    // A maximized whiteboard used to survive into stage mode and hide code.
    const rect = { width: 1200, height: 700 };
    const tiled = layoutConsolePanels(applyStageModeFlags(stageNodes()), rect, 'board');
    const byId = new Map(tiled.map((n) => [n.id, n]));
    expect(byId.get('board')!.hidden).toBeFalsy();
    expect(byId.get('code')!.hidden).toBeFalsy();
    expect(byId.get('notes')!.hidden).toBe(true);
    expect(byId.get('eval')!.hidden).toBe(true);
    // Side by side, not stacked: distinct columns for board and code.
    expect(byId.get('board')!.position!.x).not.toBe(byId.get('code')!.position!.x);
  });
});

describe('CanvasStage — hasSavedConsoleLayout', () => {
  it('is false for pristine prefs', () => {
    expect(hasSavedConsoleLayout({ mutedChannels: [], maximizedKind: null })).toBe(false);
  });

  it('is true when channels are muted', () => {
    expect(hasSavedConsoleLayout({ mutedChannels: ['notes'], maximizedKind: null })).toBe(true);
  });

  it('is true for a maximize-only save (G9)', () => {
    expect(hasSavedConsoleLayout({ mutedChannels: [], maximizedKind: 'whiteboard' })).toBe(true);
  });
});

describe('CanvasStage — shouldMergeLiveBoard', () => {
  it('merges once for the host', () => {
    expect(
      shouldMergeLiveBoard({ alreadyMerged: false, isHost: true, canModifyCanvas: true }),
    ).toBe(true);
    expect(shouldMergeLiveBoard({ alreadyMerged: true, isHost: true, canModifyCanvas: true })).toBe(
      false,
    );
  });

  it('never merges for a move-permitted guest (G5)', () => {
    expect(
      shouldMergeLiveBoard({ alreadyMerged: false, isHost: false, canModifyCanvas: true }),
    ).toBe(false);
  });
});
