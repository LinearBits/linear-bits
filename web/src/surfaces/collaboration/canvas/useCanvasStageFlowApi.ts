import { useCallback, type RefObject } from 'react';
import { useReactFlow, type FitViewOptions } from '@xyflow/react';

/**
 * ReactFlow's viewport commands resolve once the pan/zoom transition ends.
 * Nothing on the stage awaits that, and every hook downstream types these props
 * as void-returning, so hand them wrappers rather than leaking the promise.
 * Memoised because downstream effects list them as dependencies — a fresh
 * identity each render would re-fire those effects.
 */
export function useCanvasStageFlowApi(wrapperRef: RefObject<HTMLDivElement | null>) {
  const {
    fitView: fitViewAsync,
    screenToFlowPosition,
    setCenter: setCenterAsync,
    setViewport: setViewportAsync,
  } = useReactFlow();
  const fitView = useCallback(
    (options?: FitViewOptions) => {
      void fitViewAsync(options);
    },
    [fitViewAsync],
  );
  const setCenter = useCallback(
    (x: number, y: number, options?: { duration?: number }) => {
      void setCenterAsync(x, y, options);
    },
    [setCenterAsync],
  );
  const setViewport = useCallback(
    (viewport: { x: number; y: number; zoom: number }, options?: { duration?: number }) => {
      void setViewportAsync(viewport, options);
    },
    [setViewportAsync],
  );
  const viewportSize = useCallback(() => {
    const r = wrapperRef.current?.getBoundingClientRect();
    return r ? { width: r.width, height: r.height } : { width: 800, height: 600 };
  }, [wrapperRef]);

  return { fitView, setCenter, setViewport, screenToFlowPosition, viewportSize };
}
