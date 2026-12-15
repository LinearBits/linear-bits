/**
 * E2E Test Utilities and Interface Contract Definitions
 * Derived from PROJECT.md, TEST_INFRA.md, and ORIGINAL_REQUEST.md.
 */
import * as Y from 'yjs';
import {
  SKETCH_WIDTH,
  sketchViewHeight,
  decodeStroke,
  type SketchStroke,
} from '../ideaSketchStrokes';
import { ideaBoardMaps, readIdeaBoard, setIdeaNoteMeta } from '../ideaBoardDocument';

import type {
  SystemDesignElement,
  SystemPrimitiveType as FullSystemPrimitiveType,
} from '@/lib/session/systemDesignElement';

export const DEFAULT_SKETCH_SIZE = { width: 720, height: 520 } as const;
export const MIN_SKETCH_SIZE = { width: 440, height: 320 } as const;
export const SYSTEM_PANEL_WIDTH = 116;

export const SYSTEM_PRIMITIVE_TYPES = [
  'client',
  'load-balancer',
  'server',
  'queue',
  'database',
  'cache',
] as const;

export type SystemPrimitiveType = FullSystemPrimitiveType;
export type { SystemDesignElement };

export const DEFAULT_PRIMITIVE_CONFIGS: Record<
  (typeof SYSTEM_PRIMITIVE_TYPES)[number],
  { label: string; defaultWidth: number; defaultHeight: number }
> = {
  client: { label: 'Client / App', defaultWidth: 120, defaultHeight: 80 },
  'load-balancer': { label: 'Load Balancer', defaultWidth: 140, defaultHeight: 70 },
  server: { label: 'API Server', defaultWidth: 130, defaultHeight: 90 },
  queue: { label: 'Message Queue', defaultWidth: 150, defaultHeight: 60 },
  database: { label: 'Primary DB', defaultWidth: 100, defaultHeight: 110 },
  cache: { label: 'Distributed Cache', defaultWidth: 120, defaultHeight: 70 },
};

/**
 * Coordinate projection from screen pixel box to 1000-unit virtual canvas.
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

/**
 * Creates a unique system design element with valid geometry.
 */
