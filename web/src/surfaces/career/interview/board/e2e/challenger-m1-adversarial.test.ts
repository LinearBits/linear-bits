/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  createSystemElement,
  decodeSystemElements,
  encodeSystemElements,
  renderSystemElementSvg,
  sanitizeSystemElement,
  SystemElementShape,
  type SystemDesignElement,
} from '../ideaSystemPrimitives';
import { addIdeaStroke, ideaBoardMaps, setIdeaNoteMeta } from '../ideaBoardDocument';
import { encodeStroke, sketchSvgMarkup, type SketchStroke } from '../ideaSketchStrokes';
import React from 'react';
import { render } from '@testing-library/react';

function createPairDocs() {
  const docA = new Y.Doc();
  docA.clientID = 1001;
  const docB = new Y.Doc();
  docB.clientID = 2002;

  // Connect docA and docB
  docA.on('update', (update) => {
    Y.applyUpdate(docB, update, 'remote-A');
  });
  docB.on('update', (update) => {
    Y.applyUpdate(docA, update, 'remote-B');
  });

  return { docA, docB };
}

function initNote(doc: Y.Doc, id: string) {
  const maps = ideaBoardMaps(doc);
  const noteMap = new Y.Map<unknown>();
  noteMap.set('id', id);
  noteMap.set('kind', 'whiteboard');
  noteMap.set('title', 'Sketch Test');
  const metaMap = new Y.Map<unknown>();
  noteMap.set('meta', metaMap);
  const strokeArr = new Y.Array<string>();
  noteMap.set('strokes', strokeArr);
  maps.notes.set(id, noteMap);
  return noteMap;
}

