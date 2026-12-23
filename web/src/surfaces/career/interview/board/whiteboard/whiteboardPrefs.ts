import { useEffect, useState, type RefObject } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { IDEA_STROKE_LIMIT, type IdeaNote } from '../ideaBoardDocument';
import {
  SKETCH_INK,
  SKETCH_WIDTH,
  resolveStrokeIndexes,
  singleStrokeBounds,
  type SketchBox,
  type SketchMode,
  type SketchPoint,
  type SketchStroke,
} from '../ideaSketchStrokes';
import type { IdeaBoardApi } from '../useIdeaBoardDocument';
import type { ConnectionPort, ResizeHandle, SystemDesignElement } from '../ideaSystemPrimitives';

export const SKETCH_SIZE = { width: 720, height: 520 };
export const HEADER_HEIGHT = 30;
/** Eraser reach in canvas units (≈3–4 screen px at the default card size). */
export const ERASER_RADIUS = 10;
/** Minimum travel (canvas units) before a new point is recorded. */
export const MIN_STEP = 2;
export const CLEAR_CONFIRM_MS = 4000;
export const EXPORT_PADDING = 24;
export const EXPORT_MAX_EDGE = 1600;
export const EXPORT_BACKGROUND = '#ffffff';
const PREFS_KEY = 'idea-sketch-pen';
export const SKETCH_FULL_NOTICE =
  'This sketch is full — remove a component or shorten its notes first';

type SketchShapeTool = 'rectangle' | 'diamond' | 'ellipse' | 'arrow' | 'line' | 'text';
export type SketchTool = 'select' | SketchMode | 'eraser' | SketchShapeTool;

const VALID_TOOLS = new Set<string>([
  'select',
  'pen',
  'highlight',
  'eraser',
  'rectangle',
  'diamond',
  'ellipse',
  'arrow',
  'line',
  'text',
]);

export type SizeIndex = 0 | 1 | 2;

export interface PenPrefs {
  tool: SketchTool;
  pen: string;
  highlight: string;
  size: SizeIndex;
}

export type Gesture =
  | {
      kind: 'draw';
      pointerId: number;
      start: SketchPoint;
      points: SketchPoint[];
      style: Omit<SketchStroke, 'points'>;
    }
  | { kind: 'erase'; pointerId: number; last: SketchPoint; hits: Map<number, string> }
  | {
      kind: 'stroke-move';
      pointerId: number;
      start: SketchPoint;
      indices: number[];
      dx: number;
      dy: number;
      moved: boolean;
    }
  | {
      kind: 'stroke-resize';
      pointerId: number;
      handle: ResizeHandle;
      start: SketchPoint;
      origBox: SketchBox;
      currentBox: SketchBox;
      indices: number[];
      moved: boolean;
    }
  | {
      kind: 'marquee';
      pointerId: number;
      start: SketchPoint;
      current: SketchPoint;
    };

export const SKETCH_PEN_COLORS = [
  { color: SKETCH_INK, label: 'Ink' },
  { color: '#2563eb', label: 'Blue' },
  { color: '#dc2626', label: 'Red' },
  { color: '#16a34a', label: 'Green' },
  { color: '#ea580c', label: 'Orange' },
  { color: '#7c3aed', label: 'Purple' },
] as const;

export const SKETCH_HIGHLIGHT_COLORS = [
  { color: '#facc15', label: 'Yellow' },
  { color: '#4ade80', label: 'Green' },
  { color: '#f472b6', label: 'Pink' },
  { color: '#60a5fa', label: 'Blue' },
  { color: '#fb923c', label: 'Orange' },
] as const;

/** Stroke widths in canvas units: small / medium / large. */
export const SKETCH_SIZES: Record<SketchMode, readonly [number, number, number]> = {
  pen: [4, 8, 14],
  highlight: [18, 28, 42],
};

export const SIZE_LABELS = ['Small', 'Medium', 'Large'] as const;

export const DEFAULT_PREFS: PenPrefs = {
  tool: 'pen',
  pen: SKETCH_INK,
  highlight: '#facc15',
  size: 1,
};

interface WhiteboardPrefsStore {
  sessionPrefs: PenPrefs | null;
  myStrokes: Map<string, string[]>;
  armedClear: { id: string; until: number } | null;
}

const WHITEBOARD_PREFS_TOKEN = createRuntimeToken<WhiteboardPrefsStore>('career/whiteboard-prefs');

