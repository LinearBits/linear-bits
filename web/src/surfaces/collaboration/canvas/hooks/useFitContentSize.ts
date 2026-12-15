import { useLayoutEffect, useRef } from 'react';
import { useBoard } from '@/surfaces/collaboration/board';
import { useWorkspaceNavigation } from '@/store/workspace';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { layoutVisualizeCanvas } from '../layout/layout';
import { clearMeasuredHeight, setMeasuredHeight } from '@/core/measuredCache';
import { useCanvasActions } from '../CanvasContext';

/** Sync React Flow node height from DOM measurement; width is layout/user controlled. */
export function useFitContentSize(
  id: string,
  kind: string,
  collapsed: boolean,
  enabled: boolean,
  maxH?: number,
) {
  const panelRef = useRef<HTMLDivElement>(null);
  const { setNodes } = useBoard();
  const { mode } = useWorkspaceNavigation();
  const { layoutVisualizeOptions } = useCanvasActions();

  useLayoutEffect(() => {
    if (collapsed || !enabled) return;
    const el = panelRef.current;
    if (!el) return;
    let latestMeasuredH: number | null = null;
    const sync = () => {
      const measuredH = latestMeasuredH ?? Math.ceil(Math.max(el.scrollHeight, el.offsetHeight));
      latestMeasuredH = null;
      const h = maxH != null ? Math.min(measuredH, maxH) : measuredH;
      setMeasuredHeight(id, h);
      setNodes((nds) => {
        let changed = false;
        const mapped = nds.map((n) => {
          if (n.id !== id) return n;
          const curH = n.height ?? 0;
          const heightOk = Math.abs(curH - h) < 2;
          if (heightOk) return n;
          changed = true;
          return { ...n, height: h };
        });
        if (!changed) return nds;
        if (mode === 'visualize' && kind === 'workbench') {
          return layoutVisualizeCanvas(mapped as PanelFlowNode[], layoutVisualizeOptions());
        }
        return mapped;
      });
    };
    // The disposed guard matters for snap/tile: disconnect() doesn't cancel an
    // already-scheduled rAF, and a stale sync would overwrite the explicit
    // height the tiler just set.
    let disposed = false;
    let frame = 0;
    const schedule = (measured?: number) => {
      if (measured != null) latestMeasuredH = measured;
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!disposed) sync();
      });
    };
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        const boxH = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
        if (boxH > 0) {
          schedule(Math.ceil(boxH));
          return;
        }
      }
      schedule();
    });
    ro.observe(el);
    schedule();
    return () => {
      disposed = true;
      ro.disconnect();
      cancelAnimationFrame(frame);
      // The cache is module-level and keyed by node id; without this, every
      // removed or re-created panel left a stale height behind for align/tidy.
      clearMeasuredHeight(id);
    };
  }, [collapsed, enabled, id, kind, layoutVisualizeOptions, maxH, mode, setNodes]);

  return panelRef;
}
