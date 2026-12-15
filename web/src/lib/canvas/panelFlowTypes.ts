import type { Node } from '@xyflow/react';

export type PanelCornerStyle = 'theme' | 'sharp' | 'soft' | 'round';
export type PanelRunState = 'running' | 'paused' | 'stopped';
type PanelSubDocKind = 'whiteboard' | 'collab-code';

export interface PanelNodeStyle {
  opacity?: number;
  fill?: string;
  stroke?: string;
  corners?: PanelCornerStyle;
}

export interface PanelNodeData extends Record<string, unknown> {
  kind: string;
  title: string;
  /** Whole-node minimize: body hidden, height shrunk to the header (transient). */
  collapsed?: boolean;
  /** Height to restore to when un-minimized. */
  fullHeight?: number;
  /** Per-node accent override picked from the toolbar. */
  accent?: string;
  /** `title` was typed by someone, so layout restore keeps it over the built one. */
  customTitle?: boolean;
  /** Chain playback state (Strudel running/paused/stopped). */
  runState?: PanelRunState;
  /** Locked panels cannot be dragged, resized, or removed. */
  locked?: boolean;
  /** When true, panel fills the snapped viewport height instead of auto-sizing to content. */
  snapFill?: boolean;
  /** Problem board piece the user moved: the board keeps saved positions instead of re-docking. */
  freeform?: boolean;
  /** Content-sized panels: cap the measured height at this many pixels (body scrolls past it). */
  fitMaxH?: number;
  /** Render jigsaw connector ports even where mosaic tiles normally hide handles. */
  puzzlePorts?: boolean;
  /**
   * Puzzle-piece chrome: 'tab' bulges a knob out of the flow-source side,
   * 'socket' carves a notch into the flow-target side, so linked studio nodes
   * read as snapped jigsaw pieces.
   */
  puzzleSeam?: 'tab' | 'socket';
  /**
   * Distance (px) along the seam side to the joint center. Linked nodes get the
   * same value so knob and socket face each other across the seam; omitted, the
   * joint sits at the side's midpoint.
   */
  puzzleSeamOffset?: number;
  /**
   * Explicit multi-joint puzzle chrome (e.g. left socket + bottom tab). When set,
   * PanelNode prefers this over singular `puzzleSeam` / `puzzleSeamOffset`.
   */
  puzzleJoints?: {
    side: 'top' | 'right' | 'bottom' | 'left';
    kind: 'tab' | 'socket';
    offset: number;
  }[];
  /** Seam pulled apart: the connector edge shows and the joint rims breathe. */
  puzzleParted?: boolean;
  /** Bumped when the piece snaps home — triggers the dock "pop" animation. */
  puzzlePulse?: number;
  /** Learn Studio bento cells — body only, no panel header chrome. */
  hideHeader?: boolean;
  /** Learn Studio: panel can be hidden from the board via the header ✕ / Delete key. */
  closable?: boolean;
  /** Port axis for guided learning flows. */
  flowAxis?: 'LR' | 'TB';
  /**
   * Deep-link the merged Build panel to a starting mode (Implement / Type-along /
   * Rebuild). Seeded when a legacy `recall` / `reassemble` / `assemble` board or
   * spawn is normalized to `build`. Falls back to the stored/first mode.
   */
  initialBuildMode?: 'implement' | 'type' | 'rebuild';
  /**
   * Explicit dock ordering within a console column. Set when the host drags a
   * panel to reorder it; the tiler sorts each column by this, falling back to
   * template order for panels that were never reordered.
   */
  dockOrder?: number;
  /**
   * The console preset a `dockOrder` was set in. The tiler only honors dockOrder
   * for the matching preset, so a reorder can't leak into a different layout.
   */
  dockPreset?: string;
  /**
   * A console panel the host dragged into another docked column: the id of a
   * card that column holds. The tiler moves this panel into that card's column
   * (same `dockPreset` scoping as `dockOrder`); Tidy / Reset forgets it.
   */
  dockWith?: string;
  /**
   * Width (px, used as a relative weight) of the console column this panel
   * heads, set by dragging a column gutter. Scoped to `dockSpanPreset`; the
   * tiler scales spans to the band, so they survive a window resize.
   */
  dockSpan?: number;
  dockSpanPreset?: string;
  /** Freshly seeded interview-board panel — retiled to the real viewport once, then cleared. */
  interviewSeed?: boolean;
  /** 9 slot indices (0=top-left … 8=bottom-right). Values are child node ids. */
  layoutSlots?: (string | null)[];
  /** Which slot this node occupies when parented (0–8). */
  slotIndex?: number;
  /** Host shows a 3×3 layout frame instead of normal panel body. */
  layoutHost?: boolean;
  /** Per-node appearance overrides (stroke, fill, opacity, corners). */
  style?: PanelNodeStyle;
  /** Persisted sub-document (whiteboard scene or shared editor) for solo/offline. */
  subDoc?: {
    nodeId: string;
    kind: PanelSubDocKind;
    rev: number;
    payload: unknown;
  };
}

export type PanelFlowNode = Node<PanelNodeData, 'panel'>;