export function createSystemElement(
  type: SystemPrimitiveType,
  x = 100,
  y = 100,
  customLabel?: string,
): SystemDesignElement {
  const config = DEFAULT_PRIMITIVE_CONFIGS[type as keyof typeof DEFAULT_PRIMITIVE_CONFIGS] ?? {
    label: type,
    defaultWidth: 120,
    defaultHeight: 80,
  };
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
 * Generates semantic SVG markup for a system design element.
 */
export function renderSystemElementSvg(elem: SystemDesignElement): string {
  const { id, type, x, y, width, height, label } = elem;
  const escapedLabel = label
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  let bodySvg = '';
  switch (type) {
    case 'database': {
      // 3D cylinder: ellipse top and bottom with curved side paths
      const ry = Math.min(18, height * 0.2);
      const rx = width / 2;
      const cx = x + rx;
      const topY = y + ry;
      const bottomY = y + height - ry;
      bodySvg = `
        <path d="M${x} ${topY} v${height - 2 * ry} a${rx} ${ry} 0 0 0 ${width} 0 v-${height - 2 * ry} Z" fill="#e0e7ff" stroke="#4338ca" stroke-width="2"/>
        <ellipse cx="${cx}" cy="${topY}" rx="${rx}" ry="${ry}" fill="#c7d2fe" stroke="#4338ca" stroke-width="2"/>
        <path d="M${x} ${topY + (bottomY - topY) * 0.33} a${rx} ${ry} 0 0 0 ${width} 0" fill="none" stroke="#6366f1" stroke-width="1.5" stroke-dasharray="3 3"/>
        <path d="M${x} ${topY + (bottomY - topY) * 0.66} a${rx} ${ry} 0 0 0 ${width} 0" fill="none" stroke="#6366f1" stroke-width="1.5" stroke-dasharray="3 3"/>
      `;
      break;
    }
    case 'server': {
      // Rack chassis with drive bays and indicator LEDs
      const slotHeight = Math.max(8, (height - 24) / 3);
      bodySvg = `
        <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="4" fill="#f1f5f9" stroke="#334155" stroke-width="2"/>
        <rect x="${x + 6}" y="${y + 8}" width="${width - 12}" height="${slotHeight}" rx="2" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1"/>
        <circle cx="${x + width - 14}" cy="${y + 8 + slotHeight / 2}" r="3" fill="#10b981"/>
        <rect x="${x + 6}" y="${y + 12 + slotHeight}" width="${width - 12}" height="${slotHeight}" rx="2" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1"/>
        <circle cx="${x + width - 14}" cy="${y + 12 + slotHeight * 1.5}" r="3" fill="#10b981"/>
      `;
      break;
    }
    case 'queue': {
      // FIFO pipe with packet slots and direction arrow
      bodySvg = `
        <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="8" fill="#fef3c7" stroke="#b45309" stroke-width="2"/>
        <line x1="${x + width * 0.25}" y1="${y}" x2="${x + width * 0.25}" y2="${y + height}" stroke="#d97706" stroke-width="1.5" stroke-dasharray="2 2"/>
        <line x1="${x + width * 0.5}" y1="${y}" x2="${x + width * 0.5}" y2="${y + height}" stroke="#d97706" stroke-width="1.5" stroke-dasharray="2 2"/>
        <line x1="${x + width * 0.75}" y1="${y}" x2="${x + width * 0.75}" y2="${y + height}" stroke="#d97706" stroke-width="1.5" stroke-dasharray="2 2"/>
        <path d="M${x + width - 12} ${y + height / 2 - 4} l6 4 l-6 4" fill="none" stroke="#b45309" stroke-width="2" stroke-linecap="round"/>
      `;
      break;
    }
    case 'load-balancer': {
      // Rounded capsule with distribute branching arrows
      const r = height / 2;
      bodySvg = `
        <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}" fill="#dcfce7" stroke="#15803d" stroke-width="2"/>
        <circle cx="${x + 20}" cy="${y + height / 2}" r="5" fill="#15803d"/>
        <path d="M${x + 28} ${y + height / 2} C${x + 50} ${y + height / 2}, ${x + 60} ${y + 16}, ${x + width - 15} ${y + 16}" fill="none" stroke="#16a34a" stroke-width="1.5"/>
        <path d="M${x + 28} ${y + height / 2} L${x + width - 15} ${y + height / 2}" fill="none" stroke="#16a34a" stroke-width="1.5"/>
        <path d="M${x + 28} ${y + height / 2} C${x + 50} ${y + height / 2}, ${x + 60} ${y + height - 16}, ${x + width - 15} ${y + height - 16}" fill="none" stroke="#16a34a" stroke-width="1.5"/>
      `;
      break;
    }
    case 'cache': {
      // Memory block with grid matrix cells
      bodySvg = `
        <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="6" fill="#fae8ff" stroke="#86198f" stroke-width="2"/>
        <rect x="${x + 8}" y="${y + 8}" width="${(width - 24) / 2}" height="${(height - 24) / 2}" rx="2" fill="#f0abfc"/>
        <rect x="${x + 16 + (width - 24) / 2}" y="${y + 8}" width="${(width - 24) / 2}" height="${(height - 24) / 2}" rx="2" fill="#f0abfc"/>
        <rect x="${x + 8}" y="${y + 16 + (height - 24) / 2}" width="${(width - 24) / 2}" height="${(height - 24) / 2}" rx="2" fill="#f0abfc"/>
        <rect x="${x + 16 + (width - 24) / 2}" y="${y + 16 + (height - 24) / 2}" width="${(width - 24) / 2}" height="${(height - 24) / 2}" rx="2" fill="#f0abfc"/>
      `;
      break;
    }
    case 'client': {
      // Monitor with screen bezel and stand base
      const screenH = height - 16;
      bodySvg = `
        <rect x="${x}" y="${y}" width="${width}" height="${screenH}" rx="4" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
        <rect x="${x + 6}" y="${y + 6}" width="${width - 12}" height="${screenH - 16}" rx="2" fill="#38bdf8"/>
        <path d="M${x + width / 2 - 8} ${y + screenH} v10 h16 v-10 Z" fill="#64748b"/>
        <rect x="${x + width / 2 - 16}" y="${y + screenH + 10}" width="32" height="4" rx="1" fill="#475569"/>
      `;
      break;
    }
  }

  const textY = y + height / 2 + 4;
  return `
    <g class="sys-element" data-element-id="${id}" data-element-type="${type}">
      ${bodySvg}
      <text x="${x + width / 2}" y="${textY}" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="600" fill="#1e293b">${escapedLabel}</text>
    </g>
  `.trim();
}

/**
 * Produces complete SVG markup including strokes and system design elements.
 */
export function compositeSketchSvg(
  strokes: string[],
  sysElements: SystemDesignElement[],
  box = { x: 0, y: 0, width: 1000, height: 722 },
): string {
  const renderedElements = sysElements.map((el) => renderSystemElementSvg(el)).join('\n');
  const renderedStrokes = strokes
    .map((s) => decodeStroke(s))
    .filter((s): s is SketchStroke => s !== null)
    .map((s) => {
      const d = s.points
        .map(([px, py], i) => (i === 0 ? `M${px} ${py}` : `L${px} ${py}`))
        .join(' ');
      return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.size}" stroke-linecap="round" stroke-linejoin="round"/>`;
    })
    .join('\n');

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.x} ${box.y} ${box.width} ${box.height}" width="${box.width}" height="${box.height}">
      <g class="sketch-elements">${renderedElements}</g>
      <g class="sketch-strokes">${renderedStrokes}</g>
    </svg>
  `.trim();
}

export { migrateLegacyWhiteboardPayload, computeStrokeSignature } from '../ideaSketchStrokes';
export { removeStrokesBySignatures } from '../ideaBoardDocument';

/**
 * Adds a stroke to a note's strokes Y.Array.
 */
export function addStrokeToDoc(doc: Y.Doc, noteId: string, stroke: string): boolean {
  const note = ideaBoardMaps(doc).notes.get(noteId);
  if (!note) return false;
  let added = false;
  doc.transact(() => {
    let existing = note.get('strokes');
    if (!(existing instanceof Y.Array)) {
      existing = new Y.Array<string>();
      note.set('strokes', existing);
    }
    const strokes = existing as Y.Array<string>;
    strokes.push([stroke]);
    added = true;
  });
  return added;
}

/**
 * Simulates two-way CRDT sync between two Yjs documents.
 */
export function syncDocs(docA: Y.Doc, docB: Y.Doc): void {
  const updateA = Y.encodeStateAsUpdate(docA);
  const updateB = Y.encodeStateAsUpdate(docB);
  Y.applyUpdate(docB, updateA);
  Y.applyUpdate(docA, updateB);
}

/**
 * Saves system elements into note.meta.sysElements conforming to Yjs serialization.
 */
export function saveSystemElementsToDoc(
  doc: Y.Doc,
  noteId: string,
  elements: SystemDesignElement[],
): void {
  const json = JSON.stringify(elements);
  setIdeaNoteMeta(doc, noteId, { sysElements: json });
}

/**
 * Reads and parses system elements from a note in Y.Doc.
 */
export function loadSystemElementsFromDoc(doc: Y.Doc, noteId: string): SystemDesignElement[] {
  const note = readIdeaBoard(doc).notes.find((n) => n.id === noteId);
  if (!note || !note.meta.sysElements || typeof note.meta.sysElements !== 'string') {
    return [];
  }
  try {
    const parsed = JSON.parse(note.meta.sysElements);
    return Array.isArray(parsed) ? (parsed as SystemDesignElement[]) : [];
  } catch {
    return [];
  }
}
