import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import type { SketchPoint, SketchStroke } from '../ideaSketchStrokes';
import type { SystemDesignElement } from '../ideaSystemPrimitives';

export interface CollaboratorPointer {
  readonly pointer?: {
    readonly x: number;
    readonly y: number;
    readonly tool?: 'pointer' | 'laser';
  };
  readonly username?: string;
  readonly color?: { readonly background: string; readonly stroke: string };
}

/** Edits under one key (typing into a node's notes) this close together undo as one step. */
export const UNDO_COALESCE_MS = 1000;

export type NativeGesture =
  | {
      kind: 'draw';
      pointerId: number;
      start: SketchPoint;
      points: SketchPoint[];
      style: Omit<SketchStroke, 'points'>;
    }
  | { kind: 'erase'; pointerId: number; last: SketchPoint; hits: Map<number, string> }
  | {
      kind: 'move-stroke';
      pointerId: number;
      strokeIndex: number;
      /** The stroke as stored, to find it again if a peer's edit shifts the list. */
      origRaw: string;
      startPoint: SketchPoint;
      origStroke: SketchStroke;
      /** Where the last pointer move put it: pointer-up may land before a render. */
      latest: SketchStroke | null;
      moved: boolean;
    }
  | {
      kind: 'select-box';
      pointerId: number;
      start: SketchPoint;
      current: SketchPoint;
    };

export function whiteboardPayload(
  strokes: string[],
  sysElements: SystemDesignElement[],
): WhiteboardPayload {
  return {
    strokes,
    sysElements,
    elements: [],
    appState: { strokes, sysElements },
    files: {},
  };
}

export type WhiteboardLists = { strokes: string[]; sysElements: SystemDesignElement[] };

function countStrokes(strokes: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const stroke of strokes) counts.set(stroke, (counts.get(stroke) ?? 0) + 1);
  return counts;
}

/** Take up to `counts` copies of each stroke out of `strokes` (consuming `counts`). */
function withoutCopies(strokes: readonly string[], counts: Map<string, number>): string[] {
  return strokes.filter((stroke) => {
    const left = counts.get(stroke) ?? 0;
    if (left > 0) counts.set(stroke, left - 1);
    return left === 0;
  });
}

/**
 * Applies a remote revision without dropping edits still waiting in the
 * debounce: what the pending payload added or changed relative to the last
 * remote base is replayed on top of the new remote state, and what it removed
 * stays removed. Strokes are counted, not set-matched: two identical strokes
 * (a shape stamped twice) are two strokes.
 */
export function mergePendingWhiteboard(
  base: WhiteboardLists,
  pending: WhiteboardLists,
  remote: WhiteboardLists,
): WhiteboardLists {
  const baseCounts = countStrokes(base.strokes);
  const pendingCounts = countStrokes(pending.strokes);
  const remoteCounts = countStrokes(remote.strokes);
  const erased = new Map<string, number>();
  for (const [stroke, count] of baseCounts) {
    const gone = count - (pendingCounts.get(stroke) ?? 0);
    if (gone > 0) erased.set(stroke, gone);
  }
  // Copies pending drew beyond the base, less any the remote already carries.
  const toAdd = new Map<string, number>();
  for (const [stroke, count] of pendingCounts) {
    const inBase = baseCounts.get(stroke) ?? 0;
    const more = count - inBase - Math.max(0, (remoteCounts.get(stroke) ?? 0) - inBase);
    if (more > 0) toAdd.set(stroke, more);
  }
  const added = pending.strokes.filter((stroke) => {
    const left = toAdd.get(stroke) ?? 0;
    if (left > 0) toAdd.set(stroke, left - 1);
    return left > 0;
  });
  const strokes = [...withoutCopies(remote.strokes, erased), ...added];

  const baseById = new Map(base.sysElements.map((el) => [el.id, JSON.stringify(el)]));
  const pendingIds = new Set(pending.sysElements.map((el) => el.id));
  const deleted = new Set([...baseById.keys()].filter((id) => !pendingIds.has(id)));
  const changed = new Map(
    pending.sysElements
      .filter((el) => baseById.get(el.id) !== JSON.stringify(el))
      .map((el) => [el.id, el]),
  );
  const remoteIds = new Set(remote.sysElements.map((el) => el.id));
  const sysElements = [
    ...remote.sysElements.filter((el) => !deleted.has(el.id)).map((el) => changed.get(el.id) ?? el),
    ...[...changed.values()].filter((el) => !remoteIds.has(el.id)),
  ];
  return { strokes, sysElements };
}

