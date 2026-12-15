/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  SYSTEM_ELEMENT_ID_REGEX,
  createSystemElement,
  decodeSystemElements,
  encodeSystemElements,
  renderSystemElementSvg,
  sanitizeSystemElement,
  type SystemDesignElement,
  type SystemPrimitiveType,
} from '../ideaSystemPrimitives';
import { addIdeaStroke, ideaBoardMaps, setIdeaNoteMeta } from '../ideaBoardDocument';
import { encodeStroke, sketchSvgMarkup, type SketchStroke } from '../ideaSketchStrokes';

function createConnectedPeers(count: number) {
  const docs: Y.Doc[] = [];
  for (let i = 0; i < count; i++) {
    const doc = new Y.Doc();
    doc.clientID = 1000 + i + 1;
    docs.push(doc);
  }
  return docs;
}

function initNote(doc: Y.Doc, id: string) {
  const maps = ideaBoardMaps(doc);
  const noteMap = new Y.Map<unknown>();
  noteMap.set('id', id);
  noteMap.set('kind', 'whiteboard');
  noteMap.set('title', 'Adversarial Stress Test Card');
  const metaMap = new Y.Map<unknown>();
  noteMap.set('meta', metaMap);
  const strokeArr = new Y.Array<string>();
  noteMap.set('strokes', strokeArr);
  maps.notes.set(id, noteMap);
  return noteMap;
}

function makeStroke(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color = '#000000',
  size = 8,
): string {
  const stroke: SketchStroke = {
    points: [
      [x1, y1],
      [x2, y2],
    ],
    color,
    size,
    mode: 'pen',
  };
  return encodeStroke(stroke)!;
}

