import { resizeTextScale } from '@/lib/canvas/resizeTextScale';
import { SKETCH_WIDTH, sketchViewHeight, type SketchBox } from '@/lib/canvas/ideaSketchBasics';
import { IDEA_META_VALUE_LIMIT } from './ideaBoardDocument';
import {
  CORE_SYSTEM_PRIMITIVE_TYPES,
  SYSTEM_NODE_STATUS_IDS,
  SYSTEM_NODE_TIER_IDS,
  SYSTEM_PRIMITIVE_TYPES,
  type SystemCanvasVersionSnapshot,
  type SystemDesignElement,
  type SystemNodeComment,
  type SystemNodeStatus,
  type SystemNodeTier,
  type SystemPrimitiveType,
} from '@/lib/session/systemDesignElement';
import { DEFAULT_PRIMITIVE_CONFIGS } from './ideaSystemPrimitiveConfigs';
import { isSystemNodeNoteTag, sanitizeSystemNodeComment } from './ideaSystemNodeNotes';

export const SYSTEM_ELEMENT_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export const DEFAULT_SKETCH_SIZE = { width: 720, height: 520 } as const;
export const MIN_SKETCH_SIZE = { width: 440, height: 320 } as const;
export const SYSTEM_PANEL_WIDTH = 116;

export {
  CORE_SYSTEM_PRIMITIVE_TYPES,
  SYSTEM_PRIMITIVE_TYPES,
  type SystemCanvasVersionSnapshot,
  type SystemDesignElement,
  type SystemPrimitiveType,
};

export {
  SYSTEM_NODE_NOTE_TAGS,
  SYSTEM_NODE_NOTE_TAG_MAP,
  hasSystemNodeAnnotations,
  isSystemNodeNoteTag,
  openSystemNodeCommentCount,
  sanitizeSystemNodeComment,
} from './ideaSystemNodeNotes';

export {
  DEFAULT_PRIMITIVE_CONFIGS,
  SYSTEM_PRIMITIVE_GROUPS,
  type SystemPrimitiveGroupId,
} from './ideaSystemPrimitiveConfigs';

function isSystemNodeStatus(val: unknown): val is SystemNodeStatus {
  return typeof val === 'string' && (SYSTEM_NODE_STATUS_IDS as readonly string[]).includes(val);
}

function isSystemNodeTier(val: unknown): val is SystemNodeTier {
  return typeof val === 'string' && (SYSTEM_NODE_TIER_IDS as readonly string[]).includes(val);
}

export const MAX_LABEL_LENGTH = 128;
const MAX_SUBLABEL_LENGTH = 64;
const MAX_TELEMETRY_LENGTH = 32;
const MAX_NOTE_LENGTH = 500;
export const MAX_COMMENTS_PER_NODE = 50;
export const MAX_SYSTEM_ELEMENTS = 100;
export const MAX_SYSTEM_VERSIONS = 8;

export function isSystemPrimitiveType(val: unknown): val is SystemPrimitiveType {
  return typeof val === 'string' && (SYSTEM_PRIMITIVE_TYPES as readonly string[]).includes(val);
}

/**
 * Creates a unique system design element with valid geometry from catalog defaults.
 */
export function createSystemElement(
  type: SystemPrimitiveType,
  x = 100,
  y = 100,
  customLabel?: string,
): SystemDesignElement {
  const config = DEFAULT_PRIMITIVE_CONFIGS[type];
  const id = `elem-${type}-${Math.random().toString(36).slice(2, 9)}`;
  return {
    id,
    type,
    x,
    y,
    width: config.defaultWidth,
    height: config.defaultHeight,
    label: customLabel ?? config.label,
  };
}

/**
 * Validates and clamps a single raw element, preserving optional node notes, comments & telemetry.
 */
