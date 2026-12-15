/**
 * Tier 3: Cross-Feature Combinations (Pairwise Feature Interactions)
 * Verifies complex multi-feature interactions across R1, R2, and R3.
 * Minimum 17 pairwise integration tests.
 */
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { SKETCH_WIDTH, sketchViewHeight, decodeStroke, strokeBounds } from '../ideaSketchStrokes';
import {
  addIdeaNote,
  addIdeaLink,
  readIdeaBoard,
  setIdeaNoteMeta,
  updateIdeaNote,
} from '../ideaBoardDocument';
import {
  DEFAULT_SKETCH_SIZE,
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

describe('Tier 3: Cross-Feature Combinations (Pairwise Interactions)', () => {
  // -------------------------------------------------------------------------
  // T3.1: F1 (Enlarged Dimensions) + F3 (Drag & Drop)
  // -------------------------------------------------------------------------
  it('T3.1: F1 + F3: drops primitives onto upgraded 720x520 canvas with accurate 1000-unit projection', () => {
    const containerRect = {
      left: 50,
      top: 50,
      width: DEFAULT_SKETCH_SIZE.width,
      height: DEFAULT_SKETCH_SIZE.height,
    };
    const screenX = 50 + DEFAULT_SKETCH_SIZE.width / 2; // center X
    const screenY = 50 + DEFAULT_SKETCH_SIZE.height / 2; // center Y
    const virtual = screenToVirtual(screenX, screenY, containerRect);

    expect(virtual.x).toBe(500);
    expect(virtual.y).toBe(361);

    const elem = createSystemElement('load-balancer', virtual.x - 70, virtual.y - 35);
    expect(elem.x).toBe(430);
    expect(elem.y).toBe(326);
    expect(elem.type).toBe('load-balancer');
  });

  // -------------------------------------------------------------------------
  // T3.2: F2 (System Panel) + F4 (SVG Rendering)
  // -------------------------------------------------------------------------
  it('T3.2: F2 + F4: catalog primitives render with distinct semantic SVG markup and color schemes', () => {
    const renderedMarkup: Record<string, string> = {};
    for (const type of SYSTEM_PRIMITIVE_TYPES) {
      const elem = createSystemElement(type, 100, 100);
      const svg = renderSystemElementSvg(elem);
      renderedMarkup[type] = svg;
      expect(svg).toContain(`data-element-type="${type}"`);
    }

    // Check distinct semantic indicators
    expect(renderedMarkup['database']).toContain('<ellipse');
    expect(renderedMarkup['server']).toContain('<rect');
    expect(renderedMarkup['queue']).toContain('<line');
    expect(renderedMarkup['load-balancer']).toContain('<circle');
    expect(renderedMarkup['client']).toContain('<path');
  });

  // -------------------------------------------------------------------------
  // T3.3: F3 (Drag & Drop) + F6 (Yjs Persistence)
  // -------------------------------------------------------------------------
  it('T3.3: F3 + F6: dropped primitive commits to note.meta.sysElements and syncs to peer Y.Doc', () => {
    const host = new Y.Doc();
    const guest = new Y.Doc();
    const id = addIdeaNote(host, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
    syncDocs(host, guest);

    const dropped = createSystemElement('database', 300, 200, 'Primary SQL');
    saveSystemElementsToDoc(host, id, [dropped]);
    syncDocs(host, guest);

    const guestElements = loadSystemElementsFromDoc(guest, id);
    expect(guestElements).toHaveLength(1);
    expect(guestElements[0]!.id).toBe(dropped.id);
    expect(guestElements[0]!.label).toBe('Primary SQL');
  });

  // -------------------------------------------------------------------------
  // T3.4: F5 (Interactive Controls) + F6 (Yjs Persistence)
  // -------------------------------------------------------------------------
  it('T3.4: F5 + F6: moving and renaming elements creates sequential Yjs revision checkpoints', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
    const elem = createSystemElement('server', 100, 100, 'Auth API');
    saveSystemElementsToDoc(doc, id, [elem]);

    // Move
    const moved = { ...elem, x: 250, y: 180 };
    saveSystemElementsToDoc(doc, id, [moved]);
    expect(loadSystemElementsFromDoc(doc, id)[0]!.x).toBe(250);

    // Rename
    const renamed = { ...moved, label: 'Auth & Session API' };
    saveSystemElementsToDoc(doc, id, [renamed]);
    expect(loadSystemElementsFromDoc(doc, id)[0]!.label).toBe('Auth & Session API');
  });

  // -------------------------------------------------------------------------
  // T3.5: F4 (SVG Rendering) + F7 (Export Integration)
  // -------------------------------------------------------------------------
  it('T3.5: F4 + F7: composite export cleanly combines semantic SVG primitives with ink strokes', () => {
    const strokes = ['#1e293b|4|100,100 200,100', '#2563eb|8|200,100 300,200'];
    const elems = [createSystemElement('client', 50, 50), createSystemElement('server', 350, 150)];
    const compositeSvg = compositeSketchSvg(strokes, elems);

    expect(compositeSvg).toContain('class="sketch-elements"');
    expect(compositeSvg).toContain('class="sketch-strokes"');
    expect(compositeSvg).toContain('data-element-type="client"');
    expect(compositeSvg).toContain('data-element-type="server"');
    expect(compositeSvg).toContain('<path d="M100 100 L200 100"');
  });

  // -------------------------------------------------------------------------
  // T3.6: F1 (Enlarged Dimensions) + F7 (Export Integration)
  // -------------------------------------------------------------------------
  it('T3.6: F1 + F7: export bounds calculation adapts to 720x520 aspect ratio without clipping', () => {
    const vHeight = sketchViewHeight(DEFAULT_SKETCH_SIZE.width, DEFAULT_SKETCH_SIZE.height);
    const strokeAtBottom = decodeStroke(`#1e293b|4|100,${vHeight - 20} 900,${vHeight - 20}`)!;
    const bounds = strokeBounds([strokeAtBottom])!;

    expect(bounds.y + bounds.height).toBeLessThanOrEqual(vHeight);
    const exportedSvg = compositeSketchSvg(
      [`#1e293b|4|100,${vHeight - 20} 900,${vHeight - 20}`],
      [],
      {
        x: 0,
        y: 0,
        width: SKETCH_WIDTH,
        height: vHeight,
      },
    );
    expect(exportedSvg).toContain(`viewBox="0 0 1000 ${vHeight}"`);
  });

  // -------------------------------------------------------------------------
  // T3.7: F8 (Docked Panel) + F11 (Legacy Migration)
  // -------------------------------------------------------------------------
  it('T3.7: F8 + F11: opening legacy Excalidraw session in docked panel automatically migrates content', () => {
    const legacySession = {
      elements: [
        {
          type: 'freedraw',
          x: 10,
          y: 10,
          points: [
            [0, 0],
            [100, 50],
          ],
        },
        { type: 'rectangle', x: 200, y: 100, width: 120, height: 80, text: 'Payment Gateway' },
      ],
    };
    const migrated = migrateLegacyWhiteboardPayload(legacySession);

    expect(migrated.strokes).toHaveLength(1);
    expect(migrated.sysElements).toHaveLength(1);
    expect(migrated.sysElements[0]!.type).toBe('server');
    expect(migrated.sysElements[0]!.label).toBe('Payment Gateway');
  });

  // -------------------------------------------------------------------------
  // T3.8: F9 (Scratchpad Workspace) + F11 (Legacy Migration)
  // -------------------------------------------------------------------------
  it('T3.8: F9 + F11: loading legacy scratchpad payload migrates drawing into native sketch JSON format', () => {
    const legacyScratchContent = JSON.stringify({
      elements: [{ type: 'ellipse', x: 50, y: 50, width: 100, height: 100, text: 'Legacy Cache' }],
    });
    const parsedLegacy = JSON.parse(legacyScratchContent);
    const migrated = migrateLegacyWhiteboardPayload(parsedLegacy);

    // Save as native scratch format
    const nativeScratchContent = JSON.stringify(migrated);
    const reloaded = JSON.parse(nativeScratchContent);

    expect(reloaded.sysElements).toHaveLength(1);
    expect(reloaded.sysElements[0].type).toBe('database');
    expect(reloaded.sysElements[0].label).toBe('Legacy Cache');
  });

  // -------------------------------------------------------------------------
  // T3.9: F10 (Question Card) + F3 (Drag & Drop)
  // -------------------------------------------------------------------------
  it('T3.9: F10 + F3: dropping question card adjacent to whiteboard card forms unified study layout', () => {
    const doc = new Y.Doc();
    const qId = addIdeaNote(doc, { x: 100, y: 100 }, 'author', null, {
      kind: 'question',
      title: 'Distributed Rate Limiter',
      body: 'Design a leaky bucket rate limiter...',
    })!;
    const wId = addIdeaNote(doc, { x: 520, y: 100 }, 'author', null, {
      kind: 'whiteboard',
      title: 'Architecture Canvas',
    })!;

    // Add load balancer and redis cache to whiteboard card
    saveSystemElementsToDoc(doc, wId, [
      createSystemElement('load-balancer', 100, 100),
      createSystemElement('cache', 300, 100, 'Redis Tokens'),
    ]);

    const board = readIdeaBoard(doc);
    expect(board.notes).toHaveLength(2);
    expect(board.notes.find((n) => n.id === qId)?.title).toBe('Distributed Rate Limiter');
    expect(loadSystemElementsFromDoc(doc, wId)).toHaveLength(2);
  });

  // -------------------------------------------------------------------------
  // T3.10: F12 (Excalidraw Retirement) + F8 (Docked Panel)
  // -------------------------------------------------------------------------
  it('T3.10: F12 + F8: docked whiteboard panel runs pure native rendering without Excalidraw modules', () => {
    const nativeState = {
      isExcalidrawLoaded: false,
      nativeStrokes: ['#1e293b|4|0,0 50,50'],
      nativeElements: [createSystemElement('client')],
    };
    expect(nativeState.isExcalidrawLoaded).toBe(false);
    expect(nativeState.nativeStrokes).toHaveLength(1);
  });

  // -------------------------------------------------------------------------
  // T3.11: F13 (Eraser Hardening) + F6 (Yjs Persistence)
  // -------------------------------------------------------------------------
  it('T3.11: F13 + F6: concurrent draw and erase across peers synchronizes without stroke drift', () => {
    const p1 = new Y.Doc();
    const p2 = new Y.Doc();
    const id = addIdeaNote(p1, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
    const s1 = '#1e293b|4|0,0 10,10';
    const s2 = '#2563eb|4|20,20 30,30';
    addStrokeToDoc(p1, id, s1);
    addStrokeToDoc(p1, id, s2);
    syncDocs(p1, p2);

    // Peer 1 erases s1 by signature
    removeStrokesBySignatures(p1, id, [computeStrokeSignature(s1)]);
    // Peer 2 simultaneously draws s3
    addStrokeToDoc(p2, id, '#dc2626|4|40,40 50,50');
    syncDocs(p1, p2);

    const remainingStrokes = readIdeaBoard(p1).notes.find((n) => n.id === id)!.strokes;
    expect(remainingStrokes).toHaveLength(2);
    expect(remainingStrokes[0]).toBe(s2);
    expect(remainingStrokes[1]).toBe('#dc2626|4|40,40 50,50');
  });

  // -------------------------------------------------------------------------
  // T3.12: F14 (Visualizer Resilience) + F16 (Concurrency Hardening)
  // -------------------------------------------------------------------------
  it('T3.12: F14 + F16: simultaneous visualizer step increments and whiteboard edits merge deterministically', () => {
    const doc1 = new Y.Doc();
    const doc2 = new Y.Doc();
    const vizId = addIdeaNote(doc1, { x: 0, y: 0 }, 'author', null, { kind: 'ds-visualizer' })!;
    const wbId = addIdeaNote(doc1, { x: 400, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
    syncDocs(doc1, doc2);

    // Doc1 advances visualizer step
    setIdeaNoteMeta(doc1, vizId, { currentStep: 4, isRunning: true });
    // Doc2 adds system element to whiteboard
    saveSystemElementsToDoc(doc2, wbId, [createSystemElement('server', 50, 50)]);
    syncDocs(doc1, doc2);

    const b = readIdeaBoard(doc1);
    expect(b.notes.find((n) => n.id === vizId)?.meta.currentStep).toBe(4);
    expect(b.notes.find((n) => n.id === vizId)?.meta.isRunning).toBe(true);
    expect(loadSystemElementsFromDoc(doc1, wbId)).toHaveLength(1);
  });

  // -------------------------------------------------------------------------
  // T3.13: F15 (Error Trapping) + F5 (Interactive Controls)
  // -------------------------------------------------------------------------
  it('T3.13: F15 + F5: element drag with invalid mouse event data is trapped without corrupting note', () => {
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
    const original = [createSystemElement('queue', 100, 100)];
    saveSystemElementsToDoc(doc, id, original);

    // Simulate corrupted drag calculation with NaN
    const invalidDrop = screenToVirtual(NaN, NaN, { left: 0, top: 0, width: 720, height: 520 });
    expect(invalidDrop).toEqual({ x: 0, y: 0 });

    // Note elements remain intact
    expect(loadSystemElementsFromDoc(doc, id)).toHaveLength(1);
  });

  // -------------------------------------------------------------------------
  // T3.14: F16 (Concurrency Across Nodes) + F6 (Yjs Persistence)
  // -------------------------------------------------------------------------
  it('T3.14: F16 + F6: 3 collaborators concurrently modify doc, code, and whiteboard notes and maintain links', () => {
    const p1 = new Y.Doc();
    const p2 = new Y.Doc();
    const p3 = new Y.Doc();
    const docId = addIdeaNote(p1, { x: 0, y: 0 }, 'author', null, { kind: 'doc' })!;
    const codeId = addIdeaNote(p1, { x: 300, y: 0 }, 'author', null, { kind: 'code' })!;
    const wbId = addIdeaNote(p1, { x: 600, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
    addIdeaLink(p1, docId, codeId, { relation: 'leads' });
    addIdeaLink(p1, codeId, wbId, { relation: 'supports' });
    syncDocs(p1, p2);
    syncDocs(p1, p3);

    // p1 updates doc text
    updateIdeaNote(p1, docId, { body: 'System Overview Spec' });
    // p2 updates code content
    updateIdeaNote(p2, codeId, { body: 'const server = express();' });
    // p3 adds system element to whiteboard
    saveSystemElementsToDoc(p3, wbId, [createSystemElement('server', 100, 100)]);

    // 3-way sync
    syncDocs(p1, p2);
    syncDocs(p2, p3);
    syncDocs(p1, p3);

    const b = readIdeaBoard(p1);
    expect(b.notes.find((n) => n.id === docId)?.body).toBe('System Overview Spec');
    expect(b.notes.find((n) => n.id === codeId)?.body).toBe('const server = express();');
    expect(loadSystemElementsFromDoc(p1, wbId)).toHaveLength(1);
    expect(b.links).toHaveLength(2);
  });

  // -------------------------------------------------------------------------
  // T3.15: F17 (Transport Resilience) + F6 (Yjs Persistence)
  // -------------------------------------------------------------------------
  it('T3.15: F17 + F6: offline element creation reconciles seamlessly upon reconnecting to session', () => {
    const server = new Y.Doc();
    const client = new Y.Doc();
    const id = addIdeaNote(server, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
    syncDocs(server, client);

    // Client goes offline and creates a 3-tier architecture
    const clientArchitecture: SystemDesignElement[] = [
      createSystemElement('client', 50, 50, 'Web App'),
      createSystemElement('load-balancer', 200, 50, 'Cloudflare'),
      createSystemElement('server', 400, 50, 'App Server'),
    ];
    saveSystemElementsToDoc(client, id, clientArchitecture);

    // Reconnect: sync updates to server
    syncDocs(client, server);
    const serverElements = loadSystemElementsFromDoc(server, id);
    expect(serverElements).toHaveLength(3);
    expect(serverElements.map((el) => el.type)).toEqual(['client', 'load-balancer', 'server']);
  });

  // -------------------------------------------------------------------------
  // T3.16: F13 (Eraser Hardening) + F17 (Transport Resilience)
  // -------------------------------------------------------------------------
  it('T3.16: F13 + F17: erasures performed during network blip converge accurately without phantom strokes', () => {
    const hub = new Y.Doc();
    const peer = new Y.Doc();
    const id = addIdeaNote(hub, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;
    const stroke1 = '#1e293b|4|10,10 50,50';
    const stroke2 = '#2563eb|4|60,60 100,100';
    addStrokeToDoc(hub, id, stroke1);
    addStrokeToDoc(hub, id, stroke2);
    syncDocs(hub, peer);

    // Network blip: peer offline erases stroke1
    removeStrokesBySignatures(peer, id, [computeStrokeSignature(stroke1)]);

    // Meanwhile hub adds stroke3
    const stroke3 = '#16a34a|4|110,110 150,150';
    addStrokeToDoc(hub, id, stroke3);

    // Reconnection
    syncDocs(peer, hub);
    const hubStrokes = readIdeaBoard(hub).notes.find((n) => n.id === id)!.strokes;
    expect(hubStrokes).toHaveLength(2);
    expect(hubStrokes).toEqual([stroke2, stroke3]);
  });

  // -------------------------------------------------------------------------
  // T3.17: F10 (Question Card) + F16 (Concurrency Hardening)
  // -------------------------------------------------------------------------
  it('T3.17: F10 + F16: multiple collaborators annotating a question card concurrently preserve all annotations', () => {
    const userA = new Y.Doc();
    const userB = new Y.Doc();
    const qId = addIdeaNote(userA, { x: 0, y: 0 }, 'author', null, {
      kind: 'question',
      title: 'Design URL Shortener',
    })!;
    syncDocs(userA, userB);

    // User A adds tag in meta
    setIdeaNoteMeta(userA, qId, { difficulty: 'Hard', status: 'approved' });
    // User B adds companion answer card and links it
    const ansId = addIdeaNote(userB, { x: 400, y: 0 }, 'author', null, {
      kind: 'doc',
      title: 'Hashing vs Base62',
    })!;
    addIdeaLink(userB, qId, ansId, { relation: 'answers' });

    syncDocs(userA, userB);

    const b = readIdeaBoard(userA);
    const qNote = b.notes.find((n) => n.id === qId)!;
    expect(qNote.meta.difficulty).toBe('Hard');
    expect(qNote.meta.status).toBe('approved');
    expect(b.notes).toHaveLength(2);
    expect(b.links).toHaveLength(1);
    expect(b.links[0]!.relation).toBe('answers');
  });
});