describe('Challenger M1 Gate 2: Empirical Adversarial & Concurrency Stress Test Suite', () => {
  /* =========================================================================
     PART 1: SVG Export Security & Hostile XSS Defanging
     ========================================================================= */
  describe('1. SVG Export Security & Hostile Injections', () => {
    it('1.1 should defang multi-variant <script> payloads in labels into safe text nodes', () => {
      const scriptVectors = [
        '<script>alert("XSS")</script>',
        '<script src="//evil.com/xss.js"/>',
        '<SCRIPT SRC="javascript:alert(1)"></SCRIPT>',
        '<<SCRIPT>script>alert(1)<</SCRIPT>/script>',
        '<script/x>alert(1)</script>',
        '<script\x20type="text/javascript">alert(1)</script>',
        '<script>/* comment */ alert(document.domain);</script>',
      ];

      const parser = new DOMParser();

      for (const [idx, vector] of scriptVectors.entries()) {
        const elem: SystemDesignElement = {
          id: `elem-script-${idx}`,
          type: 'database',
          x: 100,
          y: 100,
          width: 120,
          height: 90,
          label: vector,
        };

        const svgMarkup = renderSystemElementSvg(elem);

        // Raw SVG markup must not contain unescaped <script
        expect(svgMarkup.toLowerCase()).not.toContain('<script');

        // Parse with DOMParser as image/svg+xml
        const doc = parser.parseFromString(
          `<svg xmlns="http://www.w3.org/2000/svg">${svgMarkup}</svg>`,
          'image/svg+xml',
        );

        // Must have NO script elements
        const scripts = doc.getElementsByTagName('script');
        expect(scripts.length).toBe(0);

        // Must not contain parse errors
        expect(doc.getElementsByTagName('parsererror').length).toBe(0);

        // Literal text content must match the original vector safely
        const textNode = doc.querySelector('text');
        expect(textNode?.textContent).toBe(vector);
      }
    });

    it('1.2 should prevent event handlers & attribute breakouts in labels from executing', () => {
      const eventVectors = [
        '" onload="alert(1)"',
        '" onfocus="alert(1)" autofocus="',
        '" onmouseover="alert(1)" style="display:block"',
        '&quot; onclick=&quot;alert(1)&quot;',
        '\\x22 onmouseover=\\x22alert(1)\\x22',
        '"><svg onload=alert(1)>',
        '" onerror="alert(1)" src="x"',
      ];

      const parser = new DOMParser();

      for (const [idx, vector] of eventVectors.entries()) {
        const elem: SystemDesignElement = {
          id: `elem-event-${idx}`,
          type: 'server',
          x: 50,
          y: 50,
          width: 130,
          height: 80,
          label: vector,
        };

        const svgMarkup = renderSystemElementSvg(elem);
        const doc = parser.parseFromString(
          `<svg xmlns="http://www.w3.org/2000/svg">${svgMarkup}</svg>`,
          'image/svg+xml',
        );

        // Must have zero parser errors
        expect(doc.getElementsByTagName('parsererror').length).toBe(0);

        // Walk every element in the document and assert NO event handlers
        const allElements = doc.querySelectorAll('*');
        for (const el of Array.from(allElements)) {
          for (const attr of Array.from(el.attributes)) {
            expect(attr.name.toLowerCase().startsWith('on')).toBe(false);
          }
        }

        // Tag breakout must not create nested <svg> elements inside <g>
        const nestedSvgs = doc.querySelectorAll('g svg');
        expect(nestedSvgs.length).toBe(0);
      }
    });

    it('1.3 should prevent hostile execution tags (foreignObject, image, animate, use, CDATA)', () => {
      const hostileExecutionVectors = [
        '</text><image href="javascript:alert(1)"/><text>',
        '</text><image xlink:href="javascript:alert(1)"/><text>',
        '</text><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></div></foreignObject><text>',
        '</text><animate onbegin=alert(1) attributeName=x dur=1s/><text>',
        '</text><set onbegin=alert(1) attributeName=x to=1/><text>',
        '</text><use href="data:image/svg+xml,..."/><text>',
        '</text><![CDATA[<script>alert(1)</script>]]><text>',
      ];

      const parser = new DOMParser();

      for (const [idx, vector] of hostileExecutionVectors.entries()) {
        const elem: SystemDesignElement = {
          id: `elem-exec-${idx}`,
          type: 'queue',
          x: 10,
          y: 10,
          width: 140,
          height: 60,
          label: vector,
        };

        const svgMarkup = renderSystemElementSvg(elem);
        const doc = parser.parseFromString(
          `<svg xmlns="http://www.w3.org/2000/svg">${svgMarkup}</svg>`,
          'image/svg+xml',
        );

        expect(doc.getElementsByTagName('parsererror').length).toBe(0);
        expect(doc.getElementsByTagName('foreignObject').length).toBe(0);
        expect(doc.getElementsByTagName('image').length).toBe(0);
        expect(doc.getElementsByTagName('animate').length).toBe(0);
        expect(doc.getElementsByTagName('set').length).toBe(0);
        expect(doc.getElementsByTagName('use').length).toBe(0);
        expect(doc.getElementsByTagName('script').length).toBe(0);

        // The text content safely reflects the raw payload as literal text
        const textNode = doc.querySelector('text');
        expect(textNode?.textContent).toBe(vector);
      }
    });

    it('1.4 should sanitize hostile non-alphanumeric IDs in sanitizeSystemElement', () => {
      const testCases: { rawId: unknown; expectedValid: boolean }[] = [
        { rawId: '"><script>alert(1)</script>', expectedValid: true }, // stripped to "scriptalert1script"
        { rawId: 'elem-1" onmouseover="alert(1)"', expectedValid: true }, // stripped to "elem-1onmouseoveralert1"
        { rawId: 'elem-1\x22\x3e\x3cscript\x3ealert(1)\x3c/script\x3e', expectedValid: true },
        { rawId: 'elem-1&#x22;&#x3e;', expectedValid: true }, // stripped to "elem-1x22x3e"
        { rawId: '!@#$%^&*()_+=~`{}[]|:;"<>,.?/', expectedValid: true }, // stripped to "_"
        { rawId: '!@#$%^&*()+=~`{}[]|:;"<>,.?/', expectedValid: false }, // empty after stripping -> null
        { rawId: '   ', expectedValid: false }, // whitespace -> null
        { rawId: '\u0000\u0001\u0002', expectedValid: false }, // null bytes -> null
        { rawId: 'elem-1\r\nonload=alert(1)', expectedValid: true }, // stripped to "elem-1onloadalert1"
        { rawId: 'A'.repeat(500), expectedValid: true }, // truncated to 64 chars
        { rawId: '', expectedValid: false },
        { rawId: null, expectedValid: false },
        { rawId: 12345, expectedValid: false },
      ];

      for (const { rawId, expectedValid } of testCases) {
        const raw = {
          id: rawId,
          type: 'database',
          x: 100,
          y: 100,
          width: 100,
          height: 100,
          label: 'Test',
        };

        const result = sanitizeSystemElement(raw);
        if (expectedValid) {
          expect(result).not.toBeNull();
          expect(result!.id.length).toBeGreaterThan(0);
          expect(result!.id.length).toBeLessThanOrEqual(64);
          expect(SYSTEM_ELEMENT_ID_REGEX.test(result!.id)).toBe(true);
          // Must not contain quotes, angles, or spaces
          expect(result!.id).not.toMatch(/["'<> \t\r\n;]/);
        } else {
          expect(result).toBeNull();
        }
      }
    });

    it('1.5 should defang crafted IDs passed directly into renderSystemElementSvg via escapeAttr', () => {
      const craftedIds = [
        'elem-1" onmouseover="alert(1)" data-hack="true',
        'elem-1"><script>alert(1)</script><g id="',
        'elem-1" onload="alert(1)"',
        'elem-1<image href="javascript:alert(1)"/>',
        'elem-1" style="animation: xss 1s;" onanimationstart="alert(1)"',
      ];

      const parser = new DOMParser();

      for (const craftedId of craftedIds) {
        const elem: SystemDesignElement = {
          id: craftedId,
          type: 'cache',
          x: 10,
          y: 10,
          width: 100,
          height: 70,
          label: 'Defanged Cache',
        };

        const svgMarkup = renderSystemElementSvg(elem);
        const doc = parser.parseFromString(
          `<svg xmlns="http://www.w3.org/2000/svg">${svgMarkup}</svg>`,
          'image/svg+xml',
        );

        expect(doc.getElementsByTagName('parsererror').length).toBe(0);
        expect(doc.getElementsByTagName('script').length).toBe(0);
        expect(doc.getElementsByTagName('image').length).toBe(0);

        const g = doc.querySelector('.sys-element');
        expect(g).not.toBeNull();
        expect(g?.getAttribute('onmouseover')).toBeNull();
        expect(g?.getAttribute('onload')).toBeNull();
        expect(g?.getAttribute('onanimationstart')).toBeNull();

        // data-element-id should contain the literal unescaped attribute text safely
        expect(g?.getAttribute('data-element-id')).toBe(craftedId);
      }
    });

    it('1.6 should reject hostile types in sanitizeSystemElement and escape them in renderSystemElementSvg', () => {
      const hostileTypes = [
        '<script>alert(1)</script>',
        'server" onmouseover="alert(1)',
        'constructor',
        '__proto__',
        'prototype',
        'toString',
        'database" onload="alert(1)"',
      ];

      const parser = new DOMParser();

      for (const hostileType of hostileTypes) {
        // 1. sanitizeSystemElement rejection
        const raw = {
          id: 'valid-id-1',
          type: hostileType,
          label: 'Test',
        };
        expect(sanitizeSystemElement(raw)).toBeNull();

        // 2. Direct renderSystemElementSvg escape
        const elem = {
          id: 'valid-id-2',
          type: hostileType as SystemPrimitiveType,
          x: 10,
          y: 10,
          width: 100,
          height: 80,
          label: 'Test Label',
        };

        const svgMarkup = renderSystemElementSvg(elem);
        const doc = parser.parseFromString(
          `<svg xmlns="http://www.w3.org/2000/svg">${svgMarkup}</svg>`,
          'image/svg+xml',
        );

        expect(doc.getElementsByTagName('parsererror').length).toBe(0);
        expect(doc.getElementsByTagName('script').length).toBe(0);

        const g = doc.querySelector('.sys-element');
        expect(g?.getAttribute('onmouseover')).toBeNull();
        expect(g?.getAttribute('onload')).toBeNull();
        expect(g?.getAttribute('data-element-type')).toBe(hostileType);
      }
    });

    it('1.7 should cleanly export full sketchSvgMarkup with hostile elements and strokes combined', () => {
      const hostileElements: SystemDesignElement[] = [
        {
          id: 'elem-hostile-1',
          type: 'client',
          x: 10,
          y: 10,
          width: 120,
          height: 80,
          label: '<script>alert("client")</script>',
        },
        {
          id: 'elem-hostile-2',
          type: 'load-balancer',
          x: 150,
          y: 10,
          width: 140,
          height: 70,
          label: '"><svg onload=alert(1)>',
        },
        {
          id: 'elem-hostile-3',
          type: 'server',
          x: 310,
          y: 10,
          width: 130,
          height: 90,
          label: '</text><image href="javascript:alert(1)"/><text>',
        },
      ];

      const strokes: SketchStroke[] = [
        {
          points: [
            [0, 0],
            [100, 100],
          ],
          color: '#ff0000',
          size: 4,
          mode: 'pen',
        },
        {
          points: [
            [200, 200],
            [300, 300],
          ],
          color: '#00ff00',
          size: 14,
          mode: 'highlight',
        },
      ];

      const fullSvg = sketchSvgMarkup(strokes, {
        box: { x: 0, y: 0, width: 1000, height: 722 },
        width: 720,
        height: 520,
        background: '#ffffff',
        elements: hostileElements,
      });

      const parser = new DOMParser();
      const doc = parser.parseFromString(fullSvg, 'image/svg+xml');

      expect(doc.getElementsByTagName('parsererror').length).toBe(0);
      expect(doc.getElementsByTagName('script').length).toBe(0);
      expect(doc.getElementsByTagName('image').length).toBe(0);

      const sysGroups = doc.querySelectorAll('.sys-element');
      expect(sysGroups.length).toBe(3);

      const strokePaths = doc.querySelectorAll('.sketch-strokes path');
      expect(strokePaths.length).toBe(2);
    });
  });

  /* =========================================================================
     PART 2: Multi-Peer CRDT Concurrency Stress Tests
     ========================================================================= */
  describe('2. Multi-Peer CRDT Concurrency (Resizing, Moving, Drawing)', () => {
    it('2.1 should achieve strong convergence when 3 peers concurrently resize, move, and draw', () => {
      const [docA, docB, docC] = createConnectedPeers(3) as [Y.Doc, Y.Doc, Y.Doc];
      const noteId = 'card-crdt-3p';

      initNote(docA, noteId);
      const initialElem1 = createSystemElement('server', 100, 100, 'Server Alpha');
      const initialElem2 = createSystemElement('database', 300, 100, 'DB Beta');
      setIdeaNoteMeta(docA, noteId, {
        sysElements: encodeSystemElements([initialElem1, initialElem2]),
      });

      // Synchronize initial state to DocB and DocC
      const initState = Y.encodeStateAsUpdate(docA);
      Y.applyUpdate(docB, initState);
      Y.applyUpdate(docC, initState);

      // Partitions: capture updates locally
      const pendingA: Uint8Array[] = [];
      const pendingB: Uint8Array[] = [];
      const pendingC: Uint8Array[] = [];

      docA.on('update', (u) => pendingA.push(u));
      docB.on('update', (u) => pendingB.push(u));
      docC.on('update', (u) => pendingC.push(u));

      // Peer A resizes initialElem1 (handle 'nw': clamped, changing x, y, width, height)
      const resizedElem1: SystemDesignElement = {
        ...initialElem1,
        x: 80,
        y: 90,
        width: 150,
        height: 100,
      };
      setIdeaNoteMeta(docA, noteId, {
        sysElements: encodeSystemElements([resizedElem1, initialElem2]),
      });

      // Peer B moves initialElem2
      const movedElem2: SystemDesignElement = {
        ...initialElem2,
        x: 450,
        y: 250,
      };
      setIdeaNoteMeta(docB, noteId, {
        sysElements: encodeSystemElements([initialElem1, movedElem2]),
      });

      // Peer C draws 8 strokes
      for (let i = 0; i < 8; i++) {
        const strokeEncoded = makeStroke(10 * i, 10 * i, 50 * i, 50 * i, '#2563eb', 8);
        addIdeaStroke(docC, noteId, strokeEncoded);
      }

      // Interleave and cross-apply all updates
      // A applies B and C
      for (const u of pendingB) Y.applyUpdate(docA, u, 'remote-B');
      for (const u of pendingC) Y.applyUpdate(docA, u, 'remote-C');

      // B applies A and C
      for (const u of pendingA) Y.applyUpdate(docB, u, 'remote-A');
      for (const u of pendingC) Y.applyUpdate(docB, u, 'remote-C');

      // C applies A and B
      for (const u of pendingA) Y.applyUpdate(docC, u, 'remote-A');
      for (const u of pendingB) Y.applyUpdate(docC, u, 'remote-B');

      // Verify 100% convergence across all 3 documents
      const noteA = ideaBoardMaps(docA).notes.get(noteId)!;
      const noteB = ideaBoardMaps(docB).notes.get(noteId)!;
      const noteC = ideaBoardMaps(docC).notes.get(noteId)!;

      const strokesA = (noteA.get('strokes') as Y.Array<string>).toArray();
      const strokesB = (noteB.get('strokes') as Y.Array<string>).toArray();
      const strokesC = (noteC.get('strokes') as Y.Array<string>).toArray();

      expect(strokesA.length).toBe(8);
      expect(strokesA).toEqual(strokesB);
      expect(strokesB).toEqual(strokesC);

      const metaA = (noteA.get('meta') as Y.Map<unknown>).get('sysElements');
      const metaB = (noteB.get('meta') as Y.Map<unknown>).get('sysElements');
      const metaC = (noteC.get('meta') as Y.Map<unknown>).get('sysElements');

      expect(metaA).toEqual(metaB);
      expect(metaB).toEqual(metaC);

      const elementsA = decodeSystemElements(metaA);
      expect(elementsA.length).toBe(2);
      expect(elementsA[0]!.width).toBeGreaterThanOrEqual(60);
      expect(elementsA[0]!.height).toBeGreaterThanOrEqual(40);
    });

    it('2.2 should resolve concurrent corner handle resizing races deterministically with bounds safety', () => {
      const [docA, docB, docC] = createConnectedPeers(3) as [Y.Doc, Y.Doc, Y.Doc];
      const noteId = 'card-crdt-race';

      initNote(docA, noteId);
      const baseElem = createSystemElement('queue', 200, 200, 'Message Queue');
      setIdeaNoteMeta(docA, noteId, { sysElements: encodeSystemElements([baseElem]) });

      const initState = Y.encodeStateAsUpdate(docA);
      Y.applyUpdate(docB, initState);
      Y.applyUpdate(docC, initState);

      const updatesA: Uint8Array[] = [];
      const updatesB: Uint8Array[] = [];
      const updatesC: Uint8Array[] = [];

      docA.on('update', (u) => updatesA.push(u));
      docB.on('update', (u) => updatesB.push(u));
      docC.on('update', (u) => updatesC.push(u));

      // Peer A: resize via SE handle to large bounds
      const elemLarge = { ...baseElem, width: 400, height: 250 };
      setIdeaNoteMeta(docA, noteId, { sysElements: encodeSystemElements([elemLarge]) });

      // Peer B: resize via NW handle to small bounds
      const elemSmall = { ...baseElem, x: 250, y: 220, width: 80, height: 60 };
      setIdeaNoteMeta(docB, noteId, { sysElements: encodeSystemElements([elemSmall]) });

      // Peer C: resize via SW handle to minimum clamped bounds (60x40)
      const elemMin = { ...baseElem, x: 290, width: 60, height: 40 };
      setIdeaNoteMeta(docC, noteId, { sysElements: encodeSystemElements([elemMin]) });

      // Cross-sync all updates
      for (const u of updatesA) {
        Y.applyUpdate(docB, u);
        Y.applyUpdate(docC, u);
      }
      for (const u of updatesB) {
        Y.applyUpdate(docA, u);
        Y.applyUpdate(docC, u);
      }
      for (const u of updatesC) {
        Y.applyUpdate(docA, u);
        Y.applyUpdate(docB, u);
      }

      const noteA = ideaBoardMaps(docA).notes.get(noteId)!;
      const noteB = ideaBoardMaps(docB).notes.get(noteId)!;
      const noteC = ideaBoardMaps(docC).notes.get(noteId)!;

      const rawA = (noteA.get('meta') as Y.Map<unknown>).get('sysElements');
      const rawB = (noteB.get('meta') as Y.Map<unknown>).get('sysElements');
      const rawC = (noteC.get('meta') as Y.Map<unknown>).get('sysElements');

      // CRDT guarantee: all documents hold identical raw string
      expect(rawA).toEqual(rawB);
      expect(rawB).toEqual(rawC);

      const finalElems = decodeSystemElements(rawA);
      expect(finalElems.length).toBe(1);
      const finalElem = finalElems[0]!;

      // Verify bounds safety: no negative, no sub-minimum, no NaN
      expect(finalElem.width).toBeGreaterThanOrEqual(60);
      expect(finalElem.height).toBeGreaterThanOrEqual(40);
      expect(Number.isFinite(finalElem.x)).toBe(true);
      expect(Number.isFinite(finalElem.y)).toBe(true);
      expect(Number.isFinite(finalElem.width)).toBe(true);
      expect(Number.isFinite(finalElem.height)).toBe(true);
    });

    it('2.3 should preserve stroke integrity when 4 peers concurrently draw, resize, move, and delete', () => {
      const docs = createConnectedPeers(4);
      const noteId = 'card-crdt-4p';

      initNote(docs[0]!, noteId);
      const elem1 = createSystemElement('client', 50, 50, 'Client 1');
      const elem2 = createSystemElement('load-balancer', 200, 50, 'LB 2');
      const elem3 = createSystemElement('database', 400, 50, 'DB 3');
      setIdeaNoteMeta(docs[0]!, noteId, {
        sysElements: encodeSystemElements([elem1, elem2, elem3]),
      });

      const initialSync = Y.encodeStateAsUpdate(docs[0]!);
      for (let i = 1; i < 4; i++) {
        Y.applyUpdate(docs[i]!, initialSync);
      }

      const partitionedUpdates: Uint8Array[][] = [[], [], [], []];
      for (let i = 0; i < 4; i++) {
        const idx = i;
        docs[idx]!.on('update', (u) => partitionedUpdates[idx]!.push(u));
      }

      // Peer 0: Resizes elem1
      const resizedElem1 = { ...elem1, width: 160, height: 100 };
      setIdeaNoteMeta(docs[0]!, noteId, {
        sysElements: encodeSystemElements([resizedElem1, elem2, elem3]),
      });

      // Peer 1: Moves elem2
      const movedElem2 = { ...elem2, x: 220, y: 150 };
      setIdeaNoteMeta(docs[1]!, noteId, {
        sysElements: encodeSystemElements([elem1, movedElem2, elem3]),
      });

      // Peer 2: Deletes elem3 (only keeps elem1, elem2)
      setIdeaNoteMeta(docs[2]!, noteId, {
        sysElements: encodeSystemElements([elem1, elem2]),
      });

      // Peer 3: Draws 10 strokes
      for (let s = 0; s < 10; s++) {
        const strokeEncoded = makeStroke(s * 10, s * 5, s * 20, s * 15, '#10b981', 6);
        addIdeaStroke(docs[3]!, noteId, strokeEncoded);
      }

      // Reconnect and broadcast all partitioned updates
      for (let sender = 0; sender < 4; sender++) {
        for (const update of partitionedUpdates[sender]!) {
          for (let receiver = 0; receiver < 4; receiver++) {
            if (sender !== receiver) {
              Y.applyUpdate(docs[receiver]!, update);
            }
          }
        }
      }

      // Verify all 4 peers converged identically
      for (let i = 0; i < 4; i++) {
        const note = ideaBoardMaps(docs[i]!).notes.get(noteId)!;
        const strokes = (note.get('strokes') as Y.Array<string>).toArray();
        expect(strokes.length).toBe(10); // All 10 strokes survived!
      }

      const meta0 = (ideaBoardMaps(docs[0]!).notes.get(noteId)!.get('meta') as Y.Map<unknown>).get(
        'sysElements',
      );
      for (let i = 1; i < 4; i++) {
        const metaI = (
          ideaBoardMaps(docs[i]!).notes.get(noteId)!.get('meta') as Y.Map<unknown>
        ).get('sysElements');
        expect(metaI).toEqual(meta0);
      }
    });

    it('2.4 should survive heavy stress burst of 100 concurrent ops across 5 peers without desync', () => {
      const docs = createConnectedPeers(5);
      const noteId = 'card-crdt-5p-burst';

      initNote(docs[0]!, noteId);
      const initialPrimitives: SystemDesignElement[] = [
        createSystemElement('client', 50, 50, 'C1'),
        createSystemElement('load-balancer', 180, 50, 'LB1'),
        createSystemElement('server', 320, 50, 'S1'),
        createSystemElement('queue', 460, 50, 'Q1'),
        createSystemElement('database', 600, 50, 'DB1'),
        createSystemElement('cache', 740, 50, 'Cache1'),
      ];
      setIdeaNoteMeta(docs[0]!, noteId, {
        sysElements: encodeSystemElements(initialPrimitives),
      });

      const initialSync = Y.encodeStateAsUpdate(docs[0]!);
      for (let i = 1; i < 5; i++) {
        Y.applyUpdate(docs[i]!, initialSync);
      }

      const updates: { peer: number; update: Uint8Array }[] = [];
      for (let i = 0; i < 5; i++) {
        const peerIdx = i;
        docs[peerIdx]!.on('update', (u) => updates.push({ peer: peerIdx, update: u }));
      }

      // Peer 0: 20 moves across elements
      let p0Elems = [...initialPrimitives];
      for (let op = 0; op < 20; op++) {
        const targetIdx = op % p0Elems.length;
        const prev = p0Elems[targetIdx]!;
        p0Elems[targetIdx] = { ...prev, x: (prev.x + 5) % 800, y: (prev.y + 7) % 500 };
        setIdeaNoteMeta(docs[0]!, noteId, { sysElements: encodeSystemElements(p0Elems) });
      }

      // Peer 1: 20 resizes across elements with 60x40 clamping
      let p1Elems = [...initialPrimitives];
      for (let op = 0; op < 20; op++) {
        const targetIdx = op % p1Elems.length;
        const prev = p1Elems[targetIdx]!;
        const newW = Math.max(60, prev.width + (op % 2 === 0 ? 10 : -10));
        const newH = Math.max(40, prev.height + (op % 2 === 0 ? 8 : -8));
        p1Elems[targetIdx] = { ...prev, width: newW, height: newH };
        setIdeaNoteMeta(docs[1]!, noteId, { sysElements: encodeSystemElements(p1Elems) });
      }

      // Peer 2: 20 stroke additions
      for (let op = 0; op < 20; op++) {
        const strokeEncoded = makeStroke(op * 5, op * 10, op * 15, op * 20, '#f59e0b', 8);
        addIdeaStroke(docs[2]!, noteId, strokeEncoded);
      }

      // Peer 3: 20 element label renames with unicode and architectural names
      let p3Elems = [...initialPrimitives];
      for (let op = 0; op < 20; op++) {
        const targetIdx = op % p3Elems.length;
        const prev = p3Elems[targetIdx]!;
        p3Elems[targetIdx] = { ...prev, label: `Service-λ-${op} (🚀 Cluster #${targetIdx})` };
        setIdeaNoteMeta(docs[3]!, noteId, { sysElements: encodeSystemElements(p3Elems) });
      }

      // Peer 4: 10 stroke additions + adding 2 new primitives
      for (let op = 0; op < 10; op++) {
        const strokeEncoded = makeStroke(100 + op * 2, 200 + op * 2, 300, 400, '#6366f1', 4);
        addIdeaStroke(docs[4]!, noteId, strokeEncoded);
      }
      const newElemA = createSystemElement('server', 800, 100, 'Worker-A');
      const newElemB = createSystemElement('cache', 800, 250, 'Redis-B');
      setIdeaNoteMeta(docs[4]!, noteId, {
        sysElements: encodeSystemElements([...initialPrimitives, newElemA, newElemB]),
      });

      // Shuffle updates to simulate out-of-order asynchronous mesh network delivery
      const shuffled = [...updates].sort(() => Math.random() - 0.5);

      for (const item of shuffled) {
        for (let targetPeer = 0; targetPeer < 5; targetPeer++) {
          if (targetPeer !== item.peer) {
            Y.applyUpdate(docs[targetPeer]!, item.update);
          }
        }
      }

      // 1. Verify byte-identical state vectors and convergence across all 5 docs
      const stateVector0 = Y.encodeStateVector(docs[0]!);
      for (let i = 1; i < 5; i++) {
        const stateVectorI = Y.encodeStateVector(docs[i]!);
        expect(stateVectorI).toEqual(stateVector0);
      }

      // 2. Verify total strokes = exactly 30 across all 5 docs
      for (let i = 0; i < 5; i++) {
        const note = ideaBoardMaps(docs[i]!).notes.get(noteId)!;
        const strokes = (note.get('strokes') as Y.Array<string>).toArray();
        expect(strokes.length).toBe(30);
      }

      // 3. Verify sysElements metadata is completely identical across all 5 docs
      const meta0 = (ideaBoardMaps(docs[0]!).notes.get(noteId)!.get('meta') as Y.Map<unknown>).get(
        'sysElements',
      );
      for (let i = 1; i < 5; i++) {
        const metaI = (
          ideaBoardMaps(docs[i]!).notes.get(noteId)!.get('meta') as Y.Map<unknown>
        ).get('sysElements');
        expect(metaI).toEqual(meta0);
      }

      // 4. Decoded elements are clean, valid, and geometry within invariants
      const elements = decodeSystemElements(meta0);
      expect(elements.length).toBeGreaterThan(0);
      for (const el of elements) {
        expect(el.width).toBeGreaterThanOrEqual(40);
        expect(el.height).toBeGreaterThanOrEqual(30);
        expect(el.x).toBeGreaterThanOrEqual(0);
        expect(el.y).toBeGreaterThanOrEqual(0);
        expect(SYSTEM_ELEMENT_ID_REGEX.test(el.id)).toBe(true);
      }

      // 5. SVG export of converged state parses cleanly without errors
      const fullSvg = sketchSvgMarkup(
        (ideaBoardMaps(docs[0]!).notes.get(noteId)!.get('strokes') as Y.Array<string>)
          .toArray()
          .map(() => ({
            points: [
              [0, 0],
              [10, 10],
            ] as [number, number][],
            color: '#000',
            size: 4,
            mode: 'pen' as const,
          })),
        {
          box: { x: 0, y: 0, width: 1000, height: 722 },
          width: 720,
          height: 520,
          elements,
        },
      );

      const parser = new DOMParser();
      const svgDoc = parser.parseFromString(fullSvg, 'image/svg+xml');
      expect(svgDoc.getElementsByTagName('parsererror').length).toBe(0);
      expect(svgDoc.getElementsByTagName('script').length).toBe(0);
    });

    it('2.5 should handle adversarial / corrupted metadata injections without wedging peers', () => {
      const [docA, docB] = createConnectedPeers(2) as [Y.Doc, Y.Doc];
      const noteId = 'card-corrupt-test';

      initNote(docA, noteId);
      const validElem = createSystemElement('database', 100, 100, 'Safe DB');
      setIdeaNoteMeta(docA, noteId, { sysElements: encodeSystemElements([validElem]) });
      Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

      // Peer A injects malformed non-JSON
      setIdeaNoteMeta(docA, noteId, { sysElements: 'MALFORMED_NON_JSON__{{{' });
      Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

      // Peer B decodes and recovers gracefully with fallback to []
      const metaB = (ideaBoardMaps(docB).notes.get(noteId)!.get('meta') as Y.Map<unknown>).get(
        'sysElements',
      );
      expect(decodeSystemElements(metaB)).toEqual([]);

      // Peer B can continue operating normally and overwrite with valid elements
      const recoveredElem = createSystemElement('server', 200, 200, 'Recovered Server');
      setIdeaNoteMeta(docB, noteId, { sysElements: encodeSystemElements([recoveredElem]) });
      Y.applyUpdate(docA, Y.encodeStateAsUpdate(docB));

      const metaA = (ideaBoardMaps(docA).notes.get(noteId)!.get('meta') as Y.Map<unknown>).get(
        'sysElements',
      );
      const decodedA = decodeSystemElements(metaA);
      expect(decodedA.length).toBe(1);
      expect(decodedA[0]!.label).toBe('Recovered Server');
    });
  });
});
