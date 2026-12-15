// @vitest-environment happy-dom

import { act, renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';
import type { Edge } from '@xyflow/react';
import { describe, expect, it, vi } from 'vitest';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { useCanvasHistoryStore } from '@/store/canvas';
import { markRemoteCanvasGraph } from '@/surfaces/collaboration/collab/sync/remoteCanvasGraph';
import { useCanvasHistory } from './useCanvasHistory';

const panel = (width: number, extra: Partial<PanelFlowNode> = {}): PanelFlowNode => ({
  id: 'p1',
  type: 'panel',
  position: { x: 0, y: 0 },
  width,
  data: { kind: 'p1', title: 'Panel' },
  ...extra,
});

describe('useCanvasHistory', () => {
  it('records one undo step per resize gesture, not one per pointer move', async () => {
    const historyKey = 'history-test:resize';
    const builtKeyRef = { current: historyKey };
    const edges: Edge[] = [];
    const { rerender } = renderHook(
      ({ nodes }: { nodes: PanelFlowNode[] }) =>
        useCanvasHistory({
          nodes,
          edges,
          historyKey,
          builtKeyRef,
          setNodes: vi.fn(),
          setEdges: vi.fn(),
        }),
      { initialProps: { nodes: [panel(300)] } },
    );
    const lengthOf = () => useCanvasHistoryStore.getState().historyLength(historyKey);
    await waitFor(() => expect(lengthOf()).toBe(1));

    for (const width of [301, 305, 312, 320, 334]) {
      rerender({ nodes: [panel(width, { resizing: true })] });
    }
    expect(lengthOf()).toBe(1);

    rerender({ nodes: [panel(334, { resizing: false })] });
    expect(lengthOf()).toBe(2);
  });

  it('undo restores layout but keeps panel content written after the snapshot', async () => {
    const historyKey = 'history-test:content';
    const builtKeyRef = { current: historyKey };
    const subDoc = (rev: number) => ({
      nodeId: 'p1',
      kind: 'whiteboard' as const,
      rev,
      payload: { elements: [`stroke-${rev}`] },
    });
    const { result } = renderHook(() => {
      const [nodes, setNodes] = useState<PanelFlowNode[]>([
        panel(300, { data: { kind: 'p1', title: 'Panel', subDoc: subDoc(1) } }),
      ]);
      const [edges, setEdges] = useState<Edge[]>([]);
      const history = useCanvasHistory({
        nodes,
        edges,
        historyKey,
        builtKeyRef,
        setNodes,
        setEdges,
      });
      return { nodes, setNodes, history };
    });
    const lengthOf = () => useCanvasHistoryStore.getState().historyLength(historyKey);
    await waitFor(() => expect(lengthOf()).toBe(1));

    // Move + collapse the panel: one undoable layout step.
    act(() => {
      result.current.setNodes((nds) =>
        nds.map((n) => ({
          ...n,
          position: { x: 120, y: 40 },
          data: { ...n.data, collapsed: true },
        })),
      );
    });
    await waitFor(() => expect(lengthOf()).toBe(2));

    // Then draw on the whiteboard: content only, not a history step.
    act(() => {
      result.current.setNodes((nds) =>
        nds.map((n) => ({ ...n, data: { ...n.data, subDoc: subDoc(2) } })),
      );
    });

    act(() => result.current.history.undo());
    const [undone] = result.current.nodes;
    expect(undone?.position).toEqual({ x: 0, y: 0 });
    expect(undone?.data.collapsed).toBeUndefined();
    expect(undone?.data.subDoc).toEqual(subDoc(2));

    act(() => result.current.history.redo());
    const [redone] = result.current.nodes;
    expect(redone?.position).toEqual({ x: 120, y: 40 });
    expect(redone?.data.collapsed).toBe(true);
    expect(redone?.data.subDoc).toEqual(subDoc(2));
  });

  it('keeps redo available when a selection change follows an undo', async () => {
    const historyKey = 'history-test:redo-after-select';
    const builtKeyRef = { current: historyKey };
    const { result } = renderHook(() => {
      const [nodes, setNodes] = useState<PanelFlowNode[]>([panel(300)]);
      const [edges, setEdges] = useState<Edge[]>([]);
      const history = useCanvasHistory({
        nodes,
        edges,
        historyKey,
        builtKeyRef,
        setNodes,
        setEdges,
      });
      return { nodes, setNodes, history };
    });
    const lengthOf = () => useCanvasHistoryStore.getState().historyLength(historyKey);
    await waitFor(() => expect(lengthOf()).toBe(1));

    act(() => {
      result.current.setNodes((nds) => nds.map((n) => ({ ...n, position: { x: 200, y: 80 } })));
    });
    await waitFor(() => expect(lengthOf()).toBe(2));

    act(() => result.current.history.undo());
    act(() => {
      result.current.setNodes((nds) => nds.map((n) => ({ ...n, selected: true })));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 80));
    });

    expect(lengthOf()).toBe(2);
    expect(useCanvasHistoryStore.getState().canRedo(historyKey)).toBe(true);
    act(() => result.current.history.redo());
    expect(result.current.nodes[0]?.position).toEqual({ x: 200, y: 80 });
  });

  it('undo restores a deleted panel with its latest retained content', async () => {
    const historyKey = 'history-test:deleted-panel';
    const builtKeyRef = { current: historyKey };
    const subDoc = {
      nodeId: 'p1',
      kind: 'whiteboard' as const,
      rev: 1,
      payload: { elements: ['stroke'] },
    };
    const { result } = renderHook(() => {
      const [nodes, setNodes] = useState<PanelFlowNode[]>([
        panel(300, { data: { kind: 'p1', title: 'Panel', subDoc } }),
      ]);
      const [edges, setEdges] = useState<Edge[]>([]);
      const history = useCanvasHistory({
        nodes,
        edges,
        historyKey,
        builtKeyRef,
        setNodes,
        setEdges,
      });
      return { nodes, setNodes, history };
    });
    const lengthOf = () => useCanvasHistoryStore.getState().historyLength(historyKey);
    await waitFor(() => expect(lengthOf()).toBe(1));

    act(() => result.current.setNodes([]));
    await waitFor(() => expect(lengthOf()).toBe(2));
    act(() => result.current.history.undo());
    expect(result.current.nodes[0]?.data.subDoc).toBe(subDoc);
  });

  // Restoring a snapshot from before a peer's change wrote it back over the room.
  it("never undoes past a peer's change", async () => {
    const historyKey = 'history-test:remote';
    const builtKeyRef = { current: historyKey };
    const { result } = renderHook(() => {
      const [nodes, setNodes] = useState<PanelFlowNode[]>([panel(300)]);
      const [edges, setEdges] = useState<Edge[]>([]);
      const history = useCanvasHistory({
        nodes,
        edges,
        historyKey,
        builtKeyRef,
        setNodes,
        setEdges,
      });
      return { nodes, setNodes, history };
    });
    const lengthOf = () => useCanvasHistoryStore.getState().historyLength(historyKey);
    const canUndo = () => useCanvasHistoryStore.getState().canUndo(historyKey);
    await waitFor(() => expect(lengthOf()).toBe(1));

    // This user's move: undoable.
    act(() => {
      result.current.setNodes((nds) => nds.map((n) => ({ ...n, position: { x: 50, y: 0 } })));
    });
    await waitFor(() => expect(canUndo()).toBe(true));

    // A peer adds a panel (applied from the shared document).
    const peer = panel(200, { id: 'peer', data: { kind: 'peer', title: 'Peer' } });
    act(() => {
      result.current.setNodes((nds) => {
        const next = [...nds, peer];
        markRemoteCanvasGraph(next);
        return next;
      });
    });
    await waitFor(() => expect(lengthOf()).toBe(1));
    expect(canUndo()).toBe(false);
    act(() => result.current.history.undo());
    expect(result.current.nodes.map((n) => n.id)).toEqual(['p1', 'peer']);

    // Edits made after it undo back to the board with the peer's panel on it.
    act(() => {
      result.current.setNodes((nds) =>
        nds.map((n) => (n.id === 'p1' ? { ...n, position: { x: 90, y: 0 } } : n)),
      );
    });
    await waitFor(() => expect(canUndo()).toBe(true));
    act(() => result.current.history.undo());
    expect(result.current.nodes.map((n) => n.id)).toEqual(['p1', 'peer']);
    expect(result.current.nodes[0]?.position).toEqual({ x: 50, y: 0 });
  });

  it('releases an oversized board payload when canvas history unmounts', async () => {
    const historyKey = 'history-test:large';
    const payload = new Uint8Array(16 * 1024 * 1024);
    const { unmount } = renderHook(() =>
      useCanvasHistory({
        nodes: [
          panel(300, {
            data: {
              kind: 'p1',
              title: 'Panel',
              subDoc: { nodeId: 'p1', kind: 'whiteboard', rev: 1, payload },
            },
          }),
        ],
        edges: [],
        historyKey,
        builtKeyRef: { current: historyKey },
        setNodes: vi.fn(),
        setEdges: vi.fn(),
      }),
    );
    await waitFor(() =>
      expect(useCanvasHistoryStore.getState().stacks[historyKey]?.liveBytes).toBeGreaterThan(
        12 * 1024 * 1024,
      ),
    );
    unmount();
    expect(useCanvasHistoryStore.getState().stacks[historyKey]).toBeUndefined();
  });

  it('tracks vertical height resizes and flushes pending remote edits if undo runs inside the 50ms debounce window', async () => {
    const historyKey = 'history-test:height-and-remote-race';
    const builtKeyRef = { current: historyKey };
    const { result } = renderHook(() => {
      const [nodes, setNodes] = useState<PanelFlowNode[]>([panel(300, { height: 200 })]);
      const [edges, setEdges] = useState<Edge[]>([]);
      const history = useCanvasHistory({
        nodes,
        edges,
        historyKey,
        builtKeyRef,
        setNodes,
        setEdges,
      });
      return { nodes, setNodes, history };
    });
    const lengthOf = () => useCanvasHistoryStore.getState().historyLength(historyKey);
    await waitFor(() => expect(lengthOf()).toBe(1));

    // Vertical resize only (height: 200 -> 420): must record a distinct history step.
    act(() => {
      result.current.setNodes((nds) => nds.map((n) => ({ ...n, height: 420 })));
    });
    await waitFor(() => expect(lengthOf()).toBe(2));
    act(() => result.current.history.undo());
    expect(result.current.nodes[0]?.height).toBe(200);

    // Remote edit arrives, and local user immediately hits undo() BEFORE the 50ms debounce fires:
    const peer = panel(240, { id: 'peer-fast', data: { kind: 'peer', title: 'Peer' } });
    act(() => {
      result.current.setNodes((nds) => {
        const next = [...nds, peer];
        markRemoteCanvasGraph(next);
        return next;
      });
    });
    act(() => result.current.history.undo());
    expect(result.current.nodes.map((n) => n.id)).toEqual(['p1', 'peer-fast']);

    // Subsequent local edit remains undoable (remoteRef was cleanly flushed, not stuck).
    act(() => {
      result.current.setNodes((nds) =>
        nds.map((n) => (n.id === 'p1' ? { ...n, position: { x: 120, y: 0 } } : n)),
      );
    });
    await waitFor(() => expect(useCanvasHistoryStore.getState().canUndo(historyKey)).toBe(true));
  });

  it('keeps undo, redo and resetHistory stable while nodes change (no HUD re-publish per drag frame)', () => {
    const historyKey = 'history-test:stable-callbacks';
    const builtKeyRef = { current: historyKey };
    const edges: Edge[] = [];
    const setNodes = vi.fn();
    const setEdges = vi.fn();
    const { result, rerender } = renderHook(
      ({ nodes }: { nodes: PanelFlowNode[] }) =>
        useCanvasHistory({ nodes, edges, historyKey, builtKeyRef, setNodes, setEdges }),
      { initialProps: { nodes: [panel(300)] } },
    );
    const first = result.current;
    for (const x of [4, 9, 15]) {
      rerender({ nodes: [panel(300, { position: { x, y: 0 }, dragging: true })] });
    }
    expect(result.current.undo).toBe(first.undo);
    expect(result.current.redo).toBe(first.redo);
    expect(result.current.resetHistory).toBe(first.resetHistory);
  });
});
