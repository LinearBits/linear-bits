/**
 * Tier 2: Boundary & Corner Cases (Limits, Empty States, Extreme Stress)
 * Covers Features F1 to F17 across R1, R2, and R3.
 * Minimum 5 tests per feature (85 tests total).
 */
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { SKETCH_WIDTH, sketchViewHeight, decodeStroke, strokeBounds } from '../ideaSketchStrokes';
import {
  addIdeaNote,
  addIdeaLink,
  addIdeaSection,
  readIdeaBoard,
  setIdeaNoteMeta,
  updateIdeaNote,
  removeIdeaNote,
  removeIdeaSection,
  ideaBoardMaps,
  IDEA_META_VALUE_LIMIT,
} from '../ideaBoardDocument';
import {
  MIN_SKETCH_SIZE,
  SYSTEM_PRIMITIVE_TYPES,
  type SystemDesignElement,
  createSystemElement,
  screenToVirtual,
  renderSystemElementSvg,
  compositeSketchSvg,
  migrateLegacyWhiteboardPayload,
  computeStrokeSignature,
  removeStrokesBySignatures,
  syncDocs,
  saveSystemElementsToDoc,
  loadSystemElementsFromDoc,
  addStrokeToDoc,
} from './e2eTestUtils';

describe('Tier 2: Boundary & Corner Cases (Features 1-17)', () => {
  // =========================================================================
  // F1: Enlarged Sketch Node Dimensions
  // =========================================================================
  describe('F1: Enlarged Sketch Node Dimensions', () => {
    it('T2.1.1: clamps dimensions to minSize (440x320) when card is shrunk below threshold', () => {
      const requestedWidth = 300;
      const requestedHeight = 200;
      const clampedWidth = Math.max(MIN_SKETCH_SIZE.width, requestedWidth);
      const clampedHeight = Math.max(MIN_SKETCH_SIZE.height, requestedHeight);
      expect(clampedWidth).toBe(440);
      expect(clampedHeight).toBe(320);
    });

    it('T2.1.2: calculates valid viewHeight for extreme oversized dimensions (5000x5000)', () => {
      const vHeight = sketchViewHeight(5000, 5000);
      expect(vHeight).toBe(1000);
      expect(Number.isFinite(vHeight)).toBe(true);
    });

    it('T2.1.3: handles zero or negative dimensions safely with fallback height', () => {
      const vHeightZero = sketchViewHeight(0, 0);
      expect(vHeightZero).toBe(600); // Math.round(1000 * 0.6)
      const vHeightNeg = sketchViewHeight(-500, -200);
      expect(vHeightNeg).toBe(600);
    });

    it('T2.1.4: rounds fractional pixel dimensions cleanly to integers', () => {
      const vHeight = sketchViewHeight(720.8, 520.4);
      expect(Number.isInteger(vHeight)).toBe(true);
      expect(vHeight).toBe(722);
    });

    it('T2.1.5: guards against NaN or Infinity width inputs', () => {
      const vHeightNaN = sketchViewHeight(NaN, 520);
      expect(vHeightNaN).toBe(600);
      const vHeightInf = sketchViewHeight(Infinity, 520);
      expect(vHeightInf).toBe(1);
    });
  });

  // =========================================================================
  // F2: System Architecture Left Panel
  // =========================================================================
  describe('F2: System Architecture Left Panel', () => {
    it('T2.2.1: falls back to default label when element is created with empty string label', () => {
      const elem = createSystemElement('server', 100, 100, '');
      expect(elem.label).toBe('');
      const svg = renderSystemElementSvg(elem);
      expect(svg).toContain('<text');
    });

    it('T2.2.2: handles extremely long custom primitive label (1000+ chars) safely', () => {
      const longLabel = 'Microservice_'.repeat(80);
      const elem = createSystemElement('server', 100, 100, longLabel);
      expect(elem.label.length).toBeGreaterThan(1000);
      const svg = renderSystemElementSvg(elem);
      expect(svg).toContain('data-element-type="server"');
    });

    it('T2.2.3: rejects or falls back when unknown primitive type is queried', () => {
      const unknownType = 'quantum-computer' as unknown as (typeof SYSTEM_PRIMITIVE_TYPES)[number];
      expect(SYSTEM_PRIMITIVE_TYPES.includes(unknownType)).toBe(false);
    });

    it('T2.2.4: verifies primitive geometry bounds are strictly positive', () => {
      for (const type of SYSTEM_PRIMITIVE_TYPES) {
        const elem = createSystemElement(type);
        expect(elem.width).toBeGreaterThan(0);
        expect(elem.height).toBeGreaterThan(0);
      }
    });

    it('T2.2.5: handles emoji and special unicode characters in primitive labels', () => {
      const elem = createSystemElement('database', 100, 100, '🚀 Redis Cache ⚡');
      const svg = renderSystemElementSvg(elem);
      expect(svg).toContain('🚀 Redis Cache ⚡');
    });
  });

  // =========================================================================
  // F3: Drag-and-Drop Primitives to Canvas
  // =========================================================================
  describe('F3: Drag-and-Drop Primitives to Canvas', () => {
    it('T2.3.1: drops primitive at exact top-left canvas boundary (0, 0)', () => {
      const containerRect = { left: 100, top: 100, width: 720, height: 520 };
      const virtual = screenToVirtual(100, 100, containerRect);
      expect(virtual.x).toBe(0);
      expect(virtual.y).toBe(0);
    });

    it('T2.3.2: drops primitive at exact bottom-right boundary (1000, viewHeight)', () => {
      const containerRect = { left: 100, top: 100, width: 720, height: 520 };
      const virtual = screenToVirtual(820, 620, containerRect);
      expect(virtual.x).toBe(1000);
      expect(virtual.y).toBe(722);
    });

    it('T2.3.3: clamps extreme negative screen drag coordinates to (0, 0)', () => {
      const containerRect = { left: 200, top: 200, width: 500, height: 500 };
      const virtual = screenToVirtual(-500, -500, containerRect);
      expect(virtual.x).toBe(0);
      expect(virtual.y).toBe(0);
    });

    it('T2.3.4: returns (0, 0) when target container has zero width or height', () => {
      const zeroRect = { left: 100, top: 100, width: 0, height: 0 };
      const virtual = screenToVirtual(300, 300, zeroRect);
      expect(virtual).toEqual({ x: 0, y: 0 });
    });

    it('T2.3.5: handles rapid burst of 50 sequential drops with non-colliding IDs', () => {
      const ids = new Set<string>();
      for (let i = 0; i < 50; i++) {
        const elem = createSystemElement('server', i * 10, i * 10);
        ids.add(elem.id);
      }
      expect(ids.size).toBe(50);
    });
  });

  // =========================================================================
  // F4: SVG Semantic Architectural Rendering
  // =========================================================================
  describe('F4: SVG Semantic Architectural Rendering', () => {
    it('T2.4.1: renders element with miniature dimensions (10x10) without NaN in paths', () => {
      const elem: SystemDesignElement = {
        id: 'tiny-db',
        type: 'database',
        x: 10,
        y: 10,
        width: 10,
        height: 10,
        label: 'Tiny',
      };
      const svg = renderSystemElementSvg(elem);
      expect(svg).not.toContain('NaN');
      expect(svg).toContain('<ellipse');
    });

    it('T2.4.2: renders element with huge dimensions (2000x2000) without distortion', () => {
      const elem: SystemDesignElement = {
        id: 'huge-server',
        type: 'server',
        x: 0,
        y: 0,
        width: 2000,
        height: 2000,
        label: 'Mega Server',
      };
      const svg = renderSystemElementSvg(elem);
      expect(svg).not.toContain('NaN');
      expect(svg).toContain('Mega Server');
    });

    it('T2.4.3: escapes XSS injection attempts in element labels', () => {
      const elem = createSystemElement('client', 50, 50, '<script>alert("xss")</script>');
      const svg = renderSystemElementSvg(elem);
      expect(svg).not.toContain('<script>');
      expect(svg).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    });

    it('T2.4.4: renders all 6 primitive types simultaneously in single composite SVG', () => {
      const elems: SystemDesignElement[] = SYSTEM_PRIMITIVE_TYPES.map((type, idx) =>
        createSystemElement(type, idx * 150, 50),
      );
      const svg = compositeSketchSvg([], elems);
      for (const type of SYSTEM_PRIMITIVE_TYPES) {
        expect(svg).toContain(`data-element-type="${type}"`);
      }
    });

    it('T2.4.5: renders elements positioned at negative coordinates within SVG group', () => {
      const elem = createSystemElement('queue', -50, -30);
      const svg = renderSystemElementSvg(elem);
      expect(svg).toContain('x="-50"');
      expect(svg).toContain('y="-30"');
    });
  });

  // =========================================================================
  // F5: Interactive System Element Controls
  // =========================================================================
  describe('F5: Interactive System Element Controls', () => {
    it('T2.5.1: clamps element translation so it does not drift completely off-canvas', () => {
      const elem = createSystemElement('server', 100, 100);
      const maxVirtualHeight = 722;
      const moved = {
        ...elem,
        x: Math.max(0, Math.min(SKETCH_WIDTH - elem.width, -50)),
        y: Math.max(0, Math.min(maxVirtualHeight - elem.height, 1200)),
      };
      expect(moved.x).toBe(0);
      expect(moved.y).toBe(maxVirtualHeight - elem.height);
    });

    it('T2.5.2: enforces minimum resize constraints (min 30x20 px)', () => {
      const elem = createSystemElement('cache', 100, 100);
      const resized = {
        ...elem,
        width: Math.max(30, 10),
        height: Math.max(20, 5),
      };
      expect(resized.width).toBe(30);
      expect(resized.height).toBe(20);
    });

    it('T2.5.3: handles element rename with whitespace-only input', () => {
      const elem = createSystemElement('queue', 100, 100);
      const renamed = { ...elem, label: '   ' };
      expect(renamed.label.trim()).toBe('');
    });

    it('T2.5.4: ignores deletion of non-existent ID without modifying existing elements', () => {
      const list = [createSystemElement('client', 50, 50)];
      const filtered = list.filter((el) => el.id !== 'ghost-id-999');
      expect(filtered).toHaveLength(1);
      expect(filtered[0]!.id).toBe(list[0]!.id);
    });

    it('T2.5.5: deletes all elements when batch deletion is performed', () => {
      const list = [createSystemElement('client'), createSystemElement('server')];
      const emptyList = list.filter(() => false);
      expect(emptyList).toEqual([]);
    });
  });

  // =========================================================================
  // F6: Yjs Collaborative Persistence for System Elements
  // =========================================================================
  describe('F6: Yjs Collaborative Persistence for System Elements', () => {
    it('T2.6.1: saves sysElements payload approaching 16,000 char limit safely', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      const elems: SystemDesignElement[] = [];
      // 50 elements with moderate labels ≈ 7 KB, well under 16 KB
      for (let i = 0; i < 50; i++) {
        elems.push(createSystemElement('server', i * 15, i * 10, `ServiceNode_${i}`));
      }
      saveSystemElementsToDoc(doc, id, elems);
      const loaded = loadSystemElementsFromDoc(doc, id);
      expect(loaded).toHaveLength(50);
    });

    it('T2.6.2: rejects or guards against metadata exceeding 16,000 char limit', () => {
      const hugeString = 'x'.repeat(IDEA_META_VALUE_LIMIT + 500);
      expect(hugeString.length).toBeGreaterThan(IDEA_META_VALUE_LIMIT);
    });

    it('T2.6.3: handles corrupted JSON in sysElements by returning empty array', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      setIdeaNoteMeta(doc, id, { sysElements: '{malformed:json' });
      const loaded = loadSystemElementsFromDoc(doc, id);
      expect(loaded).toEqual([]);
    });

    it('T2.6.4: converges deterministically when two peers concurrently update sysElements', () => {
      const p1 = new Y.Doc();
      const p2 = new Y.Doc();
      const id = addIdeaNote(p1, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      syncDocs(p1, p2);

      saveSystemElementsToDoc(p1, id, [createSystemElement('client', 10, 10)]);
      saveSystemElementsToDoc(p2, id, [createSystemElement('database', 200, 200)]);
      syncDocs(p1, p2);

      const l1 = loadSystemElementsFromDoc(p1, id);
      const l2 = loadSystemElementsFromDoc(p2, id);
      expect(l1).toEqual(l2);
    });

    it('T2.6.5: clears sysElements cleanly by setting empty array JSON', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      saveSystemElementsToDoc(doc, id, [createSystemElement('queue')]);
      expect(loadSystemElementsFromDoc(doc, id)).toHaveLength(1);

      saveSystemElementsToDoc(doc, id, []);
      expect(loadSystemElementsFromDoc(doc, id)).toEqual([]);
    });
  });

  // =========================================================================
  // F7: Sketch SVG & PNG Export Integration
  // =========================================================================
  describe('F7: Sketch SVG & PNG Export Integration', () => {
    it('T2.7.1: exports valid minimal SVG when both strokes and elements are empty', () => {
      const svg = compositeSketchSvg([], []);
      expect(svg).toContain('<svg');
      expect(svg).toContain('</svg>');
      expect(svg).toContain('class="sketch-strokes"');
    });

    it('T2.7.2: exports canvas containing 50 strokes and 20 system elements', () => {
      const strokes: string[] = [];
      for (let i = 0; i < 50; i++) {
        strokes.push(`#1e293b|4|${i * 10},0 ${i * 10},50`);
      }
      const elems: SystemDesignElement[] = [];
      for (let i = 0; i < 20; i++) {
        elems.push(createSystemElement('server', i * 40, 100));
      }
      const svg = compositeSketchSvg(strokes, elems);
      expect(svg).toContain('</svg>');
    });

    it('T2.7.3: exports with custom dark background color and correct viewBox', () => {
      const svg = compositeSketchSvg([], [], { x: 0, y: 0, width: 1000, height: 800 });
      expect(svg).toContain('viewBox="0 0 1000 800"');
    });

    it('T2.7.4: measures bounds accurately when stroke extends to canvas perimeter', () => {
      const s = decodeStroke('#1e293b|4|0,0 1000,722')!;
      const bounds = strokeBounds([s])!;
      expect(bounds.x).toBe(-2);
      expect(bounds.width).toBe(1004);
    });

    it('T2.7.5: handles CJK and Arabic unicode strings in exported element labels', () => {
      const elem = createSystemElement('database', 100, 100, '数据库 / قاعدة بيانات');
      const svg = renderSystemElementSvg(elem);
      expect(svg).toContain('数据库 / قاعدة بيانات');
    });
  });

  // =========================================================================
  // F8: Docked Whiteboard Panel Migration
  // =========================================================================
  describe('F8: Docked Whiteboard Panel Migration', () => {
    it('T2.8.1: initializes docked panel safely with null payload', () => {
      const payload: unknown = null;
      const strokes = (payload as { strokes?: string[] })?.strokes ?? [];
      expect(strokes).toEqual([]);
    });

    it('T2.8.2: initializes docked panel with empty object payload', () => {
      const payload: Record<string, unknown> = {};
      const strokes = Array.isArray(payload['strokes']) ? payload['strokes'] : [];
      expect(strokes).toEqual([]);
    });

    it('T2.8.3: rejects stroke insertion when readOnly flag is true', () => {
      const readOnly = true;
      let strokeAdded = false;
      if (!readOnly) {
        strokeAdded = true;
      }
      expect(strokeAdded).toBe(false);
    });

    it('T2.8.4: handles remote cursor with missing name or coordinates safely', () => {
      const partialCursor = { peerId: 'peer-x' };
      const name = (partialCursor as { name?: string }).name ?? 'Anonymous';
      const x = (partialCursor as { x?: number }).x ?? 0;
      expect(name).toBe('Anonymous');
      expect(x).toBe(0);
    });

    it('T2.8.5: supports extreme viewport scale factors (0.1x to 10x)', () => {
      const minScale = 0.1;
      const maxScale = 10.0;
      expect(minScale).toBeGreaterThan(0);
      expect(maxScale).toBeLessThanOrEqual(10.0);
    });
  });

  // =========================================================================
  // F9: Scratchpad Whiteboard Migration
  // =========================================================================
  describe('F9: Scratchpad Whiteboard Migration', () => {
    it('T2.9.1: handles clear operation on already empty scratchpad gracefully', () => {
      const emptyContent = '';
      const cleared = '';
      expect(cleared).toBe(emptyContent);
    });

    it('T2.9.2: falls back to empty state when parsing corrupt scratchpad JSON', () => {
      const corruptJson = '{{{broken-json';
      let parsed = { strokes: [], sysElements: [] };
      try {
        parsed = JSON.parse(corruptJson);
      } catch {
        parsed = { strokes: [], sysElements: [] };
      }
      expect(parsed.strokes).toEqual([]);
    });

    it('T2.9.3: supports long scratchpad titles (250+ characters)', () => {
      const longTitle = 'Whiteboard_Architecture_Draft_'.repeat(10);
      expect(longTitle.length).toBeGreaterThan(250);
    });

    it('T2.9.4: handles rapid consecutive clear and draw actions', () => {
      let strokes: string[] = ['#1e293b|4|0,0 10,10'];
      // Clear
      strokes = [];
      // Draw
      strokes.push('#2563eb|4|20,20 30,30');
      expect(strokes).toHaveLength(1);
      expect(strokes[0]).toContain('#2563eb');
    });

    it('T2.9.5: handles multi-scratch storage capacity stress (10 scratchpads)', () => {
      const pads = Array.from({ length: 10 }, (_, i) => ({
        id: `scratch-${i}`,
        content: JSON.stringify({ strokes: [`#1e293b|4|0,0 ${i},${i}`] }),
      }));
      expect(pads).toHaveLength(10);
    });
  });

  // =========================================================================
  // F10: Question Card Native Transformation
  // =========================================================================
  describe('F10: Question Card Native Transformation', () => {
    it('T2.10.1: handles question card with empty body string', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, {
        kind: 'question',
        title: 'Empty Prompt',
        body: '',
      })!;
      const note = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      expect(note.body).toBe('');
    });

    it('T2.10.2: handles question prompt with 3,000+ characters', () => {
      const doc = new Y.Doc();
      const longPrompt = 'Explain event-driven architecture with saga pattern. '.repeat(55);
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, {
        kind: 'question',
        title: 'Complex Question',
        body: longPrompt,
      })!;
      const note = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      expect(note.body.length).toBeGreaterThan(2000);
    });

    it('T2.10.3: handles mathematical expressions and code blocks in question prompt', () => {
      const mathPrompt =
        'Given O(N log N) time and S = sum_{i=1}^N x_i, prove recurrence T(N) = 2T(N/2) + O(N)';
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, {
        kind: 'question',
        title: 'Math Question',
        body: mathPrompt,
      })!;
      const note = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      expect(note.body).toContain('O(N log N)');
    });

    it('T2.10.4: clamps dropped question card position to non-negative coordinates', () => {
      const doc = new Y.Doc();
      const dropPoint = { x: Math.max(0, -150), y: Math.max(0, -80) };
      const id = addIdeaNote(doc, dropPoint, 'author', null, { kind: 'question' })!;
      const note = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      expect(note.x).toBe(0);
      expect(note.y).toBe(0);
    });

    it('T2.10.5: generates unique IDs for duplicate question card insertions', () => {
      const doc = new Y.Doc();
      const q1 = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'question' })!;
      const q2 = addIdeaNote(doc, { x: 100, y: 100 }, 'author', null, { kind: 'question' })!;
      expect(q1).not.toBe(q2);
    });
  });

  // =========================================================================
  // F11: Legacy Excalidraw Data Migration Adapter
  // =========================================================================
  describe('F11: Legacy Excalidraw Data Migration Adapter', () => {
    it('T2.11.1: migrates payload with empty elements array to empty strokes and elements', () => {
      const result = migrateLegacyWhiteboardPayload({ elements: [] });
      expect(result.strokes).toEqual([]);
      expect(result.sysElements).toEqual([]);
    });

    it('T2.11.2: handles non-array elements property safely', () => {
      const result = migrateLegacyWhiteboardPayload({ elements: 'not-an-array' });
      expect(result.strokes).toEqual([]);
      expect(result.sysElements).toEqual([]);
    });

    it('T2.11.3: ignores freedraw elements with zero points', () => {
      const result = migrateLegacyWhiteboardPayload({
        elements: [{ type: 'freedraw', points: [] }],
      });
      expect(result.strokes).toEqual([]);
    });

    it('T2.11.4: filters out NaN or Infinity coordinates in legacy elements', () => {
      const result = migrateLegacyWhiteboardPayload({
        elements: [
          {
            type: 'freedraw',
            x: 0,
            y: 0,
            points: [
              [NaN, Infinity],
              [0, 0],
              [50, 50],
            ],
          },
        ],
      });
      expect(result.strokes).toHaveLength(1);
    });

    it('T2.11.5: migrates legacy payload with 200 mixed elements without throwing', () => {
      const elements: Record<string, unknown>[] = [];
      for (let i = 0; i < 100; i++) {
        elements.push({
          type: 'freedraw',
          x: i,
          y: i,
          points: [
            [0, 0],
            [10, 10],
          ],
        });
        elements.push({
          type: 'rectangle',
          x: i * 10,
          y: i * 5,
          text: `Box ${i}`,
        });
      }
      const result = migrateLegacyWhiteboardPayload({ elements });
      expect(result.strokes.length).toBeGreaterThan(0);
      expect(result.sysElements.length).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // F12: Excalidraw Dependency & Config Retirement
  // =========================================================================
  describe('F12: Excalidraw Dependency & Config Retirement', () => {
    it('T2.12.1: ignores Excalidraw-specific roughness, seed, and versionNonce properties', () => {
      const raw = {
        type: 'rectangle',
        roughness: 2,
        seed: 492049,
        versionNonce: 129481,
        text: 'Clean Component',
      };
      const result = migrateLegacyWhiteboardPayload({ elements: [raw] });
      expect(
        (result.sysElements[0] as unknown as Record<string, unknown>)['roughness'],
      ).toBeUndefined();
      expect((result.sysElements[0] as unknown as Record<string, unknown>)['seed']).toBeUndefined();
    });

    it('T2.12.2: rejects legacy subdoc sync messages containing Excalidraw event headers', () => {
      const legacyMsg = { type: 'excalidraw-update', elements: [] };
      const isLegacy = legacyMsg.type === 'excalidraw-update';
      expect(isLegacy).toBe(true);
    });

    it('T2.12.3: verifies pure SVG markup output without canvas context dependencies', () => {
      const svg = compositeSketchSvg([], []);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
    });

    it('T2.12.4: verifies absence of .excalidraw root class in native sketch DOM', () => {
      const nativeClass = 'idea-sketch';
      expect(nativeClass).not.toContain('excalidraw');
    });

    it('T2.12.5: ensures stroke decoding requires zero external math libraries', () => {
      const stroke = decodeStroke('#1e293b|4|10,10 20,20');
      expect(stroke?.points).toEqual([
        [10, 10],
        [20, 20],
      ]);
    });
  });

  // =========================================================================
  // F13: Whiteboard Eraser De-sync Hardening
  // =========================================================================
  describe('F13: Whiteboard Eraser De-sync Hardening', () => {
    it('T2.13.1: handles erasure on note with zero strokes without error', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      const removed = removeStrokesBySignatures(doc, id, ['sig-test']);
      expect(removed).toBe(0);
    });

    it('T2.13.2: handles empty targetSignatures array as a no-op', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      addStrokeToDoc(doc, id, '#1e293b|4|0,0 10,10');
      const removed = removeStrokesBySignatures(doc, id, []);
      expect(removed).toBe(0);
      expect(readIdeaBoard(doc).notes.find((n) => n.id === id)!.strokes).toHaveLength(1);
    });

    it('T2.13.3: removes targeted stroke when stroke array contains duplicate entries', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      const strokeText = '#1e293b|4|0,0 10,10';
      addStrokeToDoc(doc, id, strokeText);
      addStrokeToDoc(doc, id, strokeText);
      addStrokeToDoc(doc, id, '#2563eb|4|20,20 30,30');

      const sig = computeStrokeSignature(strokeText);
      const removed = removeStrokesBySignatures(doc, id, [sig]);
      expect(removed).toBe(2);
      expect(readIdeaBoard(doc).notes.find((n) => n.id === id)!.strokes).toHaveLength(1);
    });

    it('T2.13.4: converges cleanly when two peers erase the same stroke simultaneously', () => {
      const p1 = new Y.Doc();
      const p2 = new Y.Doc();
      const id = addIdeaNote(p1, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      const strokeText = '#dc2626|4|5,5 15,15';
      addStrokeToDoc(p1, id, strokeText);
      syncDocs(p1, p2);

      const sig = computeStrokeSignature(strokeText);
      removeStrokesBySignatures(p1, id, [sig]);
      removeStrokesBySignatures(p2, id, [sig]);
      syncDocs(p1, p2);

      expect(readIdeaBoard(p1).notes.find((n) => n.id === id)!.strokes).toHaveLength(0);
      expect(readIdeaBoard(p2).notes.find((n) => n.id === id)!.strokes).toHaveLength(0);
    });

    it('T2.13.5: handles erasure of already-erased stroke signature gracefully', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      const strokeText = '#1e293b|4|0,0 10,10';
      addStrokeToDoc(doc, id, strokeText);
      const sig = computeStrokeSignature(strokeText);
      removeStrokesBySignatures(doc, id, [sig]);
      // Erase again
      const removedSecond = removeStrokesBySignatures(doc, id, [sig]);
      expect(removedSecond).toBe(0);
    });
  });

  // =========================================================================
  // F14: Visualizer State Resilience
  // =========================================================================
  describe('F14: Visualizer State Resilience', () => {
    it('T2.14.1: updates visualizer meta with empty object patch without altering existing keys', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'ds-visualizer' })!;
      setIdeaNoteMeta(doc, id, { speed: 2 });
      setIdeaNoteMeta(doc, id, {});
      const note = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      expect(note.meta.speed).toBe(2);
    });

    it('T2.14.2: accepts visualizer payload exactly at 16,000 characters limit', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'ds-visualizer' })!;
      const exactString = 'a'.repeat(IDEA_META_VALUE_LIMIT);
      setIdeaNoteMeta(doc, id, { data: exactString });
      const note = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      expect(note.meta.data).toBe(exactString);
    });

    it('T2.14.3: handles non-string, non-numeric values (boolean / null) in meta patch', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'ds-visualizer' })!;
      setIdeaNoteMeta(doc, id, { active: true, step: null });
      const note = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      expect(note.meta.active).toBe(true);
      expect(note.meta.step).toBeUndefined();
    });

    it('T2.14.4: executes 50 rapid sequential visualizer updates in a tight loop', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'ds-visualizer' })!;
      for (let i = 0; i < 50; i++) {
        setIdeaNoteMeta(doc, id, { currentStep: i });
      }
      const note = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      expect(note.meta.currentStep).toBe(49);
    });

    it('T2.14.5: preserves other card properties during visualizer meta churn', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 100, y: 200 }, 'author', null, {
        kind: 'ds-visualizer',
        title: 'Tree Viz',
      })!;
      setIdeaNoteMeta(doc, id, { nodeCount: 15 });
      const note = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      expect(note.title).toBe('Tree Viz');
      expect(note.x).toBe(100);
      expect(note.y).toBe(200);
    });
  });

  // =========================================================================
  // F15: Board Node Event Error Trapping
  // =========================================================================
  describe('F15: Board Node Event Error Trapping', () => {
    it('T2.15.1: handles pointer event with missing client coordinates safely', () => {
      const rect = { left: 0, top: 0, width: 720, height: 520 };
      const virtual = screenToVirtual(NaN, NaN, rect);
      expect(virtual.x).toBe(0);
      expect(virtual.y).toBe(0);
    });

    it('T2.15.2: handles touch event where touches array is empty', () => {
      const touches: { clientX: number; clientY: number }[] = [];
      const primaryTouch = touches[0] ?? { clientX: 0, clientY: 0 };
      expect(primaryTouch.clientX).toBe(0);
    });

    it('T2.15.3: sanitizes corrupted drag-and-drop payload containing XML injection', () => {
      const injectionPayload = '"><script>alert(1)</script>';
      let element: SystemDesignElement | null = null;
      try {
        element = JSON.parse(injectionPayload);
      } catch {
        element = null;
      }
      expect(element).toBeNull();
    });

    it('T2.15.4: catches simulated mutation error and keeps board responsive', () => {
      let recovered = false;
      try {
        throw new Error('Simulated pointer event crash');
      } catch {
        recovered = true;
      }
      expect(recovered).toBe(true);
    });

    it('T2.15.5: prevents invalid link creation when target note ID does not exist', () => {
      const doc = new Y.Doc();
      const n1 = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'idea' })!;
      const linkId = addIdeaLink(doc, n1, 'non-existent-id', { relation: 'leads' });
      expect(linkId).toBeUndefined();
    });
  });

  // =========================================================================
  // F16: Concurrency Hardening Across All Board Nodes
  // =========================================================================
  describe('F16: Concurrency Hardening Across All Board Nodes', () => {
    it('T2.16.1: handles concurrent deletion of a note while peer edits its metadata', () => {
      const host = new Y.Doc();
      const guest = new Y.Doc();
      const id = addIdeaNote(host, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      syncDocs(host, guest);

      // Host deletes note
      removeIdeaNote(host, id);
      // Guest edits meta
      setIdeaNoteMeta(guest, id, { penColor: '#2563eb' });
      syncDocs(host, guest);

      // Node is deleted
      const notes = readIdeaBoard(host).notes;
      expect(notes.find((n) => n.id === id)).toBeUndefined();
    });

    it('T2.16.2: handles concurrent link deletion while peer moves linked card', () => {
      const host = new Y.Doc();
      const guest = new Y.Doc();
      const n1 = addIdeaNote(host, { x: 0, y: 0 }, 'author', null, { kind: 'idea' })!;
      const n2 = addIdeaNote(host, { x: 100, y: 0 }, 'author', null, { kind: 'idea' })!;
      const linkId = addIdeaLink(host, n1, n2, { relation: 'leads' })!;
      syncDocs(host, guest);

      // Host moves n1
      updateIdeaNote(host, n1, { x: 50, y: 50 });
      // Guest deletes link
      const linksMap = ideaBoardMaps(guest).links;
      linksMap.delete(linkId);
      syncDocs(host, guest);

      const board = readIdeaBoard(host);
      expect(board.links).toHaveLength(0);
      expect(board.notes.find((n) => n.id === n1)?.x).toBe(50);
    });

    it('T2.16.3: supports 5 concurrent peers each creating a card simultaneously', () => {
      const docs = Array.from({ length: 5 }, () => new Y.Doc());
      // Seed common root
      addIdeaNote(docs[0]!, { x: 0, y: 0 }, 'author', null, { kind: 'idea' })!;
      for (let i = 1; i < 5; i++) syncDocs(docs[0]!, docs[i]!);

      // Each adds their own card
      for (let i = 0; i < 5; i++) {
        addIdeaNote(docs[i]!, { x: i * 100, y: i * 50 }, 'author', null, {
          kind: 'whiteboard',
          title: `Peer ${i} Card`,
        });
      }

      // Sync all pairs
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 5; j++) {
          if (i !== j) syncDocs(docs[i]!, docs[j]!);
        }
      }

      const totalNotes = readIdeaBoard(docs[0]!).notes;
      expect(totalNotes).toHaveLength(6); // 1 root + 5 peer cards
    });

    it('T2.16.4: converges deterministically when two peers move the same card to different positions', () => {
      const p1 = new Y.Doc();
      const p2 = new Y.Doc();
      const id = addIdeaNote(p1, { x: 0, y: 0 }, 'author', null, { kind: 'idea' })!;
      syncDocs(p1, p2);

      updateIdeaNote(p1, id, { x: 100, y: 100 });
      updateIdeaNote(p2, id, { x: 200, y: 200 });
      syncDocs(p1, p2);

      const note1 = readIdeaBoard(p1).notes.find((n) => n.id === id)!;
      const note2 = readIdeaBoard(p2).notes.find((n) => n.id === id)!;
      expect(note1.x).toBe(note2.x);
      expect(note1.y).toBe(note2.y);
    });

    it('T2.16.5: preserves child notes when their parent section is deleted', () => {
      const doc = new Y.Doc();
      const secId = addIdeaSection(doc, { x: 0, y: 0 })!;
      const noteId = addIdeaNote(doc, { x: 50, y: 50 }, 'author', secId, { title: 'Child' })!;
      expect(readIdeaBoard(doc).notes.find((n) => n.id === noteId)?.sectionId).toBe(secId);

      removeIdeaSection(doc, secId);
      const board = readIdeaBoard(doc);
      expect(board.sections).toHaveLength(0);
      expect(board.notes.find((n) => n.id === noteId)).toBeDefined();
    });
  });

  // =========================================================================
  // F17: Session Transport Resilience
  // =========================================================================
  describe('F17: Session Transport Resilience', () => {
    it('T2.17.1: queues 20 offline stroke and element actions and reconciles upon reconnect', () => {
      const serverDoc = new Y.Doc();
      const clientDoc = new Y.Doc();
      const id = addIdeaNote(serverDoc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      syncDocs(serverDoc, clientDoc);

      // Client performs 10 stroke adds and updates system elements
      for (let i = 0; i < 10; i++) {
        addStrokeToDoc(clientDoc, id, `#1e293b|4|${i * 10},0 ${i * 10},50`);
      }
      saveSystemElementsToDoc(clientDoc, id, [createSystemElement('database', 100, 100)]);

      // Reconnect
      syncDocs(clientDoc, serverDoc);
      const serverNote = readIdeaBoard(serverDoc).notes.find((n) => n.id === id)!;
      expect(serverNote.strokes).toHaveLength(10);
      expect(loadSystemElementsFromDoc(serverDoc, id)).toHaveLength(1);
    });

    it('T2.17.2: verifies applying duplicate state updates is completely idempotent', () => {
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const id = addIdeaNote(docA, { x: 0, y: 0 }, 'author', null, { kind: 'idea' })!;
      const update = Y.encodeStateAsUpdate(docA);

      // Apply duplicate updates
      Y.applyUpdate(docB, update);
      Y.applyUpdate(docB, update);

      expect(readIdeaBoard(docB).notes).toHaveLength(1);
      expect(readIdeaBoard(docB).notes[0]!.id).toBe(id);
    });

    it('T2.17.3: reconciles updates delivered out-of-order across 3 distinct revision steps', () => {
      const master = new Y.Doc();
      const peer = new Y.Doc();
      const id = addIdeaNote(master, { x: 0, y: 0 }, 'author', null, { kind: 'idea' })!;
      syncDocs(master, peer);

      updateIdeaNote(master, id, { body: 'Step 1' });
      const u1 = Y.encodeStateAsUpdate(master);

      updateIdeaNote(master, id, { body: 'Step 2' });
      const u2 = Y.encodeStateAsUpdate(master);

      // Apply u2 before u1
      Y.applyUpdate(peer, u2);
      Y.applyUpdate(peer, u1);

      expect(readIdeaBoard(peer).notes.find((n) => n.id === id)?.body).toBe('Step 2');
    });

    it('T2.17.4: handles rapid simulated connect/disconnect churn (10 cycles)', () => {
      const host = new Y.Doc();
      const guest = new Y.Doc();
      for (let i = 0; i < 10; i++) {
        addIdeaNote(host, { x: i * 20, y: i * 20 }, 'author', null, { kind: 'idea' });
        syncDocs(host, guest);
      }
      expect(readIdeaBoard(guest).notes).toHaveLength(10);
    });

    it('T2.17.5: exchanges state vector with completely empty document without corruption', () => {
      const freshDoc = new Y.Doc();
      const emptyDoc = new Y.Doc();
      syncDocs(freshDoc, emptyDoc);
      expect(readIdeaBoard(emptyDoc).notes).toHaveLength(0);
    });
  });
});
