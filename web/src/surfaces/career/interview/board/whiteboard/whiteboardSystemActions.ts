import {
  SKETCH_WIDTH,
  buildArrowPoints,
  buildDiamondPoints,
  buildEllipsePoints,
  buildRectanglePoints,
  straightLine,
  type SketchPoint,
} from '../ideaSketchStrokes';
import {
  DEFAULT_PRIMITIVE_CONFIGS,
  createSystemElement,
  type SystemDesignElement,
  type SystemPrimitiveType,
} from '../ideaSystemPrimitives';
import type { SystemNodeNotePatch } from '../SystemNodeNotePopover';
import type { PinnedCapacityCardSpec } from '../CapacityEstimatorPanel';
import type { SketchTool } from './whiteboardPrefs';

const REPLICA_CYCLE = [1, 2, 3, 5, 9] as const;

export const TOOL_KEY_SHORTCUTS: Readonly<Record<string, SketchTool>> = {
  v: 'select',
  p: 'pen',
  h: 'highlight',
  e: 'eraser',
  r: 'rectangle',
  d: 'diamond',
  o: 'ellipse',
  c: 'ellipse',
  a: 'arrow',
  l: 'line',
  t: 'text',
};

/** Overlays in-progress drag or resize coordinates onto committed system elements for smooth rendering. */
export function applyLiveElementTransform(
  elements: SystemDesignElement[],
  liveMoving: { id: string; x: number; y: number } | null,
  liveResizing: { id: string; x: number; y: number; width: number; height: number } | null,
): SystemDesignElement[] {
  if (liveResizing) {
    return elements.map((el) =>
      el.id === liveResizing.id
        ? {
            ...el,
            x: liveResizing.x,
            y: liveResizing.y,
            width: liveResizing.width,
            height: liveResizing.height,
          }
        : el,
    );
  }
  if (liveMoving) {
    return elements.map((el) =>
      el.id === liveMoving.id ? { ...el, x: liveMoving.x, y: liveMoving.y } : el,
    );
  }
  return elements;
}

/** Applies a metadata/annotation patch to one system architecture element immutably. */
export function applySystemNodeNotePatch(
  elements: readonly SystemDesignElement[],
  elementId: string,
  patch: SystemNodeNotePatch,
): SystemDesignElement[] {
  return elements.map((el) => {
    if (el.id !== elementId) return el;
    const updated: SystemDesignElement = { ...el };
    if ('note' in patch) {
      if (patch.note && patch.note.length > 0) updated.note = patch.note;
      else delete updated.note;
    }
    if ('noteTag' in patch) {
      if (patch.noteTag) updated.noteTag = patch.noteTag;
      else delete updated.noteTag;
    }
    if ('comments' in patch) {
      if (patch.comments && patch.comments.length > 0) updated.comments = patch.comments;
      else delete updated.comments;
    }
    if ('subLabel' in patch) {
      if (patch.subLabel && patch.subLabel.length > 0) updated.subLabel = patch.subLabel;
      else delete updated.subLabel;
    }
    if ('qps' in patch) {
      if (patch.qps && patch.qps.length > 0) updated.qps = patch.qps;
      else delete updated.qps;
    }
    if ('latency' in patch) {
      if (patch.latency && patch.latency.length > 0) updated.latency = patch.latency;
      else delete updated.latency;
    }
    if ('replicas' in patch) {
      if (typeof patch.replicas === 'number' && patch.replicas > 1) {
        updated.replicas = patch.replicas;
      } else {
        delete updated.replicas;
      }
    }
    if ('protocol' in patch) {
      if (patch.protocol && patch.protocol.length > 0) updated.protocol = patch.protocol;
      else delete updated.protocol;
    }
    if ('status' in patch) {
      if (patch.status && patch.status !== 'healthy') updated.status = patch.status;
      else delete updated.status;
    }
    if ('tier' in patch) {
      if (patch.tier) updated.tier = patch.tier;
      else delete updated.tier;
    }
    if ('locked' in patch) {
      if (patch.locked) updated.locked = true;
      else delete updated.locked;
    }
    return updated;
  });
}

