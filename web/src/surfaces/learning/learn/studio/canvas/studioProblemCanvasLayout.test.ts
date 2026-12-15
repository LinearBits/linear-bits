import { describe, expect, it } from 'vitest';
import type { Edge, Node } from '@xyflow/react';
import { reuseStableEdges, reuseStableNodes } from './studioProblemCanvasLayout';

function node(id: string, x: number, data: Record<string, unknown> = { kind: id }): Node {
  return { id, type: 'panel', position: { x, y: 0 }, width: 100, height: 80, data };
}

describe('reuseStableNodes', () => {
  it('returns the previous array when a relayout rebuilt every node unchanged', () => {
    const previous = [node('a', 0), node('b', 100)];
    expect(reuseStableNodes(previous, [node('a', 0), node('b', 100)])).toBe(previous);
  });

  it('keeps the data object of a node that only moved', () => {
    const previous = [node('a', 0, { kind: 'a', joints: [{ side: 'right' }] }), node('b', 100)];
    const next = reuseStableNodes(previous, [
      node('a', 20, { kind: 'a', joints: [{ side: 'right' }] }),
      node('b', 100),
    ]);
    expect(next).not.toBe(previous);
    expect(next[0]!.position.x).toBe(20);
    expect(next[0]!.data).toBe(previous[0]!.data);
    expect(next[1]).toBe(previous[1]);
  });

  it('takes new data and ignores measured-only differences', () => {
    const measured = { ...node('a', 0), measured: { width: 100, height: 80 } };
    const next = reuseStableNodes([measured], [node('a', 0, { kind: 'a', collapsed: true })]);
    expect(next[0]!.data).toEqual({ kind: 'a', collapsed: true });
    expect(reuseStableNodes([measured], [node('a', 0)])[0]).toBe(measured);
  });

  it('treats added, removed and reordered nodes as changes', () => {
    const previous = [node('a', 0), node('b', 100)];
    expect(reuseStableNodes(previous, [node('a', 0)])).toHaveLength(1);
    const reordered = reuseStableNodes(previous, [node('b', 100), node('a', 0)]);
    expect(reordered.map((n) => n.id)).toEqual(['b', 'a']);
    expect(reordered[0]).toBe(previous[1]);
  });
});

describe('reuseStableEdges', () => {
  const edge = (id: string): Edge => ({ id, source: 'a', target: 'b', data: { accent: 'x' } });

  it('keeps the previous array for an equal seam set', () => {
    const previous = [edge('e1')];
    expect(reuseStableEdges(previous, [edge('e1')])).toBe(previous);
  });

  it('takes the next array when the set changed', () => {
    const next = [edge('e2')];
    expect(reuseStableEdges([edge('e1')], next)).toBe(next);
  });
});