export function sanitizeSystemElement(
  raw: unknown,
  viewHeight: number = 722,
): SystemDesignElement | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;

  if (typeof item.id !== 'string' || !item.id.trim()) return null;
  const rawId = item.id.trim();
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!id || !SYSTEM_ELEMENT_ID_REGEX.test(id)) return null;

  if (!isSystemPrimitiveType(item.type)) return null;
  const type = item.type;

  const width = Math.max(
    40,
    Math.min(800, Number.isFinite(item.width) ? Math.round(Number(item.width)) : 120),
  );
  const height = Math.max(
    30,
    Math.min(600, Number.isFinite(item.height) ? Math.round(Number(item.height)) : 80),
  );

  const maxX = Math.max(0, SKETCH_WIDTH - width);
  const maxY = Math.max(0, viewHeight - height);

  const rawX = Number.isFinite(item.x) ? Math.round(Number(item.x)) : 0;
  const rawY = Number.isFinite(item.y) ? Math.round(Number(item.y)) : 0;

  const x = Math.max(0, Math.min(maxX, rawX));
  const y = Math.max(0, Math.min(maxY, rawY));

  const rawLabel = typeof item.label === 'string' ? item.label.trim() : '';
  const label = (
    rawLabel || type.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  ).slice(0, MAX_LABEL_LENGTH);

  const result: SystemDesignElement = { id, type, x, y, width, height, label };

  if (typeof item.subLabel === 'string') {
    const trimmedSub = item.subLabel.trim().slice(0, MAX_SUBLABEL_LENGTH);
    if (trimmedSub.length > 0) result.subLabel = trimmedSub;
  }

  if (typeof item.qps === 'string') {
    const trimmedQps = item.qps.trim().slice(0, MAX_TELEMETRY_LENGTH);
    if (trimmedQps.length > 0) result.qps = trimmedQps;
  }

  if (typeof item.latency === 'string') {
    const trimmedLatency = item.latency.trim().slice(0, MAX_TELEMETRY_LENGTH);
    if (trimmedLatency.length > 0) result.latency = trimmedLatency;
  }

  if (typeof item.replicas === 'number' && Number.isFinite(item.replicas)) {
    const clampedReplicas = Math.max(1, Math.min(99, Math.round(item.replicas)));
    if (clampedReplicas >= 1) result.replicas = clampedReplicas;
  }

  if (typeof item.protocol === 'string') {
    const trimmedProtocol = item.protocol.trim().slice(0, 24);
    if (trimmedProtocol.length > 0) result.protocol = trimmedProtocol;
  }

  if (isSystemNodeStatus(item.status)) {
    result.status = item.status;
  }

  if (isSystemNodeTier(item.tier)) {
    result.tier = item.tier;
  }

  if (typeof item.locked === 'boolean' && item.locked) {
    result.locked = true;
  }

  if (typeof item.note === 'string') {
    const trimmedNote = item.note.trim().slice(0, MAX_NOTE_LENGTH);
    if (trimmedNote.length > 0) {
      result.note = trimmedNote;
    }
  }

  if (isSystemNodeNoteTag(item.noteTag)) {
    result.noteTag = item.noteTag;
  }

  if (Array.isArray(item.comments) && item.comments.length > 0) {
    const sanitizedComments: SystemNodeComment[] = [];
    for (const rawComment of item.comments) {
      const c = sanitizeSystemNodeComment(rawComment);
      if (c) sanitizedComments.push(c);
      if (sanitizedComments.length >= MAX_COMMENTS_PER_NODE) break;
    }
    if (sanitizedComments.length > 0) {
      result.comments = sanitizedComments;
    }
  }

  return result;
}

/**
 * Parses a JSON string from note.meta.sysElements into an array of sanitized SystemDesignElements.
 */
export function decodeSystemElements(
  raw: unknown,
  viewHeight: number = 722,
): SystemDesignElement[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const elements: SystemDesignElement[] = [];
    for (const item of parsed) {
      const sanitized = sanitizeSystemElement(item, viewHeight);
      if (sanitized) elements.push(sanitized);
      if (elements.length >= MAX_SYSTEM_ELEMENTS) break;
    }
    return elements;
  } catch {
    return [];
  }
}

/**
 * Serializes an array of SystemDesignElements into a sanitized JSON string.
 * Returns null if the array is empty or exceeds the storage limit.
 * `viewHeight` is the card's virtual canvas height (a tall card keeps low elements).
 */
export function encodeSystemElements(
  elements: readonly SystemDesignElement[],
  viewHeight: number = 722,
): string | null {
  if (!elements || elements.length === 0) return null;
  const sanitized = elements
    .slice(0, MAX_SYSTEM_ELEMENTS)
    .map((el) => sanitizeSystemElement(el, viewHeight))
    .filter((el): el is SystemDesignElement => el !== null);
  if (sanitized.length === 0) return null;
  const json = JSON.stringify(sanitized);
  return json.length <= IDEA_META_VALUE_LIMIT ? json : null;
}

/**
 * Sanitizes and decodes saved user canvas version snapshots from note.meta.sysVersions.
 */