/** Steps an element's replica factor along `1 -> 2 -> 3 -> 5 -> 9 -> 1`. */
export function cycleElementReplicas(
  elements: readonly SystemDesignElement[],
  selectedId: string,
): SystemDesignElement[] {
  return elements.map((el) => {
    if (el.id !== selectedId) return el;
    const curr = el.replicas ?? 1;
    const nextRep = REPLICA_CYCLE.find((value) => value > curr) ?? REPLICA_CYCLE[0];
    const updated: SystemDesignElement = { ...el };
    if (nextRep > 1) updated.replicas = nextRep;
    else delete updated.replicas;
    return updated;
  });
}

/** Toggles the locked position flag on the selected system element. */
export function toggleElementLock(
  elements: readonly SystemDesignElement[],
  selectedId: string,
): SystemDesignElement[] {
  return elements.map((el) => {
    if (el.id !== selectedId) return el;
    const updated: SystemDesignElement = { ...el };
    if (el.locked) delete updated.locked;
    else updated.locked = true;
    return updated;
  });
}

/** Instantiates a system primitive near the center of the board with a small stagger offset. */
export function createCenteredElement(
  type: SystemPrimitiveType,
  existingCount: number,
  viewHeight: number,
): SystemDesignElement {
  const config = DEFAULT_PRIMITIVE_CONFIGS[type];
  const centerX = Math.max(10, Math.round(SKETCH_WIDTH / 2 - config.defaultWidth / 2));
  const centerY = Math.max(10, Math.round(viewHeight / 2 - config.defaultHeight / 2));
  const offset = (existingCount % 6) * 16;
  return createSystemElement(
    type,
    Math.min(SKETCH_WIDTH - config.defaultWidth, centerX + offset),
    Math.min(viewHeight - config.defaultHeight, centerY + offset),
  );
}

/** Creates an observability summary node pinned from the Capacity Estimator drawer. */
export function createPinnedCapacityElement(
  card: PinnedCapacityCardSpec,
  viewHeight: number,
): SystemDesignElement {
  const base = createSystemElement(
    'observability',
    Math.max(24, Math.round(SKETCH_WIDTH / 2 - 90)),
    Math.max(24, Math.round(viewHeight / 2 - 48)),
  );
  return {
    ...base,
    width: 196,
    height: 92,
    label: card.label,
    subLabel: card.subLabel,
    qps: card.qps,
    latency: card.latency,
    note: card.note,
    noteTag: card.noteTag,
  };
}

/** Computes virtual canvas drop coordinates for a dragged palette primitive. */
export function computeDroppedElementPosition(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  type: SystemPrimitiveType,
  viewHeight: number,
): { x: number; y: number } {
  const scale = rect.width > 0 ? SKETCH_WIDTH / rect.width : 1;
  const rawClientX = Number.isFinite(clientX) ? clientX : rect.left;
  const rawClientY = Number.isFinite(clientY) ? clientY : rect.top;
  const dropX = Math.round((rawClientX - rect.left) * scale);
  const dropY = Math.round((rawClientY - rect.top) * scale);
  const config = DEFAULT_PRIMITIVE_CONFIGS[type];
  const safeDropX = Number.isFinite(dropX) ? dropX : 0;
  const safeDropY = Number.isFinite(dropY) ? dropY : 0;
  return {
    x: Math.max(
      0,
      Math.min(SKETCH_WIDTH - config.defaultWidth, Math.round(safeDropX - config.defaultWidth / 2)),
    ),
    y: Math.max(
      0,
      Math.min(viewHeight - config.defaultHeight, Math.round(safeDropY - config.defaultHeight / 2)),
    ),
  };
}

/** Returns constrained points for geometric shape/line/arrow/Shift-straight strokes, else `null` for freehand. */
export function buildToolStrokePoints(
  tool: SketchTool,
  start: SketchPoint,
  point: SketchPoint,
  shiftKey: boolean,
): SketchPoint[] | null {
  if (tool === 'rectangle') return buildRectanglePoints(start, point, shiftKey);
  if (tool === 'diamond') return buildDiamondPoints(start, point, shiftKey);
  if (tool === 'ellipse') return buildEllipsePoints(start, point, shiftKey);
  if (tool === 'line') return shiftKey ? straightLine(start, point) : [start, point];
  if (tool === 'arrow') return buildArrowPoints(start, point, shiftKey);
  if (shiftKey) return straightLine(start, point);
  return null;
}
