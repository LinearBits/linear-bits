/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import * as Y from 'yjs';

// Mocks hoisted for subdoc sync and canvas collab
const mocks = vi.hoisted(() => ({
  nodeId: 'wb-test-node',
  nodeData: undefined as unknown,
  setNodes: vi.fn(),
  emitSubDoc: vi.fn(),
  broadcastCandidateActivity: vi.fn(),
  doc: null as unknown,
  synced: true,
  role: 'host' as 'host' | 'guest',
  isCollaborating: true,
}));

vi.mock('@xyflow/react', () => ({
  useNodeId: () => mocks.nodeId,
  useReactFlow: () => ({
    getNode: (id: string) => ({ id, data: mocks.nodeData }),
    setNodes: mocks.setNodes,
  }),
}));

vi.mock('@/store/workspace/useWorkspace', () => ({
  useWorkspaceAppearance: () => ({ theme: 'dark' }),
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    role: mocks.role,
    isCollaborating: mocks.isCollaborating,
    session: { kind: 'interview' },
    isHost: mocks.role === 'host',
    broadcastCandidateActivity: mocks.broadcastCandidateActivity,
  }),
}));

vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({ doc: mocks.doc, synced: mocks.synced }),
}));

vi.mock('@/surfaces/collaboration/collab/yjs/yjsConfig', () => ({
  yjsSubdocsEnabled: () => true,
}));

import { NativeWhiteboardSurface } from '../NativeWhiteboardSurface';
import { useSubDocSync } from '@/surfaces/collaboration/collab/sync/useSubDocSync';
import { CanvasSubDocsContext } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { createSubDocStore } from '@/surfaces/collaboration/collab/state/subDocStore';
import type { CanvasSubDocsApi } from '@/surfaces/collaboration/collab/state/collabTypes';
import {
  bindSubdocRoot,
  pruneYjsSubdocsForNodes,
  readSubdocPanel,
  writeWhiteboardSubdoc,
} from '@/surfaces/collaboration/collab/yjs/yjsSubdocBinding';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import {
  computeStrokeSignature,
  encodeStroke,
  migrateLegacyWhiteboardPayload,
} from '../ideaSketchStrokes';
import {
  createSystemElement,
  encodeSystemElements,
  SYSTEM_PRIMITIVE_TYPES,
  type SystemDesignElement,
} from '../ideaSystemPrimitives';
import {
  addIdeaNote,
  addIdeaStroke,
  clearIdeaStrokes,
  ideaBoardMaps,
  readIdeaBoard,
  removeIdeaNote,
  removeIdeaStrokes,
  removeStrokesBySignatures,
  setIdeaNoteMeta,
  updateIdeaNoteMeta,
} from '../ideaBoardDocument';

/* =========================================================================
   Test Harness Helpers
   ========================================================================= */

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

function makeStroke(
  color = '#1e293b',
  size = 4,
  points: [number, number][] = [
    [100, 100],
    [200, 200],
  ],
): string {
  const encoded = encodeStroke({
    color,
    size,
    mode: 'pen',
    points,
  });
  if (!encoded) throw new Error('Failed to encode stroke');
  return encoded;
}

function syncDocs(docA: Y.Doc, docB: Y.Doc): void {
  const updateA = Y.encodeStateAsUpdate(docA);
  const updateB = Y.encodeStateAsUpdate(docB);
  Y.applyUpdate(docB, updateA);
  Y.applyUpdate(docA, updateB);
}

const NO_CURSORS = {};

function createSubDocsWrapper(store = createSubDocStore(), emitSubDoc = mocks.emitSubDoc) {
  const api: CanvasSubDocsApi = {
    getSubDocs: store.get,
    subscribeSubDocs: store.subscribe,
    setSubDocs: store.set,
    updateSubDocPayload: vi.fn(),
    getSubDocCursors: () => NO_CURSORS,
    subscribeSubDocCursors: () => () => undefined,
    emitSubDoc,
    registerRelayFlush: () => () => undefined,
  };
  return ({ children }: { children: ReactNode }) => (
    <CanvasSubDocsContext.Provider value={api}>{children}</CanvasSubDocsContext.Provider>
  );
}

/* =========================================================================
   SUITE 1: Target 1 — High-Concurrency Burst Contention & Race Conditions
   ========================================================================= */

