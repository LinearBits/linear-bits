import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNodesInitialized, useNodesState, useReactFlow, type Node } from '@xyflow/react';
import {
  buildStudioLayout,
  computeResponsiveStudioMetrics,
  defaultResponsiveStudioMetrics,
} from '../layout/studioLayout';
import { STUDIO_REFERENCE_VIEWPORT_W, resolveStudioChrome } from '../layout/studioFit';
import { computeMazeFillCellSize, MAZE_NODE_CHROME } from '../layout/mazeMetrics';
import type { MazeGrid } from '../../engine/vimMotions';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';

const RESIZE_DEBOUNCE_MS = 100;

function readContainerSize(el: HTMLElement | null): { w: number; h: number } {
  if (!el) return { w: 0, h: 0 };
  return { w: el.clientWidth, h: el.clientHeight };
}

function readViewportWidth(): number {
  return typeof window !== 'undefined' ? window.innerWidth : STUDIO_REFERENCE_VIEWPORT_W;
}

function buildInitialLayout() {
  const metrics = defaultResponsiveStudioMetrics();
  return buildStudioLayout({ mazeW: metrics.mazeW, mazeH: metrics.mazeH });
}

export function useStudioLayout(grid: MazeGrid, containerRef: React.RefObject<HTMLElement | null>) {
  const [containerSize, setContainerSize] = useState(() => readContainerSize(containerRef.current));
  const [viewportWidth, setViewportWidth] = useState(readViewportWidth);
  const initialNodes = useMemo(() => buildInitialLayout(), []);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(initialNodes);
  const { setViewport } = useReactFlow();
  const nodesInitialized = useNodesInitialized();

  const chrome = useMemo(() => resolveStudioChrome(viewportWidth), [viewportWidth]);

  const layoutMetrics = useMemo(() => {
    const { w, h } = containerSize;
    if (w > 0 && h > 0) {
      return computeResponsiveStudioMetrics(w, h, viewportWidth);
    }
    return defaultResponsiveStudioMetrics();
  }, [containerSize, viewportWidth]);

  const cellSize = useMemo(() => {
    const mazeInnerW = layoutMetrics.mazeW - MAZE_NODE_CHROME.padX;
    const mazeInnerH =
      layoutMetrics.mazeH -
      MAZE_NODE_CHROME.padTop -
      MAZE_NODE_CHROME.title -
      MAZE_NODE_CHROME.padBottom;
    return computeMazeFillCellSize(grid, mazeInnerW, mazeInnerH);
  }, [grid, layoutMetrics]);

  const layoutKey = `${layoutMetrics.availW}x${layoutMetrics.availH}:${cellSize}:${viewportWidth}`;

  const snapViewport = useCallback(async () => {
    await setViewport({ x: chrome.x, y: chrome.top, zoom: 1 }, { duration: 0 });
  }, [chrome.x, chrome.top, setViewport]);

  useEffect(() => {
    setNodes(buildStudioLayout({ mazeW: layoutMetrics.mazeW, mazeH: layoutMetrics.mazeH }));
  }, [layoutKey, layoutMetrics, setNodes]);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    const frame = createAnimationFrameScheduler(onResize);
    window.addEventListener('resize', frame.schedule);
    return () => {
      window.removeEventListener('resize', frame.schedule);
      frame.cancel();
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let timer: ReturnType<typeof setTimeout>;
    const updateSize = (width: number, height: number) => {
      setContainerSize((prev) => {
        if (prev.w === width && prev.h === height) return prev;
        return { w: width, h: height };
      });
    };
    const initialFrame = createAnimationFrameScheduler(() => {
      updateSize(el.clientWidth, el.clientHeight);
    });

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        updateSize(Math.round(entry.contentRect.width), Math.round(entry.contentRect.height));
      }, RESIZE_DEBOUNCE_MS);
    });

    ro.observe(el);
    initialFrame.schedule();

    return () => {
      clearTimeout(timer);
      ro.disconnect();
      initialFrame.cancel();
    };
  }, [containerRef]);

  useEffect(() => {
    if (!nodesInitialized || !nodes.length) return;

    const id = requestAnimationFrame(() => void snapViewport());
    return () => cancelAnimationFrame(id);
  }, [nodesInitialized, layoutKey, nodes.length, snapViewport]);

  return { nodes, onNodesChange, cellSize };
}
