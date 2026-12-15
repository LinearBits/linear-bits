/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStudioMosaicDrag } from './useStudioMosaicDrag';
import type { BentoRect } from './studioBento';
import type { PuzzleSeamEntry } from './studioPuzzleSeam';

const setNodes = vi.fn();
const setEdges = vi.fn();
const getNodes = vi.fn(() => []);

vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual<typeof import('@xyflow/react')>('@xyflow/react');
  return {
    ...actual,
    useReactFlow: () => ({
      setNodes,
      setEdges,
      getNodes,
    }),
  };
});

function makeOpts(overrides: Partial<Parameters<typeof useStudioMosaicDrag>[0]> = {}) {
  return {
    layoutUnlocked: true,
    maximizedId: null,
    activeStage: 'run',
    hidePanel: vi.fn(),
    setGuides: vi.fn(),
    setCellDrag: vi.fn(),
    seamsRef: { current: [] as PuzzleSeamEntry[] },
    partedSeamIdsRef: { current: new Set<string>() },
    cellsRef: { current: new Map<string, BentoRect>() },
    cellDragRef: { current: null },
    dragStartRectRef: { current: null },
    geometryTouchedRef: { current: false },
    touchedStageRef: { current: null },
    setNodes,
    setEdges,
    onNodesChange: vi.fn(),
    spineAxis: 'LR' as const,
    ...overrides,
  };
}

describe('useStudioMosaicDrag', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exposes drag handlers', () => {
    const { result } = renderHook(() => useStudioMosaicDrag(makeOpts()));
    expect(typeof result.current.onNodeDragStart).toBe('function');
    expect(typeof result.current.onNodeDrag).toBe('function');
    expect(typeof result.current.onNodeDragStop).toBe('function');
    expect(typeof result.current.onNodesChangeGuarded).toBe('function');
  });

  it('forwards kept node changes and hides removed panels', () => {
    const hidePanel = vi.fn();
    const onNodesChange = vi.fn();
    const { result } = renderHook(() =>
      useStudioMosaicDrag(makeOpts({ hidePanel, onNodesChange })),
    );

    act(() => {
      result.current.onNodesChangeGuarded([
        { type: 'position', id: 'workspace', position: { x: 10, y: 10 }, dragging: false },
        { type: 'remove', id: 'brief' },
      ]);
    });

    expect(hidePanel).toHaveBeenCalledWith('brief');
    expect(onNodesChange).toHaveBeenCalledWith([
      { type: 'position', id: 'workspace', position: { x: 10, y: 10 }, dragging: false },
    ]);
  });
});
