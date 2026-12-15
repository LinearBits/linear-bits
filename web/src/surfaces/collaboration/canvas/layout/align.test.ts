import { describe, expect, it } from 'vitest';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { applyAlign, applyDistribute } from './align';

function node(id: string, x: number, y: number, w: number, h = 60, selected = true): PanelFlowNode {
  return {
    id,
    type: 'panel',
    position: { x, y },
    width: w,
    height: h,
    selected,
    data: { kind: id, title: id },
  } as PanelFlowNode;
}

describe('applyAlign', () => {
  it('aligns right edges using each node width', () => {
    const out = applyAlign([node('a', 0, 0, 100), node('b', 50, 100, 200)], 'right');
    expect(out.map((n) => n.position.x + (n.width ?? 0))).toEqual([250, 250]);
  });

  it('leaves unselected nodes alone', () => {
    const out = applyAlign(
      [node('a', 0, 0, 100), node('b', 40, 100, 100), node('c', 500, 0, 100, 60, false)],
      'left',
    );
    expect(out[2]?.position.x).toBe(500);
  });
});

describe('applyDistribute', () => {
  it('equalises the gaps between mixed-width nodes and keeps the outer nodes fixed', () => {
    const out = applyDistribute(
      [node('a', 0, 0, 100), node('b', 120, 0, 300), node('c', 600, 0, 100)],
      'h',
    );
    const [a, b, c] = out;
    expect(a?.position.x).toBe(0);
    expect(c?.position.x).toBe(600);
    const gap1 = b!.position.x - (a!.position.x + 100);
    const gap2 = c!.position.x - (b!.position.x + 300);
    expect(gap1).toBeCloseTo(gap2);
    expect(gap1).toBeCloseTo(100);
  });

  it('needs at least three selected nodes', () => {
    const nodes = [node('a', 0, 0, 100), node('b', 300, 0, 100)];
    expect(applyDistribute(nodes, 'v')).toBe(nodes);
  });
});

describe('slotted children', () => {
  const child = (id: string, x: number, parentId: string): PanelFlowNode =>
    ({ ...node(id, x, 40, 120), parentId, extent: 'parent' }) as PanelFlowNode;

  it('aligns top-level nodes only, leaving a host slot child where its host put it', () => {
    const nodes = [
      node('host', 400, 0, 600),
      child('slot-b', 260, 'host'),
      node('free', 900, 300, 100),
    ];
    const out = applyAlign(nodes, 'left');
    expect(out.map((n) => n.position.x)).toEqual([400, 260, 400]);
  });

  it('distributes top-level nodes only', () => {
    const nodes = [
      node('a', 0, 0, 100),
      child('slot-a', 8, 'b'),
      node('b', 120, 0, 300),
      node('c', 600, 0, 100),
    ];
    const out = applyDistribute(nodes, 'h');
    expect(out[1]?.position.x).toBe(8);
    expect(out[2]?.position.x).toBeCloseTo(200);
  });
});
