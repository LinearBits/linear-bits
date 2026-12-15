import { describe, expect, it } from 'vitest';
import { puzzleHandleId } from '@/surfaces/collaboration/canvas/nodes/puzzleChrome';
import { planWidgetPuzzle, widgetVerticalLocks } from './studioWidgetPuzzle';

describe('widgetVerticalLocks', () => {
  it('locks Notes under problem when side-by-side (hero may be taller)', () => {
    const rects = new Map([['notes', { x: 10, y: 400, w: 300, h: 180 }]]);
    const problemRect = { x: 10, y: 10, w: 300, h: 380 };
    const wsRect = { x: 316, y: 10, w: 300, h: 570 };
    const locks = widgetVerticalLocks({
      visibleWidgets: ['notes'],
      rects,
      wsRect,
      problemRect,
      problemNodeId: 'problem',
      workspaceEnabled: true,
      problemEnabled: true,
    });
    expect(locks.map((l) => `${l.sourceId}->${l.targetId}`)).toEqual(['problem->notes']);
  });

  it('docks Notes under workspace when the stage is stacked', () => {
    const rects = new Map([['notes', { x: 10, y: 700, w: 600, h: 180 }]]);
    const locks = widgetVerticalLocks({
      visibleWidgets: ['notes'],
      rects,
      wsRect: { x: 10, y: 360, w: 600, h: 320 },
      problemRect: { x: 10, y: 10, w: 600, h: 340 },
      problemNodeId: 'problem',
      workspaceEnabled: true,
      problemEnabled: true,
    });
    expect(locks.map((l) => `${l.sourceId}->${l.targetId}`)).toEqual(['workspace->notes']);
  });

  it('falls back to workspace→notes when the brief column is hidden', () => {
    const rects = new Map([['notes', { x: 10, y: 400, w: 600, h: 180 }]]);
    const locks = widgetVerticalLocks({
      visibleWidgets: ['notes'],
      rects,
      wsRect: { x: 10, y: 10, w: 600, h: 380 },
      problemRect: null,
      problemNodeId: null,
      workspaceEnabled: true,
      problemEnabled: false,
    });
    expect(locks.map((l) => `${l.sourceId}->${l.targetId}`)).toEqual(['workspace->notes']);
  });
});

describe('planWidgetPuzzle', () => {
  it('assigns dual brief→Notes locks without shrinking the workspace', () => {
    const rects = new Map([['notes', { x: 10, y: 400, w: 300, h: 180 }]]);
    const problemRect = { x: 10, y: 10, w: 300, h: 380 };
    const wsRect = { x: 316, y: 10, w: 300, h: 570 };
    const heroHBefore = wsRect.h;
    const { jointsById, seams } = planWidgetPuzzle({
      visibleWidgets: ['notes'],
      rects,
      wsRect,
      problemRect,
      problemNodeId: 'problem',
      verticalEnabled: true,
    });

    expect(jointsById.get('notes')).toEqual([
      { side: 'top', kind: 'socket', offset: expect.any(Number) },
      { side: 'top', kind: 'tab', offset: expect.any(Number) },
    ]);
    expect(jointsById.get('problem')).toEqual([
      { side: 'bottom', kind: 'tab', offset: expect.any(Number) },
      { side: 'bottom', kind: 'socket', offset: expect.any(Number) },
    ]);
    expect(jointsById.has('workspace')).toBe(false);

    expect(seams.map((s) => s.id)).toEqual(['widget-v:problem->notes']);
    expect(seams[0]).toMatchObject({
      sourceHandle: puzzleHandleId('tab', 'bottom'),
      targetHandle: puzzleHandleId('socket', 'top'),
      docked: true,
    });
    expect(problemRect.y + problemRect.h).toBe(rects.get('notes')!.y);
    // Workspace stays full height — asymmetric Notes park.
    expect(wsRect.h).toBe(heroHBefore);
  });

  it('skips all seams when vertical locks are disabled', () => {
    const rects = new Map([['notes', { x: 10, y: 400, w: 300, h: 180 }]]);
    const { jointsById, seams } = planWidgetPuzzle({
      visibleWidgets: ['notes'],
      rects,
      wsRect: { x: 316, y: 10, w: 300, h: 570 },
      problemRect: { x: 10, y: 10, w: 300, h: 380 },
      problemNodeId: 'problem',
      verticalEnabled: false,
    });
    expect(jointsById.size).toBe(0);
    expect(seams).toEqual([]);
  });

  it('docks Notes under a stacked workspace with dual locks', () => {
    const rects = new Map([['notes', { x: 10, y: 700, w: 600, h: 180 }]]);
    const wsRect = { x: 10, y: 360, w: 612, h: 320 };
    const { jointsById, seams } = planWidgetPuzzle({
      visibleWidgets: ['notes'],
      rects,
      wsRect,
      problemRect: { x: 10, y: 10, w: 612, h: 340 },
      problemNodeId: 'problem',
      verticalEnabled: true,
    });

    expect(seams.map((s) => s.id)).toEqual(['widget-v:workspace->notes']);
    expect(jointsById.get('notes')).toEqual([
      { side: 'top', kind: 'socket', offset: expect.any(Number) },
      { side: 'top', kind: 'tab', offset: expect.any(Number) },
    ]);
    expect(wsRect.y + wsRect.h).toBe(700);
  });
});