function prefsStoreOf(runtime: AppRuntime): WhiteboardPrefsStore {
  return runtime.get(WHITEBOARD_PREFS_TOKEN, (rt) => {
    const store: WhiteboardPrefsStore = {
      sessionPrefs: null,
      myStrokes: new Map(),
      armedClear: null,
    };
    rt.onAccountReset(() => {
      store.sessionPrefs = null;
      store.myStrokes.clear();
      store.armedClear = null;
    });
    return store;
  });
}

function readPrefsFromStorage(): PenPrefs {
  let stored: Partial<PenPrefs> = {};
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (raw) stored = JSON.parse(raw) as Partial<PenPrefs>;
  } catch {
    stored = {};
  }
  return {
    tool: VALID_TOOLS.has(stored.tool ?? '') ? (stored.tool as SketchTool) : 'pen',
    pen: SKETCH_PEN_COLORS.some((option) => option.color === stored.pen)
      ? stored.pen!
      : DEFAULT_PREFS.pen,
    highlight: SKETCH_HIGHLIGHT_COLORS.some((option) => option.color === stored.highlight)
      ? stored.highlight!
      : DEFAULT_PREFS.highlight,
    size: stored.size === 0 || stored.size === 2 ? stored.size : 1,
  };
}

/** Reads the local user's pen tool, color, and size preferences from session or storage. */
export function readPrefs(runtime: AppRuntime = currentAppRuntime()): PenPrefs {
  const store = prefsStoreOf(runtime);
  store.sessionPrefs ??= readPrefsFromStorage();
  return store.sessionPrefs;
}

/** The card's default pen colour, when it names one of the pen colours. */
export function cardPenColor(note: Pick<IdeaNote, 'meta'>): string | null {
  const color = note.meta.penColor;
  return typeof color === 'string' && SKETCH_PEN_COLORS.some((option) => option.color === color)
    ? color
    : null;
}

/** Reads the card's configured default pen size index (`0 | 1 | 2`), if any. */
export function cardPenSize(note: Pick<IdeaNote, 'meta'>): SizeIndex | null {
  const size = note.meta.penSize;
  return size === 0 || size === 1 || size === 2 ? size : null;
}

/** Personal prefs with the card's defaults laid over them (the pen picks up its colour). */
export function seededPenPrefs(prefs: PenPrefs, note: Pick<IdeaNote, 'meta'>): PenPrefs {
  const pen = cardPenColor(note);
  const size = cardPenSize(note);
  if (pen === null && size === null) return prefs;
  return {
    ...prefs,
    ...(pen !== null ? { pen, tool: prefs.tool === 'highlight' ? 'pen' : prefs.tool } : {}),
    ...(size !== null ? { size } : {}),
  };
}

/** Persists pen preferences for the current session and browser localStorage. */
export function savePrefs(prefs: PenPrefs, runtime: AppRuntime = currentAppRuntime()): void {
  if (runtime) prefsStoreOf(runtime).sessionPrefs = prefs;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* private mode: the session copy still works */
  }
}

/** Records a stroke drawn by this client so local undo/clear only affects own marks. */
export function rememberStroke(
  noteId: string,
  stroke: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const { myStrokes } = prefsStoreOf(runtime);
  const mine = myStrokes.get(noteId) ?? [];
  mine.push(stroke);
  if (mine.length > IDEA_STROKE_LIMIT) mine.shift();
  myStrokes.set(noteId, mine);
}

/** Index of the newest stroke this client drew on the card that still exists, or -1. */
export function myLastStrokeIndex(
  noteId: string,
  strokes: readonly string[],
  runtime: AppRuntime = currentAppRuntime(),
): number {
  const mine = prefsStoreOf(runtime).myStrokes.get(noteId);
  if (!mine) return -1;
  for (let index = mine.length - 1; index >= 0; index--) {
    const at = strokes.lastIndexOf(mine[index]!);
    if (at >= 0) return at;
  }
  return -1;
}

/** Undoes only the most recent stroke drawn by this client on `note`. */
export function undoMyStroke(
  note: IdeaNote,
  board: IdeaBoardApi,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  const mine = prefsStoreOf(runtime).myStrokes.get(note.id);
  while (mine?.length) {
    const at = note.strokes.lastIndexOf(mine.pop()!);
    if (at < 0) continue;
    board.checkpoint();
    board.removeStrokes(note.id, [at]);
    return true;
  }
  return false;
}

