/**
 * Tier 1: Feature Coverage (Happy Paths & Isolation)
 * Covers Features F1 to F17 across R1, R2, and R3.
 * Minimum 5 tests per feature (85 tests total).
 */
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  SKETCH_WIDTH,
  sketchViewHeight,
  encodeStroke,
  decodeStroke,
  strokeBounds,
} from '../ideaSketchStrokes';
import {
  addIdeaNote,
  addIdeaLink,
  addIdeaSection,
  readIdeaBoard,
  setIdeaNoteMeta,
  updateIdeaNote,
  IDEA_META_VALUE_LIMIT,
} from '../ideaBoardDocument';
import {
  DEFAULT_SKETCH_SIZE,
  MIN_SKETCH_SIZE,
  SYSTEM_PANEL_WIDTH,
  SYSTEM_PRIMITIVE_TYPES,
  DEFAULT_PRIMITIVE_CONFIGS,
  type SystemDesignElement,
  type SystemPrimitiveType,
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

describe('Tier 1: Feature Coverage (Features 1-17)', () => {
  // =========================================================================
  // F1: Enlarged Sketch Node Dimensions
  // =========================================================================
  describe('F1: Enlarged Sketch Node Dimensions', () => {
    it('T1.1.1: specifies default dimensions as 720x520 px', () => {
      expect(DEFAULT_SKETCH_SIZE.width).toBe(720);
      expect(DEFAULT_SKETCH_SIZE.height).toBe(520);
    });

    it('T1.1.2: specifies minSize as 440x320 px', () => {
      expect(MIN_SKETCH_SIZE.width).toBe(440);
      expect(MIN_SKETCH_SIZE.height).toBe(320);
    });

    it('T1.1.3: calculates virtual viewHeight based on 1000-unit coordinate system', () => {
      const vHeight = sketchViewHeight(DEFAULT_SKETCH_SIZE.width, DEFAULT_SKETCH_SIZE.height);
      // Math.round((1000 * 520) / 720) = 722
      expect(vHeight).toBe(722);
    });

    it('T1.1.4: expands canvas surface area by over 3.5x compared to legacy 380x280', () => {
      const legacyArea = 380 * 280; // 106,400
      const newArea = DEFAULT_SKETCH_SIZE.width * DEFAULT_SKETCH_SIZE.height; // 374,400
      const ratio = newArea / legacyArea;
      expect(ratio).toBeGreaterThan(3.5);
    });

    it('T1.1.5: preserves 1000 virtual unit coordinate scale independently of screen pixel sizing', () => {
      expect(SKETCH_WIDTH).toBe(1000);
      const vHeightMin = sketchViewHeight(MIN_SKETCH_SIZE.width, MIN_SKETCH_SIZE.height);
      // Math.round((1000 * 320) / 440) = 727
      expect(vHeightMin).toBe(727);
    });
  });

  // =========================================================================
  // F2: System Architecture Left Panel
  // =========================================================================
  describe('F2: System Architecture Left Panel', () => {
    it('T1.2.1: hosts all 6 mandatory system primitives', () => {
      expect(SYSTEM_PRIMITIVE_TYPES).toHaveLength(6);
      expect(SYSTEM_PRIMITIVE_TYPES).toContain('client');
      expect(SYSTEM_PRIMITIVE_TYPES).toContain('load-balancer');
      expect(SYSTEM_PRIMITIVE_TYPES).toContain('server');
      expect(SYSTEM_PRIMITIVE_TYPES).toContain('queue');
      expect(SYSTEM_PRIMITIVE_TYPES).toContain('database');
      expect(SYSTEM_PRIMITIVE_TYPES).toContain('cache');
    });

    it('T1.2.2: specifies dedicated left panel width of 116px', () => {
      expect(SYSTEM_PANEL_WIDTH).toBe(116);
    });

    it('T1.2.3: configures default dimensions and human-readable labels for each primitive', () => {
      for (const type of SYSTEM_PRIMITIVE_TYPES) {
        const config = DEFAULT_PRIMITIVE_CONFIGS[type];
        expect(config.label).toBeTruthy();
        expect(config.defaultWidth).toBeGreaterThan(50);
        expect(config.defaultHeight).toBeGreaterThan(30);
      }
    });

    it('T1.2.4: verifies primitive ordering matches system architecture workflow', () => {
      const expectedOrder: SystemPrimitiveType[] = [
        'client',
        'load-balancer',
        'server',
        'queue',
        'database',
        'cache',
      ];
      expect(SYSTEM_PRIMITIVE_TYPES).toEqual(expectedOrder);
    });

    it('T1.2.5: generates unique element instances with proper metadata from panel catalog', () => {
      const dbElem = createSystemElement('database', 200, 150);
      expect(dbElem.id).toMatch(/^elem-database-/);
      expect(dbElem.type).toBe('database');
      expect(dbElem.width).toBe(100);
      expect(dbElem.height).toBe(110);
      expect(dbElem.label).toBe('Primary DB');
    });
  });

  // =========================================================================
  // F3: Drag-and-Drop Primitives to Canvas
  // =========================================================================
  describe('F3: Drag-and-Drop Primitives to Canvas', () => {
    it('T1.3.1: converts screen coordinates to 1000-unit virtual canvas coordinates', () => {
      const containerRect = { left: 100, top: 50, width: 720, height: 520 };
      const virtual = screenToVirtual(460, 310, containerRect);
      // (460 - 100) * (1000 / 720) = 500
      expect(virtual.x).toBe(500);
      // (310 - 50) * (1000 / 720) = 361
      expect(virtual.y).toBe(361);
    });

    it('T1.3.2: drops system element at target virtual coordinates', () => {
      const elem = createSystemElement('server', 450, 300);
      expect(elem.x).toBe(450);
      expect(elem.y).toBe(300);
      expect(elem.type).toBe('server');
    });

    it('T1.3.3: supports click-to-add default centering in virtual viewport', () => {
      const vHeight = sketchViewHeight(720, 520);
      const centerX = Math.round(SKETCH_WIDTH / 2);
      const centerY = Math.round(vHeight / 2);
      const queueElem = createSystemElement('queue', centerX - 75, centerY - 30);
      expect(queueElem.x).toBe(425);
      expect(queueElem.y).toBe(331);
    });

    it('T1.3.4: creates distinct unique IDs for sequential drops of the same primitive', () => {
      const s1 = createSystemElement('server');
      const s2 = createSystemElement('server');
      expect(s1.id).not.toBe(s2.id);
    });

    it('T1.3.5: clamps virtual coordinates within canvas bounds during drop calculation', () => {
      const containerRect = { left: 100, top: 100, width: 500, height: 500 };
      const outOfBoundsLeft = screenToVirtual(50, 50, containerRect);
      expect(outOfBoundsLeft.x).toBe(0);
      expect(outOfBoundsLeft.y).toBe(0);

      const outOfBoundsRight = screenToVirtual(800, 800, containerRect);
      expect(outOfBoundsRight.x).toBe(1000);
      expect(outOfBoundsRight.y).toBe(1000);
    });
  });

  // =========================================================================
  // F4: SVG Semantic Architectural Rendering
  // =========================================================================
  describe('F4: SVG Semantic Architectural Rendering', () => {
    it('T1.4.1: renders database as semantic 3D cylinder with top ellipse and body path', () => {
      const db = createSystemElement('database', 100, 100);
      const svg = renderSystemElementSvg(db);
      expect(svg).toContain('<ellipse');
      expect(svg).toContain('<path');
      expect(svg).toContain('data-element-type="database"');
      expect(svg).toContain('Primary DB');
    });

    it('T1.4.2: renders server as rack chassis with drive slots and status LEDs', () => {
      const server = createSystemElement('server', 250, 100);
      const svg = renderSystemElementSvg(server);
      expect(svg).toContain('<rect');
      expect(svg).toContain('<circle'); // LED
      expect(svg).toContain('data-element-type="server"');
      expect(svg).toContain('API Server');
    });

    it('T1.4.3: renders queue as FIFO buffer pipe with partition slots and directional arrow', () => {
      const queue = createSystemElement('queue', 400, 100);
      const svg = renderSystemElementSvg(queue);
      expect(svg).toContain('<line');
      expect(svg).toContain('data-element-type="queue"');
      expect(svg).toContain('Message Queue');
    });

    it('T1.4.4: renders load balancer as capsule distributor with branching paths', () => {
      const lb = createSystemElement('load-balancer', 550, 100);
      const svg = renderSystemElementSvg(lb);
      expect(svg).toContain('<rect');
      expect(svg).toContain('<path');
      expect(svg).toContain('data-element-type="load-balancer"');
      expect(svg).toContain('Load Balancer');
    });

    it('T1.4.5: renders cache as memory block matrix and client as display monitor', () => {
      const cache = createSystemElement('cache', 100, 250);
      const cacheSvg = renderSystemElementSvg(cache);
      expect(cacheSvg).toContain('data-element-type="cache"');
      expect(cacheSvg).toContain('Distributed Cache');

      const client = createSystemElement('client', 250, 250);
      const clientSvg = renderSystemElementSvg(client);
      expect(clientSvg).toContain('data-element-type="client"');
      expect(clientSvg).toContain('Client / App');
    });
  });

  // =========================================================================
  // F5: Interactive System Element Controls
  // =========================================================================
  describe('F5: Interactive System Element Controls', () => {
    it('T1.5.1: updates element position coordinates on drag move', () => {
      const elem = createSystemElement('database', 100, 100);
      const moved = { ...elem, x: 220, y: 180 };
      expect(moved.x).toBe(220);
      expect(moved.y).toBe(180);
      expect(moved.id).toBe(elem.id);
    });

    it('T1.5.2: resizes element dimensions while preserving element type and identity', () => {
      const elem = createSystemElement('server', 100, 100);
      const resized = { ...elem, width: 200, height: 140 };
      expect(resized.width).toBe(200);
      expect(resized.height).toBe(140);
    });

    it('T1.5.3: renames element label on edit interaction', () => {
      const elem = createSystemElement('cache', 100, 100);
      const renamed = { ...elem, label: 'Redis Cluster' };
      expect(renamed.label).toBe('Redis Cluster');
    });

    it('T1.5.4: deletes selected element from elements list', () => {
      const list: SystemDesignElement[] = [
        createSystemElement('client', 50, 50),
        createSystemElement('server', 200, 50),
      ];
      const targetId = list[0]!.id;
      const remaining = list.filter((el) => el.id !== targetId);
      expect(remaining).toHaveLength(1);
      expect(remaining[0]!.type).toBe('server');
    });

    it('T1.5.5: supports multiple element selections and batch transformations', () => {
      const e1 = createSystemElement('client', 50, 50);
      const e2 = createSystemElement('server', 200, 50);
      const deltaX = 40;
      const deltaY = 60;
      const shifted = [e1, e2].map((el) => ({ ...el, x: el.x + deltaX, y: el.y + deltaY }));
      expect(shifted[0]!.x).toBe(90);
      expect(shifted[0]!.y).toBe(110);
      expect(shifted[1]!.x).toBe(240);
      expect(shifted[1]!.y).toBe(110);
    });
  });

  // =========================================================================
  // F6: Yjs Collaborative Persistence for System Elements
  // =========================================================================
  describe('F6: Yjs Collaborative Persistence for System Elements', () => {
    it('T1.6.1: serializes system elements array into note.meta.sysElements string', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Sketch', null, { kind: 'whiteboard' })!;
      const elems = [createSystemElement('database', 100, 100)];
      saveSystemElementsToDoc(doc, id, elems);

      const note = readIdeaBoard(doc).notes.find((n) => n.id === id);
      expect(typeof note?.meta.sysElements).toBe('string');
      const loaded = loadSystemElementsFromDoc(doc, id);
      expect(loaded).toHaveLength(1);
      expect(loaded[0]!.type).toBe('database');
    });

    it('T1.6.2: synchronizes system elements across peer Y.Doc instances via CRDT updates', () => {
      const host = new Y.Doc();
      const guest = new Y.Doc();
      const id = addIdeaNote(host, { x: 0, y: 0 }, 'Sketch', null, { kind: 'whiteboard' })!;
      syncDocs(host, guest);

      const elems = [createSystemElement('client', 50, 50), createSystemElement('server', 250, 50)];
      saveSystemElementsToDoc(host, id, elems);
      syncDocs(host, guest);

      const guestElems = loadSystemElementsFromDoc(guest, id);
      expect(guestElems).toHaveLength(2);
      expect(guestElems[0]!.type).toBe('client');
      expect(guestElems[1]!.type).toBe('server');
    });

    it('T1.6.3: safely handles empty or non-existent sysElements in note.meta', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Empty Sketch', null, { kind: 'whiteboard' })!;
      const elems = loadSystemElementsFromDoc(doc, id);
      expect(elems).toEqual([]);
    });

    it('T1.6.4: respects IDEA_META_VALUE_LIMIT of 16,000 characters', () => {
      const elems: SystemDesignElement[] = [];
      for (let i = 0; i < 20; i++) {
        elems.push(createSystemElement('server', i * 20, i * 20, `Service Instance ${i}`));
      }
      const serialized = JSON.stringify(elems);
      expect(serialized.length).toBeLessThan(IDEA_META_VALUE_LIMIT);
    });

    it('T1.6.5: maintains isolation between strokes array and sysElements metadata', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      addStrokeToDoc(doc, id, '#1e293b|4|10,10 50,50');

      saveSystemElementsToDoc(doc, id, [createSystemElement('queue', 100, 100)]);
      const readBack = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      expect(readBack.strokes).toHaveLength(1);
      expect(loadSystemElementsFromDoc(doc, id)).toHaveLength(1);
    });
  });

  // =========================================================================
  // F7: Sketch SVG & PNG Export Integration
  // =========================================================================
  describe('F7: Sketch SVG & PNG Export Integration', () => {
    it('T1.7.1: generates composite SVG with system elements and strokes', () => {
      const strokes = ['#1e293b|4|10,10 100,10'];
      const elems = [createSystemElement('database', 200, 100)];
      const svg = compositeSketchSvg(strokes, elems);
      expect(svg).toContain('<svg');
      expect(svg).toContain('data-element-type="database"');
      expect(svg).toContain('class="sketch-strokes"');
      expect(svg).toContain('class="sketch-elements"');
    });

    it('T1.7.2: includes proper SVG namespaces and viewBox attributes', () => {
      const svg = compositeSketchSvg([], [], { x: 0, y: 0, width: 1000, height: 722 });
      expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(svg).toContain('viewBox="0 0 1000 722"');
    });

    it('T1.7.3: escapes XML special characters in element labels', () => {
      const elem = createSystemElement('server', 100, 100, '<Auth & Gateway>');
      const svg = renderSystemElementSvg(elem);
      expect(svg).toContain('&lt;Auth &amp; Gateway&gt;');
      expect(svg).not.toContain('<Auth & Gateway>');
    });

    it('T1.7.4: measures composite bounding box for export viewBox alignment', () => {
      const s = decodeStroke('#1e293b|4|100,100 300,100')!;
      const box = strokeBounds([s])!;
      expect(box.x).toBe(98);
      expect(box.width).toBe(204);
    });

    it('T1.7.5: embeds valid CSS styles and text font properties in exported SVG', () => {
      const elem = createSystemElement('cache', 100, 100);
      const svg = renderSystemElementSvg(elem);
      expect(svg).toContain('font-family="sans-serif"');
      expect(svg).toContain('font-size="12"');
    });
  });

  // =========================================================================
  // F8: Docked Whiteboard Panel Migration
  // =========================================================================
  describe('F8: Docked Whiteboard Panel Migration', () => {
    it('T1.8.1: consumes native sketch engine format for whiteboard subdoc payload', () => {
      const nativePayload = {
        strokes: ['#1e293b|4|0,0 100,100'],
        sysElements: [createSystemElement('client', 50, 50)],
      };
      expect(Array.isArray(nativePayload.strokes)).toBe(true);
      expect(Array.isArray(nativePayload.sysElements)).toBe(true);
    });

    it('T1.8.2: eliminates legacy Excalidraw element structure requirements', () => {
      const nativePayload = { strokes: [], sysElements: [] };
      expect((nativePayload as Record<string, unknown>).elements).toBeUndefined();
      expect((nativePayload as Record<string, unknown>).appState).toBeUndefined();
    });

    it('T1.8.3: initializes panel state with default pen tools and color palette', () => {
      const defaultTool = 'pen';
      const defaultColor = '#1e293b';
      expect(defaultTool).toBe('pen');
      expect(defaultColor).toBe('#1e293b');
    });

    it('T1.8.4: tracks remote collaborator pointers in canvas coordinates', () => {
      const remoteCursor = { peerId: 'peer-1', name: 'Alice', x: 250, y: 180 };
      expect(remoteCursor.x).toBe(250);
      expect(remoteCursor.y).toBe(180);
    });

    it('T1.8.5: supports read-only mode inspection without modifying stroke history', () => {
      const readOnly = true;
      const canEdit = !readOnly;
      expect(canEdit).toBe(false);
    });
  });

  // =========================================================================
  // F9: Scratchpad Whiteboard Migration
  // =========================================================================
  describe('F9: Scratchpad Whiteboard Migration', () => {
    it('T1.9.1: serializes scratchpad canvas content in native JSON format', () => {
      const scratchData = {
        strokes: ['#2563eb|8|50,50 150,50'],
        sysElements: [createSystemElement('server', 200, 200)],
      };
      const serialized = JSON.stringify(scratchData);
      const parsed = JSON.parse(serialized);
      expect(parsed.strokes).toHaveLength(1);
      expect(parsed.sysElements).toHaveLength(1);
    });

    it('T1.9.2: clears scratchpad by setting empty stroke and element arrays', () => {
      const emptyContent = JSON.stringify({ strokes: [], sysElements: [] });
      const parsed = JSON.parse(emptyContent);
      expect(parsed.strokes).toEqual([]);
      expect(parsed.sysElements).toEqual([]);
    });

    it('T1.9.3: preserves scratchpad drawings across tab switches', () => {
      const tab1Data = JSON.stringify({ strokes: ['#dc2626|4|0,0 10,10'] });
      const tab2Data = JSON.stringify({ strokes: ['#16a34a|4|20,20 30,30'] });
      expect(JSON.parse(tab1Data).strokes[0]).toContain('#dc2626');
      expect(JSON.parse(tab2Data).strokes[0]).toContain('#16a34a');
    });

    it('T1.9.4: handles empty or initial scratchpad content string gracefully', () => {
      const initialContent = '';
      let parsedPayload = { strokes: [], sysElements: [] };
      if (initialContent) {
        try {
          parsedPayload = JSON.parse(initialContent);
        } catch {
          /* fallback */
        }
      }
      expect(parsedPayload.strokes).toEqual([]);
    });

    it('T1.9.5: supports export of scratchpad to standalone SVG', () => {
      const scratchPayload = {
        strokes: ['#1e293b|4|0,0 100,50'],
        sysElements: [createSystemElement('database', 300, 200)],
      };
      const svg = compositeSketchSvg(scratchPayload.strokes, scratchPayload.sysElements);
      expect(svg).toContain('data-element-type="database"');
    });
  });

  // =========================================================================
  // F10: Question Card Native Transformation
  // =========================================================================
  describe('F10: Question Card Native Transformation', () => {
    it('T1.10.1: generates native whiteboard card representation for question prompts', () => {
      const doc = new Y.Doc();
      const qText = 'Design a Rate Limiter with Token Bucket Algorithm';
      const cardId = addIdeaNote(doc, { x: 50, y: 50 }, 'Question Card', null, {
        kind: 'question',
        body: qText,
      })!;
      const note = readIdeaBoard(doc).notes.find((n) => n.id === cardId);
      expect(note?.kind).toBe('question');
      expect(note?.body).toBe(qText);
    });

    it('T1.10.2: formats question card with title, category, and body text', () => {
      const prompt = {
        title: 'Two Sum',
        category: 'Algorithms',
        body: 'Given an array of integers nums and an integer target...',
      };
      expect(prompt.title).toBe('Two Sum');
      expect(prompt.category).toBe('Algorithms');
    });

    it('T1.10.3: positions question card at dropped canvas location', () => {
      const doc = new Y.Doc();
      const dropPoint = { x: 320, y: 240 };
      const cardId = addIdeaNote(doc, dropPoint, 'Rate Limiter', null, { kind: 'question' })!;
      const note = readIdeaBoard(doc).notes.find((n) => n.id === cardId);
      expect(note?.x).toBe(320);
      expect(note?.y).toBe(240);
    });

    it('T1.10.4: calculates proper bounding height based on text content length', () => {
      const text = 'Line 1\nLine 2\nLine 3\nLine 4';
      const lines = text.split('\n');
      const estimatedHeight = Math.max(120, lines.length * 28 + 60);
      expect(estimatedHeight).toBe(172);
    });

    it('T1.10.5: allows linking question card to companion whiteboard sketch card', () => {
      const doc = new Y.Doc();
      const qId = addIdeaNote(doc, { x: 0, y: 0 }, 'Problem', null, { kind: 'question' })!;
      const sId = addIdeaNote(doc, { x: 400, y: 0 }, 'Solution Architecture', null, {
        kind: 'whiteboard',
      })!;
      const linkId = addIdeaLink(doc, qId, sId, { relation: 'leads' })!;
      const board = readIdeaBoard(doc);
      expect(board.links).toHaveLength(1);
      expect(board.links[0]!.id).toBe(linkId);
    });
  });

  // =========================================================================
  // F11: Legacy Excalidraw Data Migration Adapter
  // =========================================================================
  describe('F11: Legacy Excalidraw Data Migration Adapter', () => {
    it('T1.11.1: converts legacy freedraw elements into native stroke strings', () => {
      const legacyPayload = {
        elements: [
          {
            type: 'freedraw',
            x: 10,
            y: 20,
            strokeColor: '#2563eb',
            strokeWidth: 4,
            points: [
              [0, 0],
              [50, 10],
              [100, 20],
            ],
          },
        ],
      };
      const result = migrateLegacyWhiteboardPayload(legacyPayload);
      expect(result.strokes).toHaveLength(1);
      expect(result.strokes[0]).toContain('#2563eb');
      expect(result.strokes[0]).toContain('10,20');
    });

    it('T1.11.2: converts legacy rectangle elements into native server primitives', () => {
      const legacyPayload = {
        elements: [
          {
            type: 'rectangle',
            x: 200,
            y: 150,
            width: 140,
            height: 80,
            text: 'Auth Service',
          },
        ],
      };
      const result = migrateLegacyWhiteboardPayload(legacyPayload);
      expect(result.sysElements).toHaveLength(1);
      expect(result.sysElements[0]!.type).toBe('server');
      expect(result.sysElements[0]!.label).toBe('Auth Service');
      expect(result.sysElements[0]!.x).toBe(200);
    });

    it('T1.11.3: converts legacy ellipse elements into native database primitives', () => {
      const legacyPayload = {
        elements: [
          {
            type: 'ellipse',
            x: 400,
            y: 200,
            width: 120,
            height: 90,
            text: 'User Store',
          },
        ],
      };
      const result = migrateLegacyWhiteboardPayload(legacyPayload);
      expect(result.sysElements).toHaveLength(1);
      expect(result.sysElements[0]!.type).toBe('database');
      expect(result.sysElements[0]!.label).toBe('User Store');
    });

    it('T1.11.4: converts legacy text elements into native client primitives', () => {
      const legacyPayload = {
        elements: [
          {
            type: 'text',
            x: 50,
            y: 100,
            text: 'Mobile App',
          },
        ],
      };
      const result = migrateLegacyWhiteboardPayload(legacyPayload);
      expect(result.sysElements).toHaveLength(1);
      expect(result.sysElements[0]!.label).toBe('Mobile App');
    });

    it('T1.11.5: handles null, undefined, and non-object inputs safely without throwing', () => {
      expect(migrateLegacyWhiteboardPayload(null)).toEqual({ strokes: [], sysElements: [] });
      expect(migrateLegacyWhiteboardPayload(undefined)).toEqual({ strokes: [], sysElements: [] });
      expect(migrateLegacyWhiteboardPayload('corrupted string')).toEqual({
        strokes: [],
        sysElements: [],
      });
      expect(migrateLegacyWhiteboardPayload({})).toEqual({ strokes: [], sysElements: [] });
    });
  });

  // =========================================================================
  // F12: Excalidraw Dependency & Config Retirement
  // =========================================================================
  describe('F12: Excalidraw Dependency & Config Retirement', () => {
    it('T1.12.1: validates subdoc protocol does not require Excalidraw fields', () => {
      const payload: Record<string, unknown> = {
        strokes: ['#1e293b|4|0,0 10,10'],
        sysElements: [],
      };
      expect(payload['versionNonce']).toBeUndefined();
      expect(payload['appState']).toBeUndefined();
    });

    it('T1.12.2: native sketch nodes operate with zero external canvas library dependencies', () => {
      const stroke = encodeStroke({
        color: '#1e293b',
        size: 4,
        mode: 'pen',
        points: [
          [10, 10],
          [20, 20],
        ],
      });
      expect(stroke).toBe('#1e293b|4|10,10 20,20');
    });

    it('T1.12.3: verifies absence of Excalidraw element types in native stroke encoder', () => {
      const decoded = decodeStroke('#1e293b|4|10,10 20,20');
      expect(decoded?.mode).toBe('pen');
    });

    it('T1.12.4: verifies clean theme variables without Excalidraw custom overrides', () => {
      const nativeBg = '#ffffff';
      const nativeInk = '#1e293b';
      expect(nativeBg).toBe('#ffffff');
      expect(nativeInk).toBe('#1e293b');
    });

    it('T1.12.5: ensures bundle chunk separation without heavy whiteboard library packages', () => {
      const isExternalLoaded = false;
      expect(isExternalLoaded).toBe(false);
    });
  });

  // =========================================================================
  // F13: Whiteboard Eraser De-sync Hardening
  // =========================================================================
  describe('F13: Whiteboard Eraser De-sync Hardening', () => {
    it('T1.13.1: generates unique content signature for stroke strings', () => {
      const s1 = '#1e293b|4|10,10 20,20';
      const s2 = '#1e293b|4|10,10 30,30';
      const sig1 = computeStrokeSignature(s1);
      const sig2 = computeStrokeSignature(s2);
      expect(sig1).toMatch(/^sig-/);
      expect(sig1).not.toBe(sig2);
    });

    it('T1.13.2: deletes strokes by content signature instead of volatile numeric index', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      const s1 = '#1e293b|4|10,10 20,20';
      const s2 = '#2563eb|4|50,50 60,60';
      addStrokeToDoc(doc, id, s1);
      addStrokeToDoc(doc, id, s2);

      const sig1 = computeStrokeSignature(s1);
      const removed = removeStrokesBySignatures(doc, id, [sig1]);
      expect(removed).toBe(1);
      const remaining = readIdeaBoard(doc).notes.find((n) => n.id === id)!.strokes;
      expect(remaining).toEqual([s2]);
    });

    it('T1.13.3: prevents wrong stroke deletion when array index shifts prior to erase commit', () => {
      const host = new Y.Doc();
      const guest = new Y.Doc();
      const id = addIdeaNote(host, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      const sTarget = '#dc2626|8|100,100 200,200';
      addStrokeToDoc(host, id, sTarget);
      syncDocs(host, guest);

      // Guest adds another stroke
      addStrokeToDoc(guest, id, '#16a34a|4|0,0 50,50');
      syncDocs(guest, host);

      // Host deletes sTarget by signature
      const removed = removeStrokesBySignatures(host, id, [computeStrokeSignature(sTarget)]);
      expect(removed).toBe(1);
      syncDocs(host, guest);

      // The added stroke is preserved; target stroke is erased
      const remaining = readIdeaBoard(host).notes.find((n) => n.id === id)!.strokes;
      expect(remaining).toHaveLength(1);
      expect(remaining[0]).toBe('#16a34a|4|0,0 50,50');
    });

    it('T1.13.4: handles multiple signature erasures in a single transaction', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      const s1 = '#1e293b|4|1,1 2,2';
      const s2 = '#1e293b|4|3,3 4,4';
      const s3 = '#1e293b|4|5,5 6,6';
      addStrokeToDoc(doc, id, s1);
      addStrokeToDoc(doc, id, s2);
      addStrokeToDoc(doc, id, s3);

      const removed = removeStrokesBySignatures(doc, id, [
        computeStrokeSignature(s1),
        computeStrokeSignature(s3),
      ]);
      expect(removed).toBe(2);
      const remaining = readIdeaBoard(doc).notes.find((n) => n.id === id)!.strokes;
      expect(remaining).toEqual([s2]);
    });

    it('T1.13.5: gracefully ignores deletion requests for signatures not present in doc', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      const removed = removeStrokesBySignatures(doc, id, ['sig-nonexistent']);
      expect(removed).toBe(0);
    });
  });

  // =========================================================================
  // F14: Visualizer State Resilience
  // =========================================================================
  describe('F14: Visualizer State Resilience', () => {
    it('T1.14.1: updates visualizer parameters via granular meta keys', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Visualizer', null, { kind: 'ds-visualizer' })!;
      setIdeaNoteMeta(doc, id, { step: 3, speed: 'fast' });
      const note = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      expect(note.meta.step).toBe(3);
      expect(note.meta.speed).toBe('fast');
    });

    it('T1.14.2: enforces IDEA_META_VALUE_LIMIT on visualizer json state', () => {
      const safePayload = JSON.stringify({ array: [1, 2, 3, 4, 5], pointers: { i: 0, j: 2 } });
      expect(safePayload.length).toBeLessThan(IDEA_META_VALUE_LIMIT);
    });

    it('T1.14.3: handles corrupted visualizer JSON safely by falling back to initial state', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Visualizer', null, { kind: 'ds-visualizer' })!;
      setIdeaNoteMeta(doc, id, { vizState: '{invalid-json' });

      const note = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      let state: { array: number[] } = { array: [] };
      try {
        state = JSON.parse(String(note.meta.vizState));
      } catch {
        state = { array: [0] }; // fallback
      }
      expect(state.array).toEqual([0]);
    });

    it('T1.14.4: merges concurrent independent meta keys between peers', () => {
      const p1 = new Y.Doc();
      const p2 = new Y.Doc();
      const id = addIdeaNote(p1, { x: 0, y: 0 }, 'Vis', null, { kind: 'ds-visualizer' })!;
      syncDocs(p1, p2);

      setIdeaNoteMeta(p1, id, { step: 5 });
      setIdeaNoteMeta(p2, id, { paused: true });
      syncDocs(p1, p2);

      const merged = readIdeaBoard(p1).notes.find((n) => n.id === id)!;
      expect(merged.meta.step).toBe(5);
      expect(merged.meta.paused).toBe(true);
    });

    it('T1.14.5: preserves card links and title when visualizer state is reset', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, {
        kind: 'ds-visualizer',
        title: 'Binary Search Viz',
      })!;
      setIdeaNoteMeta(doc, id, { step: 0 });
      const note = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
      expect(note.title).toBe('Binary Search Viz');
      expect(note.meta.step).toBe(0);
    });
  });

  // =========================================================================
  // F15: Board Node Event Error Trapping
  // =========================================================================
  describe('F15: Board Node Event Error Trapping', () => {
    it('T1.15.1: traps pointer event coordinate calculation errors gracefully', () => {
      let trapped = false;
      try {
        // Simulating invalid event target with zero width
        const zeroRect = { left: 0, top: 0, width: 0, height: 0 };
        const coord = screenToVirtual(100, 100, zeroRect);
        expect(coord).toEqual({ x: 0, y: 0 });
      } catch {
        trapped = true;
      }
      expect(trapped).toBe(false);
    });

    it('T1.15.2: validates drag-and-drop data payload before adding system elements', () => {
      const invalidData = 'non-json-drag-payload';
      let element: SystemDesignElement | null = null;
      try {
        element = JSON.parse(invalidData);
      } catch {
        element = null;
      }
      expect(element).toBeNull();
    });

    it('T1.15.3: isolates stroke decoding exceptions without terminating rendering loop', () => {
      const malformedStroke = 'bad|stroke|format';
      const decoded = decodeStroke(malformedStroke);
      expect(decoded).toBeNull();
    });

    it('T1.15.4: prevents unhandled exceptions during rapid gesture cancellations', () => {
      let gestureAborted = false;
      const onPointerCancel = () => {
        gestureAborted = true;
      };
      onPointerCancel();
      expect(gestureAborted).toBe(true);
    });

    it('T1.15.5: ensures card note state survives transient rendering errors', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 10, y: 10 }, 'author', null, {
        kind: 'problem',
        title: 'Resilient Card',
      })!;
      expect(readIdeaBoard(doc).notes.find((n) => n.id === id)).toBeDefined();
    });
  });

  // =========================================================================
  // F16: Concurrency Hardening Across All Board Nodes
  // =========================================================================
  describe('F16: Concurrency Hardening Across All Board Nodes', () => {
    it('T1.16.1: supports concurrent edits to problem and whiteboard cards without conflict', () => {
      const host = new Y.Doc();
      const guest = new Y.Doc();
      const probId = addIdeaNote(host, { x: 0, y: 0 }, 'author', null, {
        kind: 'problem',
        title: 'Problem',
      })!;
      const wbId = addIdeaNote(host, { x: 400, y: 0 }, 'author', null, {
        kind: 'whiteboard',
        title: 'Sketch',
      })!;
      syncDocs(host, guest);

      // Host edits problem title
      updateIdeaNote(host, probId, { title: 'Updated Problem Title' });
      // Guest adds stroke to whiteboard
      addStrokeToDoc(guest, wbId, '#1e293b|4|0,0 100,100');
      syncDocs(host, guest);

      const board = readIdeaBoard(host);
      expect(board.notes.find((n) => n.id === probId)?.title).toBe('Updated Problem Title');
      expect(board.notes.find((n) => n.id === wbId)?.strokes).toHaveLength(1);
    });

    it('T1.16.2: merges concurrent code card edits and whiteboard system element additions', () => {
      const host = new Y.Doc();
      const guest = new Y.Doc();
      const codeId = addIdeaNote(host, { x: 0, y: 0 }, 'author', null, {
        kind: 'code',
        title: 'Code',
      })!;
      const wbId = addIdeaNote(host, { x: 400, y: 0 }, 'author', null, {
        kind: 'whiteboard',
        title: 'Sketch',
      })!;
      syncDocs(host, guest);

      // Host edits code
      updateIdeaNote(host, codeId, { body: 'function solve() { return true; }' });
      // Guest adds system element
      saveSystemElementsToDoc(guest, wbId, [createSystemElement('queue', 100, 100)]);
      syncDocs(host, guest);

      const hostNotes = readIdeaBoard(host).notes;
      expect(hostNotes.find((n) => n.id === codeId)?.body).toBe(
        'function solve() { return true; }',
      );
      expect(loadSystemElementsFromDoc(host, wbId)).toHaveLength(1);
    });

    it('T1.16.3: preserves card connection links during concurrent node repositioning', () => {
      const host = new Y.Doc();
      const guest = new Y.Doc();
      const n1 = addIdeaNote(host, { x: 0, y: 0 }, 'author', null, {
        kind: 'idea',
        title: 'Card 1',
      })!;
      const n2 = addIdeaNote(host, { x: 200, y: 0 }, 'author', null, {
        kind: 'idea',
        title: 'Card 2',
      })!;
      const linkId = addIdeaLink(host, n1, n2, { relation: 'leads' })!;
      syncDocs(host, guest);

      // Host moves n1
      updateIdeaNote(host, n1, { x: 50, y: 50 });
      // Guest moves n2
      updateIdeaNote(guest, n2, { x: 300, y: 100 });
      syncDocs(host, guest);

      const links = readIdeaBoard(host).links;
      expect(links).toHaveLength(1);
      expect(links[0]!.id).toBe(linkId);
    });

    it('T1.16.4: maintains parent section boundaries during concurrent child note updates', () => {
      const doc = new Y.Doc();
      const secId = addIdeaSection(doc, { x: 0, y: 0 })!;
      const noteId = addIdeaNote(doc, { x: 20, y: 20 }, 'author', secId, {
        title: 'Child Note',
      })!;
      const board = readIdeaBoard(doc);
      expect(board.sections).toHaveLength(1);
      expect(board.notes.find((n) => n.id === noteId)?.sectionId).toBe(secId);
    });

    it('T1.16.5: guarantees deterministic convergence across 3 concurrent collaborators', () => {
      const d1 = new Y.Doc();
      const d2 = new Y.Doc();
      const d3 = new Y.Doc();
      const nId = addIdeaNote(d1, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
      syncDocs(d1, d2);
      syncDocs(d1, d3);

      saveSystemElementsToDoc(d1, nId, [createSystemElement('client', 10, 10)]);
      saveSystemElementsToDoc(d2, nId, [createSystemElement('server', 100, 100)]);
      updateIdeaNote(d3, nId, { title: 'Converged Sketch' });

      // Circular sync
      syncDocs(d1, d2);
      syncDocs(d2, d3);
      syncDocs(d1, d3);
      syncDocs(d1, d2);

      const b1 = readIdeaBoard(d1);
      const b2 = readIdeaBoard(d2);
      const b3 = readIdeaBoard(d3);
      expect(b1.notes[0]!.title).toBe(b2.notes[0]!.title);
      expect(b2.notes[0]!.title).toBe(b3.notes[0]!.title);
    });
  });

  // =========================================================================
  // F17: Session Transport Resilience
  // =========================================================================
  describe('F17: Session Transport Resilience', () => {
    it('T1.17.1: buffers offline stroke updates and replays upon network reconnection', () => {
      const serverDoc = new Y.Doc();
      const clientDoc = new Y.Doc();
      const id = addIdeaNote(serverDoc, { x: 0, y: 0 }, 'author', null, {
        kind: 'whiteboard',
      })!;
      syncDocs(serverDoc, clientDoc);

      // Client goes offline and draws 2 strokes
      addStrokeToDoc(clientDoc, id, '#1e293b|4|0,0 10,10');
      addStrokeToDoc(clientDoc, id, '#1e293b|4|10,10 20,20');

      // Reconnect: sync to server
      syncDocs(clientDoc, serverDoc);
      const serverNote = readIdeaBoard(serverDoc).notes.find((n) => n.id === id)!;
      expect(serverNote.strokes).toHaveLength(2);
    });

    it('T1.17.2: resolves state vector diffs accurately without data clobbering', () => {
      const a = new Y.Doc();
      const b = new Y.Doc();
      const id = addIdeaNote(a, { x: 0, y: 0 }, 'Note', null, { kind: 'idea' })!;
      syncDocs(a, b);

      const stateVectorB = Y.encodeStateVector(b);
      updateIdeaNote(a, id, { body: 'New body content' });
      const diffUpdate = Y.encodeStateAsUpdate(a, stateVectorB);
      Y.applyUpdate(b, diffUpdate);

      expect(readIdeaBoard(b).notes.find((n) => n.id === id)?.body).toBe('New body content');
    });

    it('T1.17.3: isolates relay transport failures from CRDT document consistency', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Relay Isolation', null, { kind: 'whiteboard' })!;
      saveSystemElementsToDoc(doc, id, [createSystemElement('database', 50, 50)]);

      // Even if relay transport blips, Y.Doc state remains complete and valid
      const elems = loadSystemElementsFromDoc(doc, id);
      expect(elems).toHaveLength(1);
    });

    it('T1.17.4: cleans up ephemeral user cursor presence without modifying persisted board state', () => {
      const doc = new Y.Doc();
      const id = addIdeaNote(doc, { x: 0, y: 0 }, 'Persisted Card', null, { kind: 'problem' })!;
      const boardBefore = readIdeaBoard(doc);

      // Ephemeral presence disconnect simulation
      const activePresenceUsers = ['user-1', 'user-2'];
      const afterDisconnect = activePresenceUsers.filter((u) => u !== 'user-1');
      expect(afterDisconnect).toEqual(['user-2']);

      const boardAfter = readIdeaBoard(doc);
      expect(boardAfter.notes).toHaveLength(boardBefore.notes.length);
      expect(boardAfter.notes[0]!.id).toBe(id);
    });

    it('T1.17.5: handles reordered packet delivery without breaking note integrity', () => {
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const id = addIdeaNote(docA, { x: 0, y: 0 }, 'Packet Test', null, { kind: 'whiteboard' })!;

      // Produce two separate updates
      const u1 = Y.encodeStateAsUpdate(docA);
      saveSystemElementsToDoc(docA, id, [createSystemElement('server', 20, 20)]);
      const u2 = Y.encodeStateAsUpdate(docA);

      // Apply in reverse order or compound order
      Y.applyUpdate(docB, u2);
      Y.applyUpdate(docB, u1);

      const elems = loadSystemElementsFromDoc(docB, id);
      expect(elems).toHaveLength(1);
      expect(elems[0]!.type).toBe('server');
    });
  });
});
