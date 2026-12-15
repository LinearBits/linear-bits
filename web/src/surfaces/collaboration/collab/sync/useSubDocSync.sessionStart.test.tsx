/**
 * @vitest-environment happy-dom
 *
 * The panel writes React Flow node data on a trailing window, so a session can
 * start while the last edits exist only in the panel. Both session seeds read
 * node data — the Yjs panel seed here, the relay envelope in useCanvasDocSync —
 * and the panel adopts what they publish, so they must not roll it back.
 */
import { act, renderHook } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { useSubDocSync } from './useSubDocSync';
import { CanvasSubDocsContext } from '../canvasCollabContext';
import { createSubDocStore } from '../state/subDocStore';
import type { CanvasSubDocsApi } from '../state/collabTypes';
import { snapshotFromPayload } from '../protocol/subdocMerge';
import type { NotesPayload, SubDocSnapshot } from '../protocol/subdocProtocol';
import { readSubdocPanel } from '../yjs/yjsSubdocBinding';

const NODE_ID = 'notes-1';

const mocks = vi.hoisted(() => ({
  isCollaborating: false,
  nodeData: undefined as unknown,
  doc: null as unknown,
  synced: true,
  subdocsEnabled: true,
}));

vi.mock('@xyflow/react', () => ({
  useNodeId: () => NODE_ID,
  useReactFlow: () => ({
    getNode: () => ({ id: NODE_ID, data: mocks.nodeData }),
    setNodes: vi.fn(),
  }),
}));

vi.mock('@/store/workspace/useWorkspace', () => ({
  useWorkspaceAppearance: () => ({ theme: 'dark' }),
}));

vi.mock('../CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    role: 'host',
    isCollaborating: mocks.isCollaborating,
    session: { kind: 'solo' },
    isHost: true,
    broadcastCandidateActivity: () => undefined,
  }),
}));

vi.mock('../yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({ doc: mocks.doc, synced: mocks.synced }),
}));
vi.mock('../yjs/yjsConfig', () => ({ yjsSubdocsEnabled: () => mocks.subdocsEnabled }));

const NO_CURSORS = {};

function nodeNotes(text: string) {
  return { subDoc: { kind: 'notes', rev: 0, payload: { text } } };
}

/**
 * A real sub-doc store behind the hook, under a stand-in for useCanvasDocSync's
 * host seed: an ancestor effect that snapshots node data into the store when
 * the session starts, keeping any entry the store already holds.
 */
function relayWrapper() {
  const store = createSubDocStore();
  const api: CanvasSubDocsApi = {
    getSubDocs: store.get,
    subscribeSubDocs: store.subscribe,
    setSubDocs: store.set,
    updateSubDocPayload: () => undefined,
    getSubDocCursors: () => NO_CURSORS,
    subscribeSubDocCursors: () => () => undefined,
    emitSubDoc: () => undefined,
    registerRelayFlush: () => () => undefined,
  };
  function RelaySeed({ children }: { children: ReactNode }) {
    const collaborating = mocks.isCollaborating;
    useEffect(() => {
      if (!collaborating) return;
      const { subDoc } = mocks.nodeData as ReturnType<typeof nodeNotes>;
      const seeded: Record<string, SubDocSnapshot> = {
        [NODE_ID]: snapshotFromPayload(NODE_ID, 'notes', subDoc.rev, subDoc.payload),
      };
      store.set((prev) => ({ ...seeded, ...prev }));
    }, [collaborating]);
    return children;
  }
  return ({ children }: { children: ReactNode }) => (
    <CanvasSubDocsContext.Provider value={api}>
      <RelaySeed>{children}</RelaySeed>
    </CanvasSubDocsContext.Provider>
  );
}

function text(result: { current: ReturnType<typeof useSubDocSync> }): string {
  return (result.current.payload as NotesPayload).text;
}

describe('useSubDocSync session start with a pending node write', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.isCollaborating = false;
    mocks.nodeData = nodeNotes('hello');
    mocks.doc = null;
    mocks.subdocsEnabled = true;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('seeds the shared panel with the edit still waiting for node data', () => {
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), {
      wrapper: relayWrapper(),
    });
    act(() => result.current.setPayload({ text: 'hello world' }));

    // The room opens, then its Yjs doc attaches, both inside the write window.
    mocks.isCollaborating = true;
    rerender();
    const doc = new Y.Doc();
    mocks.doc = doc;
    rerender();

    expect((readSubdocPanel(doc, NODE_ID)?.payload as NotesPayload).text).toBe('hello world');
    expect(text(result)).toBe('hello world');
  });

  it('keeps the edit when a relay session opens inside the write window', () => {
    mocks.subdocsEnabled = false;
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), {
      wrapper: relayWrapper(),
    });
    act(() => result.current.setPayload({ text: 'hello world' }));

    mocks.isCollaborating = true;
    rerender();

    expect(text(result)).toBe('hello world');
  });
});