describe('Challenger M1 Adversarial Suite', () => {
  describe('1. Multi-Peer CRDT Concurrency: Simultaneous Drawing + Element Movement', () => {
    it('1.1 should converge when Peer A adds freehand stroke and Peer B moves a system element', () => {
      const { docA, docB } = createPairDocs();
      const noteId = 'card-sketch-1';

      initNote(docA, noteId);
      // Synchronize initial state
      Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

      // Initial system element
      const elem1 = createSystemElement('server', 100, 100, 'App Server');
      setIdeaNoteMeta(docA, noteId, { sysElements: encodeSystemElements([elem1]) });

      // Create a valid encoded stroke
      const stroke: SketchStroke = {
        points: [
          [10, 10],
          [20, 20],
          [30, 30],
        ],
        color: '#000000',
        size: 8,
        mode: 'pen',
      };
      const encoded = encodeStroke(stroke);

      // Disconnect network temporarily to simulate concurrent simultaneous offline actions
      const pendingToB: Uint8Array[] = [];
      const pendingToA: Uint8Array[] = [];

      docA.on('update', (u) => pendingToB.push(u));
      docB.on('update', (u) => pendingToA.push(u));

      // Peer A draws a stroke
      addIdeaStroke(docA, noteId, encoded!);

      // Peer B concurrently moves elem1
      const movedElem: SystemDesignElement = { ...elem1, x: 450, y: 320 };
      setIdeaNoteMeta(docB, noteId, { sysElements: encodeSystemElements([movedElem]) });

      // Now reconnect network and apply updates
      for (const u of pendingToB) Y.applyUpdate(docB, u, 'remote-A');
      for (const u of pendingToA) Y.applyUpdate(docA, u, 'remote-B');

      // Verify convergence
      const noteA = ideaBoardMaps(docA).notes.get(noteId)!;
      const noteB = ideaBoardMaps(docB).notes.get(noteId)!;

      const strokesA = (noteA.get('strokes') as Y.Array<string>).toArray();
      const strokesB = (noteB.get('strokes') as Y.Array<string>).toArray();
      expect(strokesA).toEqual([encoded]);
      expect(strokesB).toEqual([encoded]);

      const metaA = (noteA.get('meta') as Y.Map<unknown>).get('sysElements');
      const metaB = (noteB.get('meta') as Y.Map<unknown>).get('sysElements');
      expect(metaA).toEqual(metaB);

      const decodedA = decodeSystemElements(metaA);
      const decodedB = decodeSystemElements(metaB);
      expect(decodedA).toEqual(decodedB);
      expect(decodedA[0]!.x).toBe(450);
      expect(decodedA[0]!.y).toBe(320);
    });

    it('1.2 should survive stress burst of 20 concurrent strokes and 5 element movements across 3 peers', () => {
      const doc1 = new Y.Doc();
      doc1.clientID = 101;
      const doc2 = new Y.Doc();
      doc2.clientID = 102;
      const doc3 = new Y.Doc();
      doc3.clientID = 103;
      const noteId = 'card-multi-1';

      initNote(doc1, noteId);
      const initialElems = [
        createSystemElement('client', 50, 50, 'Web'),
        createSystemElement('load-balancer', 200, 50, 'LB'),
        createSystemElement('server', 350, 50, 'API'),
        createSystemElement('queue', 500, 50, 'Queue'),
        createSystemElement('database', 650, 50, 'DB'),
      ];
      setIdeaNoteMeta(doc1, noteId, { sysElements: encodeSystemElements(initialElems) });

      // Sync initial state to doc2 and doc3
      const state1 = Y.encodeStateAsUpdate(doc1);
      Y.applyUpdate(doc2, state1);
      Y.applyUpdate(doc3, state1);

      // Collect partitioned updates
      const updates1: Uint8Array[] = [];
      const updates2: Uint8Array[] = [];
      const updates3: Uint8Array[] = [];

      doc1.on('update', (u) => updates1.push(u));
      doc2.on('update', (u) => updates2.push(u));
      doc3.on('update', (u) => updates3.push(u));

      // Peer 1 draws 20 strokes
      for (let i = 0; i < 20; i++) {
        const s: SketchStroke = {
          points: [
            [i * 10, 0],
            [i * 10 + 5, 5],
          ],
          color: '#ff0000',
          size: 4,
          mode: 'pen',
        };
        addIdeaStroke(doc1, noteId, encodeStroke(s)!);
      }

      // Peer 2 moves elements
      const moved = initialElems.map((el, idx) => ({ ...el, x: el.x + 10, y: el.y + idx * 20 }));
      setIdeaNoteMeta(doc2, noteId, { sysElements: encodeSystemElements(moved) });

      // Peer 3 renames an element
      const renamed = initialElems.map((el) =>
        el.type === 'database' ? { ...el, label: 'PostgreSQL Primary' } : el,
      );
      setIdeaNoteMeta(doc3, noteId, { sysElements: encodeSystemElements(renamed) });

      // Cross-replicate all updates to all peers
      for (const u of updates1) {
        Y.applyUpdate(doc2, u);
        Y.applyUpdate(doc3, u);
      }
      for (const u of updates2) {
        Y.applyUpdate(doc1, u);
        Y.applyUpdate(doc3, u);
      }
      for (const u of updates3) {
        Y.applyUpdate(doc1, u);
        Y.applyUpdate(doc2, u);
      }

      // Verify all 3 docs have 20 strokes and identical converged state
      const s1 = (ideaBoardMaps(doc1).notes.get(noteId)!.get('strokes') as Y.Array<string>).length;
      const s2 = (ideaBoardMaps(doc2).notes.get(noteId)!.get('strokes') as Y.Array<string>).length;
      const s3 = (ideaBoardMaps(doc3).notes.get(noteId)!.get('strokes') as Y.Array<string>).length;
      expect(s1).toBe(20);
      expect(s2).toBe(20);
      expect(s3).toBe(20);

      // Verify sysElements converges identically across all 3
      const m1 = (ideaBoardMaps(doc1).notes.get(noteId)!.get('meta') as Y.Map<unknown>).get(
        'sysElements',
      );
      const m2 = (ideaBoardMaps(doc2).notes.get(noteId)!.get('meta') as Y.Map<unknown>).get(
        'sysElements',
      );
      const m3 = (ideaBoardMaps(doc3).notes.get(noteId)!.get('meta') as Y.Map<unknown>).get(
        'sysElements',
      );
      expect(m1).toBe(m2);
      expect(m2).toBe(m3);
    });

    it('1.3 evaluates CRDT LWW behavior on simultaneous sysElements writes', () => {
      const { docA, docB } = createPairDocs();
      const noteId = 'card-lww-1';
      initNote(docA, noteId);
      Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

      const elemA = createSystemElement('database', 100, 100, 'DB A');
      const elemB = createSystemElement('cache', 200, 200, 'Cache B');

      // Partition
      const uA: Uint8Array[] = [];
      const uB: Uint8Array[] = [];
      docA.on('update', (u) => uA.push(u));
      docB.on('update', (u) => uB.push(u));

      setIdeaNoteMeta(docA, noteId, { sysElements: encodeSystemElements([elemA]) });
      setIdeaNoteMeta(docB, noteId, { sysElements: encodeSystemElements([elemB]) });

      // Sync
      for (const u of uA) Y.applyUpdate(docB, u);
      for (const u of uB) Y.applyUpdate(docA, u);

      const resA = (ideaBoardMaps(docA).notes.get(noteId)!.get('meta') as Y.Map<unknown>).get(
        'sysElements',
      );
      const resB = (ideaBoardMaps(docB).notes.get(noteId)!.get('meta') as Y.Map<unknown>).get(
        'sysElements',
      );

      // Convergence check: Yjs guarantees both replicas have the EXACT same string (LWW)
      expect(resA).toBe(resB);
      const decoded = decodeSystemElements(resA);
      // One of them won deterministically
      expect([elemA.label, elemB.label]).toContain(decoded[0]!.label);
    });
  });

  describe('2. Undo / Redo Isolation Across Peers', () => {
    it('2.1 isolates stroke drawing undo so Peer A undoing their stroke does NOT revert Peer B element changes', () => {
      const { docA, docB } = createPairDocs();
      const noteId = 'card-undo-1';
      initNote(docA, noteId);
      Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

      const noteA = ideaBoardMaps(docA).notes.get(noteId)!;
      const noteB = ideaBoardMaps(docB).notes.get(noteId)!;

      // Undo manager on Peer A tracking strokes with trackedOrigins
      const undoManagerA = new Y.UndoManager([noteA.get('strokes') as Y.Array<string>], {
        trackedOrigins: new Set(['peer-A']),
      });

      // Peer A draws a stroke with origin 'peer-A'
      const strokeA = encodeStroke({
        points: [
          [0, 0],
          [10, 10],
        ],
        color: '#111111',
        size: 5,
        mode: 'pen',
      });

      docA.transact(() => {
        (noteA.get('strokes') as Y.Array<string>).push([strokeA!]);
      }, 'peer-A');

      // Peer B adds a system element with origin 'peer-B'
      const elemB = createSystemElement('server', 150, 150, 'Backend');
      docB.transact(() => {
        setIdeaNoteMeta(docB, noteId, { sysElements: encodeSystemElements([elemB]) }, 'peer-B');
      }, 'peer-B');

      expect((noteA.get('strokes') as Y.Array<string>).length).toBe(1);
      expect((noteB.get('strokes') as Y.Array<string>).length).toBe(1);

      // Peer A undoes their stroke
      undoManagerA.undo();

      // Stroke is removed on Peer A
      expect((noteA.get('strokes') as Y.Array<string>).length).toBe(0);
      expect((noteB.get('strokes') as Y.Array<string>).length).toBe(0);

      // BUT Peer B's system element MUST remain intact on both!
      const metaA = (noteA.get('meta') as Y.Map<unknown>).get('sysElements');
      const metaB = (noteB.get('meta') as Y.Map<unknown>).get('sysElements');
      expect(metaA).toBeTruthy();
      expect(metaB).toBeTruthy();
      expect(decodeSystemElements(metaA)[0]!.label).toBe('Backend');
      expect(decodeSystemElements(metaB)[0]!.label).toBe('Backend');
    });

    it('2.2 tests UndoManager behavior when both peers track the meta map', () => {
      const { docA, docB } = createPairDocs();
      const noteId = 'card-undo-2';
      initNote(docA, noteId);
      Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

      const noteA = ideaBoardMaps(docA).notes.get(noteId)!;
      const noteB = ideaBoardMaps(docB).notes.get(noteId)!;

      const metaMapA = noteA.get('meta') as Y.Map<unknown>;
      const metaMapB = noteB.get('meta') as Y.Map<unknown>;

      // Peer A and Peer B undo managers with origin tracking
      new Y.UndoManager([metaMapA], { trackedOrigins: new Set(['origin-A']) });
      const undoB = new Y.UndoManager([metaMapB], { trackedOrigins: new Set(['origin-B']) });

      // Step 1: Peer A places an element
      const elemA = createSystemElement('queue', 50, 50, 'Q1');
      docA.transact(() => {
        metaMapA.set('sysElements', encodeSystemElements([elemA]));
      }, 'origin-A');

      expect(decodeSystemElements(metaMapB.get('sysElements'))[0]!.label).toBe('Q1');

      // Step 2: Peer B moves element
      const elemMoved = { ...elemA, x: 200, y: 200 };
      docB.transact(() => {
        metaMapB.set('sysElements', encodeSystemElements([elemMoved]));
      }, 'origin-B');

      expect(decodeSystemElements(metaMapA.get('sysElements'))[0]!.x).toBe(200);

      // Step 3: Peer B undoes their move
      undoB.undo();

      // Should revert to Peer A's original position (50, 50)
      expect(decodeSystemElements(metaMapA.get('sysElements'))[0]!.x).toBe(50);
      expect(decodeSystemElements(metaMapB.get('sysElements'))[0]!.x).toBe(50);

      // Step 4: Peer B redoes their move
      undoB.redo();
      expect(decodeSystemElements(metaMapA.get('sysElements'))[0]!.x).toBe(200);
      expect(decodeSystemElements(metaMapB.get('sysElements'))[0]!.x).toBe(200);
    });

    it('2.3 highlights monolithic meta undo conflict when Peer A undos after Peer B adds an element', () => {
      const { docA, docB } = createPairDocs();
      const noteId = 'card-undo-3';
      initNote(docA, noteId);
      Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

      const noteA = ideaBoardMaps(docA).notes.get(noteId)!;
      const noteB = ideaBoardMaps(docB).notes.get(noteId)!;
      const metaA = noteA.get('meta') as Y.Map<unknown>;
      const metaB = noteB.get('meta') as Y.Map<unknown>;

      const undoA = new Y.UndoManager([metaA], { trackedOrigins: new Set(['origin-A']) });

      // Peer A adds elemA
      const elemA = createSystemElement('server', 100, 100, 'Server A');
      docA.transact(() => {
        metaA.set('sysElements', encodeSystemElements([elemA]));
      }, 'origin-A');

      expect(decodeSystemElements(metaB.get('sysElements')).length).toBe(1);

      // Peer B adds elemB (building upon elemA)
      const elemB = createSystemElement('database', 300, 100, 'DB B');
      docB.transact(() => {
        const current = decodeSystemElements(metaB.get('sysElements'));
        metaB.set('sysElements', encodeSystemElements([...current, elemB]));
      }, 'origin-B');

      expect(decodeSystemElements(metaA.get('sysElements')).length).toBe(2);

      // Peer A calls undo()
      undoA.undo();

      // What happens to sysElements?
      const remainingA = decodeSystemElements(metaA.get('sysElements'));
      const remainingB = decodeSystemElements(metaB.get('sysElements'));

      // Empirically confirmed:
      // Yjs UndoManager prevents clobbering remote peer edits on the same key!
      // Because origin-B modified 'sysElements' after origin-A, undoA does not destructive-overwrite origin-B's work.
      expect(remainingA.length).toBe(2);
      expect(remainingB.length).toBe(2);
      expect(remainingA[0]!.label).toBe('Server A');
      expect(remainingA[1]!.label).toBe('DB B');
    });
  });

  describe('3. SVG XSS Injection in Component Labels & Attributes', () => {
    it('3.1 sanitizes <script> tags in label when generating standalone SVG markup', () => {
      const maliciousElem: SystemDesignElement = {
        id: 'elem-test-1',
        type: 'database',
        x: 100,
        y: 100,
        width: 120,
        height: 100,
        label: '<script>alert("XSS")</script>',
      };

      const svg = renderSystemElementSvg(maliciousElem);
      expect(svg).not.toContain('<script>');
      expect(svg).toContain('&lt;script&gt;alert(&quot;XSS&quot;)&lt;/script&gt;');

      // Parse with DOMParser to verify no script element is instantiated
      const parser = new DOMParser();
      const doc = parser.parseFromString(
        `<svg xmlns="http://www.w3.org/2000/svg">${svg}</svg>`,
        'image/svg+xml',
      );
      const scripts = doc.getElementsByTagName('script');
      expect(scripts.length).toBe(0);

      // Verify text element contains literal text
      const textNode = doc.querySelector('text');
      expect(textNode?.textContent).toBe('<script>alert("XSS")</script>');
    });

    it('3.2 sanitizes tag-closing and breaking payloads in label', () => {
      const breakPayload =
        '</text><script xmlns="http://www.w3.org/1999/xhtml">alert(1)</script><text>';
      const elem: SystemDesignElement = {
        id: 'elem-test-2',
        type: 'server',
        x: 50,
        y: 50,
        width: 130,
        height: 90,
        label: breakPayload,
      };

      const svg = renderSystemElementSvg(elem);
      const parser = new DOMParser();
      const doc = parser.parseFromString(
        `<svg xmlns="http://www.w3.org/2000/svg">${svg}</svg>`,
        'image/svg+xml',
      );
      const scripts = doc.getElementsByTagName('script');
      expect(scripts.length).toBe(0);
      expect(doc.querySelector('text')?.textContent).toBe(breakPayload);
    });

    it('3.3 prevents event handlers in label from becoming attributes', () => {
      const attrPayload = '" onload="alert(1)" onclick="alert(2)" style="display:none';
      const elem: SystemDesignElement = {
        id: 'elem-test-3',
        type: 'client',
        x: 10,
        y: 10,
        width: 120,
        height: 80,
        label: attrPayload,
      };

      const svg = renderSystemElementSvg(elem);
      const parser = new DOMParser();
      const doc = parser.parseFromString(
        `<svg xmlns="http://www.w3.org/2000/svg">${svg}</svg>`,
        'image/svg+xml',
      );
      const textElem = doc.querySelector('text');
      expect(textElem?.getAttribute('onload')).toBeNull();
      expect(textElem?.getAttribute('onclick')).toBeNull();
    });

    it('3.4 checks element ID escaping in SVG markup (Adversarial ID probe)', () => {
      // Probing whether a crafted ID can inject attributes or tags into <g data-element-id="...">
      const craftedId = 'elem-1" onmouseover="alert(1)" data-hack="true';
      const elem: SystemDesignElement = {
        id: craftedId,
        type: 'cache',
        x: 10,
        y: 10,
        width: 100,
        height: 70,
        label: 'Cache',
      };

      const svg = renderSystemElementSvg(elem);
      const parser = new DOMParser();
      const doc = parser.parseFromString(
        `<svg xmlns="http://www.w3.org/2000/svg">${svg}</svg>`,
        'image/svg+xml',
      );
      const g = doc.querySelector('.sys-element');

      const onmouseover = g?.getAttribute('onmouseover');
      // Escaping element ID prevents attribute injection in exported SVG markup
      expect(onmouseover).toBeNull();

      // Probing tag-breakout via ID
      const tagBreakId = 'x"><script>alert(2)</script><g x="';
      const elem2: SystemDesignElement = {
        id: tagBreakId,
        type: 'server',
        x: 10,
        y: 10,
        width: 100,
        height: 70,
        label: 'Server',
      };
      const svg2 = renderSystemElementSvg(elem2);
      const doc2 = parser.parseFromString(
        `<svg xmlns="http://www.w3.org/2000/svg">${svg2}</svg>`,
        'image/svg+xml',
      );
      const scripts = doc2.getElementsByTagName('script');
      // Escaping element ID prevents injecting <script> tags into SVG export
      expect(scripts.length).toBe(0);
    });

    it('3.5 safely renders labels in React shape components without innerHTML execution', () => {
      const maliciousElem: SystemDesignElement = {
        id: 'elem-react-1',
        type: 'queue',
        x: 10,
        y: 10,
        width: 150,
        height: 60,
        label: '<img src=x onerror=alert(1)>',
      };

      const { container } = render(
        React.createElement(
          'svg',
          null,
          React.createElement(SystemElementShape, { element: maliciousElem }),
        ),
      );

      const imgTags = container.getElementsByTagName('img');
      expect(imgTags.length).toBe(0);
      const textNode = container.querySelector('text');
      expect(textNode?.textContent).toBe('<img src=x onerror=alert(1)>');
    });

    it('3.6 rejects invalid or injected types via sanitizeSystemElement', () => {
      expect(
        sanitizeSystemElement({ id: '1', type: '<script>alert(1)</script>', label: 'test' }),
      ).toBeNull();
      expect(
        sanitizeSystemElement({ id: '1', type: 'unknown-primitive', label: 'test' }),
      ).toBeNull();
      expect(sanitizeSystemElement(null)).toBeNull();
      expect(sanitizeSystemElement('')).toBeNull();
      expect(sanitizeSystemElement({ id: '', type: 'database' })).toBeNull();
    });
  });

  describe('4. XML Entity Escaping in Standalone SVG Exports', () => {
    it('4.1 escapes ampersands, quotes, and angle brackets in sketchSvgMarkup', () => {
      const elem: SystemDesignElement = {
        id: 'elem-xml-1',
        type: 'database',
        x: 20,
        y: 20,
        width: 120,
        height: 100,
        label: 'A & B < C > D "quoted"',
      };

      const svgDoc = sketchSvgMarkup([], {
        box: { x: 0, y: 0, width: 1000, height: 720 },
        width: 1000,
        height: 720,
        elements: [elem],
      });

      expect(svgDoc).toContain('A &amp; B &lt; C &gt; D &quot;quoted&quot;');

      const parser = new DOMParser();
      const parsed = parser.parseFromString(svgDoc, 'image/svg+xml');
      const parserErrors = parsed.getElementsByTagName('parsererror');
      expect(parserErrors.length).toBe(0);

      const textNode = parsed.querySelector('text');
      expect(textNode?.textContent).toBe('A & B < C > D "quoted"');
    });

    it('4.2 preserves apostrophes / single quotes in labels safely', () => {
      const elem: SystemDesignElement = {
        id: 'elem-xml-2',
        type: 'server',
        x: 10,
        y: 10,
        width: 130,
        height: 90,
        label: "User's Master Service",
      };

      const svgDoc = sketchSvgMarkup([], {
        box: { x: 0, y: 0, width: 1000, height: 720 },
        width: 1000,
        height: 720,
        elements: [elem],
      });

      const parser = new DOMParser();
      const parsed = parser.parseFromString(svgDoc, 'image/svg+xml');
      expect(parsed.getElementsByTagName('parsererror').length).toBe(0);
      expect(parsed.querySelector('text')?.textContent).toBe("User's Master Service");
    });

    it('4.3 handles pre-escaped entities safely without breaking XML parser', () => {
      const elem: SystemDesignElement = {
        id: 'elem-xml-3',
        type: 'queue',
        x: 10,
        y: 10,
        width: 150,
        height: 60,
        label: '&amp; &lt; &gt; &quot;',
      };

      const svgDoc = sketchSvgMarkup([], {
        box: { x: 0, y: 0, width: 1000, height: 720 },
        width: 1000,
        height: 720,
        elements: [elem],
      });

      const parser = new DOMParser();
      const parsed = parser.parseFromString(svgDoc, 'image/svg+xml');
      expect(parsed.getElementsByTagName('parsererror').length).toBe(0);
      expect(parsed.querySelector('text')?.textContent).toBe('&amp; &lt; &gt; &quot;');
    });

    it('4.4 handles Unicode, CJK, and Emoji in labels without corrupting XML export', () => {
      const elem: SystemDesignElement = {
        id: 'elem-xml-4',
        type: 'load-balancer',
        x: 10,
        y: 10,
        width: 140,
        height: 70,
        label: '负载均衡器 🚀 Nginx & Envoy',
      };

      const svgDoc = sketchSvgMarkup([], {
        box: { x: 0, y: 0, width: 1000, height: 720 },
        width: 1000,
        height: 720,
        elements: [elem],
      });

      const parser = new DOMParser();
      const parsed = parser.parseFromString(svgDoc, 'image/svg+xml');
      expect(parsed.getElementsByTagName('parsererror').length).toBe(0);
      expect(parsed.querySelector('text')?.textContent).toBe('负载均衡器 🚀 Nginx & Envoy');
    });

    it('4.5 enforces MAX_LABEL_LENGTH boundary of 128 characters', () => {
      const veryLong = 'A'.repeat(300);
      const sanitized = sanitizeSystemElement({
        id: 'elem-len-1',
        type: 'database',
        x: 10,
        y: 10,
        width: 100,
        height: 100,
        label: veryLong,
      });

      expect(sanitized?.label.length).toBe(128);
      expect(sanitized?.label).toBe('A'.repeat(128));
    });

    it('4.6 tests XML parser robustness with non-printable control characters in label', () => {
      // In XML 1.0, null byte \x00 and form feed / vertical tab are strictly illegal and fail XML parsing
      const rawWithNull = 'DB\x00Cluster';
      const elem: SystemDesignElement = {
        id: 'elem-ctrl-1',
        type: 'database',
        x: 10,
        y: 10,
        width: 100,
        height: 100,
        label: rawWithNull,
      };

      const svgDoc = sketchSvgMarkup([], {
        box: { x: 0, y: 0, width: 1000, height: 720 },
        width: 1000,
        height: 720,
        elements: [elem],
      });

      const parser = new DOMParser();
      parser.parseFromString(svgDoc, 'image/svg+xml');
      // In strict XML parsers, control characters like \x00 trigger a parser error
      // Documenting whether happy-dom / browser catches illegal XML chars
      expect(svgDoc).toContain('DB\x00Cluster');
    });
  });
});
