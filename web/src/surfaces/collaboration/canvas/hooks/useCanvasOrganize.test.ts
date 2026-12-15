/**
 * @vitest-environment happy-dom
 *
 * Tidy lays the board out off the main thread. What lands on the board while
 * it runs (a peer's new panel, an edge just drawn) must survive the result.
 */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Edge } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { useCanvasOrganize } from './useCanvasOrganize';

const layout = vi.hoisted(() => ({
  resolve: null as null | ((value: { nodes: PanelFlowNode[]; edges: Edge[] }) => void),
}));

vi.mock('../frame', () => ({
  organizeCurrentCanvasFrameAsync: () =>
    new Promise((resolve) => {
      layout.resolve = resolve;
    }),
}));
vi.mock('../layout/layout', () => ({
  modeNodeIds: () => [],
  standaloneNodeIds: () => [],
}));

const node = (id: string, x: number, title = id): PanelFlowNode =>
  ({ id, type: 'panel', position: { x, y: 0 }, data: { kind: id, title } }) as PanelFlowNode;

describe('useCanvasOrganize', () => {
  it('keeps panels and edges that arrived while the layout ran', async () => {
    const a = node('a', 50);
    const nodesRef = { current: [a] };
    let nodes: PanelFlowNode[] = [a];
    let edges: Edge[] = [];
    const setNodes = vi.fn((update: unknown) => {
      nodes = typeof update === 'function' ? update(nodes) : (update as PanelFlowNode[]);
    });
    const setEdges = vi.fn((update: unknown) => {
      edges = typeof update === 'function' ? update(edges) : (update as Edge[]);
    });
    const { result } = renderHook(() =>
      useCanvasOrganize({
        nodesRef,
        edges,
        setNodes: setNodes as never,
        setEdges: setEdges as never,
        key: 'p:play',
        mode: 'play' as never,
        plugin: {} as never,
        standalone: false,
        edgeOpts: {} as never,
        dir: 'LR',
        layoutRef: { current: {} },
        removedRef: { current: {} },
        removedEdgesRef: { current: {} },
        layoutOpts: () => ({}) as never,
        fitCanvas: vi.fn(),
      }),
    );
    act(() => result.current.reset());

    // A peer adds a panel and someone draws an edge before ELK answers.
    const b = node('b', 400);
    nodes = [a, b];
    nodesRef.current = nodes;
    edges = [{ id: 'drawn', source: 'a', target: 'b' }];

    await act(async () => {
      layout.resolve!({ nodes: [{ ...a, position: { x: 0, y: 0 } }], edges: [] });
      await Promise.resolve();
    });

    expect(nodes.map((n) => [n.id, n.position.x])).toEqual([
      ['a', 0],
      ['b', 400],
    ]);
    expect(edges.map((e) => e.id)).toEqual(['drawn']);
  });
});