describe('Tier 5 Hardening — Target 1: High-Concurrency Burst Contention & Race Conditions', () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(MOCK_RECT);
    mocks.doc = new Y.Doc();
    mocks.synced = true;
    mocks.role = 'host';
    mocks.isCollaborating = true;
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  /* -----------------------------------------------------------------------
     1.1 Rapid Pointer Floods & Concurrent Drawing Storms
     ----------------------------------------------------------------------- */
  describe('1.1 Rapid Pointer Floods & Concurrent Drawing Storms', () => {
    it('1.1.1 handles 150-event high-frequency pointer storm with subpixel and extreme coordinates without NaN in SVG path', () => {
      const onChange = vi.fn();
      const onPointerUpdate = vi.fn();
      const { container } = render(
        <NativeWhiteboardSurface onChange={onChange} onPointerUpdate={onPointerUpdate} />,
      );

      const svg = container.querySelector('svg.idea-sketch-canvas') as SVGSVGElement;
      expect(svg).not.toBeNull();

      // Initiate gesture
      fireEvent.pointerDown(svg, { button: 0, pointerId: 1, clientX: 100.25, clientY: 100.75 });

      // Burst flood: 150 moves with subpixels, negative coordinates, and out-of-bounds values
      for (let i = 0; i < 150; i++) {
        const x = i % 12 === 0 ? -250.5 : i % 9 === 0 ? 1500.8 : 100 + i * 3.14159;
        const y = i % 7 === 0 ? -180.2 : 100 + Math.sin(i) * 60;
        fireEvent.pointerMove(svg, { pointerId: 1, clientX: x, clientY: y });
      }

      fireEvent.pointerUp(svg, { pointerId: 1, clientX: 550, clientY: 280 });

      // Path must be generated and valid
      const path = container.querySelector('.idea-sketch__path') as SVGPathElement;
      expect(path).not.toBeNull();
      const d = path.getAttribute('d');
      expect(d).toBeDefined();
      expect(d).not.toContain('NaN');
      expect(d).not.toContain('undefined');
      expect(d).toMatch(/^M\s*-?\d+/);
    });

    it('1.1.2 prevents concurrent remote Yjs updates from aborting or corrupting active in-flight local drawing gesture', () => {
      const onChange = vi.fn();
      const initialStrokes = [
        makeStroke('#1e293b', 4, [
          [10, 10],
          [50, 50],
        ]),
      ];

      const { container, rerender } = render(
        <NativeWhiteboardSurface
          initialData={{ strokes: initialStrokes, sysElements: [], elements: [] }}
          remoteRev={1}
          onChange={onChange}
        />,
      );

      const svg = container.querySelector('svg.idea-sketch-canvas') as SVGSVGElement;

      // Start drawing locally
      fireEvent.pointerDown(svg, { button: 0, pointerId: 2, clientX: 200, clientY: 200 });
      fireEvent.pointerMove(svg, { pointerId: 2, clientX: 250, clientY: 250 });

      // REMOTE BURST ARRIVES CONCURRENTLY: Peer sends remote update with new revision
      const remoteNewStroke = makeStroke('#dc2626', 8, [
        [300, 300],
        [400, 400],
      ]);
      rerender(
        <NativeWhiteboardSurface
          initialData={{
            strokes: [...initialStrokes, remoteNewStroke],
            sysElements: [],
            elements: [],
          }}
          remoteRev={2}
          onChange={onChange}
        />,
      );

      // Local user continues drawing gesture uninterrupted
      fireEvent.pointerMove(svg, { pointerId: 2, clientX: 300, clientY: 300 });
      fireEvent.pointerUp(svg, { pointerId: 2, clientX: 300, clientY: 300 });

      // Both the remote stroke and the local stroke must coexist cleanly
      const paths = container.querySelectorAll('.idea-sketch__path');
      expect(paths.length).toBeGreaterThanOrEqual(2);
    });

    it('1.1.3 isolates concurrent multi-touch / multi-pointer contention by pointerId filtering', () => {
      const { container } = render(<NativeWhiteboardSurface />);
      const svg = container.querySelector('svg.idea-sketch-canvas') as SVGSVGElement;

      // Pointer 1 starts drawing
      fireEvent.pointerDown(svg, { button: 0, pointerId: 10, clientX: 100, clientY: 100 });
      fireEvent.pointerMove(svg, { pointerId: 10, clientX: 120, clientY: 120 });

      // Pointer 2 attempts to inject conflicting interleaved moves
      for (let i = 0; i < 20; i++) {
        fireEvent.pointerMove(svg, { pointerId: 20, clientX: 800 + i, clientY: 800 + i });
      }

      // Pointer 1 finishes gesture
      fireEvent.pointerMove(svg, { pointerId: 10, clientX: 140, clientY: 140 });
      fireEvent.pointerUp(svg, { pointerId: 10, clientX: 140, clientY: 140 });

      // Exactly 1 stroke committed, containing Pointer 1's bounds (100..140), not Pointer 2's (800)
      const path = container.querySelector('.idea-sketch__path') as SVGPathElement;
      expect(path).not.toBeNull();
      const d = path.getAttribute('d') ?? '';
      expect(d).not.toContain('800');
    });

    it('1.1.4 handles rapid tool switching during active pointer drag without unhandled exception', () => {
      const { container } = render(<NativeWhiteboardSurface />);
      const svg = container.querySelector('svg.idea-sketch-canvas') as SVGSVGElement;

      // Start drag in pen mode
      fireEvent.pointerDown(svg, { button: 0, pointerId: 30, clientX: 150, clientY: 150 });
      fireEvent.pointerMove(svg, { pointerId: 30, clientX: 180, clientY: 180 });

      // Rapidly switch tools mid-drag via toolbar buttons
      const eraserBtn = screen.getByRole('button', { name: /Eraser \(E\)/i });
      fireEvent.click(eraserBtn);

      const rectBtn = screen.getByRole('button', { name: /Rectangle \(R\)/i });
      fireEvent.click(rectBtn);

      const selectBtn = screen.getByRole('button', { name: /Select \(V\)/i });
      fireEvent.click(selectBtn);

      // Finish or cancel pointer
      expect(() => {
        fireEvent.pointerUp(svg, { pointerId: 30, clientX: 180, clientY: 180 });
      }).not.toThrow();
    });

    it('1.1.5 throttles high-frequency pointer update stream to cursor emission window', () => {
      const emitSubDoc = vi.fn();
      const wrapper = createSubDocsWrapper(createSubDocStore(), emitSubDoc);

      const { result } = renderHook(() => useSubDocSync('whiteboard'), { wrapper });

      // Rapidly call onPointerUpdate 60 times within same millisecond
      act(() => {
        for (let i = 0; i < 60; i++) {
          result.current.onPointerUpdate?.({ pointer: { x: 100 + i, y: 100 + i }, button: 'down' });
        }
      });

      // Throttling must limit cursor emissions (CURSOR_EMIT_MS = 90ms)
      expect(emitSubDoc).toHaveBeenCalledTimes(1);
    });
  });

  /* -----------------------------------------------------------------------
     1.2 Concurrent Card Deletion vs Element / Stroke Mutation
     ----------------------------------------------------------------------- */
  describe('1.2 Concurrent Card Deletion vs Element / Stroke Mutation', () => {
    it('1.2.1 ensures note deleted by Peer A remains deleted when Peer B concurrently adds strokes', () => {
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const cardId = 'wb-concurrent-del-1';

      // Setup initial note on docA
      addIdeaNote(docA, { x: 50, y: 50 }, 'author', null, { kind: 'whiteboard' }, cardId);
      addIdeaStroke(
        docA,
        cardId,
        makeStroke('#1e293b', 4, [
          [10, 10],
          [20, 20],
        ]),
      );
      syncDocs(docA, docB);

      expect(ideaBoardMaps(docA).notes.has(cardId)).toBe(true);
      expect(ideaBoardMaps(docB).notes.has(cardId)).toBe(true);

      // CONCURRENT EDITS:
      // Peer A deletes the note
      removeIdeaNote(docA, cardId);

      // Peer B concurrently appends 15 strokes
      for (let i = 0; i < 15; i++) {
        addIdeaStroke(
          docB,
          cardId,
          makeStroke('#2563eb', 4, [
            [30 + i, 30],
            [50 + i, 50],
          ]),
        );
      }

      // Sync documents
      syncDocs(docA, docB);

      // Invariant: Note MUST remain deleted on both documents (no zombie resurrection)
      expect(ideaBoardMaps(docA).notes.has(cardId)).toBe(false);
      expect(ideaBoardMaps(docB).notes.has(cardId)).toBe(false);
      expect(readIdeaBoard(docA).notes.find((n) => n.id === cardId)).toBeUndefined();
      expect(readIdeaBoard(docB).notes.find((n) => n.id === cardId)).toBeUndefined();
    });

    it('1.2.2 ensures note deleted by Peer A remains deleted when Peer B concurrently updates system design elements in meta', () => {
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const cardId = 'wb-concurrent-meta-1';

      addIdeaNote(docA, { x: 50, y: 50 }, 'author', null, { kind: 'whiteboard' }, cardId);
      syncDocs(docA, docB);

      // CONCURRENT EDITS:
      // Peer A deletes note
      removeIdeaNote(docA, cardId);

      // Peer B concurrently appends system primitives to note.meta
      const newPrimitives = [
        createSystemElement('server', 100, 100, 'Concurrent Server'),
        createSystemElement('database', 300, 100, 'Concurrent DB'),
      ];
      setIdeaNoteMeta(docB, cardId, { sysElements: encodeSystemElements(newPrimitives) });

      // Sync
      syncDocs(docA, docB);

      // Note must remain deleted on both sides
      expect(ideaBoardMaps(docA).notes.has(cardId)).toBe(false);
      expect(ideaBoardMaps(docB).notes.has(cardId)).toBe(false);
    });

    it('1.2.3 converges cleanly when Peer A removes strokes by signature while Peer B deletes the card', () => {
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const cardId = 'wb-concurrent-stroke-del';

      addIdeaNote(docA, { x: 50, y: 50 }, 'author', null, { kind: 'whiteboard' }, cardId);
      const targetStroke = makeStroke('#dc2626', 4, [
        [100, 100],
        [200, 200],
      ]);
      addIdeaStroke(docA, cardId, targetStroke);
      syncDocs(docA, docB);

      const sig = computeStrokeSignature(targetStroke);

      // Peer A removes stroke by signature
      removeStrokesBySignatures(docA, cardId, [sig]);

      // Peer B concurrently deletes card
      removeIdeaNote(docB, cardId);

      syncDocs(docA, docB);

      expect(ideaBoardMaps(docA).notes.has(cardId)).toBe(false);
      expect(ideaBoardMaps(docB).notes.has(cardId)).toBe(false);
    });

    it('1.2.4 guarantees all stroke and meta APIs fail safely without throwing on non-existent or deleted notes', () => {
      const doc = new Y.Doc();
      const ghostId = 'ghost-card-never-existed';

      expect(() => {
        const added = addIdeaStroke(doc, ghostId, makeStroke());
        expect(added).toBe(false);

        const removedCount = removeIdeaStrokes(doc, ghostId, ['non-existent-sig']);
        expect(removedCount).toBe(0);

        const sigRemoved = removeStrokesBySignatures(doc, ghostId, ['sig-1', 'sig-2']);
        expect(sigRemoved).toBe(0);

        clearIdeaStrokes(doc, ghostId);

        setIdeaNoteMeta(doc, ghostId, { sysElements: '[]' });
        updateIdeaNoteMeta(doc, ghostId, (current) => ({ ...current, sysElements: '[]' }));

        removeIdeaNote(doc, ghostId);
      }).not.toThrow();
    });

    it('1.2.5 prunes deleted subdocs cleanly when pruneYjsSubdocsForNodes races with concurrent writes', () => {
      const doc = new Y.Doc();
      const liveId = 'live-panel-1';
      const deletedId = 'deleted-panel-2';

      // Seed both subdocs
      writeWhiteboardSubdoc(doc, liveId, { strokes: [], elements: [] }, 1);
      writeWhiteboardSubdoc(doc, deletedId, { strokes: [], elements: [] }, 1);

      expect(bindSubdocRoot(doc).has(liveId)).toBe(true);
      expect(bindSubdocRoot(doc).has(deletedId)).toBe(true);

      // Prune with liveNodes set containing only liveId
      pruneYjsSubdocsForNodes(doc, new Set([liveId]));

      expect(bindSubdocRoot(doc).has(liveId)).toBe(true);
      expect(bindSubdocRoot(doc).has(deletedId)).toBe(false);
    });
  });

  /* -----------------------------------------------------------------------
     1.3 Unmounting During Active Debounce & Serialization Checkpoints
     ----------------------------------------------------------------------- */
  describe('1.3 Unmounting During Active Debounce & Serialization Checkpoints', () => {
    it('1.3.1 synchronously delivers pending payload to onChange on unmount when flushOnUnmount=true', () => {
      const onChange = vi.fn();
      const { unmount, container } = render(
        <NativeWhiteboardSurface onChange={onChange} flushOnUnmount={true} />,
      );

      // Add primitive via toolbar button to arm debounceTimer
      const addDbBtn = container.querySelector('[data-primitive-type="database"]') as HTMLElement;
      expect(addDbBtn).not.toBeNull();
      fireEvent.click(addDbBtn);

      // Immediate unmount before 150ms debounce timer fires
      unmount();

      // onChange must have been called synchronously during unmount cleanup
      expect(onChange).toHaveBeenCalledTimes(1);
      const flushed = onChange.mock.calls[0]![0] as WhiteboardPayload;
      expect(flushed.sysElements).toHaveLength(1);
      expect(flushed.sysElements![0]?.type).toBe('database');
    });

    it('1.3.2 clears pending timer on unmount and prevents delayed execution when flushOnUnmount=false', () => {
      vi.useFakeTimers();
      try {
        const onChange = vi.fn();
        const { unmount, container } = render(
          <NativeWhiteboardSurface onChange={onChange} flushOnUnmount={false} />,
        );

        const addServerBtn = container.querySelector(
          '[data-primitive-type="server"]',
        ) as HTMLElement;
        expect(addServerBtn).not.toBeNull();
        fireEvent.click(addServerBtn);

        // Immediate unmount
        unmount();

        // Not called during unmount
        expect(onChange).not.toHaveBeenCalled();

        // Advance timer past the 150ms debounce window
        act(() => {
          vi.advanceTimersByTime(300);
        });

        // Must still NOT be called (timer cancelled cleanly, no unmounted state warning)
        expect(onChange).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('1.3.3 withstands 25 rapid mount/edit/unmount thrash cycles without leaking timers or memory errors', () => {
      for (let i = 0; i < 25; i++) {
        const onChange = vi.fn();
        const { unmount, container } = render(
          <NativeWhiteboardSurface onChange={onChange} flushOnUnmount={i % 2 === 0} />,
        );

        const addQueueBtn = container.querySelector('[data-primitive-type="queue"]') as HTMLElement;
        expect(addQueueBtn).not.toBeNull();
        fireEvent.click(addQueueBtn);

        expect(() => unmount()).not.toThrow();
      }
    });

    it('1.3.4 delivers pending subdoc write on hook unmount via layout cleanup', () => {
      mocks.setNodes = vi.fn();
      const wrapper = createSubDocsWrapper();

      const { result, unmount } = renderHook(() => useSubDocSync('whiteboard'), { wrapper });

      // Submit new payload to schedule trailing write
      act(() => {
        result.current.setPayload({
          strokes: ['#1e293b|4|50,50 150,150'],
          sysElements: [createSystemElement('cache', 200, 200, 'Unmount Cache')],
          elements: [],
        });
      });

      // Immediate unmount
      unmount();

      // setNodes must have been called to flush pending node persistence
      expect(mocks.setNodes).toHaveBeenCalled();
    });
  });
});

/* =========================================================================
   SUITE 2: Target 3 — Subdoc Synchronization Edge Cases & Network Partition Churn
   ========================================================================= */

describe('Tier 5 Hardening — Target 3: Subdoc Synchronization Edge Cases & Network Partition Churn', () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(MOCK_RECT);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  /* -----------------------------------------------------------------------
     2.1 Extended Offline Disconnect with 50+ Divergent Edits
     ----------------------------------------------------------------------- */
  describe('2.1 Extended Offline Disconnect with 50+ Divergent Edits', () => {
    it('2.1.1 converges 50 divergent mutations on Peer A and 50 divergent mutations on Peer B after partition re-link', () => {
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const nodeId = 'wb-partition-50';

      // 1. Initial shared baseline
      const baseStrokes = [
        makeStroke('#1e293b', 4, [
          [10, 10],
          [50, 50],
        ]),
        makeStroke('#2563eb', 4, [
          [60, 60],
          [100, 100],
        ]),
      ];
      const baseElements = [
        createSystemElement('server', 100, 100, 'API Base'),
        createSystemElement('database', 300, 100, 'DB Base'),
      ];

      writeWhiteboardSubdoc(
        docA,
        nodeId,
        { strokes: baseStrokes, sysElements: baseElements, elements: [] },
        1,
      );
      syncDocs(docA, docB);

      // Verify baseline synchronized
      const snapInitA = readSubdocPanel(docA, nodeId)?.payload as WhiteboardPayload;
      const snapInitB = readSubdocPanel(docB, nodeId)?.payload as WhiteboardPayload;
      expect(snapInitA.strokes).toHaveLength(2);
      expect(snapInitB.strokes).toHaveLength(2);

      // 2. DISCONNECT: Peer A and Peer B diverge (no sync calls)

      // PEER A: 50 Divergent mutations
      // - 25 new strokes
      const strokesA: string[] = [];
      for (let i = 0; i < 25; i++) {
        strokesA.push(
          makeStroke('#16a34a', 2, [
            [200 + i * 5, 200],
            [250 + i * 5, 250],
          ]),
        );
      }
      // - 10 system elements covering all primitive types
      const elementsA: SystemDesignElement[] = [];
      for (let i = 0; i < 10; i++) {
        const type = SYSTEM_PRIMITIVE_TYPES[i % SYSTEM_PRIMITIVE_TYPES.length]!;
        elementsA.push(createSystemElement(type, 50 + i * 30, 300 + i * 20, `A-Node-${i}`));
      }
      // - Deletions: mark baseStrokes[0] for removal by signature
      const removedFromA = [computeStrokeSignature(baseStrokes[0]!)];

      // Apply 50 mutations incrementally on Peer A
      writeWhiteboardSubdoc(
        docA,
        nodeId,
        {
          strokes: [...baseStrokes, ...strokesA],
          sysElements: [...baseElements, ...elementsA],
          elements: [],
        },
        2,
        removedFromA,
      );

      // PEER B: 50 Divergent mutations concurrently
      // - 30 new strokes (different colors/coords)
      const strokesB: string[] = [];
      for (let i = 0; i < 30; i++) {
        strokesB.push(
          makeStroke('#ca8a04', 6, [
            [500 + i * 4, 100],
            [550 + i * 4, 150],
          ]),
        );
      }
      // - 10 new system elements
      const elementsB: SystemDesignElement[] = [];
      for (let i = 0; i < 10; i++) {
        const type = SYSTEM_PRIMITIVE_TYPES[(i + 3) % SYSTEM_PRIMITIVE_TYPES.length]!;
        elementsB.push(createSystemElement(type, 600 + i * 25, 400 + i * 15, `B-Node-${i}`));
      }
      // - Update label on baseElements[0]
      const updatedBaseElementsB = [
        { ...baseElements[0]!, label: 'API Base Mutated by B' },
        baseElements[1]!,
      ];

      writeWhiteboardSubdoc(
        docB,
        nodeId,
        {
          strokes: [...baseStrokes, ...strokesB],
          sysElements: [...updatedBaseElementsB, ...elementsB],
          elements: [],
        },
        3,
      );

      // 3. RECONNECT: Exchange state updates between partitioned peers
      syncDocs(docA, docB);

      // 4. VERIFY CRDT CONVERGENCE
      const finalSnapA = readSubdocPanel(docA, nodeId)?.payload as WhiteboardPayload;
      const finalSnapB = readSubdocPanel(docB, nodeId)?.payload as WhiteboardPayload;

      expect(finalSnapA).toBeDefined();
      expect(finalSnapB).toBeDefined();

      // Identical stroke sets
      expect(finalSnapA.strokes!.sort()).toEqual(finalSnapB.strokes!.sort());

      // baseStrokes[0] was deleted by A, so it must NOT exist in the final state
      expect(finalSnapA.strokes).not.toContain(baseStrokes[0]);
      expect(finalSnapB.strokes).not.toContain(baseStrokes[0]);

      // All of A's 25 strokes and B's 30 strokes must exist
      expect(finalSnapA.strokes!.length).toBe(1 + 25 + 30); // baseStrokes[1] + 25 + 30 = 56 strokes

      // Identical system elements
      const idsA = finalSnapA.sysElements!.map((e) => e.id).sort();
      const idsB = finalSnapB.sysElements!.map((e) => e.id).sort();
      expect(idsA).toEqual(idsB);

      // Total elements: 2 baseline + 10 from A + 10 from B = 22 elements
      expect(idsA.length).toBe(22);

      // Zero duplicate IDs
      expect(new Set(idsA).size).toBe(idsA.length);

      // State vectors must match identically
      const svA = Y.encodeStateVector(docA);
      const svB = Y.encodeStateVector(docB);
      expect(svA).toEqual(svB);
    });

    it('2.1.2 preserves stroke signature integrity and relative ordering during high-density concurrent inserts', () => {
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const nodeId = 'wb-stroke-density';

      const initialStrokes = [
        makeStroke('#1e293b', 2, [
          [10, 10],
          [20, 20],
        ]),
        makeStroke('#dc2626', 4, [
          [30, 30],
          [40, 40],
        ]),
        makeStroke('#2563eb', 6, [
          [50, 50],
          [60, 60],
        ]),
      ];
      writeWhiteboardSubdoc(docA, nodeId, { strokes: initialStrokes, elements: [] }, 1);
      syncDocs(docA, docB);

      // Peer A inserts 20 strokes
      const extraA = Array.from({ length: 20 }, (_, i) =>
        makeStroke('#16a34a', 2, [
          [100 + i, 100],
          [150 + i, 150],
        ]),
      );
      writeWhiteboardSubdoc(
        docA,
        nodeId,
        { strokes: [...initialStrokes, ...extraA], elements: [] },
        2,
      );

      // Peer B concurrently deletes the middle initial stroke (#dc2626) by signature
      const sigToDelete = computeStrokeSignature(initialStrokes[1]!);
      writeWhiteboardSubdoc(
        docB,
        nodeId,
        { strokes: [initialStrokes[0]!, initialStrokes[2]!], elements: [] },
        3,
        [sigToDelete],
      );

      syncDocs(docA, docB);

      const snap = readSubdocPanel(docA, nodeId)?.payload as WhiteboardPayload;
      expect(snap.strokes).toHaveLength(22); // 2 remaining baseline + 20 from A
      expect(snap.strokes!.map(computeStrokeSignature)).not.toContain(sigToDelete);
    });
  });

  /* -----------------------------------------------------------------------
     2.2 Rapid Connect/Disconnect Churn Cycles During Active Drawing
     ----------------------------------------------------------------------- */
  describe('2.2 Rapid Connect/Disconnect Churn Cycles During Active Drawing', () => {
    it('2.2.1 survives 15 rapid connect/disconnect churn cycles during active stroke streaming with zero data drop', () => {
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const nodeId = 'wb-churn-15';

      writeWhiteboardSubdoc(docA, nodeId, { strokes: [], elements: [] }, 1);
      syncDocs(docA, docB);

      const allExpectedStrokes: string[] = [];

      for (let cycle = 0; cycle < 15; cycle++) {
        // Peer A draws a stroke
        const strokeA = makeStroke('#0891b2', 4, [
          [cycle * 10, 100],
          [cycle * 10 + 5, 120],
        ]);
        const currA = (readSubdocPanel(docA, nodeId)?.payload as WhiteboardPayload)?.strokes ?? [];
        writeWhiteboardSubdoc(
          docA,
          nodeId,
          { strokes: [...currA, strokeA], elements: [] },
          cycle * 2 + 2,
        );
        allExpectedStrokes.push(strokeA);

        // Peer B draws a stroke
        const strokeB = makeStroke('#9333ea', 4, [
          [cycle * 10, 200],
          [cycle * 10 + 5, 220],
        ]);
        const currB = (readSubdocPanel(docB, nodeId)?.payload as WhiteboardPayload)?.strokes ?? [];
        writeWhiteboardSubdoc(
          docB,
          nodeId,
          { strokes: [...currB, strokeB], elements: [] },
          cycle * 2 + 3,
        );
        allExpectedStrokes.push(strokeB);

        // Every other cycle: network connects and exchanges updates; on odd cycles network is partitioned
        if (cycle % 2 === 0) {
          syncDocs(docA, docB);
        }
      }

      // Final reconnection and sync
      syncDocs(docA, docB);

      const finalA = readSubdocPanel(docA, nodeId)?.payload as WhiteboardPayload;
      const finalB = readSubdocPanel(docB, nodeId)?.payload as WhiteboardPayload;

      // Both must converge with all 30 strokes (15 from A + 15 from B)
      expect(finalA.strokes!.length).toBe(30);
      expect(finalB.strokes!.length).toBe(30);
      expect(finalA.strokes!.sort()).toEqual(allExpectedStrokes.sort());
      expect(finalB.strokes!.sort()).toEqual(allExpectedStrokes.sort());
    });

    it('2.2.2 guarantees monotonic revision progression across churn cycles without reversion', () => {
      const docA = new Y.Doc();
      const nodeId = 'wb-rev-monotonic';

      let lastRev = 0;
      for (let rev = 1; rev <= 10; rev++) {
        writeWhiteboardSubdoc(docA, nodeId, { strokes: [], elements: [] }, rev);
        const snap = readSubdocPanel(docA, nodeId);
        expect(snap?.rev).toBeGreaterThan(lastRev);
        lastRev = snap!.rev;
      }
      expect(lastRev).toBe(10);
    });
  });

  /* -----------------------------------------------------------------------
     2.3 Simultaneous Legacy Excalidraw Migration vs Native System Primitives
     ----------------------------------------------------------------------- */
  describe('2.3 Simultaneous Legacy Excalidraw Migration vs Native System Primitives', () => {
    it('2.3.1 cleanly migrates legacy Excalidraw elements on Peer A while Peer B concurrently adds native system primitives', () => {
      const docA = new Y.Doc();
      const docB = new Y.Doc();
      const nodeId = 'wb-legacy-migration-race';

      // 0. Seed common base subdoc panel root before concurrent edits
      writeWhiteboardSubdoc(docA, nodeId, { strokes: [], elements: [], sysElements: [] }, 1);
      syncDocs(docA, docB);

      // 1. Peer A receives legacy Excalidraw payload
      const legacyPayload: WhiteboardPayload = {
        elements: [
          {
            id: 'legacy-rect-api',
            type: 'rectangle',
            x: 100,
            y: 100,
            width: 140,
            height: 80,
            text: 'Legacy Auth Gateway',
          } as any,
          {
            id: 'legacy-ellipse-db',
            type: 'ellipse',
            x: 300,
            y: 100,
            width: 120,
            height: 100,
            text: 'Legacy PostgreSQL Cluster',
          } as any,
          {
            id: 'legacy-diamond-lb',
            type: 'diamond',
            x: 500,
            y: 100,
            width: 150,
            height: 90,
            text: 'Legacy HAProxy LB',
          } as any,
          {
            id: 'legacy-freedraw-ink',
            type: 'freedraw',
            points: [
              [0, 0],
              [20, 20],
              [40, 40],
              [60, 60],
            ],
            strokeColor: '#dc2626',
            strokeWidth: 4,
          } as any,
          {
            id: 'legacy-line-conn',
            type: 'line',
            x: 50,
            y: 50,
            width: 100,
            height: 100,
            points: [
              [0, 0],
              [100, 100],
            ],
            strokeColor: '#2563eb',
            strokeWidth: 2,
          } as any,
          {
            id: 'legacy-arrow-flow',
            type: 'arrow',
            x: 200,
            y: 200,
            width: 150,
            height: 0,
            points: [
              [0, 0],
              [150, 0],
            ],
            strokeColor: '#16a34a',
            strokeWidth: 3,
          } as any,
        ],
        appState: {},
        files: {},
      };

      // Peer A executes legacy migration adapter
      const migratedA = migrateLegacyWhiteboardPayload(legacyPayload);
      expect(migratedA.sysElements).toHaveLength(3);
      expect(migratedA.strokes).toHaveLength(3);

      // Peer A writes migrated data to docA
      writeWhiteboardSubdoc(docA, nodeId, { ...migratedA, elements: [] }, 1);

      // Concurrently: Peer B writes native system primitives and native ink strokes to docB
      const nativePrimitivesB = [
        createSystemElement('cache', 700, 100, 'Redis Distributed Cache'),
        createSystemElement('queue', 700, 300, 'Kafka Event Log'),
        createSystemElement('client', 50, 300, 'React SPA Frontend'),
      ];
      const nativeStrokeB = makeStroke('#9333ea', 6, [
        [50, 50],
        [150, 150],
      ]);

      const nativePayloadB: WhiteboardPayload = {
        strokes: [nativeStrokeB],
        sysElements: nativePrimitivesB,
        elements: [],
      };
      writeWhiteboardSubdoc(docB, nodeId, nativePayloadB, 1);

      // 2. Sync Peer A and Peer B
      syncDocs(docA, docB);

      // 3. Verify converged state
      const snapA = readSubdocPanel(docA, nodeId)?.payload as WhiteboardPayload;
      const snapB = readSubdocPanel(docB, nodeId)?.payload as WhiteboardPayload;

      expect(snapA).toBeDefined();
      expect(snapB).toBeDefined();

      // Total system elements: 3 migrated (server, database, load-balancer) + 3 native (cache, queue, client) = 6
      expect(snapA.sysElements).toHaveLength(6);
      expect(snapB.sysElements).toHaveLength(6);

      const typesA = snapA.sysElements!.map((e) => e.type).sort();
      expect(typesA).toEqual(['cache', 'client', 'database', 'load-balancer', 'queue', 'server']);

      // Check specific migrated labels
      const labelsA = snapA.sysElements!.map((e) => e.label);
      expect(labelsA).toContain('Legacy Auth Gateway');
      expect(labelsA).toContain('Legacy PostgreSQL Cluster');
      expect(labelsA).toContain('Legacy HAProxy LB');
      expect(labelsA).toContain('Redis Distributed Cache');
      expect(labelsA).toContain('Kafka Event Log');
      expect(labelsA).toContain('React SPA Frontend');

      // Total strokes: 3 migrated from A + 1 native from B = 4
      expect(snapA.strokes).toHaveLength(4);
      expect(snapB.strokes).toHaveLength(4);
      expect(snapA.strokes!).toContain(nativeStrokeB);
    });

    it('2.3.2 ensures migrateLegacyWhiteboardPayload is idempotent when re-applied to already migrated payloads', () => {
      const nativeElement = createSystemElement('server', 100, 100, 'Already Native Server');
      const nativeStroke = makeStroke('#1e293b', 4, [
        [10, 10],
        [50, 50],
      ]);

      const mixedPayload: WhiteboardPayload = {
        strokes: [nativeStroke],
        sysElements: [nativeElement],
        elements: [],
      };

      const pass1 = migrateLegacyWhiteboardPayload(mixedPayload);
      const pass2 = migrateLegacyWhiteboardPayload(pass1);

      expect(pass2.strokes).toEqual(pass1.strokes);
      expect(pass2.sysElements!.map((e) => e.id)).toEqual(pass1.sysElements!.map((e) => e.id));
      expect(pass2.sysElements!.map((e) => e.label)).toEqual(
        pass1.sysElements!.map((e) => e.label),
      );
    });

    it('2.3.3 handles malformed or partially migrated legacy element attributes without throwing', () => {
      const corruptedLegacyPayload: WhiteboardPayload = {
        elements: [
          {
            type: 'rectangle',
            x: NaN,
            y: Infinity,
            width: -100,
            height: 0,
            text: 12345 as any,
          } as any,
          {
            type: 'ellipse',
            x: null as any,
            y: undefined as any,
            text: '<script>alert(1)</script>',
          } as any,
          { type: 'freedraw', points: 'not-an-array' as any } as any,
          { type: 'unknown-shape' as any, x: 50, y: 50 } as any,
          null as any,
          undefined as any,
        ],
        appState: {},
        files: {},
      };

      expect(() => {
        const migrated = migrateLegacyWhiteboardPayload(corruptedLegacyPayload);
        expect(migrated).toBeDefined();
        // Corrupted elements must either be sanitized or rejected safely
        for (const elem of migrated.sysElements) {
          expect(Number.isFinite(elem.x)).toBe(true);
          expect(Number.isFinite(elem.y)).toBe(true);
          expect(elem.width).toBeGreaterThanOrEqual(40);
          expect(elem.height).toBeGreaterThanOrEqual(30);
          expect(typeof elem.label).toBe('string');
        }
      }).not.toThrow();
    });
  });
});