/**
 * One undoable edit, kept as what to put back rather than as the whole old
 * board: undo applies it to the board as it is now, so a peer's strokes and
 * nodes added since stay, and what a peer erased since stays erased.
 */
export interface WhiteboardUndoStep {
  /** Strokes the edit drew (undo takes one copy of each back out). */
  added: string[];
  /** Strokes the edit removed, at their old places (undo puts them back). */
  removed: { index: number; stroke: string }[];
  /** Nodes the edit touched, as they were before it (null: the edit added it). */
  elements: { id: string; index: number; before: SystemDesignElement | null }[];
  /** Edits under the same key in quick succession (typing) share one step. */
  key: string | null;
  at: number;
}

export function whiteboardUndoStep(
  before: WhiteboardLists,
  after: WhiteboardLists,
): Pick<WhiteboardUndoStep, 'added' | 'removed' | 'elements'> | null {
  const left = countStrokes(after.strokes);
  const removed: WhiteboardUndoStep['removed'] = [];
  before.strokes.forEach((stroke, index) => {
    const count = left.get(stroke) ?? 0;
    if (count > 0) left.set(stroke, count - 1);
    else removed.push({ index, stroke });
  });
  const added = after.strokes.filter((stroke) => {
    const count = left.get(stroke) ?? 0;
    if (count > 0) left.set(stroke, count - 1);
    return count > 0;
  });
  const afterById = new Map(after.sysElements.map((el) => [el.id, el]));
  const beforeIds = new Set<string>();
  const elements: WhiteboardUndoStep['elements'] = [];
  before.sysElements.forEach((el, index) => {
    beforeIds.add(el.id);
    const next = afterById.get(el.id);
    if (next !== el && (!next || JSON.stringify(next) !== JSON.stringify(el)))
      elements.push({ id: el.id, index, before: el });
  });
  for (const el of after.sysElements)
    if (!beforeIds.has(el.id)) elements.push({ id: el.id, index: -1, before: null });
  return added.length || removed.length || elements.length ? { added, removed, elements } : null;
}

export function undoWhiteboardStep(
  current: WhiteboardLists,
  step: WhiteboardUndoStep,
): WhiteboardLists {
  const strokes = [...current.strokes];
  for (const stroke of step.added) {
    const at = strokes.lastIndexOf(stroke);
    if (at >= 0) strokes.splice(at, 1);
  }
  for (const { index, stroke } of step.removed)
    strokes.splice(Math.min(index, strokes.length), 0, stroke);
  const sysElements = [...current.sysElements];
  for (const { id, index, before } of step.elements) {
    const at = sysElements.findIndex((el) => el.id === id);
    if (!before) {
      if (at >= 0) sysElements.splice(at, 1);
    } else if (at >= 0) {
      sysElements[at] = before;
    } else {
      sysElements.splice(Math.min(index, sysElements.length), 0, before);
    }
  }
  return { strokes, sysElements };
}

/**
 * Whether a window keydown belongs to this surface: typed inside it, or typed
 * with nothing focused while it holds focus (or, for harmless tool switches,
 * while nothing holds focus and it was the last surface pressed). Fields and
 * other widgets keep their keys.
 */
export function isSurfaceKeyTarget(
  root: HTMLElement | null,
  target: EventTarget | null,
  allowUnfocused = false,
): boolean {
  if (!root || typeof document === 'undefined') return false;
  const unfocusedTarget =
    !(target instanceof Node) || target === document || target === document.body;
  if (unfocusedTarget) {
    const active = document.activeElement;
    if (active && active !== document.body) return root.contains(active);
    return allowUnfocused;
  }
  if (!root.contains(target as Node)) return false;
  if (!(target instanceof HTMLElement)) return true;
  return !(
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}
