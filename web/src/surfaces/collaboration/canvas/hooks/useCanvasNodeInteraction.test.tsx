/** @vitest-environment happy-dom */
import { StrictMode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCanvasNodeInteraction } from './useCanvasNodeInteraction';
import type { PanelFlowNode } from '../nodes';

const updateNodeInternals = vi.fn();

vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual<typeof import('@xyflow/react')>('@xyflow/react');
  return {
    ...actual,
    useUpdateNodeInternals: () => updateNodeInternals,
  };
});

function panelNode(
  id: string,
  kind: string,
  position: { x: number; y: number },
  extras: Record<string, unknown> = {},
): PanelFlowNode {
  return {
    id,
    type: 'panel',
    position,
    width: 100,
    height: 80,
    data: { kind, title: kind, ...extras },
  } as unknown as PanelFlowNode;
}

function makeOpts(overrides: Partial<Parameters<typeof useCanvasNodeInteraction>[0]> = {}) {
  const nodesForGuidesRef = {
    current: [panelNode('a', 'notes', { x: 0, y: 0 }), panelNode('b', 'code', { x: 200, y: 0 })],
  };
  return {
    snap: false,
    lock: false,
    mode: 'visualize' as const,
    isInterviewCanvas: false,
    present: false,
    consoleMode: false,
    resolvedPreset: 'auto' as const,
    nodesForGuidesRef,
    onNodesChange: vi.fn(),
    setNodes: vi.fn(),
    setAlignGuides: vi.fn(),
    screenToFlowPosition: (p: { x: number; y: number }) => p,
    applyConsoleLayout: vi.fn(),
    applyConsoleLayoutRef: { current: vi.fn() },
    focusNode: vi.fn(),
    workspaceSession: null,
    collab: {
      isCollaborating: false,
      role: null,
      broadcastDrag: vi.fn(),
    },
    ...overrides,
  };
}

describe('useCanvasNodeInteraction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('clears alignment guides when a drag ends', () => {
    const setAlignGuides = vi.fn();
    const onNodesChange = vi.fn();
    const { result } = renderHook(() =>
      useCanvasNodeInteraction(makeOpts({ setAlignGuides, onNodesChange })),
    );

    act(() => {
      result.current.handleNodesChange([
        { type: 'position', id: 'a', position: { x: 10, y: 0 }, dragging: false },
      ]);
    });

    expect(setAlignGuides).toHaveBeenCalledWith(null);
    expect(onNodesChange).toHaveBeenCalled();
  });

  it('unparents slotted children when a host node is removed', () => {
    const setNodes = vi.fn();
    const { result } = renderHook(() => useCanvasNodeInteraction(makeOpts({ setNodes })));

    act(() => {
      result.current.handleNodesChange([{ type: 'remove', id: 'a' }]);
    });

    expect(setNodes).toHaveBeenCalledTimes(1);
    const updater = setNodes.mock.calls[0]![0] as (nodes: PanelFlowNode[]) => PanelFlowNode[];
    const next = updater([
      panelNode('a', 'host', { x: 0, y: 0 }, { layoutSlots: ['child'] }),
      {
        ...panelNode('child', 'notes', { x: 0, y: 0 }, { slotIndex: 0 }),
        parentId: 'a',
      },
    ]);
    expect(next.find((n) => n.id === 'child')?.parentId).toBeUndefined();
  });

  it.each([
    ['plain', undefined],
    ['StrictMode', StrictMode],
  ] as const)(
    'probes the drop slot at most once a frame during a drag (%s)',
    async (_, wrapper) => {
      // `findLayoutSlotAtPoint` calls document.elementsFromPoint, which forces a
      // synchronous style + layout flush. React Flow fires onNodeDrag on every
      // pointermove, so the probe must be coalesced and the newest sample win.
      // StrictMode's simulated unmount must not leave the probe cancelled.
      const original = (document as unknown as { elementsFromPoint?: unknown }).elementsFromPoint;
      const elementsFromPoint = vi.fn(() => [] as Element[]);
      (document as unknown as { elementsFromPoint: unknown }).elementsFromPoint = elementsFromPoint;

      try {
        const { result } = renderHook(() => useCanvasNodeInteraction(makeOpts()), { wrapper });
        const node = panelNode('a', 'notes', { x: 0, y: 0 });

        act(() => {
          for (const clientX of [10, 20, 30, 40, 50]) {
            result.current.onNodeDrag({ clientX, clientY: 5 } as never, node as never, []);
          }
        });

        expect(elementsFromPoint).not.toHaveBeenCalled();

        await act(async () => {
          await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
        });

        expect(elementsFromPoint).toHaveBeenCalledTimes(1);
        expect(elementsFromPoint).toHaveBeenLastCalledWith(50, 5);
      } finally {
        (document as unknown as { elementsFromPoint?: unknown }).elementsFromPoint = original;
      }
    },
  );
});
