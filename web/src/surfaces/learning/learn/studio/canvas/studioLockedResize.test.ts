import { describe, expect, it } from 'vitest';
import type { Node, NodeChange } from '@xyflow/react';
import { lockedSpinePartnerNudge, spineRectsAfterChanges } from './studioLockedResize';

function panel(id: string, x: number, y: number, w: number, h: number): Node {
  return {
    id,
    type: 'panel',
    position: { x, y },
    width: w,
    height: h,
    data: {},
  };
}

describe('lockedSpinePartnerNudge TB', () => {
  it('nudges Run down when Brief grows so the seam stays flush', () => {
    const nodes = [panel('problem', 10, 10, 800, 260), panel('workspace', 10, 270, 800, 400)];
    const changes: NodeChange<Node>[] = [
      { id: 'problem', type: 'dimensions', dimensions: { width: 800, height: 320 } },
    ];
    const nudges = lockedSpinePartnerNudge(nodes, changes, 'TB');
    expect(nudges).toEqual(
      expect.arrayContaining([
        {
          id: 'workspace',
          type: 'position',
          position: { x: 10, y: 330 },
        },
        {
          id: 'workspace',
          type: 'dimensions',
          dimensions: { width: 800, height: 340 },
        },
      ]),
    );
  });

  it('shrinks Brief when Run is resized from the top', () => {
    const nodes = [panel('problem', 10, 10, 800, 260), panel('workspace', 10, 270, 800, 400)];
    const changes: NodeChange<Node>[] = [
      { id: 'workspace', type: 'position', position: { x: 10, y: 200 } },
      { id: 'workspace', type: 'dimensions', dimensions: { width: 800, height: 470 } },
    ];
    const nudges = lockedSpinePartnerNudge(nodes, changes, 'TB');
    expect(nudges).toContainEqual({
      id: 'problem',
      type: 'dimensions',
      dimensions: { width: 800, height: 190 },
    });
  });

  it('allows Run to grow from the bottom without shrinking Brief', () => {
    const nodes = [panel('problem', 10, 10, 800, 260), panel('workspace', 10, 270, 800, 400)];
    const changes: NodeChange<Node>[] = [
      { id: 'workspace', type: 'dimensions', dimensions: { width: 800, height: 480 } },
    ];
    const nudges = lockedSpinePartnerNudge(nodes, changes, 'TB');
    // Outer-bottom growth keeps the seam; Brief is untouched and Run already has
    // the desired height so no competing dimension write is emitted.
    expect(nudges.find((n) => 'id' in n && n.id === 'problem')).toBeUndefined();
    const rects = spineRectsAfterChanges(nodes, [...changes, ...nudges]);
    expect(rects!.side.h).toBe(260);
    expect(rects!.workspace.h).toBe(480);
    expect(rects!.side.y + rects!.side.h).toBe(rects!.workspace.y);
  });

  it('syncs widths when Brief is widened', () => {
    const nodes = [panel('problem', 10, 10, 800, 260), panel('workspace', 10, 270, 800, 400)];
    const changes: NodeChange<Node>[] = [
      { id: 'problem', type: 'dimensions', dimensions: { width: 900, height: 260 } },
    ];
    const nudges = lockedSpinePartnerNudge(nodes, changes, 'TB');
    expect(nudges).toContainEqual({
      id: 'workspace',
      type: 'dimensions',
      dimensions: { width: 900, height: 400 },
    });
  });

  it('does not overwrite the actively resizing node', () => {
    const nodes = [panel('problem', 10, 10, 800, 260), panel('workspace', 10, 270, 800, 400)];
    const changes: NodeChange<Node>[] = [
      {
        id: 'problem',
        type: 'dimensions',
        resizing: true,
        dimensions: { width: 800, height: 600 },
      },
    ];
    const nudges = lockedSpinePartnerNudge(nodes, changes, 'TB');
    expect(nudges.every((n) => !('id' in n) || n.id !== 'problem')).toBe(true);
    expect(nudges).toEqual(
      expect.arrayContaining([
        {
          id: 'workspace',
          type: 'position',
          position: { x: 10, y: 550 },
        },
        {
          id: 'workspace',
          type: 'dimensions',
          dimensions: { width: 800, height: 120 },
        },
      ]),
    );
  });

  it('ignores non-spine dimension changes', () => {
    const nodes = [
      panel('problem', 10, 10, 800, 260),
      panel('workspace', 10, 270, 800, 400),
      panel('notes', 10, 680, 400, 160),
    ];
    const changes: NodeChange<Node>[] = [
      { id: 'notes', type: 'dimensions', dimensions: { width: 400, height: 200 } },
    ];
    expect(lockedSpinePartnerNudge(nodes, changes, 'TB')).toEqual([]);
  });
});

describe('lockedSpinePartnerNudge LR', () => {
  it('nudges Run right when Brief widens so the seam stays flush', () => {
    const nodes = [panel('problem', 10, 10, 400, 600), panel('workspace', 416, 10, 500, 600)];
    const changes: NodeChange<Node>[] = [
      { id: 'problem', type: 'dimensions', dimensions: { width: 450, height: 600 } },
    ];
    const nudges = lockedSpinePartnerNudge(nodes, changes, 'LR');
    expect(nudges).toEqual(
      expect.arrayContaining([
        {
          id: 'workspace',
          type: 'position',
          position: { x: 460, y: 10 },
        },
        {
          id: 'workspace',
          type: 'dimensions',
          dimensions: { width: 456, height: 600 },
        },
      ]),
    );
  });

  it('syncs heights when Run is resized vertically', () => {
    const nodes = [panel('problem', 10, 10, 400, 600), panel('workspace', 410, 10, 500, 600)];
    const changes: NodeChange<Node>[] = [
      { id: 'workspace', type: 'dimensions', dimensions: { width: 500, height: 640 } },
    ];
    const nudges = lockedSpinePartnerNudge(nodes, changes, 'LR');
    expect(nudges).toContainEqual({
      id: 'problem',
      type: 'dimensions',
      dimensions: { width: 400, height: 640 },
    });
  });
});

describe('spineRectsAfterChanges', () => {
  it('returns flush rects after applying partner nudges', () => {
    const nodes = [panel('problem', 10, 10, 800, 260), panel('workspace', 10, 270, 800, 400)];
    const changes: NodeChange<Node>[] = [
      { id: 'problem', type: 'dimensions', dimensions: { width: 800, height: 320 } },
      ...lockedSpinePartnerNudge(
        nodes,
        [{ id: 'problem', type: 'dimensions', dimensions: { width: 800, height: 320 } }],
        'TB',
      ),
    ];
    const rects = spineRectsAfterChanges(nodes, changes);
    expect(rects).not.toBeNull();
    expect(rects!.side.y + rects!.side.h).toBe(rects!.workspace.y);
    expect(rects!.sideId).toBe('problem');
  });
});
