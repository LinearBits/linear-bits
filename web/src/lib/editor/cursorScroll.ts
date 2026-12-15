import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

/** Keep this many lines of air between the caret and the top/bottom viewport edge. */
export const CURSOR_SCROLL_LINES = 3;

/** Keep this many character-widths of air between the caret and the left/right edge. */
export const CURSOR_SCROLL_COLS = 4;

/** Default studio chrome: ~12px font × 1.5 line-height. */
const DEFAULT_FONT_PX = 12;
const DEFAULT_LINE_HEIGHT = 1.5;

export interface CursorScrollOpts {
  /** Font size in px (used for horizontal char-width estimate). */
  fontPx?: number;
  /** Line height multiplier (used with fontPx for vertical line step). */
  lineHeight?: number;
}

/** Pixel margins derived from font metrics — shared by the extension and tests. */
export function cursorScrollMargins(opts: CursorScrollOpts = {}): { x: number; y: number } {
  const fontPx = opts.fontPx ?? DEFAULT_FONT_PX;
  const lineHeight = opts.lineHeight ?? DEFAULT_LINE_HEIGHT;
  const linePx = fontPx * lineHeight;
  // Monospace advance is ~0.6em; keep a few columns off each horizontal edge.
  const charPx = Math.max(6, Math.round(fontPx * 0.6));
  return {
    y: Math.max(5, Math.round(linePx * CURSOR_SCROLL_LINES)),
    x: Math.max(5, charPx * CURSOR_SCROLL_COLS),
  };
}

/**
 * Pixel margins used by CodeMirror when scrolling the caret into view.
 * Without this, typing near an edge keeps the caret glued there and the
 * document crawls a pixel/line at a time — bad for tall files and long lines.
 */
export function cursorScrollMarginExtension(opts: CursorScrollOpts = {}): Extension {
  return EditorView.cursorScrollMargin.of(cursorScrollMargins(opts));
}
