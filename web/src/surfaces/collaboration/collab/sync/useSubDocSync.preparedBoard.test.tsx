/**
 * @vitest-environment happy-dom
 *
 * A host who draws a board before opening the room only has that content in
 * node data. Nothing wrote it to Yjs until the host's next edit, so guests
 * joined to a blank board — it used to reach them in the unauthenticated
 * invite-token response, which exposed the whole board to anything that
 * followed the link. These cover the replacement: the host publishes it on
 * connect, without ever clobbering work already in the shared document.
 */
import { renderHook } from '@testing-library/react';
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
  return { elements: ids.map((id) => ({ id, type: 'rectangle' })) } as WhiteboardPayload;
}

const mocks = vi.hoisted(() => ({
  doc: null as unknown,
  // The document has merged the server's copy; nothing is written before that.
  synced: true,
  isCollaborating: true,
  isHost: true,
  subdocsEnabled: true,
  nodeData: undefined as unknown,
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
    session: { kind: 'interview' },
    isHost: mocks.isHost,
    broadcastCandidateActivity: vi.fn(),
  }),
}));

vi.mock('../yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({ doc: mocks.doc, synced: mocks.synced }),
}));

vi.mock('../yjs/yjsConfig', () => ({
  yjsSubdocsEnabled: () => mocks.subdocsEnabled,
}));

function preparedNodeData(payload: WhiteboardPayload, rev = 3) {
  return { subDoc: { kind: 'whiteboard', rev, payload } };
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

describe('useSubDocSync prepared-board seeding', () => {
  beforeEach(() => {
    mocks.doc = new Y.Doc();
    mocks.isCollaborating = true;
    mocks.isHost = true;
    mocks.subdocsEnabled = true;
    mocks.nodeData = undefined;
  });

  it('publishes a board the host prepared before connecting', () => {
    mocks.nodeData = preparedNodeData(board('a', 'b'));

    renderHook(() => useSubDocSync('whiteboard'), { wrapper: subDocsWrapper() });

    const shared = readSubdocPanel(mocks.doc as Y.Doc, NODE_ID);
    expect(shared?.kind).toBe('whiteboard');
    expect((shared?.payload as WhiteboardPayload).elements.map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('leaves work already in the shared document alone', () => {
    writeWhiteboardSubdoc(mocks.doc as Y.Doc, NODE_ID, board('guest-drawn'), 9);
    mocks.nodeData = preparedNodeData(board('host-stale'));

    renderHook(() => useSubDocSync('whiteboard'), { wrapper: subDocsWrapper() });

    const shared = readSubdocPanel(mocks.doc as Y.Doc, NODE_ID);
    expect((shared?.payload as WhiteboardPayload).elements.map((e) => e.id)).toEqual([
      'guest-drawn',
    ]);
  });

  it('does not publish an empty board over a shared one', () => {
    mocks.nodeData = preparedNodeData(board());

    renderHook(() => useSubDocSync('whiteboard'), { wrapper: subDocsWrapper() });

    expect(readSubdocPanel(mocks.doc as Y.Doc, NODE_ID)).toBeNull();
  });

  it('only the host seeds — a guest never pushes its local node data', () => {
    mocks.isHost = false;
    mocks.nodeData = preparedNodeData(board('guest-local'));

    renderHook(() => useSubDocSync('whiteboard'), { wrapper: subDocsWrapper() });

    expect(readSubdocPanel(mocks.doc as Y.Doc, NODE_ID)).toBeNull();
  });

  it('stays out of the document until the room is actually joined', () => {
    mocks.isCollaborating = false;
    mocks.nodeData = preparedNodeData(board('a'));

    renderHook(() => useSubDocSync('whiteboard'), { wrapper: subDocsWrapper() });

    expect(readSubdocPanel(mocks.doc as Y.Doc, NODE_ID)).toBeNull();
  });
});
