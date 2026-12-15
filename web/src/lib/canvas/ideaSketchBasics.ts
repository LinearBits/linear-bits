/**
 * The sketch canvas's shared constants and pure helpers. A leaf so the stroke
 * codec, the system primitives and the board document can all use them without
 * importing each other in a loop; `ideaSketchStrokes` re-exports every name.
 */

export const SKETCH_WIDTH = 1000;

/** Virtual canvas height for a canvas of `width`×`height` pixels. */
export function sketchViewHeight(width: number, height: number): number {
  if (!(width > 0) || !(height > 0)) return Math.round(SKETCH_WIDTH * 0.6);
  return Math.max(1, Math.round((SKETCH_WIDTH * height) / width));
}

/**
 * Generates an immutable content signature for a stroke to avoid index-based desync.
 * Uses a 32-bit DJB2 hash combined with a 16-character content prefix.
 */
export function computeStrokeSignature(strokeText: string): string {
  let hash = 5381;
  for (let i = 0; i < strokeText.length; i++) {
    hash = (hash * 33) ^ strokeText.charCodeAt(i);
  }
  return `sig-${(hash >>> 0).toString(16)}-${strokeText.slice(0, 16)}`;
}

export interface SketchBox {
  x: number;
  y: number;
  width: number;
  height: number;
}
