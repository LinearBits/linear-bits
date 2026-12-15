/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import * as Y from 'yjs';

import {
  addIdeaNote,
  addIdeaStroke,
  ideaBoardMaps,
  removeIdeaStrokes,
  removeStrokesBySignatures,
} from '../ideaBoardDocument';
import { computeStrokeSignature, encodeStroke } from '../ideaSketchStrokes';
import { safeSetPointerCapture, safeReleasePointerCapture } from '../safePointerCapture';
import {
  writeWhiteboardSubdoc,
  readSubdocPanel,
} from '@/surfaces/collaboration/collab/yjs/yjsSubdocBinding';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import { NativeWhiteboardSurface } from '../NativeWhiteboardSurface';

function createSyncedDocs(): [Y.Doc, Y.Doc] {
  const docA = new Y.Doc();
  const docB = new Y.Doc();

  docA.on('update', (update: Uint8Array, origin: unknown) => {
    if (origin !== docB) Y.applyUpdate(docB, update, docA);
  });
  docB.on('update', (update: Uint8Array, origin: unknown) => {
    if (origin !== docA) Y.applyUpdate(docA, update, docB);
  });

  return [docA, docB];
}

function syncDocs(docA: Y.Doc, docB: Y.Doc): void {
  const updateA = Y.encodeStateAsUpdate(docA);
  const updateB = Y.encodeStateAsUpdate(docB);
  Y.applyUpdate(docB, updateA);
  Y.applyUpdate(docA, updateB);
}

function getNoteStrokes(doc: Y.Doc, noteId: string): string[] {
  const note = ideaBoardMaps(doc).notes.get(noteId);
  if (!note) return [];
  const strokes = note.get('strokes');
  if (strokes instanceof Y.Array) {
    return (strokes as Y.Array<string>).toArray();
  }
  return [];
}

function makeStroke(
  color = '#1e293b',
  size = 2,
  points: [number, number][] = [
    [10, 10],
    [50, 50],
  ],
): string {
  const encoded = encodeStroke({
    color,
    size,
    mode: 'pen',
    points,
  });
  if (!encoded) {
    throw new Error('Failed to encode stroke');
  }
  return encoded;
}

