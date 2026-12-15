import { describe, expect, it } from 'vitest';
import type { NodePositionChange } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { getHelperLines } from './alignmentGuides';

function node(id: string, x: number, y: number, w = 100, h = 60): PanelFlowNode {
  return {
    id,
    type: 'panel',
    position: { x, y },
    width: w,
    height: h,
    data: { kind: id, title: id },
  } as PanelFlowNode;
}

function drag(id: string, x: number, y: number): NodePositionChange {
  return { id, type: 'position', position: { x, y }, dragging: true };
}

describe('getHelperLines', () => {
  it('snaps left edges together and emits a vertical guide', () => {
    const target = node('a', 0, 0);
    const dragged = node('b', 3, 400); // left edge 3px from a.left (0)
    const res = getHelperLines(drag('b', 3, 400), [target, dragged]);
    expect(res.x).toBe(0); // snapped so b.left === a.left
    expect(res.guides.vertical).toHaveLength(1);
    expect(res.guides.vertical[0]?.x).toBe(0);
  });

  it('snaps horizontal centers and emits a horizontal guide', () => {
    const target = node('a', 0, 0, 100, 60); // top 0, centerY 30, bottom 60
    // b is 200x40: top 11 (11px from a.top), bottom 51 (9px from a.bottom), centerY 31
    // → only the center anchor (diff 1) is within threshold, so center wins.
    const dragged = node('b', 300, 11, 200, 40);
    const res = getHelperLines(drag('b', 300, 11), [target, dragged]);
    expect(res.y).toBe(10); // snap so centerY 30 → top = 30 - 40/2 = 10
    expect(res.guides.horizontal).toHaveLength(1);
    expect(res.guides.horizontal[0]?.y).toBe(30);
  });

  it('does not snap when beyond the threshold distance', () => {
    const target = node('a', 0, 0);
    const dragged = node('b', 40, 400); // 40px away — well beyond 5
    const res = getHelperLines(drag('b', 40, 400), [target, dragged]);
    expect(res.x).toBeUndefined();
    expect(res.guides.vertical).toHaveLength(0);
  });

  it('ignores locked nodes as snap targets', () => {
    const target = {
      ...node('a', 0, 0),
      data: { kind: 'a', title: 'a', locked: true },
    } as PanelFlowNode;
    const dragged = node('b', 3, 400);
    const res = getHelperLines(drag('b', 3, 400), [target, dragged]);
    expect(res.x).toBeUndefined();
  });

  it('tags edge vs center guides', () => {
    const target = node('a', 0, 0, 100, 60);
    expect(
      getHelperLines(drag('b', 3, 400), [target, node('b', 3, 400)]).guides.vertical[0]?.kind,
    ).toBe('edge');
    // 60-wide b centred under a: centerX 50 → left 20; nudged by 2.
    const centered = getHelperLines(drag('b', 22, 400), [target, node('b', 22, 400, 60, 60)]);
    expect(centered.x).toBe(20);
    expect(centered.guides.vertical[0]?.kind).toBe('center');
  });

  it('spans the guide across every node sharing the snapped line', () => {
    const top = node('a', 0, 0);
    const mid = node('c', 0, 200);
    const dragged = node('b', 2, 500);
    const res = getHelperLines(drag('b', 2, 500), [top, mid, dragged]);
    expect(res.x).toBe(0);
    const g = res.guides.vertical[0]!;
    expect(g.y1).toBeLessThan(0);
    expect(g.y2).toBeGreaterThan(560);
  });

  it('picks the nearest of several candidate targets', () => {
    const near = node('a', 100, 0); // left 100
    const far = node('c', 104, 0); // left 104
    const dragged = node('b', 102, 400); // 2 from near-left(100), 2 from far-left(104) → equal, first wins deterministically
    const res = getHelperLines(drag('b', 102, 400), [near, far, dragged]);
    expect(res.x).toBe(100);
  });
});
