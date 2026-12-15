/**
 * @vitest-environment happy-dom
 *
 * A keystroke's payload is the text the panel last rendered plus the key. A
 * peer's edit can reach the shared document before the panel re-renders, and
 * writing that payload whole reverted the peer's edit for everyone.
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { useSubDocSync } from './useSubDocSync';
import type { ReactNode } from 'react';
import { CanvasSubDocsContext } from '../canvasCollabContext';
import { createSubDocStore } from '../state/subDocStore';
import type { CanvasSubDocsApi } from '../state/collabTypes';
import { readSubdocPanel, writeEditorSubdoc } from '../yjs/yjsSubdocBinding';
import type { EditorPayload } from '../protocol/subdocProtocol';

const NODE_ID = 'code-1';

const mocks = vi.hoisted(() => ({
  doc: null as unknown,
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
  useYjsCollab: () => ({ doc: mocks.doc, synced: true }),
}));

vi.mock('../yjs/yjsConfig', () => ({
  yjsSubdocsEnabled: () => true,
}));

const NO_CURSORS = {};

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

/** A peer's edit, delivered as a remote update. */
function peerWrites(payload: EditorPayload): void {
  const doc = mocks.doc as Y.Doc;
  const peer = new Y.Doc();
  Y.applyUpdate(peer, Y.encodeStateAsUpdate(doc));
  writeEditorSubdoc(peer, NODE_ID, payload, 99);
  Y.applyUpdate(doc, Y.encodeStateAsUpdate(peer, Y.encodeStateVector(doc)));
}

const shared = () => readSubdocPanel(mocks.doc as Y.Doc, NODE_ID)?.payload as EditorPayload;

describe('useSubDocSync concurrent text writes', () => {
  beforeEach(() => {
    mocks.doc = new Y.Doc();
  });

  it("keeps a peer's insert that lands before the panel re-renders", async () => {
    const { result } = renderHook(() => useSubDocSync('collab-code'), {
      wrapper: subDocsWrapper(),
    });
    await act(async () => {
      result.current.setPayload({ text: 'abc', language: 'go' });
    });
    const { setPayload } = result.current;

    await act(async () => {
      peerWrites({ text: 'aXbc', language: 'go' });
      // The editor still shows 'abc' when the next key lands.
      setPayload({ text: 'abcd', language: 'go' });
    });

    expect(shared().text).toBe('aXbcd');
    expect((result.current.payload as EditorPayload).text).toBe('aXbcd');
  });

  it("does not revert a peer's language with a keystroke from an older render", async () => {
    const { result } = renderHook(() => useSubDocSync('collab-code'), {
      wrapper: subDocsWrapper(),
    });
    await act(async () => {
      result.current.setPayload({ text: 'x', language: 'go' });
    });
    const { setPayload } = result.current;

    await act(async () => {
      peerWrites({ text: 'x', language: 'python' });
      setPayload({ text: 'x!', language: 'go' });
    });

    expect(shared()).toEqual({ text: 'x!', language: 'python' });
    expect(result.current.payload).toEqual({ text: 'x!', language: 'python' });
  });
});
