// @vitest-environment happy-dom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import * as Y from 'yjs';
import { ScratchWhiteboardWorkspace } from '@/surfaces/learning/learn/scratch/workspace/ScratchWhiteboardWorkspace';
import {
  createScratch,
  getMultiScratches,
  resetMultiScratchesForTests,
} from '@/store/persistence/multiScratchStore';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import {
  writeWhiteboardSubdoc,
  readSubdocPanel,
} from '@/surfaces/collaboration/collab/yjs/yjsSubdocBinding';
import { migrateLegacyWhiteboardPayload } from '../ideaSketchStrokes';
import { createSystemElement, encodeSystemElements } from '../ideaSystemPrimitives';

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    openProblem: vi.fn(),
    enterBrowse: vi.fn(),
  }),
}));

function linkedDocs(): [Y.Doc, Y.Doc] {
  const a = new Y.Doc();
  const b = new Y.Doc();
  a.on('update', (update: Uint8Array, origin: unknown) => {
    if (origin !== b) Y.applyUpdate(b, update, a);
  });
  b.on('update', (update: Uint8Array, origin: unknown) => {
    if (origin !== a) Y.applyUpdate(a, update, b);
  });
  return [a, b];
}

describe('Challenger M2: Multi-Peer Subdoc Synchronization & Scratchpad Empirical Stress', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
    vi.clearAllMocks();
  });

  /* =========================================================================
     PART 1: Multi-Peer Subdoc Synchronization with NativeWhiteboardSurface
     ========================================================================= */
  describe('1. Multi-Peer Subdoc Synchronization & CRDT Convergence', () => {
    it('1.1 verifies subdoc roundtrip: strokes and sysElements persist through Yjs subdoc read/write', () => {
      const doc = new Y.Doc();
      const nodeId = 'whiteboard-subdoc-1';

      const initialPayload: WhiteboardPayload = {
        strokes: ['#1e293b|4|10,10 50,50'],
        sysElements: [createSystemElement('database', 100, 100, 'Primary DB')],
        elements: [],
        appState: {
          strokes: ['#1e293b|4|10,10 50,50'],
          sysElements: [createSystemElement('database', 100, 100, 'Primary DB')],
        },
        files: {},
      };

      writeWhiteboardSubdoc(doc, nodeId, initialPayload, 1);

      const snapshot = readSubdocPanel(doc, nodeId);
      expect(snapshot).not.toBeNull();
      expect(snapshot?.kind).toBe('whiteboard');

      const readPayload = snapshot?.payload as WhiteboardPayload;
      expect(readPayload).toBeDefined();

      // Empirically verify what migrateLegacyWhiteboardPayload extracts from readPayload
      const migrated = migrateLegacyWhiteboardPayload(readPayload);
      expect(migrated.strokes).toHaveLength(1);
      expect(migrated.strokes[0]).toBe('#1e293b|4|10,10 50,50');
      expect(migrated.sysElements).toHaveLength(1);
      expect(migrated.sysElements[0]?.type).toBe('database');
      expect(migrated.sysElements[0]?.label).toBe('Primary DB');
    });

    it('1.2 verifies peer-to-peer subdoc sync: Peer A writes, Peer B observes and migrates accurately', () => {
      const [docA, docB] = linkedDocs();
      const nodeId = 'wb-sync-test';

      const payloadA: WhiteboardPayload = {
        strokes: ['#dc2626|8|20,20 80,80', '#2563eb|4|100,100 200,200'],
        sysElements: [
          createSystemElement('server', 250, 150, 'API Gateway'),
          createSystemElement('queue', 400, 150, 'Task Queue'),
        ],
        elements: [],
        appState: {
          strokes: ['#dc2626|8|20,20 80,80', '#2563eb|4|100,100 200,200'],
          sysElements: [
            createSystemElement('server', 250, 150, 'API Gateway'),
            createSystemElement('queue', 400, 150, 'Task Queue'),
          ],
        },
        files: {},
      };

      writeWhiteboardSubdoc(docA, nodeId, payloadA, 1);

      const snapB = readSubdocPanel(docB, nodeId);
      expect(snapB).not.toBeNull();
      const payloadB = snapB?.payload as WhiteboardPayload;

      const migratedB = migrateLegacyWhiteboardPayload(payloadB);
      expect(migratedB.strokes).toEqual(payloadA.strokes);
      expect(migratedB.sysElements.map((e) => e.label)).toEqual(['API Gateway', 'Task Queue']);
    });

    it('1.3 tests 3-peer concurrent mutation CRDT convergence: Peer A adds primitives, Peer B draws strokes, Peer C resizes elements', () => {
      // Disconnected docs during concurrent editing
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const docC = new Y.Doc();
      const nodeId = 'wb-concurrent-converge';

      // Seed common base
      const baseElement = createSystemElement('cache', 200, 200, 'Shared Redis');
      baseElement.id = 'elem-shared-cache';
      const basePayload: WhiteboardPayload = {
        strokes: ['#1e293b|2|0,0 50,50'],
        sysElements: [baseElement],
        elements: [],
        appState: {
          strokes: ['#1e293b|2|0,0 50,50'],
          sysElements: [baseElement],
        },
        files: {},
      };

      writeWhiteboardSubdoc(docA, nodeId, basePayload, 1);
      // Sync base to B and C
      const baseUpdate = Y.encodeStateAsUpdate(docA);
      Y.applyUpdate(docB, baseUpdate);
      Y.applyUpdate(docC, baseUpdate);

      // Concurrent edits:
      // Peer A adds a database primitive
      const newElemA = createSystemElement('database', 500, 300, 'User Database');
      newElemA.id = 'elem-user-db';
      writeWhiteboardSubdoc(
        docA,
        nodeId,
        {
          strokes: ['#1e293b|2|0,0 50,50'],
          sysElements: [baseElement, newElemA],
          elements: [],
          appState: {
            strokes: ['#1e293b|2|0,0 50,50'],
            sysElements: [baseElement, newElemA],
          },
          files: {},
        },
        2,
      );

      // Peer B adds a stroke
      const strokeB = '#ea580c|6|300,300 400,400';
      writeWhiteboardSubdoc(
        docB,
        nodeId,
        {
          strokes: ['#1e293b|2|0,0 50,50', strokeB],
          sysElements: [baseElement],
          elements: [],
          appState: {
            strokes: ['#1e293b|2|0,0 50,50', strokeB],
            sysElements: [baseElement],
          },
          files: {},
        },
        2,
      );

      // Peer C resizes baseElement
      const resizedBase = { ...baseElement, width: 220, height: 140, label: 'Resized Redis' };
      writeWhiteboardSubdoc(
        docC,
        nodeId,
        {
          strokes: ['#1e293b|2|0,0 50,50'],
          sysElements: [resizedBase],
          elements: [],
          appState: {
            strokes: ['#1e293b|2|0,0 50,50'],
            sysElements: [resizedBase],
          },
          files: {},
        },
        2,
      );

      // Exchange updates across all peers
      const updateA = Y.encodeStateAsUpdate(docA);
      const updateB = Y.encodeStateAsUpdate(docB);
      const updateC = Y.encodeStateAsUpdate(docC);

      // Apply in order to A: B then C
      Y.applyUpdate(docA, updateB);
      Y.applyUpdate(docA, updateC);

      // Apply in order to B: C then A
      Y.applyUpdate(docB, updateC);
      Y.applyUpdate(docB, updateA);

      // Apply in order to C: A then B
      Y.applyUpdate(docC, updateA);
      Y.applyUpdate(docC, updateB);

      // Read final states
      const snapA = readSubdocPanel(docA, nodeId);
      const snapB = readSubdocPanel(docB, nodeId);
      const snapC = readSubdocPanel(docC, nodeId);

      expect(snapA).not.toBeNull();
      expect(snapB).not.toBeNull();
      expect(snapC).not.toBeNull();

      const migA = migrateLegacyWhiteboardPayload(snapA?.payload);
      const migB = migrateLegacyWhiteboardPayload(snapB?.payload);
      const migC = migrateLegacyWhiteboardPayload(snapC?.payload);

      // CRDT Determinism Check: all peers must converge to the EXACT same state
      expect(migA.strokes).toEqual(migB.strokes);
      expect(migB.strokes).toEqual(migC.strokes);

      expect(encodeSystemElements(migA.sysElements)).toEqual(
        encodeSystemElements(migB.sysElements),
      );
      expect(encodeSystemElements(migB.sysElements)).toEqual(
        encodeSystemElements(migC.sysElements),
      );

      // CRDT Completeness Check: concurrent additions and resizes must NOT be dropped by LWW overwrite
      // Peer A's added database element must be preserved
      expect(migA.sysElements.find((e) => e.id === 'elem-user-db')).toBeDefined();
      // Peer B's added stroke must be preserved
      expect(migA.strokes).toContain(strokeB);
      // Peer C's resized base element must be preserved
      expect(migA.sysElements.find((e) => e.id === 'elem-shared-cache')?.width).toBe(220);
    });

    it('1.4 tests 5-peer concurrent stroke drawing with high volume & cross-mesh synchronization', () => {
      const baseDoc = new Y.Doc();
      const nodeId = 'wb-5peer-strokes';

      const baseStrokes = ['#1e293b|2|0,0 10,10', '#1e293b|2|20,20 30,30'];
      writeWhiteboardSubdoc(
        baseDoc,
        nodeId,
        {
          strokes: baseStrokes,
          sysElements: [],
          elements: [],
          appState: { strokes: baseStrokes },
          files: {},
        },
        1,
      );

      const baseUpdate = Y.encodeStateAsUpdate(baseDoc);
      const peerDocs: Y.Doc[] = [];
      const numPeers = 5;

      for (let i = 0; i < numPeers; i++) {
        const peer = new Y.Doc();
        Y.applyUpdate(peer, baseUpdate);
        peerDocs.push(peer);
      }

      // Each peer concurrently adds 5 distinct strokes without communicating
      const peerStrokes: string[][] = [];
      for (let i = 0; i < numPeers; i++) {
        const strokesForPeer: string[] = [];
        for (let s = 0; s < 5; s++) {
          strokesForPeer.push(
            `#color${i}|${s + 1}|${i * 100},${s * 50} ${(i + 1) * 100},${(s + 1) * 50}`,
          );
        }
        peerStrokes.push(strokesForPeer);

        writeWhiteboardSubdoc(
          peerDocs[i]!,
          nodeId,
          {
            strokes: [...baseStrokes, ...strokesForPeer],
            sysElements: [],
            elements: [],
            appState: { strokes: [...baseStrokes, ...strokesForPeer] },
            files: {},
          },
          2,
        );
      }

      // Cross-mesh sync: propagate updates across all peers in complex order
      for (let i = 0; i < numPeers; i++) {
        const updateFromI = Y.encodeStateAsUpdate(peerDocs[i]!);
        for (let j = 0; j < numPeers; j++) {
          if (i !== j) {
            Y.applyUpdate(peerDocs[j]!, updateFromI);
          }
        }
      }

      // Read back from all peers
      const results = peerDocs.map((doc) => {
        const snap = readSubdocPanel(doc, nodeId);
        expect(snap).not.toBeNull();
        return migrateLegacyWhiteboardPayload(snap?.payload);
      });

      // 1. Total strokes: base 2 + 5 * 5 = 27 strokes
      for (let i = 0; i < numPeers; i++) {
        expect(results[i]!.strokes.length).toBe(27);
      }

      // 2. CRDT Convergence: all peers must have identical stroke arrays
      for (let i = 1; i < numPeers; i++) {
        expect(results[i]!.strokes).toEqual(results[0]!.strokes);
      }

      // 3. No state drop: every peer's generated strokes must be present
      for (let i = 0; i < numPeers; i++) {
        for (const stroke of peerStrokes[i]!) {
          expect(results[0]!.strokes).toContain(stroke);
        }
      }
    });

    it('1.5 tests multi-peer concurrent primitive creation and modification without LWW overwriting', () => {
      const baseDoc = new Y.Doc();
      const nodeId = 'wb-concurrent-primitives';

      const baseDb = createSystemElement('database', 100, 100, 'Base DB');
      baseDb.id = 'elem-base-db';
      const baseServer = createSystemElement('server', 300, 100, 'Base Server');
      baseServer.id = 'elem-base-server';
      const baseCache = createSystemElement('cache', 500, 100, 'Base Cache');
      baseCache.id = 'elem-base-cache';

      writeWhiteboardSubdoc(
        baseDoc,
        nodeId,
        {
          strokes: [],
          sysElements: [baseDb, baseServer, baseCache],
          elements: [],
          appState: { sysElements: [baseDb, baseServer, baseCache] },
          files: {},
        },
        1,
      );

      const baseUpdate = Y.encodeStateAsUpdate(baseDoc);
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const docC = new Y.Doc();
      const docD = new Y.Doc();
      const docE = new Y.Doc();

      Y.applyUpdate(docA, baseUpdate);
      Y.applyUpdate(docB, baseUpdate);
      Y.applyUpdate(docC, baseUpdate);
      Y.applyUpdate(docD, baseUpdate);
      Y.applyUpdate(docE, baseUpdate);

      // Peer A creates new primitive elem-a-queue
      const elemA = createSystemElement('queue', 700, 100, 'Message Broker');
      elemA.id = 'elem-a-queue';
      writeWhiteboardSubdoc(
        docA,
        nodeId,
        {
          strokes: [],
          sysElements: [baseDb, baseServer, baseCache, elemA],
          elements: [],
          appState: { sysElements: [baseDb, baseServer, baseCache, elemA] },
          files: {},
        },
        2,
      );

      // Peer B creates new primitive elem-b-lb
      const elemB = createSystemElement('load-balancer', 900, 100, 'Ingress LB');
      elemB.id = 'elem-b-lb';
      writeWhiteboardSubdoc(
        docB,
        nodeId,
        {
          strokes: [],
          sysElements: [baseDb, baseServer, baseCache, elemB],
          elements: [],
          appState: { sysElements: [baseDb, baseServer, baseCache, elemB] },
          files: {},
        },
        2,
      );

      // Peer C modifies elem-base-db (position, size, and label)
      const modifiedDb = {
        ...baseDb,
        x: 150,
        y: 180,
        width: 200,
        height: 140,
        label: 'Updated DB Cluster',
      };
      writeWhiteboardSubdoc(
        docC,
        nodeId,
        {
          strokes: [],
          sysElements: [modifiedDb, baseServer, baseCache],
          elements: [],
          appState: { sysElements: [modifiedDb, baseServer, baseCache] },
          files: {},
        },
        2,
      );

      // Peer D modifies elem-base-server (label)
      const modifiedServer = { ...baseServer, label: 'Production Gateway' };
      writeWhiteboardSubdoc(
        docD,
        nodeId,
        {
          strokes: [],
          sysElements: [baseDb, modifiedServer, baseCache],
          elements: [],
          appState: { sysElements: [baseDb, modifiedServer, baseCache] },
          files: {},
        },
        2,
      );

      // Peer E removes elem-base-cache
      writeWhiteboardSubdoc(
        docE,
        nodeId,
        {
          strokes: [],
          sysElements: [baseDb, baseServer],
          elements: [],
          appState: { sysElements: [baseDb, baseServer] },
          files: {},
        },
        2,
        ['elem-base-cache'],
      );

      // Sync all docs with each other
      const allDocs = [docA, docB, docC, docD, docE];
      for (const dSrc of allDocs) {
        const u = Y.encodeStateAsUpdate(dSrc);
        for (const dDst of allDocs) {
          if (dSrc !== dDst) {
            Y.applyUpdate(dDst, u);
          }
        }
      }

      // Check results on all peers
      const allResults = allDocs.map((doc) => {
        const snap = readSubdocPanel(doc, nodeId);
        expect(snap).not.toBeNull();
        return migrateLegacyWhiteboardPayload(snap?.payload);
      });

      // 1. All peers must converge to identical elements
      for (let i = 1; i < allResults.length; i++) {
        expect(encodeSystemElements(allResults[i]!.sysElements)).toEqual(
          encodeSystemElements(allResults[0]!.sysElements),
        );
      }

      const finalElems = allResults[0]!.sysElements;

      // 2. Peer A's added primitive must exist
      expect(finalElems.find((e) => e.id === 'elem-a-queue')?.label).toBe('Message Broker');

      // 3. Peer B's added primitive must exist
      expect(finalElems.find((e) => e.id === 'elem-b-lb')?.label).toBe('Ingress LB');

      // 4. Peer C's modified DB must exist with updated properties
      const finalDb = finalElems.find((e) => e.id === 'elem-base-db');
      expect(finalDb).toBeDefined();
      expect(finalDb?.label).toBe('Updated DB Cluster');
      expect(finalDb?.width).toBe(200);

      // 5. Peer D's modified Server must exist with updated label
      const finalServer = finalElems.find((e) => e.id === 'elem-base-server');
      expect(finalServer).toBeDefined();
      expect(finalServer?.label).toBe('Production Gateway');

      // 6. Peer E's removed base cache must be deleted
      expect(finalElems.find((e) => e.id === 'elem-base-cache')).toBeUndefined();
    });
  });

  /* =========================================================================
     PART 2: Scratchpad Persistence & Migration with ScratchWhiteboardWorkspace
     ========================================================================= */
  describe('2. Scratchpad Persistence & Legacy Migration', () => {
    it('2.1 saves and loads native strokes and system design primitives', async () => {
      const nativeContent: WhiteboardPayload = {
        strokes: ['#1e293b|4|100,100 200,200', '#2563eb|2|50,50 150,50'],
        sysElements: [
          createSystemElement('client', 50, 80, 'Browser Client'),
          createSystemElement('load-balancer', 250, 80, 'ALB'),
        ],
        elements: [],
      };

      const scratch = createScratch({
        title: 'Native Architecture Plan',
        type: 'whiteboard',
        content: JSON.stringify(nativeContent),
      });

      const { container } = render(<ScratchWhiteboardWorkspace scratch={scratch} />);
      await screen.findByRole('toolbar', { name: /Pen tools/i });

      // Surface rendered
      expect(container.querySelector('.native-whiteboard-surface')).toBeDefined();
      expect(container.querySelectorAll('.idea-sketch__path').length).toBe(2);

      // System primitives rendered in SVG
      const elementsLayer = container.querySelector('.idea-system-elements-layer');
      expect(elementsLayer).toBeDefined();
      expect(screen.getByText('Browser Client')).toBeDefined();
      expect(screen.getByText('ALB')).toBeDefined();
    });

    it('2.2 migrates legacy stored scratch whiteboard data transparently without losing drawings', async () => {
      const legacyExcalidrawScene = {
        type: 'excalidraw',
        version: 2,
        elements: [
          {
            id: 'legacy-freedraw-1',
            type: 'freedraw',
            x: 10,
            y: 20,
            strokeColor: '#dc2626',
            strokeWidth: 4,
            points: [
              [0, 0],
              [10, 15],
              [25, 30],
            ],
          },
          {
            id: 'legacy-arrow-1',
            type: 'arrow',
            x: 50,
            y: 50,
            strokeColor: '#16a34a',
            strokeWidth: 2,
            points: [
              [0, 0],
              [80, 0],
            ],
          },
          {
            id: 'legacy-server-rect',
            type: 'rectangle',
            x: 200,
            y: 100,
            width: 140,
            height: 90,
            text: 'Legacy Backend Server',
          },
          {
            id: 'legacy-db-ellipse',
            type: 'ellipse',
            x: 400,
            y: 100,
            width: 120,
            height: 90,
            text: 'Legacy MySQL DB',
          },
          {
            id: 'legacy-deleted-elem',
            type: 'rectangle',
            x: 600,
            y: 100,
            width: 100,
            height: 50,
            isDeleted: true,
          },
        ],
      };

      const scratch = createScratch({
        title: 'Legacy System Design Diagram',
        type: 'whiteboard',
        content: JSON.stringify(legacyExcalidrawScene),
      });

      const { container } = render(<ScratchWhiteboardWorkspace scratch={scratch} />);
      await screen.findByRole('toolbar', { name: /Pen tools/i });

      // Freedraw + Arrow migrated to 2 native strokes
      const paths = container.querySelectorAll('.idea-sketch__path');
      expect(paths.length).toBe(2);

      // Rectangle migrated to server, ellipse migrated to database
      expect(screen.getByText('Legacy Backend Server')).toBeDefined();
      expect(screen.getByText('Legacy MySQL DB')).toBeDefined();

      // Deleted element ignored
      expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(2);
    });

    it('2.3 updates scratch content when elements are modified and uncovers reset race condition', async () => {
      const scratch = createScratch({
        title: 'Interactive Scratch Test',
        type: 'whiteboard',
        content: '',
      });

      const { container } = render(<ScratchWhiteboardWorkspace scratch={scratch} />);
      await screen.findByRole('toolbar', { name: /Pen tools/i });

      // Click add database from left panel
      const dbButton = container.querySelector('[data-primitive-type="database"]') as HTMLElement;
      expect(dbButton).toBeDefined();
      fireEvent.click(dbButton);

      // Verify element is placed on canvas (button in panel + svg text on canvas)
      const canvasElems = container.querySelectorAll('.idea-sketch__sys-elem');
      expect(canvasElems.length).toBe(1);
      const dbElem = container.querySelector('[data-element-type="database"]');
      expect(dbElem?.textContent).toContain('Primary DB');

      // Test Case A: If reset is clicked immediately before 150ms debounce flushes,
      // unmount cleanup in NativeWhiteboardSurface does NOT flush pending payload and content remains cleared
      const resetBtn = screen.getByRole('button', { name: /Reset/i });
      fireEvent.click(resetBtn);

      const scratchesImmediate = getMultiScratches();
      const updatedImmediate = scratchesImmediate.find((s) => s.id === scratch.id)!;
      // Verifies the fix: content is NOT resurrected and remains cleanly cleared
      expect(updatedImmediate.content).toBe('');
      expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(0);

      // Test Case B: After debounce settles and we reset again:
      await new Promise((r) => setTimeout(r, 250));
      fireEvent.click(resetBtn);
      const scratchesAfter = getMultiScratches();
      const updatedAfter = scratchesAfter.find((s) => s.id === scratch.id)!;
      expect(updatedAfter.content).toBe('');
    });

    it('2.4 stress tests rapid interleaved add and reset cycles to ensure zero debounce resurrection', async () => {
      const scratch = createScratch({
        title: 'Rapid Reset Stress',
        type: 'whiteboard',
        content: '',
      });

      const { container } = render(<ScratchWhiteboardWorkspace scratch={scratch} />);
      await screen.findByRole('toolbar', { name: /Pen tools/i });
      const resetBtn = screen.getByRole('button', { name: /Reset/i });

      // Run 3 rapid cycles of adding and clearing immediately
      const primitives = ['server', 'queue', 'cache'];
      for (const prim of primitives) {
        const btn = container.querySelector(`[data-primitive-type="${prim}"]`) as HTMLElement;
        expect(btn).toBeDefined();
        fireEvent.click(btn);

        // Immediate reset before 150ms debounce
        fireEvent.click(resetBtn);

        // Store must be clean immediately
        const immediateContent = getMultiScratches().find((s) => s.id === scratch.id)!.content;
        expect(immediateContent).toBe('');

        // Wait 180ms to exceed debounce window (150ms)
        await new Promise((r) => setTimeout(r, 180));

        // Store must still be completely empty (no zombie payload resurrected)
        const postDebounceContent = getMultiScratches().find((s) => s.id === scratch.id)!.content;
        expect(postDebounceContent).toBe('');
        expect(container.querySelectorAll('.idea-sketch__sys-elem').length).toBe(0);
      }
    });

    it('2.5 verifies scratch switching while debounce timer is active does not leak or resurrect state', async () => {
      const scratchA = createScratch({
        title: 'Scratch A',
        type: 'whiteboard',
        content: '',
      });
      const scratchB = createScratch({
        title: 'Scratch B',
        type: 'whiteboard',
        content: '',
      });

      // Mount Scratch A
      const { container, rerender } = render(<ScratchWhiteboardWorkspace scratch={scratchA} />);
      await screen.findByRole('toolbar', { name: /Pen tools/i });

      // Add primitive to Scratch A (debounce timer armed for 150ms)
      const dbBtn = container.querySelector('[data-primitive-type="database"]') as HTMLElement;
      fireEvent.click(dbBtn);

      // Immediately switch view to Scratch B before Scratch A flushes
      rerender(<ScratchWhiteboardWorkspace scratch={scratchB} />);

      // Wait 200ms for timers to settle
      await new Promise((r) => setTimeout(r, 200));

      // Scratch B must remain completely empty and unpolluted
      const scratches = getMultiScratches();
      const currentB = scratches.find((s) => s.id === scratchB.id)!;
      expect(currentB.content).toBe('');

      // Scratch A flushes on unmount, so the edit made just before the switch
      // lands on A instead of being dropped.
      const currentA = scratches.find((s) => s.id === scratchA.id)!;
      expect(JSON.parse(currentA.content).sysElements).toEqual([
        expect.objectContaining({ type: 'database' }),
      ]);
    });
  });
});
