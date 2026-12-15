/**
 * @vitest-environment happy-dom
 *
 * A panel's content lives in `subdocs[nodeId]`, a Y.Map created by whoever
 * writes first. Two maps created independently under one key do not merge —
 * Yjs keeps one of them, by client id. So a write made before the document has
 * merged the server's copy (a host re-seeding node data into the empty document
 * of a new connection, a guest typing before the first sync) put a stale or
 * half-typed panel up against the live one, and about half the time it won.
 * Nothing is written before the first sync; afterwards the document is kept
 * across reconnects, so offline edits merge.
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import type { ReactNode } from 'react';
import { useSubDocSync } from './useSubDocSync';
import { CanvasSubDocsContext } from '../canvasCollabContext';
import { createSubDocStore } from '../state/subDocStore';
import type { CanvasSubDocsApi } from '../state/collabTypes';
import {
  bindSubdocRoot,
  readSubdocPanel,
  writeNotesSubdoc,
  writeWhiteboardSubdoc,
} from '../yjs/yjsSubdocBinding';
import type { NotesPayload, WhiteboardPayload } from '../protocol/subdocProtocol';

const NODE_ID = 'panel-1';

const mocks = vi.hoisted(() => ({
  doc: null as unknown,
  synced: false,
  isCollaborating: true,
  role: 'host' as 'host' | 'guest',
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
    role: mocks.role,
    isCollaborating: mocks.isCollaborating,
    session: { kind: 'interview' },
    isHost: mocks.role === 'host',
    broadcastCandidateActivity: vi.fn(),
  }),
}));

vi.mock('../yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({ doc: mocks.doc, synced: mocks.synced }),
}));

vi.mock('../yjs/yjsConfig', () => ({ yjsSubdocsEnabled: () => true }));

const NO_CURSORS = {};

function wrapper(emitSubDoc: CanvasSubDocsApi['emitSubDoc'] = vi.fn()) {
  const store = createSubDocStore();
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

function notesData(text: string) {
  return { subDoc: { kind: 'notes', rev: 2, payload: { text } } };
}

function board(...ids: string[]): WhiteboardPayload {
  return { elements: ids.map((id) => ({ id, type: 'rectangle' })) } as WhiteboardPayload;
}

function local(): Y.Doc {
  return mocks.doc as Y.Doc;
}

function sharedText(doc: Y.Doc): string | undefined {
  return (readSubdocPanel(doc, NODE_ID)?.payload as NotesPayload | undefined)?.text;
}

/** The room as the server holds it, with `text` already in this panel. */
function serverWith(text: string): Y.Doc {
  const server = new Y.Doc();
  writeNotesSubdoc(server, NODE_ID, { text }, 9);
  return server;
}

/** What the first sync does: the server's state lands in the local document. */
function syncFrom(server: Y.Doc) {
  act(() => {
    Y.applyUpdate(local(), Y.encodeStateAsUpdate(server));
    mocks.synced = true;
  });
}

/** The rest of the handshake: what this client holds reaches the server. */
function pushTo(server: Y.Doc) {
  Y.applyUpdate(server, Y.encodeStateAsUpdate(local()));
}

