/**
 * @vitest-environment happy-dom
 *
 * Switching canvases inside a live room: a guest's switch must not rebuild (and
 * so write) the room's board, and nobody's switch may save the room's nodes as
 * their own layout for the canvas they left.
 */
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CanvasMode, ProblemPlugin } from '@/core';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import type { Saved } from './useCanvasLayoutPersistence';
import { useCanvasLifecycle } from './useCanvasLifecycle';

vi.mock('./useCanvasViewport', () => ({ useCanvasViewport: () => ({ persistViewport: vi.fn() }) }));
vi.mock('./useCanvasEdgeUpkeep', () => ({ useCanvasEdgeUpkeep: () => undefined }));
vi.mock('./useCanvasHistory', () => ({
  useCanvasHistory: () => ({
    historyRef: { current: [] },
    histIdxRef: { current: -1 },
    canUndo: false,
    canRedo: false,
    undo: vi.fn(),
    redo: vi.fn(),
    resetHistory: vi.fn(),
  }),
}));
vi.mock('./useCanvasAutoRestore', () => ({
  useCanvasAutoRestore: () => ({
    restoreProblemStarterPanels: vi.fn(),
    suppressAutoRestoreForKey: vi.fn(),
  }),
}));
vi.mock('./useCanvasOrganize', () => ({ useCanvasOrganize: () => ({ reset: vi.fn() }) }));

const roomNode: PanelFlowNode = {
  id: 'room-board',
  type: 'panel',
  position: { x: 500, y: 0 },
  data: { kind: 'whiteboard', title: 'Board' },
};

type Props = { key: string; isCollaborating: boolean; isHost: boolean };

function setup(initial: Props) {
  const layoutRef = { current: { 'a:canvas': { mine: { position: { x: 1, y: 1 } } } } } as {
    current: Record<string, Saved>;
  };
  const removedRef = { current: {} as Record<string, Set<string>> };
  const setNodes = vi.fn();
  const buildFor = vi.fn((_mode: CanvasMode, key: string) => ({
    nodes: [{ ...roomNode, id: `${key}-starter` }],
    edges: [],
  }));
  const hook = renderHook(
    ({ key, isCollaborating, isHost }: Props) =>
      useCanvasLifecycle({
        nodes: [roomNode],
        edges: [],
        setNodes,
        setEdges: vi.fn(),
        key,
        pluginId: 'p',
        mode: 'visualize',
        plugin: {} as ProblemPlugin<any, any>,
        standalone: true,
        edgeOpts: {} as never,
        bg: 'dots' as never,
        dir: 'LR' as never,
        layoutRef,
        removedRef,
        removedEdgesRef: { current: {} },
        viewportRef: { current: {} },
        setViewport: vi.fn(),
        persist: vi.fn(),
        buildFor,
        layoutOpts: () => ({}),
        fitCanvas: vi.fn(),
        fitCanvasSignal: 0,
        wrapperRef: { current: null },
        collab: { isCollaborating, isHost },
        displayFrames: [],
        player: { index: 0, goTo: vi.fn() } as never,
        nodesInitialized: true,
      }),
    { initialProps: initial },
  );
  return { ...hook, layoutRef, removedRef, setNodes, buildFor };
}

describe('useCanvasLifecycle in a live room', () => {
  it("does not rebuild a guest's board over the room's when they switch canvases", () => {
    const { rerender, buildFor, setNodes, layoutRef } = setup({
      key: 'a:canvas',
      isCollaborating: true,
      isHost: false,
    });
    rerender({ key: 'b:canvas', isCollaborating: true, isHost: false });
    expect(buildFor).not.toHaveBeenCalled();
    expect(setNodes).not.toHaveBeenCalled();
    expect(layoutRef.current['a:canvas']).toEqual({ mine: { position: { x: 1, y: 1 } } });

    // Leaving the room applies the switch.
    rerender({ key: 'b:canvas', isCollaborating: false, isHost: false });
    expect(buildFor).toHaveBeenCalledWith('visualize', 'b:canvas');
    expect(setNodes).toHaveBeenCalledWith([{ ...roomNode, id: 'b:canvas-starter' }]);
    expect(layoutRef.current['a:canvas']).toEqual({ mine: { position: { x: 1, y: 1 } } });
  });

  it("lets the host switch the room's board without saving the room's nodes as their layout", () => {
    const { rerender, buildFor, layoutRef, removedRef } = setup({
      key: 'a:canvas',
      isCollaborating: true,
      isHost: true,
    });
    rerender({ key: 'b:canvas', isCollaborating: true, isHost: true });
    expect(buildFor).toHaveBeenCalledWith('visualize', 'b:canvas');
    expect(layoutRef.current['a:canvas']).toEqual({ mine: { position: { x: 1, y: 1 } } });
    expect(removedRef.current['a:canvas']).toBeUndefined();
  });

  it('still saves the layout of the canvas being left when solo', () => {
    const { rerender, layoutRef } = setup({
      key: 'a:canvas',
      isCollaborating: false,
      isHost: false,
    });
    rerender({ key: 'b:canvas', isCollaborating: false, isHost: false });
    expect(Object.keys(layoutRef.current['a:canvas'] ?? {})).toEqual(['room-board']);
  });
});
