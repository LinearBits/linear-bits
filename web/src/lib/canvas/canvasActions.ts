import { createContext, useContext } from 'react';
import type { LayoutVisualizeOptions } from './layoutPrefs';

/** Zoom/focus helpers for canvas panels (practice flow, etc.). */
export interface CanvasActions {
  readonly focusPanel: (id: string) => void;
  /** Focus the next panel in the mode wire chain; adds the panel if it was removed. */
  readonly advancePractice: (fromId: string) => void;
  /** Jump to the last view in the Learn Studio arc (optional — Learn mode only). */
  readonly advancePracticeAll?: () => void;
  /** Spawn a panel wired to `fromId`, or focus it if already present. */
  readonly spawnConnectedPanel: (panelId: string, fromId: string) => void;
  /** Current visualize layout options (viewport + preset) for incremental re-layout. */
  readonly layoutVisualizeOptions: () => LayoutVisualizeOptions;
  /** Learn Studio: expand a mosaic panel to the full content band (optional). */
  readonly toggleMaximizePanel?: (id: string) => void;
  /** Learn Studio: expand a mosaic panel without toggling off if already maximized. */
  readonly maximizePanel?: (id: string) => void;
  /** Learn Studio: restore the mosaic grid after a panel was maximized. */
  readonly restoreMaximizedPanel?: () => void;
  /** Learn Studio: collapse a mosaic panel to an icon rail (optional). */
  readonly toggleCollapsePanel?: (id: string) => void;
  /** Learn Studio: unlock/lock mosaic drag+resize (optional). */
  readonly toggleLayoutLock?: () => void;
  /** Learn Studio: hide a mosaic panel from the board (restorable from the tray). */
  readonly hidePanel?: (id: string) => void;
  /** Expand/collapse a pattern lesson inline under Pattern chips in the problem aside. */
  readonly openPatternLesson?: (patternId: string | null) => void;
  /**
   * False on a read-only seat (a collaboration viewer, a read-only embed): panel
   * chrome that writes the shared graph hides or disables itself. Unset = may edit.
   */
  readonly canModifyCanvas?: boolean;
}

const ActionsCtx = createContext<CanvasActions | null>(null);

export const CanvasActionsContext = ActionsCtx;

const EMPTY_VISUALIZE_OPTIONS: Readonly<LayoutVisualizeOptions> = Object.freeze({});
export const DEFAULT_LAYOUT_VISUALIZE_OPTIONS = (): LayoutVisualizeOptions =>
  EMPTY_VISUALIZE_OPTIONS;

export function useCanvasActions(): CanvasActions {
  const c = useContext(ActionsCtx);
  if (!c) throw new Error('useCanvasActions must be used inside a CanvasActionsProvider');
  return c;
}

/** Safe when docks render outside a problem canvas (browse / reading). */
export function useCanvasActionsOptional(): CanvasActions | null {
  return useContext(ActionsCtx);
}

/** Whether this seat may write the canvas graph; true outside a canvas that says otherwise. */
export function useCanModifyCanvas(): boolean {
  return useContext(ActionsCtx)?.canModifyCanvas ?? true;
}