export function decodeSystemVersions(
  raw: unknown,
  viewHeight: number = 722,
): SystemCanvasVersionSnapshot[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: SystemCanvasVersionSnapshot[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const id =
        typeof rec.id === 'string' && rec.id.trim()
          ? rec.id
              .trim()
              .replace(/[^a-zA-Z0-9_-]/g, '')
              .slice(0, 32)
          : '';
      if (!id) continue;
      const label =
        typeof rec.label === 'string' && rec.label.trim()
          ? rec.label.trim().slice(0, 48)
          : id.toUpperCase();
      const scaleTarget =
        typeof rec.scaleTarget === 'string' && rec.scaleTarget.trim()
          ? rec.scaleTarget.trim().slice(0, 48)
          : undefined;
      const summary =
        typeof rec.summary === 'string' && rec.summary.trim()
          ? rec.summary.trim().slice(0, 180)
          : undefined;
      const createdAt =
        typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt)
          ? Math.max(0, Math.round(rec.createdAt))
          : Date.now();
      const rawElements = Array.isArray(rec.elements) ? rec.elements : [];
      const elements: SystemDesignElement[] = [];
      for (const el of rawElements) {
        const s = sanitizeSystemElement(el, viewHeight);
        if (s) elements.push(s);
        if (elements.length >= MAX_SYSTEM_ELEMENTS) break;
      }
      const strokes = Array.isArray(rec.strokes)
        ? rec.strokes
            .filter((st): st is string => typeof st === 'string' && st.trim().length > 0)
            .slice(0, 64)
        : [];
      const snap: SystemCanvasVersionSnapshot = {
        id,
        label,
        createdAt,
        elements,
        strokes,
      };
      if (scaleTarget) snap.scaleTarget = scaleTarget;
      if (summary) snap.summary = summary;
      out.push(snap);
      if (out.length >= MAX_SYSTEM_VERSIONS) break;
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Encodes user canvas version snapshots into a compact JSON string guaranteed to fit IDEA_META_VALUE_LIMIT.
 */
export function encodeSystemVersions(
  versions: readonly SystemCanvasVersionSnapshot[],
): string | null {
  if (!versions || versions.length === 0) return null;
  const trimmed = versions.slice(-MAX_SYSTEM_VERSIONS);
  for (let count = trimmed.length; count >= 1; count--) {
    const slice = trimmed.slice(trimmed.length - count);
    const json = JSON.stringify(slice);
    if (json.length <= IDEA_META_VALUE_LIMIT) {
      return json;
    }
  }
  return null;
}

/**
 * Measures the combined bounding box of all system design elements.
 */
export function systemElementsBounds(elements: readonly SystemDesignElement[]): SketchBox | null {
  if (!elements || elements.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of elements) {
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y);
    maxX = Math.max(maxX, el.x + el.width);
    maxY = Math.max(maxY, el.y + el.height);
  }

  if (!Number.isFinite(minX)) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * Projects screen pixel coordinates into the 1000-unit virtual canvas.
 */
export function screenToVirtual(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return { x: 0, y: 0 };
  const scale = SKETCH_WIDTH / rect.width;
  const viewHeight = sketchViewHeight(rect.width, rect.height);
  const x = Math.max(0, Math.min(SKETCH_WIDTH, Math.round((clientX - rect.left) * scale)));
  const y = Math.max(0, Math.min(viewHeight, Math.round((clientY - rect.top) * scale)));
  return { x, y };
}

/* =========================================================================
   Component Text Scale
   ========================================================================= */

const MAX_TEXT_SCALE = 8;
/** Ids of free-text notes placed with the sketch's Text tool. */
export const SYSTEM_TEXT_NOTE_ID_PREFIX = 'elem-text-';

/** The box a text note is drawn at for its label (the Text tool's own sizing). */
function textNoteBase(label: string): { width: number; height: number } {
  return { width: Math.max(80, Math.min(280, label.length * 8 + 28)), height: 44 };
}

/**
 * How much a component's text grows when it is resized: the smaller of its
 * width and height ratios over the size it is drawn at (the primitive's
 * default, or a text note's own), so the text keeps fitting the box. Never
 * below 1 — compact template parts keep the size they were drawn at. Zones
 * are frames sized to wrap other components, so their title stays put.
 */
export function systemTextScale(
  elem: Pick<SystemDesignElement, 'id' | 'type' | 'width' | 'height' | 'label'>,
): number {
  const textNote = elem.id.startsWith(SYSTEM_TEXT_NOTE_ID_PREFIX);
  if (elem.type === 'zone-box' && !textNote) return 1;
  const cfg = DEFAULT_PRIMITIVE_CONFIGS[elem.type] ?? DEFAULT_PRIMITIVE_CONFIGS.server;
  const base = textNote
    ? textNoteBase(elem.label)
    : { width: cfg.defaultWidth, height: cfg.defaultHeight };
  return resizeTextScale(elem, base, MAX_TEXT_SCALE);
}

/** A base SVG length times the text scale, trimmed for attribute output. */
export function scaled(base: number, scale: number): number {
  return Math.round(base * scale * 100) / 100;
}

/** A corner pill (replicas, status) riding the component's top edge, grown with its text. */
export function badgeTransform(x: number, scale: number): string {
  const lift = `translate(${x}, ${scaled(-9, scale)})`;
  return scale === 1 ? lift : `${lift} scale(${scale})`;
}
