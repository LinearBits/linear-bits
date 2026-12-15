import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { FitViewOptions } from '@xyflow/react';
import { isEditableTarget } from '@/lib/utils/keyboard';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { FIT_PADDING } from '../layout/layout';
import { FIT_VIEW_DURATION_MS } from '../ui/canvasTokens';

/** Matches ReactFlow snapGrid={[16, 16]} on CanvasStage. */
const CANVAS_NUDGE_STEP = 16;

/**
 * Widgets whose arrow keys are their own (WAI-ARIA composite patterns). Nudging
 * the selected panel too dragged it across the board while the learner stepped
 * a slider, a tab strip or a menu inside it.
 */
const ARROW_KEY_WIDGETS =
  '[role="slider"], [role="spinbutton"], [role="tablist"], [role="tab"], [role="radiogroup"], [role="radio"], [role="menu"], [role="menubar"], [role="menuitem"], [role="listbox"], [role="option"], [role="grid"], [role="tree"], [data-step-window]';

/**
 * Canvas keyboard shortcuts, extracted from CanvasStage:
 *   Ctrl/⌘+Z undo, Ctrl/⌘+Shift+Z or Ctrl/⌘+Y redo (#82);
 *   plain `z` zoom-to-fit (or zoom-to-selection) (#77); plain `c` focus-canvas;
 *   plain `v` / `h` Select and Hand tools;
 *   arrow keys nudge selected nodes by grid step (Shift = 1px fine nudge) (#35).
 */
export function useCanvasKeyboardShortcuts({
  fitView,
  undo,
  redo,
  toggleFocusCanvas,
  nodesRef,
  setNodes,
  setHandTool,
  enabled = true,
}: {
  /** False while another surface (Ideas board, Tools) owns the keyboard. */
  enabled?: boolean;
  fitView: (options?: FitViewOptions) => void;
  undo: () => void;
  redo: () => void;
  toggleFocusCanvas: () => void;
  nodesRef: MutableRefObject<PanelFlowNode[]>;
  setNodes?: Dispatch<SetStateAction<PanelFlowNode[]>>;
  setHandTool?: (hand: boolean) => void;
}) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      // A dialog open over the board (a panel's animation player, settings)
      // owns the keyboard: `c`, `z`, arrows and undo must not act behind it.
      if (t instanceof Element && t.closest('[aria-modal="true"]')) return;
      const inField = isEditableTarget(t);
      const mod = e.metaKey || e.ctrlKey;
      // Plain-key shortcuts yield to a handler that already took the key, and to Alt chords.
      const plain = !mod && !e.altKey && !e.defaultPrevented && !inField;
      // Inside a field or the code editor Cmd/Ctrl+Z belongs to the text.
      if (mod && !inField && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && !inField && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        redo();
        return;
      }
      if (plain && (e.key === 'z' || e.key === 'Z')) {
        const selected = nodesRef.current.filter((n) => n.selected);
        fitView({
          padding: FIT_PADDING,
          duration: FIT_VIEW_DURATION_MS,
          maxZoom: 1.0,
          ...(selected.length ? { nodes: selected } : {}),
        });
        return;
      }
      if (plain && (e.key === 'c' || e.key === 'C')) {
        e.preventDefault();
        toggleFocusCanvas();
        return;
      }
      if (
        setHandTool &&
        plain &&
        (e.key === 'v' || e.key === 'V' || e.key === 'h' || e.key === 'H')
      ) {
        e.preventDefault();
        setHandTool(e.key === 'h' || e.key === 'H');
        return;
      }
      if (
        setNodes &&
        plain &&
        !(t instanceof Element && t.closest(ARROW_KEY_WIDGETS)) &&
        (e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight')
      ) {
        // A locked panel is pinned: drag, delete and the guides all leave it be.
        // So is one its node holds still (a collapsed dashboard panel).
        const selected = nodesRef.current.filter(
          (n) => n.selected && !n.data?.locked && n.draggable !== false,
        );
        if (!selected.length) return;
        e.preventDefault();
        const step = e.shiftKey ? 1 : CANVAS_NUDGE_STEP;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const ids = new Set(selected.map((n) => n.id));
        setNodes((nds) =>
          nds.map((n) =>
            ids.has(n.id) ? { ...n, position: { x: n.position.x + dx, y: n.position.y + dy } } : n,
          ),
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, fitView, undo, redo, toggleFocusCanvas, nodesRef, setNodes, setHandTool]);
}