/**
 * Remove every stroke this client drew that is still on the card (strokes carry
 * no author, so "mine" is what this tab drew); returns how many went.
 */
export function clearMyStrokes(
  note: IdeaNote,
  board: IdeaBoardApi,
  runtime: AppRuntime = currentAppRuntime(),
): number {
  const mine = prefsStoreOf(runtime).myStrokes.get(note.id);
  if (!mine?.length) return 0;
  const indexes = resolveStrokeIndexes(
    note.strokes,
    mine.map((value) => ({ index: -1, value })),
  );
  if (!indexes.length) return 0;
  board.checkpoint();
  board.removeStrokes(note.id, indexes);
  return indexes.length;
}

/** True when a recent clear confirmation click is still armed for `noteId`. */
export function clearArmed(noteId: string, runtime: AppRuntime = currentAppRuntime()): boolean {
  const { armedClear } = prefsStoreOf(runtime);
  return !!armedClear && armedClear.id === noteId && Date.now() < armedClear.until;
}

/** First call arms, a second call within the window clears. */
export function requestClear(
  note: IdeaNote,
  board: IdeaBoardApi,
  runtime: AppRuntime = currentAppRuntime(),
): 'armed' | 'cleared' {
  const store = prefsStoreOf(runtime);
  if (clearArmed(note.id, runtime)) {
    store.armedClear = null;
    board.checkpoint();
    board.clearStrokes(note.id);
    store.myStrokes.delete(note.id);
    return 'cleared';
  }
  store.armedClear = { id: note.id, until: Date.now() + CLEAR_CONFIRM_MS };
  return 'armed';
}

/** Tracks live container width/height of the sketch canvas element. */
export function useCanvasSize(
  ref: RefObject<HTMLElement | null>,
): { width: number; height: number } | null {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (width > 0 && height > 0) {
        setSize((current) =>
          current && current.width === width && current.height === height
            ? current
            : { width, height },
        );
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/** Maps a pointer client coordinate inside `rect` to virtual `1000`-wide canvas space. */
export function pointFrom(rect: DOMRect, event: { clientX: number; clientY: number }): SketchPoint {
  const scale = rect.width > 0 ? SKETCH_WIDTH / rect.width : 1;
  return [
    Math.round((event.clientX - rect.left) * scale),
    Math.round((event.clientY - rect.top) * scale),
  ];
}

/** Resolves the virtual-canvas anchor point of a named port on a system element. */
export function portCoordinates(elem: SystemDesignElement, port: ConnectionPort): SketchPoint {
  switch (port) {
    case 'top':
      return [Math.round(elem.x + elem.width / 2), Math.round(elem.y)];
    case 'right':
      return [Math.round(elem.x + elem.width), Math.round(elem.y + elem.height / 2)];
    case 'bottom':
      return [Math.round(elem.x + elem.width / 2), Math.round(elem.y + elem.height)];
    case 'left':
      return [Math.round(elem.x), Math.round(elem.y + elem.height / 2)];
  }
}

/** Computes the union bounding box around a subset of selected strokes. */
export function combinedStrokesBounds(
  strokes: readonly (SketchStroke | null)[],
  indices: ReadonlySet<number>,
): SketchBox | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const idx of indices) {
    const stroke = strokes[idx];
    if (!stroke) continue;
    const b = singleStrokeBounds(stroke);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
  }
  if (!Number.isFinite(minX)) return null;
  return {
    x: minX,
    y: minY,
    width: Math.max(8, maxX - minX),
    height: Math.max(8, maxY - minY),
  };
}

const MIN_ELEMENT_WIDTH = 60;
const MIN_ELEMENT_HEIGHT = 40;
const MIN_STROKE_RESIZE_BOX = 16;

