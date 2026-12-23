import { type SystemDesignElement, sanitizeSystemElement } from './ideaSystemPrimitives';
import { encodeStroke, type SketchPoint } from './ideaSketchCodec';

export interface MigratedWhiteboardData {
  strokes: string[];
  sysElements: SystemDesignElement[];
}

/**
 * Migration adapter for legacy Excalidraw payloads.
 * Converts Excalidraw shapes/strokes (freedraw, line, arrow, rectangle, ellipse, diamond, text)
 * into native vector strokes (`SketchStroke`) and system design primitives (`SystemDesignElement`).
 *
 * Handles:
 * - null, undefined, primitives, corrupted strings (returns empty)
 * - JSON strings (e.g., from scratchpad content or note.body)
 * - Already-native payloads ({ strokes: [...], sysElements: [...] })
 * - Excalidraw element scenes ({ elements: [...] })
 * - Mixed payloads containing both native and legacy items
 */
export function migrateLegacyWhiteboardPayload(data: unknown): MigratedWhiteboardData {
  const strokes: string[] = [];
  const sysElements: SystemDesignElement[] = [];

  if (!data) {
    return { strokes, sysElements };
  }

  // Handle JSON string input (e.g. serialized storage in scratchpads or note.body)
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data);
      if (parsed && typeof parsed === 'object') {
        return migrateLegacyWhiteboardPayload(parsed);
      }
    } catch {
      return { strokes, sysElements };
    }
    return { strokes, sysElements };
  }

  if (typeof data !== 'object') {
    return { strokes, sysElements };
  }

  const payload = data as Record<string, unknown>;

  const appStateObj =
    payload.appState && typeof payload.appState === 'object'
      ? (payload.appState as Record<string, unknown>)
      : null;

  // 1. Preserve and sanitize already-native strokes
  const rawStrokes =
    Array.isArray(payload.strokes) && payload.strokes.length > 0
      ? payload.strokes
      : appStateObj && Array.isArray(appStateObj.strokes) && appStateObj.strokes.length > 0
        ? appStateObj.strokes
        : Array.isArray(payload.strokes)
          ? payload.strokes
          : [];

  for (const s of rawStrokes) {
    if (typeof s === 'string' && s.trim()) {
      strokes.push(s);
    }
  }

  // 2. Preserve and sanitize already-native system design elements
  const rawSysElements =
    Array.isArray(payload.sysElements) && payload.sysElements.length > 0
      ? payload.sysElements
      : appStateObj && Array.isArray(appStateObj.sysElements) && appStateObj.sysElements.length > 0
        ? appStateObj.sysElements
        : Array.isArray(payload.sysElements)
          ? payload.sysElements
          : [];

  for (const el of rawSysElements) {
    const sanitized = sanitizeSystemElement(el);
    if (sanitized) {
      sysElements.push(sanitized);
    }
  }

  // 3. Process legacy Excalidraw elements array
  const rawElements = Array.isArray(payload.elements) ? payload.elements : [];

  for (const [position, raw] of rawElements.entries()) {
    if (!raw || typeof raw !== 'object') continue;
    const el = raw as Record<string, unknown>;
    // Migration reruns on every remote revision until someone saves, so a
    // migrated element's id must be the same every time: random ids gave each
    // peer its own copy of every legacy component.
    const migratedId = `migrated-${typeof el.id === 'string' && el.id ? el.id : position}`;

    // Skip deleted Excalidraw elements
    if (el.isDeleted === true) continue;

    const type = String(el.type ?? '').toLowerCase();
    const x = Number.isFinite(el.x) ? Number(el.x) : 0;
    const y = Number.isFinite(el.y) ? Number(el.y) : 0;
    const width = Number.isFinite(el.width) ? Number(el.width) : 100;
    const height = Number.isFinite(el.height) ? Number(el.height) : 60;
    const strokeColor =
      typeof el.strokeColor === 'string' && el.strokeColor.startsWith('#')
        ? el.strokeColor
        : '#1e293b';
    const strokeWidth =
      Number.isFinite(el.strokeWidth) && Number(el.strokeWidth) > 0 ? Number(el.strokeWidth) : 2;

    if (type === 'freedraw') {
      const points = Array.isArray(el.points) ? el.points : [];
      const validPoints: SketchPoint[] = [];
      for (const p of points) {
        if (Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
          validPoints.push([Math.round(x + Number(p[0])), Math.round(y + Number(p[1]))]);
        }
      }
      if (validPoints.length > 0) {
        const encoded = encodeStroke({
          color: strokeColor,
          size: strokeWidth,
          mode: 'pen',
          points: validPoints,
        });
        if (encoded) strokes.push(encoded);
      }
    } else if (type === 'line') {
      const points = Array.isArray(el.points) ? el.points : [];
      const validPoints: SketchPoint[] = [];
      if (points.length >= 2) {
        for (const p of points) {
          if (Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
            validPoints.push([Math.round(x + Number(p[0])), Math.round(y + Number(p[1]))]);
          }
        }
      } else {
        validPoints.push(
          [Math.round(x), Math.round(y)],
          [Math.round(x + width), Math.round(y + height)],
        );
      }
      if (validPoints.length >= 2) {
        const encoded = encodeStroke({
          color: strokeColor,
          size: strokeWidth,
          mode: 'pen',
          points: validPoints,
        });
        if (encoded) strokes.push(encoded);
      }
    } else if (type === 'arrow') {
      const points = Array.isArray(el.points) ? el.points : [];
      const validPoints: SketchPoint[] = [];
      if (points.length >= 2) {
        for (const p of points) {
          if (Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
            validPoints.push([Math.round(x + Number(p[0])), Math.round(y + Number(p[1]))]);
          }
        }
      } else {
        validPoints.push(
          [Math.round(x), Math.round(y)],
          [Math.round(x + width), Math.round(y + height)],
        );
      }
      if (validPoints.length >= 2) {
        const [x0, y0] = validPoints[0]!;
        const [x1, y1] = validPoints[validPoints.length - 1]!;
        const len = Math.hypot(x1 - x0, y1 - y0);
        let arrowPts: SketchPoint[];
        if (len < 6) {
          arrowPts = [
            [x0, y0],
            [x1, y1],
          ];
        } else {
          const angle = Math.atan2(y1 - y0, x1 - x0);
          const head = Math.max(14, Math.min(32, len * 0.25));
          const a1 = angle - Math.PI / 6;
          const a2 = angle + Math.PI / 6;
          const w1: SketchPoint = [
            Math.round(x1 - head * Math.cos(a1)),
            Math.round(y1 - head * Math.sin(a1)),
          ];
          const w2: SketchPoint = [
            Math.round(x1 - head * Math.cos(a2)),
            Math.round(y1 - head * Math.sin(a2)),
          ];
          arrowPts = [[x0, y0], [x1, y1], w1, [x1, y1], w2];
        }
        const encoded = encodeStroke({
          color: strokeColor,
          size: strokeWidth,
          mode: 'pen',
          points: arrowPts,
        });
        if (encoded) strokes.push(encoded);
      }
    } else if (type === 'rectangle') {
      // Map legacy rectangle to server primitive (matches T1.11.2, T4.3)
      const rawText = typeof el.text === 'string' ? el.text.trim() : '';
      const label = rawText || 'Legacy Component';
      const elem = sanitizeSystemElement({
        id: migratedId,
        type: 'server',
        x: Math.max(0, Math.min(1000, Math.round(x))),
        y: Math.max(0, Math.round(y)),
        width: Math.max(40, Math.round(width)),
        height: Math.max(30, Math.round(height)),
        label,
      });
      if (elem) sysElements.push(elem);
    } else if (type === 'ellipse') {
      // Map legacy ellipse to database primitive (matches T1.11.3, T3.8, T4.3)
      const rawText = typeof el.text === 'string' ? el.text.trim() : '';
      const label = rawText || 'Legacy Storage';
      const elem = sanitizeSystemElement({
        id: migratedId,
        type: 'database',
        x: Math.max(0, Math.min(1000, Math.round(x))),
        y: Math.max(0, Math.round(y)),
        width: Math.max(40, Math.round(width)),
        height: Math.max(30, Math.round(height)),
        label,
      });
      if (elem) sysElements.push(elem);
    } else if (type === 'diamond') {
      // Map legacy diamond to load-balancer primitive
      const rawText = typeof el.text === 'string' ? el.text.trim() : '';
      const label = rawText || 'Decision / Router';
      const elem = sanitizeSystemElement({
        id: migratedId,
        type: 'load-balancer',
        x: Math.max(0, Math.min(1000, Math.round(x))),
        y: Math.max(0, Math.round(y)),
        width: Math.max(40, Math.round(width)),
        height: Math.max(30, Math.round(height)),
        label,
      });
      if (elem) sysElements.push(elem);
    } else if (type === 'text') {
      // Map legacy text to client primitive (matches T1.11.4)
      const text = typeof el.text === 'string' ? el.text.trim() : '';
      if (text.length > 0) {
        const elem = sanitizeSystemElement({
          id: migratedId,
          type: 'client',
          x: Math.max(0, Math.min(1000, Math.round(x))),
          y: Math.max(0, Math.round(y)),
          width: Math.max(60, text.length * 9),
          height: 40,
          label: text,
        });
        if (elem) sysElements.push(elem);
      }
    }
  }

  return { strokes, sysElements };
}
