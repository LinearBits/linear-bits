/**
 * @vitest-environment happy-dom
 *
 * Opening a saved (or shared) canvas replaces the whole board. In a live room
 * that board is everyone's, so the open is refused there.
 */
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CanvasProjectApi } from '@/store/workspace/workspace';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { useCanvasStageWorkspace } from './useCanvasStageWorkspace';

vi.mock('@/surfaces/collaboration/board', () => ({
  useBoard: () => ({ getNodes: () => [], getViewport: () => ({ x: 0, y: 0, zoom: 1 }) }),
}));

const saved = {
  nodes: [
    {
      id: 'saved',
      type: 'panel',
      position: { x: 0, y: 0 },
      data: { kind: 'notes', title: 'Mine' },
    },
  ],
  edges: [],
} as never;

function setup(isCollaborating: boolean, canModifyCanvas = true) {
  const setNodes = vi.fn();
  let project: CanvasProjectApi | null = null;
  const fn = () => vi.fn();
  renderHook(() =>
    useCanvasStageWorkspace({
      plugin: { meta: { id: 'p' }, inputs: [] } as never,
      item: { id: 'item' } as never,
      mode: 'visualize',
      key: 'p:visualize',
      standalone: false,
      canModifyCanvas,
      isCollaborating,
      nodes: [] as PanelFlowNode[],
      edges: [],
      setNodes,
      setEdges: fn(),
      edgeOpts: {} as never,
      setEdgeOpts: fn(),
      bg: 'dots' as never,
      setBg: fn(),
      snap: false,
      setSnap: fn(),
      layoutRef: { current: {} },
      removedRef: { current: {} },
      removedEdgesRef: { current: {} },
      nodesRef: { current: [] },
      canUndo: false,
      canRedo: false,
      builtKeyRef: { current: 'p:visualize' },
      undo: fn(),
      redo: fn(),
      reset: fn(),
      persist: fn(),
      buildFor: () => ({ nodes: [], edges: [] }),
      layoutOpts: () => ({}),
      fitView: fn(),
      fitCanvas: fn(),
      setCenter: fn(),
      screenToFlowPosition: (p) => p,
      wrapperRef: { current: null },
      player: { speed: 1, setSpeed: vi.fn() } as never,
      theme: 'light',
      palette: 'default',
      themePreset: 'default',
      dir: 'LR',
      inputId: '',
      setLayoutPreset: fn(),
      setSidePanelTab: fn(),
      setCanvasAdd: fn(),
      setCanvasProject: (value) => {
        project = value;
      },
      setCanvasHud: fn(),
      setMode: fn(),
      setPresent: fn(),
      setRightOpen: fn(),
      setRightTab: fn(),
      requestFitCanvas: fn(),
      enterProblemInMode: fn(),
    }),
  );
  return { setNodes, project: () => project! };
}

describe('useCanvasStageWorkspace applyProjectState', () => {
  it("refuses to replace a live room's board", () => {
    const { setNodes, project } = setup(true);
    expect(project().applyProjectState(saved)).toBe(false);
    expect(setNodes).not.toHaveBeenCalled();
  });

  it('opens a saved canvas on a solo board', () => {
    const { setNodes, project } = setup(false);
    expect(project().applyProjectState(saved)).toBe(true);
    expect(setNodes).toHaveBeenCalledOnce();
  });
});

describe('useCanvasStageWorkspace presets', () => {
  it("does not rebuild a view-only seat's board from a layout preset", () => {
    const { setNodes, project } = setup(true, false);
    project().applyWorkflowPreset({ mode: 'visualize', layoutPreset: 'Theater' });
    expect(setNodes).not.toHaveBeenCalled();
  });

  it('applies a layout preset for a seat that may edit', () => {
    const { setNodes, project } = setup(true, true);
    project().applyWorkflowPreset({ mode: 'visualize', layoutPreset: 'Theater' });
    expect(setNodes).toHaveBeenCalled();
  });
});
