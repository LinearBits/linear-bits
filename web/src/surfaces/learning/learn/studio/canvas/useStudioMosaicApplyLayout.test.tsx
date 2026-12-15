/** @vitest-environment happy-dom */
import { act, render, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Node } from '@xyflow/react';
import { useStudioMosaicApplyLayout } from './useStudioMosaicApplyLayout';
import type { BentoDir, BentoRect } from './studioBento';
import type { PuzzleSeamEntry } from './studioPuzzleSeam';

const setMaximizedId = vi.fn();
const setCollapsedId = vi.fn();
const setNodes = vi.fn();
const setEdges = vi.fn();
const sideSlotForCanvas = { id: 'problem', kind: 'problem' };
const hiddenIds = new Set<string>();
const cellsRef = { current: new Map<string, BentoRect>() };
const seamsRef = { current: [] as PuzzleSeamEntry[] };
const partedSeamIdsRef = { current: new Set<string>() };
const appliedSizeRef = { current: { width: 1200, height: 800 } };
const appliedAxisRef = { current: null as BentoDir | null };
const geometryTouchedRef = { current: false };
const touchedStageRef = { current: null as string | null };
const rf = {
  fitView: vi.fn(),
  getNodes: vi.fn(() => []),
  getViewport: vi.fn(() => ({ x: 0, y: 0, zoom: 1 })),
  setViewport: vi.fn(),
} as unknown as Parameters<typeof useStudioMosaicApplyLayout>[0]['rf'];

const baseOpts: Parameters<typeof useStudioMosaicApplyLayout>[0] = {
  bentoDir: 'LR',
  activeStage: 'run',
  selectedPatternLessonId: null,
  sideSlotForCanvas,
  layoutUnlocked: true,
  maximizedId: null,
  collapsedId: null,
  hiddenIds,
  layoutGen: 0,
  setMaximizedId,
  setCollapsedId,
  setNodes,
  setEdges,
  cellsRef,
  seamsRef,
  partedSeamIdsRef,
  appliedSizeRef,
  appliedAxisRef,
  geometryTouchedRef,
  touchedStageRef,
  nodesInitialized: true,
  rf,
};

describe('useStudioMosaicApplyLayout', () => {
  it('returns a flow wrap ref and applyLayout callback', () => {
    const { result } = renderHook(() => useStudioMosaicApplyLayout(baseOpts));
    expect(result.current.flowWrapRef).toBeTruthy();
    expect(typeof result.current.applyLayout).toBe('function');
    expect(result.current.canvasSize.width).toBeGreaterThan(0);
  });

  it('clears a collapsed widget id that is no longer in the mosaic', () => {
    setCollapsedId.mockClear();
    const { result } = renderHook(() =>
      useStudioMosaicApplyLayout({ ...baseOpts, collapsedId: 'memory' }),
    );

    act(() => {
      result.current.applyLayout(true);
    });

    expect(setCollapsedId).toHaveBeenCalledWith(null);
  });

  describe('state-only layout changes', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    /** Like a browser: a newly observed box with a size is reported once, a frame later. */
    function stubBrowserResizeObserver() {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
        width: 1200,
        height: 800,
      } as DOMRect);
      vi.stubGlobal(
        'ResizeObserver',
        class {
          private connected = true;
          constructor(private readonly report: ResizeObserverCallback) {}
          observe(target: Element) {
            setTimeout(() => {
              if (this.connected) this.report([{ target } as ResizeObserverEntry], this as never);
            });
          }
          unobserve() {}
          disconnect() {
            this.connected = false;
          }
        },
      );
    }

    async function settleFrames() {
      await act(async () => {
        for (let frame = 0; frame < 10; frame += 1) {
          await new Promise((resolve) => setTimeout(resolve, 16));
        }
      });
    }

    it('lays the canvas out again when a panel is maximized', async () => {
      stubBrowserResizeObserver();
      const layoutNodes = vi.fn();
      function Canvas({ maximizedId = null }: { maximizedId?: string | null }) {
        const { flowWrapRef } = useStudioMosaicApplyLayout({
          ...baseOpts,
          maximizedId,
          setNodes: layoutNodes,
        });
        return <div ref={flowWrapRef} />;
      }
      const { rerender } = render(<Canvas />);
      await settleFrames();
      layoutNodes.mockClear();

      rerender(<Canvas maximizedId="workspace" />);
      await settleFrames();

      expect(layoutNodes).toHaveBeenCalled();
      const next = layoutNodes.mock.calls.at(-1)![0] as (previous: Node[]) => Node[];
      expect(next([]).find((node) => node.id === 'workspace')?.data).toMatchObject({
        maximized: true,
      });
    });
  });
});
