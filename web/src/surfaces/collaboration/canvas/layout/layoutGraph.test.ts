import { describe, expect, it, vi } from 'vitest';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { layoutGraphAsync } from './layoutGraph';

vi.mock('elkjs/lib/elk.bundled.js', () => {
  throw new Error('chunk load failed');
});

const node = (id: string): PanelFlowNode =>
  ({
    id,
    type: 'panel',
    position: { x: 0, y: 0 },
    data: { kind: id },
    width: 200,
    height: 100,
  }) as PanelFlowNode;

describe('layoutGraphAsync', () => {
  it('falls back to dagre when the ELK chunk fails to load', async () => {
    const nodes = [node('a'), node('b')];
    const edges = [{ id: 'a->b', source: 'a', target: 'b' }];
    const out = await layoutGraphAsync(nodes, edges, 'TB', 'elk');
    expect(out).toHaveLength(2);
    const [a, b] = out;
    expect(b!.position.y).toBeGreaterThan(a!.position.y);
  });
});
