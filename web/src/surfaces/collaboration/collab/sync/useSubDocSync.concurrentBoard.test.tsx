/**
 * @vitest-environment happy-dom
 *
 * Excalidraw hands us a debounced payload, so a local board write is routinely
 * captured before a peer's element arrives. Writing it as a full snapshot
 * deleted that element from the shared map for everyone, and two people drawing
 * at once erased each other's strokes.
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { useSubDocSync } from './useSubDocSync';
import type { ReactNode } from 'react';
import { CanvasSubDocsContext } from '../canvasCollabContext';
import { createSubDocStore } from '../state/subDocStore';
import type { CanvasSubDocsApi } from '../state/collabTypes';
import { readSubdocPanel, writeWhiteboardSubdoc } from '../yjs/yjsSubdocBinding';
import type { WhiteboardPayload } from '../protocol/subdocProtocol';

const NODE_ID = 'wb-1';

function board(...ids: string[]): WhiteboardPayload {
  return { elements: ids.map((id) => ({ id, type: 'rectangle' })) };
}

const mocks = vi.hoisted(() => ({
  doc: null as unknown,
  synced: true,
}));

vi.mock('@xyflow/react', () => ({
  useNodeId: () => NODE_ID,
  useReactFlow: () => ({
    getNode: () => ({ id: NODE_ID, data: undefined }),
    setNodes: vi.fn(),
  }),
}));

vi.mock('@/store/workspace/useWorkspace', () => ({
  useWorkspaceAppearance: () => ({ theme: 'dark' }),
}));

vi.mock('../CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    role: 'host',
    isCollaborating: true,
    session: { kind: 'interview' },
    isHost: true,
    broadcastCandidateActivity: vi.fn(),
  }),
}));

vi.mock('../yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({ doc: mocks.doc, synced: mocks.synced }),
}));

vi.mock('../yjs/yjsConfig', () => ({
  yjsSubdocsEnabled: () => true,
}));

function sharedIds(): string[] {
  const read = readSubdocPanel(mocks.doc as Y.Doc, NODE_ID);
  return (read?.payload as WhiteboardPayload).elements.map((e) => e.id).sort();
}

const NO_CURSORS = {};

/** A real sub-doc store behind the context the hook reads. */
function subDocsWrapper() {
  const store = createSubDocStore();
  const api: CanvasSubDocsApi = {
    getSubDocs: store.get,
    subscribeSubDocs: store.subscribe,
    setSubDocs: store.set,
    updateSubDocPayload: vi.fn(),
    getSubDocCursors: () => NO_CURSORS,
    subscribeSubDocCursors: () => () => undefined,
    emitSubDoc: vi.fn(),
    registerRelayFlush: () => () => undefined,
  };
  return ({ children }: { children: ReactNode }) => (
    <CanvasSubDocsContext.Provider value={api}>{children}</CanvasSubDocsContext.Provider>
  );
}

describe('useSubDocSync concurrent whiteboard writes', () => {
  beforeEach(() => {
    mocks.doc = new Y.Doc();
  });

  it('keeps a peer element that landed after the local payload was captured', async () => {
    const { result } = renderHook(() => useSubDocSync('whiteboard'), { wrapper: subDocsWrapper() });

    await act(async () => {
      result.current.setPayload(board('mine'));
    });
    await act(async () => {
      writeWhiteboardSubdoc(mocks.doc as Y.Doc, NODE_ID, board('peer'), 50);
    });
    // The debounced payload predates 'peer' — it must not read as a removal.
    await act(async () => {
      result.current.setPayload(board('mine'));
    });

    expect(sharedIds()).toEqual(['mine', 'peer']);
  });

  // The board redraws only when `rev` climbs; two writers at once share the next rev.
  it('reports a peer write at the revision this panel just wrote', async () => {
    const { result } = renderHook(() => useSubDocSync('whiteboard'), { wrapper: subDocsWrapper() });

    await act(async () => {
      result.current.setPayload(board('mine'));
    });
    const shown = result.current.rev;
    await act(async () => {
      writeWhiteboardSubdoc(mocks.doc as Y.Doc, NODE_ID, board('mine', 'peer'), shown);
    });

    expect(result.current.rev).toBeGreaterThan(shown);
    expect((result.current.payload as WhiteboardPayload).elements.map((e) => e.id)).toEqual([
      'mine',
      'peer',
    ]);
  });

  it('still removes an element the local user erased', async () => {
    const { result } = renderHook(() => useSubDocSync('whiteboard'), { wrapper: subDocsWrapper() });

    await act(async () => {
      result.current.setPayload(board('mine'));
    });
    await act(async () => {
      writeWhiteboardSubdoc(mocks.doc as Y.Doc, NODE_ID, board('peer'), 50);
    });
    await act(async () => {
      result.current.setPayload(board());
    });

    expect(sharedIds()).toEqual(['peer']);
  });
});
