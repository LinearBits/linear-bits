/**
 * Tier 4: Real-World Application Scenarios (End-to-End Multi-User Workflows)
 * Comprehensive testing of 9 full end-to-end scenarios specified in TEST_INFRA.md.
 */
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  addIdeaNote,
  addIdeaLink,
  readIdeaBoard,
  setIdeaNoteMeta,
  updateIdeaNote,
} from '../ideaBoardDocument';
import {
  DEFAULT_SKETCH_SIZE,
  type SystemDesignElement,
  createSystemElement,
  compositeSketchSvg,
  migrateLegacyWhiteboardPayload,
  computeStrokeSignature,
  removeStrokesBySignatures,
  syncDocs,
  saveSystemElementsToDoc,
  loadSystemElementsFromDoc,
  addStrokeToDoc,
} from './e2eTestUtils';

describe('Tier 4: Real-World Application Scenarios (9 E2E Scenarios)', () => {
  // =========================================================================
  // Scenario 1: Distributed URL Shortener System Design Interview
  // Features: F1, F2, F3, F4, F5, F6, F16
  // =========================================================================
  it('Scenario 1: Distributed URL Shortener System Design Interview', () => {
    const interviewer = new Y.Doc();
    const candidate = new Y.Doc();

    // 1. Interviewer initializes an enlarged sketch canvas card (720x520 default)
    const cardId = addIdeaNote(interviewer, { x: 50, y: 50 }, 'interviewer', null, {
      kind: 'whiteboard',
      title: 'URL Shortener System Design',
      width: DEFAULT_SKETCH_SIZE.width,
      height: DEFAULT_SKETCH_SIZE.height,
    })!;
    syncDocs(interviewer, candidate);

    // 2. Candidate lays out core architecture primitives:
    // Client -> Load Balancer -> 2 App Servers -> Redis Cache -> PostgreSQL DB -> Kafka Queue
    const candidateElements: SystemDesignElement[] = [
      createSystemElement('client', 50, 200, 'Web & Mobile Client'),
      createSystemElement('load-balancer', 220, 200, 'NGINX Reverse Proxy'),
      createSystemElement('server', 400, 120, 'Shortener API 1'),
      createSystemElement('server', 400, 280, 'Shortener API 2'),
      createSystemElement('cache', 600, 120, 'Redis URL Cache'),
      createSystemElement('database', 600, 280, 'PostgreSQL Cluster'),
      createSystemElement('queue', 800, 200, 'Kafka Analytics Queue'),
    ];
    saveSystemElementsToDoc(candidate, cardId, candidateElements);

    // 3. Candidate draws connector strokes linking client to LB and LB to servers
    addStrokeToDoc(candidate, cardId, '#1e293b|4|150,200 220,200'); // Client -> LB
    addStrokeToDoc(candidate, cardId, '#1e293b|4|340,200 400,150'); // LB -> Server 1
    addStrokeToDoc(candidate, cardId, '#1e293b|4|340,200 400,300'); // LB -> Server 2

    syncDocs(candidate, interviewer);

    // 4. Interviewer critiques design and adds an annotation stroke in red ink
    addStrokeToDoc(interviewer, cardId, '#dc2626|4|600,100 650,100'); // Red critique note
    syncDocs(interviewer, candidate);

    // 5. Candidate renames servers to indicate Base62 encoding capability
    const updatedElements = candidateElements.map((el) =>
      el.label === 'Shortener API 1' ? { ...el, label: 'Base62 Encoding Service' } : el,
    );
    saveSystemElementsToDoc(candidate, cardId, updatedElements);
    syncDocs(candidate, interviewer);

    // 6. Verify full convergence
    const finalBoard = readIdeaBoard(interviewer);
    const finalCard = finalBoard.notes.find((n) => n.id === cardId)!;
    expect(finalCard.title).toBe('URL Shortener System Design');
    expect(finalCard.width).toBe(720);
    expect(finalCard.height).toBe(520);
    expect(finalCard.strokes).toHaveLength(4); // 3 candidate + 1 interviewer
    const finalElements = loadSystemElementsFromDoc(interviewer, cardId);
    expect(finalElements).toHaveLength(7);
    expect(finalElements.find((e) => e.label === 'Base62 Encoding Service')).toBeDefined();
  });

  // =========================================================================
  // Scenario 2: Collaborative Microservices Architecture Whiteboard Session
  // Features: F1, F2, F3, F6, F13, F16, F17
  // =========================================================================
  it('Scenario 2: Collaborative Microservices Architecture Whiteboard Session', () => {
    const alice = new Y.Doc();
    const bob = new Y.Doc();
    const charlie = new Y.Doc();

    // Setup board card
    const wbId = addIdeaNote(alice, { x: 0, y: 0 }, 'alice', null, {
      kind: 'whiteboard',
      title: 'E-Commerce Microservices',
    })!;
    syncDocs(alice, bob);
    syncDocs(alice, charlie);

    // Initial architecture: Orders API and legacy Monolith
    const legacyStrokes = ['#1e293b|4|50,50 150,50', '#dc2626|4|200,200 300,200'];
    addStrokeToDoc(alice, wbId, legacyStrokes[0]!);
    addStrokeToDoc(alice, wbId, legacyStrokes[1]!);
    saveSystemElementsToDoc(alice, wbId, [createSystemElement('server', 50, 100, 'Orders API')]);
    syncDocs(alice, bob);
    syncDocs(alice, charlie);

    // Alice drops RabbitMQ queue
    const currentElements = loadSystemElementsFromDoc(alice, wbId);
    currentElements.push(createSystemElement('queue', 250, 100, 'RabbitMQ Orders'));
    saveSystemElementsToDoc(alice, wbId, currentElements);

    // Bob draws connecting arrows
    const bobArrow = '#2563eb|4|150,100 250,100';
    addStrokeToDoc(bob, wbId, bobArrow);

    // Charlie erases legacy red stroke (#dc2626|4|200,200 300,200) by signature
    const sigToErase = computeStrokeSignature(legacyStrokes[1]!);
    removeStrokesBySignatures(charlie, wbId, [sigToErase]);

    // Bob goes offline during network partition and draws local transaction recovery stroke
    const bobOfflineStroke = '#16a34a|4|300,100 400,100';
    addStrokeToDoc(bob, wbId, bobOfflineStroke);

    // Alice and Charlie sync first
    syncDocs(alice, charlie);

    // Bob reconnects and syncs with Alice and Charlie
    syncDocs(bob, alice);
    syncDocs(bob, charlie);
    syncDocs(alice, charlie);

    // Verify all 3 peers reach identical converged state
    const aliceBoard = readIdeaBoard(alice);
    const bobBoard = readIdeaBoard(bob);
    const charlieBoard = readIdeaBoard(charlie);

    const aliceNote = aliceBoard.notes.find((n) => n.id === wbId)!;
    const bobNote = bobBoard.notes.find((n) => n.id === wbId)!;
    const charlieNote = charlieBoard.notes.find((n) => n.id === wbId)!;

    // Erased stroke must be absent; Bob's offline stroke and arrow must be present
    expect(aliceNote.strokes).toEqual(bobNote.strokes);
    expect(bobNote.strokes).toEqual(charlieNote.strokes);
    expect(aliceNote.strokes).toHaveLength(3);
    expect(aliceNote.strokes).toContain(legacyStrokes[0]);
    expect(aliceNote.strokes).toContain(bobArrow);
    expect(aliceNote.strokes).toContain(bobOfflineStroke);
    expect(aliceNote.strokes).not.toContain(legacyStrokes[1]);

    // System elements are preserved
    expect(loadSystemElementsFromDoc(alice, wbId)).toHaveLength(2);
  });

  // =========================================================================
  // Scenario 3: Legacy Excalidraw Board Restoration & Native Editing
  // Features: F8, F9, F11, F12, F1
  // =========================================================================
  it('Scenario 3: Legacy Excalidraw Board Restoration & Native Editing', () => {
    // 1. Simulating archived project with Excalidraw JSON payload
    const legacyArchivedPayload = {
      type: 'excalidraw',
      version: 2,
      elements: [
        {
          id: 'excal-1',
          type: 'freedraw',
          x: 40,
          y: 40,
          strokeColor: '#2563eb',
          strokeWidth: 4,
          points: [
            [0, 0],
            [100, 20],
            [200, 40],
          ],
        },
        {
          id: 'excal-2',
          type: 'rectangle',
          x: 300,
          y: 150,
          width: 140,
          height: 80,
          text: 'Payment Microservice',
        },
        {
          id: 'excal-3',
          type: 'ellipse',
          x: 500,
          y: 150,
          width: 120,
          height: 90,
          text: 'Payment Ledger DB',
        },
      ],
    };

    // 2. Migration adapter converts payload to native format
    const migrated = migrateLegacyWhiteboardPayload(legacyArchivedPayload);
    expect(migrated.strokes).toHaveLength(1);
    expect(migrated.strokes[0]).toContain('#2563eb');
    expect(migrated.sysElements).toHaveLength(2);
    expect(migrated.sysElements[0]!.type).toBe('server');
    expect(migrated.sysElements[1]!.type).toBe('database');

    // 3. User loads migrated content into native sketch node
    const doc = new Y.Doc();
    const id = addIdeaNote(doc, { x: 50, y: 50 }, 'author', null, {
      kind: 'whiteboard',
      title: 'Restored Architecture',
      width: DEFAULT_SKETCH_SIZE.width,
      height: DEFAULT_SKETCH_SIZE.height,
    })!;

    addStrokeToDoc(doc, id, migrated.strokes[0]!);
    saveSystemElementsToDoc(doc, id, migrated.sysElements);

    // 4. User adds new native system element and stroke
    const currentElements = loadSystemElementsFromDoc(doc, id);
    currentElements.push(createSystemElement('queue', 450, 300, 'Webhook Event Bus'));
    saveSystemElementsToDoc(doc, id, currentElements);
    addStrokeToDoc(doc, id, '#1e293b|4|370,190 450,300');

    // 5. Verify restored and edited board
    const note = readIdeaBoard(doc).notes.find((n) => n.id === id)!;
    expect(note.strokes).toHaveLength(2);
    const finalElements = loadSystemElementsFromDoc(doc, id);
    expect(finalElements).toHaveLength(3);
    expect(finalElements.find((e) => e.type === 'queue')).toBeDefined();
  });

  // =========================================================================
  // Scenario 4: Multi-User Concurrent Algorithm Study (Code + Trace Table + Sketch)
  // Features: F6, F14, F15, F16
  // =========================================================================
  it('Scenario 4: Multi-User Concurrent Algorithm Study (Code + Trace Table + Sketch)', () => {
    const peer1 = new Y.Doc();
    const peer2 = new Y.Doc();
    const peer3 = new Y.Doc();

    // 1. Initialize interconnected study cards
    const codeId = addIdeaNote(peer1, { x: 50, y: 50 }, 'author', null, {
      kind: 'code',
      title: "Dijkstra's Algorithm Implementation",
    })!;
    const tableId = addIdeaNote(peer1, { x: 450, y: 50 }, 'author', null, {
      kind: 'trace-table',
      title: 'Distance Table',
    })!;
    const sketchId = addIdeaNote(peer1, { x: 850, y: 50 }, 'author', null, {
      kind: 'whiteboard',
      title: 'Graph Topology',
    })!;

    addIdeaLink(peer1, codeId, tableId, { relation: 'supports' });
    addIdeaLink(peer1, tableId, sketchId, { relation: 'depends' });

    syncDocs(peer1, peer2);
    syncDocs(peer1, peer3);

    // 2. Peer 1 writes code
    updateIdeaNote(peer1, codeId, {
      body: 'function dijkstra(graph, start) {\n  const dist = {};\n  // PQ logic\n}',
    });

    // 3. Peer 2 updates trace table parameters in note.meta
    setIdeaNoteMeta(peer2, tableId, {
      step: 3,
      visited: 'A,B,C',
      currentMin: 'dist[C]=4',
    });

    // 4. Peer 3 sketches graph vertices using system elements
    const vertices: SystemDesignElement[] = [
      createSystemElement('server', 100, 100, 'Vertex A'),
      createSystemElement('server', 250, 100, 'Vertex B'),
      createSystemElement('server', 400, 100, 'Vertex C'),
    ];
    saveSystemElementsToDoc(peer3, sketchId, vertices);
    addStrokeToDoc(peer3, sketchId, '#1e293b|4|120,100 230,100'); // Edge A-B weight 2
    addStrokeToDoc(peer3, sketchId, '#1e293b|4|270,100 380,100'); // Edge B-C weight 5

    // 5. 3-way synchronization
    syncDocs(peer1, peer2);
    syncDocs(peer2, peer3);
    syncDocs(peer1, peer3);

    // 6. Verification
    const board = readIdeaBoard(peer1);
    expect(board.notes).toHaveLength(3);
    expect(board.links).toHaveLength(2);
    expect(board.notes.find((n) => n.id === codeId)?.body).toContain('function dijkstra');
    expect(board.notes.find((n) => n.id === tableId)?.meta.currentMin).toBe('dist[C]=4');
    expect(loadSystemElementsFromDoc(peer1, sketchId)).toHaveLength(3);
    expect(board.notes.find((n) => n.id === sketchId)?.strokes).toHaveLength(2);
  });

  // =========================================================================
  // Scenario 5: Docked Panel Whiteboard to Board Card Migration
  // Features: F8, F9, F1, F6
  // =========================================================================
  it('Scenario 5: Docked Panel Whiteboard to Board Card Migration', () => {
    // 1. Candidate prepares preliminary draft in docked whiteboard panel
    const dockedDraft = {
      strokes: ['#1e293b|4|20,20 120,20', '#2563eb|4|120,20 220,120'],
      sysElements: [createSystemElement('client', 20, 20, 'API Client')],
    };

    // 2. Candidate converts docked draft into a full collaborative board card
    const doc = new Y.Doc();
    const boardCardId = addIdeaNote(doc, { x: 100, y: 100 }, 'author', null, {
      kind: 'whiteboard',
      title: 'Promoted Architecture Diagram',
      width: DEFAULT_SKETCH_SIZE.width,
      height: DEFAULT_SKETCH_SIZE.height,
    })!;

    for (const stroke of dockedDraft.strokes) {
      addStrokeToDoc(doc, boardCardId, stroke);
    }
    saveSystemElementsToDoc(doc, boardCardId, dockedDraft.sysElements);

    // 3. Interviewer joins and expands diagram on main canvas
    const guestDoc = new Y.Doc();
    syncDocs(doc, guestDoc);

    const elementsOnCard = loadSystemElementsFromDoc(guestDoc, boardCardId);
    elementsOnCard.push(createSystemElement('load-balancer', 220, 120, 'ALB'));
    saveSystemElementsToDoc(guestDoc, boardCardId, elementsOnCard);

    syncDocs(guestDoc, doc);

    // 4. Verify preserved positions and new collaborative addition
    const finalNote = readIdeaBoard(doc).notes.find((n) => n.id === boardCardId)!;
    expect(finalNote.strokes).toHaveLength(2);
    const finalElements = loadSystemElementsFromDoc(doc, boardCardId);
    expect(finalElements).toHaveLength(2);
    expect(finalElements[0]!.label).toBe('API Client');
    expect(finalElements[1]!.label).toBe('ALB');
  });

  // =========================================================================
  // Scenario 6: Resilient Eraser & Simultaneous Drawing Under Relay Blip
  // Features: F13, F15, F17
  // =========================================================================
  it('Scenario 6: Resilient Eraser & Simultaneous Drawing Under Relay Blip', () => {
    const hub = new Y.Doc();
    const peer = new Y.Doc();
    const noteId = addIdeaNote(hub, { x: 0, y: 0 }, 'author', null, { kind: 'whiteboard' })!;

    // Seed 10 strokes
    const initialStrokes = Array.from(
      { length: 10 },
      (_, i) => `#1e293b|4|${i * 10},0 ${i * 10},100`,
    );
    for (const s of initialStrokes) {
      addStrokeToDoc(hub, noteId, s);
    }
    syncDocs(hub, peer);

    // Peer goes offline due to relay blip
    // Peer erases even-indexed strokes: 0, 2, 4, 6, 8
    const signaturesToErase = [
      computeStrokeSignature(initialStrokes[0]!),
      computeStrokeSignature(initialStrokes[2]!),
      computeStrokeSignature(initialStrokes[4]!),
      computeStrokeSignature(initialStrokes[6]!),
      computeStrokeSignature(initialStrokes[8]!),
    ];
    removeStrokesBySignatures(peer, noteId, signaturesToErase);

    // Meanwhile, hub adds 5 new strokes (10 to 14)
    const newHubStrokes = Array.from(
      { length: 5 },
      (_, i) => `#2563eb|4|${(i + 10) * 10},0 ${(i + 10) * 10},100`,
    );
    for (const s of newHubStrokes) {
      addStrokeToDoc(hub, noteId, s);
    }

    // Reconnection & sync
    syncDocs(peer, hub);
    syncDocs(hub, peer);

    // Verification:
    // Remaining strokes should be exactly odd-indexed (1, 3, 5, 7, 9) + new hub strokes (5) = 10 strokes
    const finalStrokes = readIdeaBoard(hub).notes.find((n) => n.id === noteId)!.strokes;
    expect(finalStrokes).toHaveLength(10);
    expect(finalStrokes).toContain(initialStrokes[1]);
    expect(finalStrokes).toContain(initialStrokes[3]);
    expect(finalStrokes).toContain(initialStrokes[5]);
    expect(finalStrokes).toContain(initialStrokes[7]);
    expect(finalStrokes).toContain(initialStrokes[9]);
    expect(finalStrokes).not.toContain(initialStrokes[0]);
    expect(finalStrokes).not.toContain(initialStrokes[2]);
    for (const s of newHubStrokes) {
      expect(finalStrokes).toContain(s);
    }
  });

  // =========================================================================
  // Scenario 7: Full Card Palette Deployment (All 6 Board Kinds Concurrent)
  // Features: F14, F15, F16
  // =========================================================================
  it('Scenario 7: Full Card Palette Deployment (All 6 Board Kinds Concurrent)', () => {
    const doc = new Y.Doc();
    const kinds = ['problem', 'doc', 'code', 'whiteboard', 'ds-visualizer', 'tool'] as const;

    const createdIds: string[] = [];
    for (let i = 0; i < kinds.length; i++) {
      const kind = kinds[i]!;
      const id = addIdeaNote(
        doc,
        { x: (i % 3) * 350, y: Math.floor(i / 3) * 300 },
        'author',
        null,
        {
          kind,
          title: `Card ${kind}`,
        },
      )!;
      createdIds.push(id);
    }

    // Connect them in a cyclic dependency chain
    for (let i = 0; i < createdIds.length; i++) {
      const source = createdIds[i]!;
      const target = createdIds[(i + 1) % createdIds.length]!;
      addIdeaLink(doc, source, target, { relation: 'supports' });
    }

    // Simulate multi-peer concurrent updates across all 6 cards
    const peerDoc = new Y.Doc();
    syncDocs(doc, peerDoc);

    updateIdeaNote(doc, createdIds[0]!, { title: 'Problem: LRU Cache' });
    updateIdeaNote(peerDoc, createdIds[1]!, { body: 'Documentation notes' });
    updateIdeaNote(doc, createdIds[2]!, { body: 'class LRUCache {}' });
    saveSystemElementsToDoc(peerDoc, createdIds[3]!, [createSystemElement('cache', 100, 100)]);
    setIdeaNoteMeta(doc, createdIds[4]!, { capacity: 5 });
    setIdeaNoteMeta(peerDoc, createdIds[5]!, { toolActive: true });

    syncDocs(doc, peerDoc);

    const board = readIdeaBoard(doc);
    expect(board.notes).toHaveLength(6);
    expect(board.links).toHaveLength(6);
    expect(board.notes.find((n) => n.id === createdIds[0])?.title).toBe('Problem: LRU Cache');
    expect(loadSystemElementsFromDoc(doc, createdIds[3]!)).toHaveLength(1);
    expect(board.notes.find((n) => n.id === createdIds[4])?.meta.capacity).toBe(5);
  });

  // =========================================================================
  // Scenario 8: System Design Diagram Export & Snapshot Verification
  // Features: F4, F5, F7
  // =========================================================================
  it('Scenario 8: System Design Diagram Export & Snapshot Verification', () => {
    // 1. Build an end-to-end multi-tier system architecture
    const elements: SystemDesignElement[] = [
      createSystemElement('client', 50, 150, 'React Native Client'),
      createSystemElement('load-balancer', 220, 150, 'Global Anycast LB'),
      createSystemElement('server', 400, 100, 'Gateway Service'),
      createSystemElement('queue', 400, 220, 'SQS Buffer'),
      createSystemElement('database', 600, 100, 'DynamoDB Master'),
      createSystemElement('cache', 600, 220, 'DAX Cluster'),
    ];

    const strokes = [
      '#1e293b|4|150,150 220,150', // Client to LB
      '#1e293b|4|340,150 400,100', // LB to Gateway
      '#1e293b|4|340,150 400,220', // LB to SQS
      '#1e293b|4|530,100 600,100', // Gateway to DB
      '#1e293b|4|530,220 600,220', // SQS to DAX
    ];

    // 2. Export composite SVG
    const svg = compositeSketchSvg(strokes, elements, { x: 0, y: 0, width: 1000, height: 722 });

    // 3. Verify SVG structural compliance
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('viewBox="0 0 1000 722"');

    // 4. Verify all 6 semantic geometries and labels are embedded
    for (const el of elements) {
      expect(svg).toContain(`data-element-type="${el.type}"`);
      expect(svg).toContain(el.label);
    }

    // 5. Verify all stroke paths exist
    expect(svg).toContain('<path d="M150 150 L220 150"');
    expect(svg).toContain('<path d="M530 220 L600 220"');
  });

  // =========================================================================
  // Scenario 9: Question Card Insertion & Architectural Layout Synthesis
  // Features: F10, F2, F3, F4
  // =========================================================================
  it('Scenario 9: Question Card Insertion & Architectural Layout Synthesis', () => {
    const doc = new Y.Doc();

    // 1. Insert question card with technical prompt
    const questionPrompt =
      'Design a high-throughput financial transactions ledger with idempotent processing, audit trails, and 99.999% availability.';
    const qId = addIdeaNote(doc, { x: 50, y: 50 }, 'author', null, {
      kind: 'question',
      title: 'Financial Transaction Ledger',
      body: questionPrompt,
    })!;

    // 2. Candidate creates companion architecture whiteboard card directly underneath
    const wbId = addIdeaNote(doc, { x: 50, y: 250 }, 'author', null, {
      kind: 'whiteboard',
      title: 'Ledger High-Level Design',
      width: DEFAULT_SKETCH_SIZE.width,
      height: DEFAULT_SKETCH_SIZE.height,
    })!;

    // 3. Link question to whiteboard solution
    addIdeaLink(doc, qId, wbId, { relation: 'answers' });

    // 4. Candidate populates whiteboard card with transaction architecture
    const ledgerArchitecture: SystemDesignElement[] = [
      createSystemElement('client', 50, 100, 'Banking Client'),
      createSystemElement('server', 220, 100, 'Idempotency Gateway'),
      createSystemElement('queue', 400, 100, 'Raft WAL Log'),
      createSystemElement('database', 600, 100, 'Sharded Ledger DB'),
    ];
    saveSystemElementsToDoc(doc, wbId, ledgerArchitecture);
    addStrokeToDoc(doc, wbId, '#1e293b|4|150,100 220,100');
    addStrokeToDoc(doc, wbId, '#1e293b|4|350,100 400,100');
    addStrokeToDoc(doc, wbId, '#1e293b|4|550,100 600,100');

    // 5. Verification
    const board = readIdeaBoard(doc);
    expect(board.notes).toHaveLength(2);
    expect(board.links).toHaveLength(1);
    expect(board.links[0]!.relation).toBe('answers');

    const questionNote = board.notes.find((n) => n.id === qId)!;
    expect(questionNote.body).toContain('high-throughput financial transactions ledger');

    const wbElements = loadSystemElementsFromDoc(doc, wbId);
    expect(wbElements).toHaveLength(4);
    expect(wbElements[1]!.label).toBe('Idempotency Gateway');
  });
});