/** Clamps an element resize handle drag (`nw`/`ne`/`sw`/`se`) within `[0..SKETCH_WIDTH, 0..viewHeight]`. */
export function computeElementResizeBox(
  orig: SketchBox,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  viewHeight: number,
): SketchBox {
  let x = orig.x;
  let y = orig.y;
  let width = orig.width;
  let height = orig.height;

  if (handle === 'se') {
    width = Math.max(MIN_ELEMENT_WIDTH, Math.min(SKETCH_WIDTH - orig.x, orig.width + dx));
    height = Math.max(MIN_ELEMENT_HEIGHT, Math.min(viewHeight - orig.y, orig.height + dy));
  } else if (handle === 'sw') {
    const right = orig.x + orig.width;
    x = Math.max(0, Math.min(right - MIN_ELEMENT_WIDTH, orig.x + dx));
    width = right - x;
    height = Math.max(MIN_ELEMENT_HEIGHT, Math.min(viewHeight - orig.y, orig.height + dy));
  } else if (handle === 'ne') {
    const bottom = orig.y + orig.height;
    y = Math.max(0, Math.min(bottom - MIN_ELEMENT_HEIGHT, orig.y + dy));
    height = bottom - y;
    width = Math.max(MIN_ELEMENT_WIDTH, Math.min(SKETCH_WIDTH - orig.x, orig.width + dx));
  } else if (handle === 'nw') {
    const right = orig.x + orig.width;
    const bottom = orig.y + orig.height;
    x = Math.max(0, Math.min(right - MIN_ELEMENT_WIDTH, orig.x + dx));
    y = Math.max(0, Math.min(bottom - MIN_ELEMENT_HEIGHT, orig.y + dy));
    width = right - x;
    height = bottom - y;
  }

  return { x, y, width, height };
}

/** Computes a stroke selection bounding box after dragging a corner resize handle. */
export function computeStrokeResizeBounds(
  origBox: SketchBox,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  minBox = MIN_STROKE_RESIZE_BOX,
): SketchBox {
  let x = origBox.x;
  let y = origBox.y;
  let width = origBox.width;
  let height = origBox.height;

  if (handle === 'se') {
    width = Math.max(minBox, origBox.width + dx);
    height = Math.max(minBox, origBox.height + dy);
  } else if (handle === 'sw') {
    const right = origBox.x + origBox.width;
    x = Math.min(right - minBox, origBox.x + dx);
    width = right - x;
    height = Math.max(minBox, origBox.height + dy);
  } else if (handle === 'ne') {
    const bottom = origBox.y + origBox.height;
    y = Math.min(bottom - minBox, origBox.y + dy);
    height = bottom - y;
    width = Math.max(minBox, origBox.width + dx);
  } else if (handle === 'nw') {
    const right = origBox.x + origBox.width;
    const bottom = origBox.y + origBox.height;
    x = Math.min(right - minBox, origBox.x + dx);
    y = Math.min(bottom - minBox, origBox.y + dy);
    width = right - x;
    height = bottom - y;
  }

  return { x, y, width, height };
}

/** Snaps a dragged element against peer centers/edges and collects active alignment guides. */
export function computeElementDragSnap(
  elements: readonly SystemDesignElement[],
  movingId: string,
  rawX: number,
  rawY: number,
  width: number,
  height: number,
  options: { tolerance: number; matchTrailingEdges: boolean },
): { x: number; y: number; vertical: number[]; horizontal: number[] } {
  let x = rawX;
  let y = rawY;
  const vertical: number[] = [];
  const horizontal: number[] = [];
  const { tolerance, matchTrailingEdges } = options;

  for (const other of elements) {
    if (other.id === movingId || other.type === 'zone-box') continue;
    const otherCenterX = Math.round(other.x + other.width / 2);
    const otherCenterY = Math.round(other.y + other.height / 2);
    const myCenterX = Math.round(x + width / 2);
    const myCenterY = Math.round(y + height / 2);

    if (Math.abs(x - other.x) <= tolerance) {
      x = other.x;
      vertical.push(other.x);
    } else if (Math.abs(myCenterX - otherCenterX) <= tolerance) {
      x = Math.round(otherCenterX - width / 2);
      vertical.push(otherCenterX);
    } else if (matchTrailingEdges && Math.abs(x + width - (other.x + other.width)) <= tolerance) {
      x = other.x + other.width - width;
      vertical.push(other.x + other.width);
    }

    if (Math.abs(y - other.y) <= tolerance) {
      y = other.y;
      horizontal.push(other.y);
    } else if (Math.abs(myCenterY - otherCenterY) <= tolerance) {
      y = Math.round(otherCenterY - height / 2);
      horizontal.push(otherCenterY);
    } else if (matchTrailingEdges && Math.abs(y + height - (other.y + other.height)) <= tolerance) {
      y = other.y + other.height - height;
      horizontal.push(other.y + other.height);
    }
  }

  return { x, y, vertical, horizontal };
}