describe('useSubDocSync and the first document sync', () => {
  beforeEach(() => {
    mocks.doc = new Y.Doc();
    mocks.synced = false;
    mocks.isCollaborating = true;
    mocks.role = 'host';
    mocks.nodeData = undefined;
  });

  it('does not seed the host copy into a document that has not synced', () => {
    mocks.nodeData = notesData('host copy from before the reconnect');
    renderHook(() => useSubDocSync('notes'), { wrapper: wrapper() });

    expect(bindSubdocRoot(local()).has(NODE_ID)).toBe(false);
  });

  it('leaves the live panel alone when the sync brings one, on both sides', () => {
    mocks.nodeData = notesData('host copy from before the reconnect');
    const server = serverWith('what the candidate typed meanwhile');
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), { wrapper: wrapper() });

    syncFrom(server);
    rerender();
    pushTo(server);

    expect(sharedText(local())).toBe('what the candidate typed meanwhile');
    expect(sharedText(server)).toBe('what the candidate typed meanwhile');
    expect((result.current.payload as NotesPayload).text).toBe(
      'what the candidate typed meanwhile',
    );
  });

  it('seeds the prepared panel once the synced room turns out to have none', () => {
    mocks.nodeData = notesData('prepared before the room opened');
    const server = new Y.Doc();
    const { rerender } = renderHook(() => useSubDocSync('notes'), { wrapper: wrapper() });

    syncFrom(server);
    rerender();

    expect(sharedText(local())).toBe('prepared before the room opened');
  });

  it('does not refill a panel the room holds but someone emptied', () => {
    mocks.nodeData = notesData('stale host node data');
    const server = serverWith('');
    const { rerender } = renderHook(() => useSubDocSync('notes'), { wrapper: wrapper() });

    syncFrom(server);
    rerender();

    expect(sharedText(local())).toBe('');
  });

  it('holds a guest edit made before the first sync and lets the live text win', () => {
    mocks.role = 'guest';
    const server = serverWith('live text');
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), { wrapper: wrapper() });

    act(() => result.current.setPayload({ text: 'typed too early' }));
    // Nothing reached the document: no competing panel map exists.
    expect(bindSubdocRoot(local()).has(NODE_ID)).toBe(false);

    syncFrom(server);
    rerender();
    pushTo(server);

    expect(sharedText(server)).toBe('live text');
    expect((result.current.payload as NotesPayload).text).toBe('live text');
  });

  it('shows the typist an early edit that extends the live text, so the next keystroke keeps it', () => {
    mocks.role = 'guest';
    const server = serverWith('abc');
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), { wrapper: wrapper() });

    act(() => result.current.setPayload({ text: 'abcdef' }));
    syncFrom(server);
    rerender();

    expect(sharedText(local())).toBe('abcdef');
    expect((result.current.payload as NotesPayload).text).toBe('abcdef');

    act(() => result.current.setPayload({ text: 'abcdefg' }));
    expect(sharedText(local())).toBe('abcdefg');
  });

  it('shows the typist an early edit written over a panel the room holds empty', () => {
    mocks.role = 'guest';
    const server = serverWith('');
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), { wrapper: wrapper() });

    act(() => result.current.setPayload({ text: 'typed before sync' }));
    syncFrom(server);
    rerender();

    expect(sharedText(local())).toBe('typed before sync');
    expect((result.current.payload as NotesPayload).text).toBe('typed before sync');
  });

  it('writes an early edit after the sync when the room had nothing for the panel', () => {
    mocks.role = 'guest';
    const server = new Y.Doc();
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), { wrapper: wrapper() });

    act(() => result.current.setPayload({ text: 'typed before sync' }));
    expect(bindSubdocRoot(local()).has(NODE_ID)).toBe(false);

    syncFrom(server);
    rerender();

    expect(sharedText(local())).toBe('typed before sync');
  });

  it('adds early strokes to a live board instead of dropping either side', () => {
    mocks.role = 'guest';
    const server = new Y.Doc();
    writeWhiteboardSubdoc(server, NODE_ID, board('live'), 9);
    const { result, rerender } = renderHook(() => useSubDocSync('whiteboard'), {
      wrapper: wrapper(),
    });

    act(() => result.current.setPayload(board('early')));
    syncFrom(server);
    rerender();

    const ids = (readSubdocPanel(local(), NODE_ID)?.payload as WhiteboardPayload).elements
      .map((e) => e.id)
      .sort();
    expect(ids).toEqual(['early', 'live']);
  });

  it('keeps writing into the synced document while the relay socket is down', () => {
    const server = serverWith('before the blip');
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), { wrapper: wrapper() });
    syncFrom(server);
    rerender();

    // The relay dropped; the document (and its sync state) is still held.
    mocks.isCollaborating = false;
    rerender();
    act(() => result.current.setPayload({ text: 'before the blip, and during it' }));

    expect(sharedText(local())).toBe('before the blip, and during it');
    // …so it merges with what a peer typed meanwhile when the connection returns.
    writeNotesSubdoc(server, NODE_ID, { text: 'peer: before the blip' }, 10);
    pushTo(server);
    expect(sharedText(server)).toContain('and during it');
    expect(sharedText(server)).toContain('peer: ');
  });

  it('still shows remote edits while the relay socket is down', () => {
    mocks.role = 'guest';
    const server = serverWith('first');
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), { wrapper: wrapper() });
    syncFrom(server);
    mocks.isCollaborating = false;
    rerender();

    act(() => writeNotesSubdoc(local(), NODE_ID, { text: 'first, then more' }, 10));

    expect((result.current.payload as NotesPayload).text).toBe('first, then more');
  });

  // A guest in the waiting room has the relay open and no document at all: the
  // edit used to fall through to a relay patch, which the host drops while Yjs
  // is on, and the first sync after admission replaced the panel.
  it('holds an edit made while the document is detached, and writes it after admission', () => {
    mocks.role = 'guest';
    mocks.doc = null;
    const emitSubDoc = vi.fn();
    const server = new Y.Doc();
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), {
      wrapper: wrapper(emitSubDoc),
    });

    act(() => result.current.setPayload({ text: 'typed in the waiting room' }));
    expect(emitSubDoc).not.toHaveBeenCalled();
    expect((result.current.payload as NotesPayload).text).toBe('typed in the waiting room');

    // Admitted: the document is attached, then it syncs an empty room.
    mocks.doc = new Y.Doc();
    rerender();
    expect(bindSubdocRoot(local()).has(NODE_ID)).toBe(false);
    syncFrom(server);
    rerender();

    expect(sharedText(local())).toBe('typed in the waiting room');
  });

  it('lets the live text win over an edit made before the guest was admitted', () => {
    mocks.role = 'guest';
    mocks.doc = null;
    const server = serverWith('live text');
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), { wrapper: wrapper() });

    act(() => result.current.setPayload({ text: 'typed too early' }));
    mocks.doc = new Y.Doc();
    rerender();
    syncFrom(server);
    rerender();
    pushTo(server);

    expect(sharedText(server)).toBe('live text');
    expect((result.current.payload as NotesPayload).text).toBe('live text');
  });

  it('replays a waiting-room edit inside the prepared text onto the room copy', () => {
    mocks.role = 'guest';
    mocks.doc = null;
    mocks.nodeData = notesData('a\nb\nc');
    const server = serverWith('a\nb\nc\nhost added');
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), { wrapper: wrapper() });

    act(() => result.current.setPayload({ text: 'a\nB edited\nc' }));
    mocks.doc = new Y.Doc();
    rerender();
    syncFrom(server);
    rerender();

    expect(sharedText(local())).toBe('a\nB edited\nc\nhost added');
  });

  it('holds a host edit made while its own document is detached', () => {
    mocks.doc = null;
    const emitSubDoc = vi.fn();
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), {
      wrapper: wrapper(emitSubDoc),
    });
    act(() => result.current.setPayload({ text: 'host, before the mint' }));
    expect(emitSubDoc).not.toHaveBeenCalled();

    mocks.doc = new Y.Doc();
    rerender();
    syncFrom(new Y.Doc());
    rerender();
    expect(sharedText(local())).toBe('host, before the mint');
  });

  it('drops a held edit when the panel leaves the room instead', () => {
    mocks.role = 'guest';
    mocks.doc = null;
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), { wrapper: wrapper() });
    act(() => result.current.setPayload({ text: 'typed in the waiting room' }));

    mocks.isCollaborating = false;
    rerender();
    mocks.isCollaborating = true;
    mocks.doc = new Y.Doc();
    rerender();
    syncFrom(new Y.Doc());
    rerender();

    expect(bindSubdocRoot(local()).has(NODE_ID)).toBe(false);
  });
});