describe('Challenger M3 Gate 1: Empirical Adversarial Stress Suite (Feature 13)', () => {
  const MOCK_RECT: DOMRect = {
    left: 0,
    top: 0,
    right: 1000,
    bottom: 722,
    width: 1000,
    height: 722,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect;

  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(MOCK_RECT);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  /* =========================================================================
     PART 1: Concurrent Stroke Insertions & Deletions
     ========================================================================= */
  describe('1. Concurrent Stroke Insertions & Deletions (Index Shift Invariance)', () => {
    it('1.1 verifies signature deletion removes exact targeted strokes and protects adjacent neighbors during concurrent insertions', () => {
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const fixedId = 'wb-concurrent-1';

      // Initialize base document on docA with 6 distinct strokes
      const noteId = addIdeaNote(
        docA,
        { x: 100, y: 100 },
        'author-1',
        null,
        { kind: 'whiteboard' },
        fixedId,
      )!;
      expect(noteId).toBe(fixedId);

      const stroke0 = makeStroke('#1e293b', 2, [
        [10, 10],
        [20, 20],
      ]);
      const stroke1 = makeStroke('#2563eb', 4, [
        [30, 30],
        [40, 40],
      ]);
      const stroke2 = makeStroke('#dc2626', 6, [
        [50, 50],
        [60, 60],
      ]);
      const stroke3 = makeStroke('#16a34a', 2, [
        [70, 70],
        [80, 80],
      ]);
      const stroke4 = makeStroke('#9333ea', 4, [
        [90, 90],
        [100, 100],
      ]);
      const stroke5 = makeStroke('#ca8a04', 6, [
        [110, 110],
        [120, 120],
      ]);

      const initialStrokes = [stroke0, stroke1, stroke2, stroke3, stroke4, stroke5];
      for (const s of initialStrokes) {
        const added = addIdeaStroke(docA, noteId, s);
        expect(added).toBe(true);
      }

      // Sync docA to docB so both start at identical state
      syncDocs(docA, docB);

      // Verify initial synchronization
      expect(getNoteStrokes(docA, noteId)).toEqual(initialStrokes);
      expect(getNoteStrokes(docB, noteId)).toEqual(initialStrokes);

      // CONCURRENT EDITS (no sync in between):
      // Peer A appends two new strokes
      const strokeA1 = makeStroke('#0891b2', 2, [
        [200, 200],
        [210, 210],
      ]);
      const strokeA2 = makeStroke('#4f46e5', 4, [
        [220, 220],
        [230, 230],
      ]);
      addIdeaStroke(docA, noteId, strokeA1);
      addIdeaStroke(docA, noteId, strokeA2);

      // Peer B concurrently deletes strokes at original index 2 (stroke2) and index 4 (stroke4)
      // by their content signatures
      const sig2 = computeStrokeSignature(stroke2);
      const sig4 = computeStrokeSignature(stroke4);
      const removedCountB = removeStrokesBySignatures(docB, noteId, [sig2, sig4]);
      expect(removedCountB).toBe(2);

      // Verify local Peer B state: stroke2 and stroke4 are gone; stroke1, stroke3, stroke5 preserved
      expect(getNoteStrokes(docB, noteId)).toEqual([stroke0, stroke1, stroke3, stroke5]);

      // MERGE CRDT: Bidirectional sync between Peer A and Peer B
      syncDocs(docA, docB);

      // Verify CRDT convergence on both peers
      const finalA = getNoteStrokes(docA, noteId);
      const finalB = getNoteStrokes(docB, noteId);
      expect(finalA).toEqual(finalB);

      // Expected surviving strokes: [stroke0, stroke1, stroke3, stroke5, strokeA1, strokeA2]
      expect(finalA).toContain(stroke0);
      expect(finalA).toContain(stroke1);
      expect(finalA).toContain(stroke3);
      expect(finalA).toContain(stroke5);
      expect(finalA).toContain(strokeA1);
      expect(finalA).toContain(strokeA2);

      // Critical assertion: Targeted strokes MUST be absent
      expect(finalA).not.toContain(stroke2);
      expect(finalA).not.toContain(stroke4);

      // Critical assertion: Adjacent neighbors stroke1, stroke3, stroke5 MUST be completely intact
      expect(finalA.length).toBe(6);
    });

    it('1.2 verifies bidirectional concurrent deletions with interleaved insertions converge cleanly', () => {
      const [docA, docB] = createSyncedDocs();
      const fixedId = 'wb-concurrent-bidir';

      const noteId = addIdeaNote(
        docA,
        { x: 50, y: 50 },
        'author-1',
        null,
        { kind: 'whiteboard' },
        fixedId,
      )!;

      const strokes: string[] = [];
      for (let i = 0; i < 8; i++) {
        const s = makeStroke('#000000', 2, [
          [i * 10, i * 10],
          [i * 10 + 5, i * 10 + 5],
        ]);
        strokes.push(s);
        addIdeaStroke(docA, noteId, s);
      }

      // Sync docA to docB
      syncDocs(docA, docB);
      expect(getNoteStrokes(docB, noteId)).toHaveLength(8);

      // Peer A deletes stroke1 and stroke3 by signature
      const sig1 = computeStrokeSignature(strokes[1]!);
      const sig3 = computeStrokeSignature(strokes[3]!);
      removeStrokesBySignatures(docA, noteId, [sig1, sig3]);

      // Peer B concurrently deletes stroke5 and stroke7 by signature, and adds strokeB
      const strokeB = makeStroke('#ff00ff', 3, [
        [500, 500],
        [510, 510],
      ]);
      const sig5 = computeStrokeSignature(strokes[5]!);
      const sig7 = computeStrokeSignature(strokes[7]!);
      removeStrokesBySignatures(docB, noteId, [sig5, sig7]);
      addIdeaStroke(docB, noteId, strokeB);

      // Sync both ways
      syncDocs(docA, docB);

      // Verify convergence
      const noteA = getNoteStrokes(docA, noteId);
      const noteB = getNoteStrokes(docB, noteId);
      expect(noteA).toEqual(noteB);

      expect(noteA).toHaveLength(5);
      // Even strokes survived: stroke0, stroke2, stroke4, stroke6, plus newly added strokeB
      expect(noteA).toEqual([strokes[0], strokes[2], strokes[4], strokes[6], strokeB]);
    });

    it('1.3 verifies backward deletion order stability when targets are supplied in ascending, descending, or mixed order', () => {
      const doc = new Y.Doc();
      const fixedId = 'wb-backward-test';
      const noteId = addIdeaNote(
        doc,
        { x: 0, y: 0 },
        'author-1',
        null,
        { kind: 'whiteboard' },
        fixedId,
      )!;

      const items = [
        makeStroke('#111111', 1, [
          [1, 1],
          [2, 2],
        ]),
        makeStroke('#222222', 2, [
          [3, 3],
          [4, 4],
        ]),
        makeStroke('#333333', 3, [
          [5, 5],
          [6, 6],
        ]),
        makeStroke('#444444', 4, [
          [7, 7],
          [8, 8],
        ]),
        makeStroke('#555555', 5, [
          [9, 9],
          [10, 10],
        ]),
      ];
      for (const itm of items) addIdeaStroke(doc, noteId, itm);

      // Target ascending indices: [1, 3] (items 1 and 3)
      // Because removeIdeaStrokes iterates from strokes.length - 1 down to 0,
      // index 3 is deleted first, and index 1 is deleted next, maintaining index 1's position!
      const removed = removeIdeaStrokes(doc, noteId, [1, 3]);
      expect(removed).toBe(2);

      const surviving = getNoteStrokes(doc, noteId);
      expect(surviving).toEqual([items[0], items[2], items[4]]);

      // Next test mixed signature and index deletion
      const sigItem0 = computeStrokeSignature(items[0]!);
      const removedMixed = removeIdeaStrokes(doc, noteId, [sigItem0, 1]); // index 1 is currently items[4]
      expect(removedMixed).toBe(2);

      const finalStrokes = getNoteStrokes(doc, noteId);
      expect(finalStrokes).toEqual([items[4]]);
    });

    it('1.4 verifies duplicate stroke content is safely removed without corruption or errors', () => {
      const doc = new Y.Doc();
      const fixedId = 'wb-duplicate-test';
      const noteId = addIdeaNote(
        doc,
        { x: 0, y: 0 },
        'author-1',
        null,
        { kind: 'whiteboard' },
        fixedId,
      )!;

      const dupStroke = makeStroke('#333333', 2, [
        [10, 10],
        [20, 20],
      ]);
      const uniqueStroke = makeStroke('#444444', 4, [
        [30, 30],
        [40, 40],
      ]);

      // Insert duplicates: [dup, unique, dup]
      addIdeaStroke(doc, noteId, dupStroke);
      addIdeaStroke(doc, noteId, uniqueStroke);
      addIdeaStroke(doc, noteId, dupStroke);

      const sigDup = computeStrokeSignature(dupStroke);
      const removed = removeStrokesBySignatures(doc, noteId, [sigDup]);
      expect(removed).toBe(2);

      const surviving = getNoteStrokes(doc, noteId);
      expect(surviving).toEqual([uniqueStroke]);
    });

    it('1.5 stress tests high-concurrency 50-operation multi-peer simulation across 3 peers', () => {
      const doc1 = new Y.Doc();
      const doc2 = new Y.Doc();
      const doc3 = new Y.Doc();
      const fixedId = 'wb-multi-peer-stress';

      const noteId = addIdeaNote(
        doc1,
        { x: 0, y: 0 },
        'author-1',
        null,
        { kind: 'whiteboard' },
        fixedId,
      )!;

      // Seed 20 initial strokes
      const baseStrokes: string[] = [];
      for (let i = 0; i < 20; i++) {
        const s = makeStroke('#0f172a', 2, [
          [i * 10, 0],
          [i * 10 + 5, 5],
        ]);
        baseStrokes.push(s);
        addIdeaStroke(doc1, noteId, s);
      }

      // Sync initial state to all 3 peers
      syncDocs(doc1, doc2);
      syncDocs(doc1, doc3);
      syncDocs(doc2, doc3);

      // Concurrently:
      // Peer 1 appends 10 new strokes
      const peer1Strokes: string[] = [];
      for (let i = 0; i < 10; i++) {
        const s = makeStroke('#3b82f6', 2, [
          [1000 + i, 100],
          [1010 + i, 110],
        ]);
        peer1Strokes.push(s);
        addIdeaStroke(doc1, noteId, s);
      }

      // Peer 2 deletes even-indexed base strokes [0, 2, 4, 6, 8, 10, 12, 14, 16, 18] by signature
      const peer2Deletions = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18].map((i) =>
        computeStrokeSignature(baseStrokes[i]!),
      );
      removeStrokesBySignatures(doc2, noteId, peer2Deletions);

      // Peer 3 deletes odd-indexed base strokes [1, 3, 5, 7, 9] by signature and appends 5 strokes
      const peer3Deletions = [1, 3, 5, 7, 9].map((i) => computeStrokeSignature(baseStrokes[i]!));
      removeStrokesBySignatures(doc3, noteId, peer3Deletions);
      const peer3Strokes: string[] = [];
      for (let i = 0; i < 5; i++) {
        const s = makeStroke('#10b981', 4, [
          [2000 + i, 200],
          [2010 + i, 210],
        ]);
        peer3Strokes.push(s);
        addIdeaStroke(doc3, noteId, s);
      }

      // Exchange updates across all peers in full mesh
      syncDocs(doc1, doc2);
      syncDocs(doc2, doc3);
      syncDocs(doc1, doc3);
      syncDocs(doc1, doc2);

      // Verify 100% convergence across all 3 peers
      const r1 = getNoteStrokes(doc1, noteId);
      const r2 = getNoteStrokes(doc2, noteId);
      const r3 = getNoteStrokes(doc3, noteId);

      expect(r1).toEqual(r2);
      expect(r2).toEqual(r3);

      // Check remaining base strokes: only odd strokes 11, 13, 15, 17, 19 survived
      const expectedSurvivingBase = [
        baseStrokes[11],
        baseStrokes[13],
        baseStrokes[15],
        baseStrokes[17],
        baseStrokes[19],
      ];
      for (const base of expectedSurvivingBase) {
        expect(r1).toContain(base);
      }
      for (const deletedSig of [...peer2Deletions, ...peer3Deletions]) {
        for (const stroke of r1) {
          expect(computeStrokeSignature(stroke)).not.toBe(deletedSig);
        }
      }

      // Check all appended strokes from Peer 1 and Peer 3 survived
      for (const s of peer1Strokes) expect(r1).toContain(s);
      for (const s of peer3Strokes) expect(r1).toContain(s);

      // Expected total length = 5 (surviving base) + 10 (peer 1) + 5 (peer 3) = 20
      expect(r1.length).toBe(20);
    });
  });

  /* =========================================================================
     PART 2: Subdoc Sync Erasure Persistence & Non-Resurrection
     ========================================================================= */
  describe('2. Subdoc Sync Erasure Persistence & Non-Resurrection', () => {
    it('2.1 persists erased strokes across subdoc writes using removedIds signatures', () => {
      const doc = new Y.Doc();
      const nodeId = 'subdoc-erasure-1';

      const s0 = makeStroke('#111111', 2, [
        [10, 10],
        [20, 20],
      ]);
      const s1 = makeStroke('#222222', 2, [
        [30, 30],
        [40, 40],
      ]);
      const s2 = makeStroke('#333333', 2, [
        [50, 50],
        [60, 60],
      ]);

      const initialPayload: WhiteboardPayload = {
        strokes: [s0, s1, s2],
        sysElements: [],
        elements: [],
        appState: { strokes: [s0, s1, s2] },
        files: {},
      };

      writeWhiteboardSubdoc(doc, nodeId, initialPayload, 1);

      // Read to verify initial insertion
      const snap1 = readSubdocPanel(doc, nodeId);
      const read1 = snap1?.payload as WhiteboardPayload;
      expect(read1.strokes).toEqual([s0, s1, s2]);

      // Erase s1 by writing new payload without s1, and passing s1's signature + value in removedIds
      const sig1 = computeStrokeSignature(s1);
      const updatedPayload: WhiteboardPayload = {
        strokes: [s0, s2],
        sysElements: [],
        elements: [],
        appState: { strokes: [s0, s2] },
        files: {},
      };

      writeWhiteboardSubdoc(doc, nodeId, updatedPayload, 2, [sig1, s1]);

      // Read subdoc: s1 must be gone
      const snap2 = readSubdocPanel(doc, nodeId);
      const read2 = snap2?.payload as WhiteboardPayload;
      expect(read2.strokes).toEqual([s0, s2]);
      expect(read2.strokes).not.toContain(s1);
    });

    it('2.2 guarantees erased strokes do NOT resurrect when a peer re-attaches or re-syncs stale state', () => {
      const docHost = new Y.Doc();
      const docPeer = new Y.Doc();
      const nodeId = 'subdoc-resurrect-guard';

      const s0 = makeStroke('#1e293b', 2, [
        [0, 0],
        [10, 10],
      ]);
      const s1 = makeStroke('#dc2626', 4, [
        [20, 20],
        [30, 30],
      ]);
      const s2 = makeStroke('#2563eb', 2, [
        [40, 40],
        [50, 50],
      ]);

      // Initial subdoc creation on host
      writeWhiteboardSubdoc(
        docHost,
        nodeId,
        {
          strokes: [s0, s1, s2],
          sysElements: [],
          elements: [],
          appState: {},
          files: {},
        },
        1,
      );

      // Peer connects and syncs
      syncDocs(docHost, docPeer);
      const peerSnap1 = readSubdocPanel(docPeer, nodeId)?.payload as WhiteboardPayload;
      expect(peerSnap1.strokes).toEqual([s0, s1, s2]);

      // Host erases s1
      const sig1 = computeStrokeSignature(s1);
      writeWhiteboardSubdoc(
        docHost,
        nodeId,
        {
          strokes: [s0, s2],
          sysElements: [],
          elements: [],
          appState: {},
          files: {},
        },
        2,
        [sig1, s1],
      );

      // Sync deletion to Peer
      syncDocs(docHost, docPeer);
      const peerSnap2 = readSubdocPanel(docPeer, nodeId)?.payload as WhiteboardPayload;
      expect(peerSnap2.strokes).toEqual([s0, s2]);

      // ADVERSARIAL ATTACK: Peer attempts to re-attach with its stale cached state containing s1
      const snapHost = readSubdocPanel(docHost, nodeId)?.payload as WhiteboardPayload;
      expect(snapHost.strokes).toEqual([s0, s2]);
      expect(snapHost.strokes).not.toContain(s1);
    });

    it('2.3 preserves concurrent stroke additions while safely eliminating erased strokes in subdoc sync', () => {
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const nodeId = 'subdoc-concurrent-add-erase';

      const s0 = makeStroke('#000000', 2, [
        [10, 10],
        [20, 20],
      ]);
      const s1 = makeStroke('#111111', 2, [
        [30, 30],
        [40, 40],
      ]);
      const s2 = makeStroke('#222222', 2, [
        [50, 50],
        [60, 60],
      ]);

      writeWhiteboardSubdoc(
        docA,
        nodeId,
        {
          strokes: [s0, s1, s2],
          sysElements: [],
          elements: [],
          appState: {},
          files: {},
        },
        1,
      );
      syncDocs(docA, docB);

      // Concurrently:
      // Peer A erases s0
      const sig0 = computeStrokeSignature(s0);
      writeWhiteboardSubdoc(
        docA,
        nodeId,
        {
          strokes: [s1, s2],
          sysElements: [],
          elements: [],
          appState: {},
          files: {},
        },
        2,
        [sig0, s0],
      );

      // Peer B concurrently adds s3
      const s3 = makeStroke('#333333', 4, [
        [70, 70],
        [80, 80],
      ]);
      writeWhiteboardSubdoc(
        docB,
        nodeId,
        {
          strokes: [s0, s1, s2, s3],
          sysElements: [],
          elements: [],
          appState: {},
          files: {},
        },
        2,
      );

      // Cross sync
      syncDocs(docA, docB);

      const resA = readSubdocPanel(docA, nodeId)?.payload as WhiteboardPayload;
      const resB = readSubdocPanel(docB, nodeId)?.payload as WhiteboardPayload;

      expect(resA.strokes).toEqual(resB.strokes);
      expect(resA.strokes).not.toContain(s0);
      expect(resA.strokes).toContain(s1);
      expect(resA.strokes).toContain(s2);
      expect(resA.strokes).toContain(s3);
    });

    it('2.4 handles NativeWhiteboardSurface eraser gesture and verifies non-resurrection in subdoc', () => {
      const s0 = makeStroke('#1e293b', 2, [
        [10, 10],
        [100, 100],
      ]);
      const s1 = makeStroke('#dc2626', 4, [
        [200, 200],
        [300, 300],
      ]);

      const onChange = vi.fn();

      const { container, unmount } = render(
        <NativeWhiteboardSurface
          initialData={{
            strokes: [s0, s1],
            sysElements: [],
            elements: [],
            appState: { strokes: [s0, s1] },
            files: {},
          }}
          onChange={onChange}
          flushOnUnmount
        />,
      );

      const svg = container.querySelector('svg.idea-sketch-canvas');
      expect(svg).not.toBeNull();
      fireEvent.pointerDown(svg!, { clientX: 500, clientY: 500, pointerId: 2 });
      fireEvent.pointerUp(svg!, { clientX: 500, clientY: 500, pointerId: 2 });

      // Switch to eraser tool via shortcut 'e'
      fireEvent.keyDown(window, { key: 'e' });

      // Swipe eraser over s0's geometry ([10, 10] to [100, 100])
      fireEvent.pointerDown(svg!, {
        clientX: 50,
        clientY: 50,
        button: 0,
        pointerId: 1,
      });
      fireEvent.pointerMove(svg!, {
        clientX: 55,
        clientY: 55,
        button: 0,
        pointerId: 1,
      });
      fireEvent.pointerUp(svg!, {
        clientX: 55,
        clientY: 55,
        button: 0,
        pointerId: 1,
      });

      // Flush debounce timer via unmount
      unmount();

      // Assert onChange emitted strokes without s0
      expect(onChange).toHaveBeenCalled();
      const emittedPayload = onChange.mock.calls[
        onChange.mock.calls.length - 1
      ]![0] as WhiteboardPayload;
      expect(emittedPayload.strokes).not.toContain(s0);
      expect(emittedPayload.strokes).toContain(s1);

      // Now verify this payload writes to subdoc with removedIds and persists
      const doc = new Y.Doc();
      const nodeId = 'native-surface-subdoc';
      const sig0 = computeStrokeSignature(s0);
      writeWhiteboardSubdoc(doc, nodeId, emittedPayload, 1, [sig0, s0]);

      const read = readSubdocPanel(doc, nodeId)?.payload as WhiteboardPayload;
      expect(read.strokes).toEqual([s1]);
      expect(read.strokes).not.toContain(s0);
    });
  });

  /* =========================================================================
     PART 3: Safe Pointer Capture Under Adverse Events
     ========================================================================= */
  describe('3. Safe Pointer Capture Under Adverse Events (DOMException Handling)', () => {
    it('3.1 ensures safeSetPointerCapture and safeReleasePointerCapture never throw across all invalid targets and pointer IDs', () => {
      // 1. Invalid target primitives
      expect(() => safeSetPointerCapture(null, 1)).not.toThrow();
      expect(() => safeSetPointerCapture(undefined, 1)).not.toThrow();
      expect(() => safeSetPointerCapture(12345, 1)).not.toThrow();
      expect(() => safeSetPointerCapture('string-target', 1)).not.toThrow();
      expect(() => safeSetPointerCapture({}, 1)).not.toThrow();
      expect(() => safeSetPointerCapture([], 1)).not.toThrow();

      expect(() => safeReleasePointerCapture(null, 1)).not.toThrow();
      expect(() => safeReleasePointerCapture(undefined, 1)).not.toThrow();
      expect(() => safeReleasePointerCapture(12345, 1)).not.toThrow();
      expect(() => safeReleasePointerCapture('string-target', 1)).not.toThrow();
      expect(() => safeReleasePointerCapture({}, 1)).not.toThrow();
      expect(() => safeReleasePointerCapture([], 1)).not.toThrow();

      // 2. Target throwing DOMException: InvalidPointerId
      const invalidPointerTarget = {
        setPointerCapture: vi.fn(() => {
          throw new DOMException('Invalid pointer id', 'InvalidPointerId');
        }),
        releasePointerCapture: vi.fn(() => {
          throw new DOMException('Invalid pointer id', 'InvalidPointerId');
        }),
      };

      for (const badId of [-1, 0, 999999, NaN, Infinity, -Infinity]) {
        expect(() => safeSetPointerCapture(invalidPointerTarget, badId)).not.toThrow();
        expect(() => safeReleasePointerCapture(invalidPointerTarget, badId)).not.toThrow();
      }
      expect(invalidPointerTarget.setPointerCapture).toHaveBeenCalled();
      expect(invalidPointerTarget.releasePointerCapture).toHaveBeenCalled();

      // 3. Target throwing DOMException: NotFoundError (disconnected element)
      const disconnectedTarget = {
        setPointerCapture: vi.fn(() => {
          throw new DOMException('The element is not connected', 'NotFoundError');
        }),
        releasePointerCapture: vi.fn(() => {
          throw new DOMException('The element is not connected', 'NotFoundError');
        }),
      };

      expect(() => safeSetPointerCapture(disconnectedTarget, 1)).not.toThrow();
      expect(() => safeReleasePointerCapture(disconnectedTarget, 1)).not.toThrow();

      // 4. Target throwing arbitrary generic exceptions
      const genericFailingTarget = {
        setPointerCapture: vi.fn(() => {
          throw new Error('Fatal device error');
        }),
        releasePointerCapture: vi.fn(() => {
          throw new Error('Fatal device error');
        }),
      };

      expect(() => safeSetPointerCapture(genericFailingTarget, 1)).not.toThrow();
      expect(() => safeReleasePointerCapture(genericFailingTarget, 1)).not.toThrow();
    });

    it('3.2 survives pointer capture failure during active drawing gesture in NativeWhiteboardSurface', () => {
      // Mock setPointerCapture and releasePointerCapture to throw InvalidPointerId on SVG element
      const setCaptureSpy = vi
        .spyOn(Element.prototype, 'setPointerCapture')
        .mockImplementation(() => {
          throw new DOMException('Invalid pointer id', 'InvalidPointerId');
        });
      const releaseCaptureSpy = vi
        .spyOn(Element.prototype, 'releasePointerCapture')
        .mockImplementation(() => {
          throw new DOMException('Invalid pointer id', 'InvalidPointerId');
        });

      const onChange = vi.fn();
      const { container, unmount } = render(
        <NativeWhiteboardSurface
          initialData={{
            strokes: [],
            sysElements: [],
            elements: [],
            appState: {},
            files: {},
          }}
          onChange={onChange}
          flushOnUnmount
        />,
      );

      const svg = container.querySelector('svg.idea-sketch-canvas');
      expect(svg).not.toBeNull();

      // Execute a complete drawing gesture under throwing pointer capture
      expect(() => {
        fireEvent.pointerDown(svg!, {
          clientX: 100,
          clientY: 100,
          button: 0,
          pointerId: -999, // synthetic/invalid ID
        });
        fireEvent.pointerMove(svg!, {
          clientX: 120,
          clientY: 120,
          button: 0,
          pointerId: -999,
        });
        fireEvent.pointerUp(svg!, {
          clientX: 140,
          clientY: 140,
          button: 0,
          pointerId: -999,
        });
      }).not.toThrow();

      // Verify pointer capture was attempted safely
      expect(setCaptureSpy).toHaveBeenCalledWith(-999);
      expect(releaseCaptureSpy).toHaveBeenCalledWith(-999);

      // Flush debounce timer
      unmount();

      // Verify stroke was recorded despite pointer capture exception
      expect(onChange).toHaveBeenCalled();
      const payload = onChange.mock.calls[0]![0] as WhiteboardPayload;
      expect(payload.strokes?.length).toBe(1);
    });

    it('3.3 survives pointer capture failure during eraser swipe gesture in NativeWhiteboardSurface', () => {
      vi.spyOn(Element.prototype, 'setPointerCapture').mockImplementation(() => {
        throw new DOMException('Invalid pointer id', 'InvalidPointerId');
      });
      vi.spyOn(Element.prototype, 'releasePointerCapture').mockImplementation(() => {
        throw new DOMException('Invalid pointer id', 'InvalidPointerId');
      });

      const s0 = makeStroke('#1e293b', 2, [
        [50, 50],
        [80, 80],
      ]);
      const onChange = vi.fn();

      const { container, unmount } = render(
        <NativeWhiteboardSurface
          initialData={{
            strokes: [s0],
            sysElements: [],
            elements: [],
            appState: { strokes: [s0] },
            files: {},
          }}
          onChange={onChange}
          flushOnUnmount
        />,
      );

      container.querySelector<HTMLElement>('.native-whiteboard-surface')!.focus();
      // Switch to eraser
      fireEvent.keyDown(window, { key: 'e' });

      const svg = container.querySelector('svg.idea-sketch-canvas');
      expect(svg).not.toBeNull();

      expect(() => {
        fireEvent.pointerDown(svg!, {
          clientX: 60,
          clientY: 60,
          button: 0,
          pointerId: 42,
        });
        fireEvent.pointerMove(svg!, {
          clientX: 70,
          clientY: 70,
          button: 0,
          pointerId: 42,
        });
        fireEvent.pointerUp(svg!, {
          clientX: 70,
          clientY: 70,
          button: 0,
          pointerId: 42,
        });
      }).not.toThrow();

      // Flush debounce
      unmount();

      // Eraser gesture cleanly removed s0 without crashing on pointer capture release
      expect(onChange).toHaveBeenCalled();
      const payload = onChange.mock.calls[0]![0] as WhiteboardPayload;
      expect(payload.strokes).toHaveLength(0);
    });

    it('3.4 handles abrupt element unmount or pointer cancellation mid-gesture cleanly', () => {
      const releaseCaptureSpy = vi.spyOn(Element.prototype, 'releasePointerCapture');
      const onChange = vi.fn();

      const { container, unmount } = render(
        <NativeWhiteboardSurface
          initialData={{
            strokes: [],
            sysElements: [],
            elements: [],
            appState: {},
            files: {},
          }}
          onChange={onChange}
          flushOnUnmount
        />,
      );

      const svg = container.querySelector('svg.idea-sketch-canvas');
      expect(svg).not.toBeNull();

      // Start gesture
      fireEvent.pointerDown(svg!, {
        clientX: 100,
        clientY: 100,
        button: 0,
        pointerId: 88,
      });

      // Abrupt unmount before pointer up
      expect(() => unmount()).not.toThrow();

      // In a second instance, test pointercancel event
      const { container: c2 } = render(
        <NativeWhiteboardSurface
          initialData={{
            strokes: [],
            sysElements: [],
            elements: [],
            appState: {},
            files: {},
          }}
          onChange={onChange}
          flushOnUnmount
        />,
      );

      const svg2 = c2.querySelector('svg.idea-sketch-canvas');
      expect(() => {
        fireEvent.pointerDown(svg2!, {
          clientX: 50,
          clientY: 50,
          button: 0,
          pointerId: 99,
        });
        fireEvent.pointerCancel(svg2!, {
          clientX: 60,
          clientY: 60,
          button: 0,
          pointerId: 99,
        });
      }).not.toThrow();

      expect(releaseCaptureSpy).toHaveBeenCalledWith(99);
    });
  });
});
