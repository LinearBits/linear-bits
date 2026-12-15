/**
 * @vitest-environment happy-dom
 *
 * A keystroke shows at once in the panel, but the two copies that are costly
 * to write wait for a short window: React Flow node data (each write re-renders
 * the whole canvas stage) and, for a guest on the relay, the whole-text patch
 * (one per keystroke spent the room's 20 msg/s budget on typing alone).
 */
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSubDocSync } from './useSubDocSync';
import { CanvasSubDocsContext } from '../canvasCollabContext';
import { createSubDocStore } from '../state/subDocStore';
import type { CanvasSubDocsApi } from '../state/collabTypes';
import type { NotesPayload } from '../protocol/subdocProtocol';

const NODE_ID = 'notes-1';

const mocks = vi.hoisted(() => ({
  role: 'host' as 'host' | 'guest',
  isCollaborating: false,
  nodeData: undefined as unknown,
  setNodes: vi.fn(),
  emitSubDoc: vi.fn(),
}));

vi.mock('@xyflow/react', () => ({
  useNodeId: () => NODE_ID,
  useReactFlow: () => ({
    getNode: () => ({ id: NODE_ID, data: mocks.nodeData }),
    setNodes: mocks.setNodes,
  }),
}));

vi.mock('@/store/workspace/useWorkspace', () => ({
  useWorkspaceAppearance: () => ({ theme: 'dark' }),
}));

vi.mock('../CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    role: mocks.role,
    isCollaborating: mocks.isCollaborating,
    session: { kind: 'solo' },
    isHost: mocks.role === 'host',
    broadcastCandidateActivity: () => undefined,
  }),
}));

vi.mock('../yjs/YjsCollabContext', () => ({ useYjsCollab: () => ({ doc: null }) }));
vi.mock('../yjs/yjsConfig', () => ({ yjsSubdocsEnabled: () => false }));

const NO_CURSORS = {};

/** A real sub-doc store behind the context the hook reads, one per rendered hook. */
function subDocsWrapper() {
  const store = createSubDocStore();
  const api: CanvasSubDocsApi = {
    getSubDocs: store.get,
    subscribeSubDocs: store.subscribe,
    setSubDocs: store.set,
    updateSubDocPayload: () => undefined,
    getSubDocCursors: () => NO_CURSORS,
    subscribeSubDocCursors: () => () => undefined,
    emitSubDoc: mocks.emitSubDoc,
    registerRelayFlush: () => () => undefined,
  };
  return ({ children }: { children: ReactNode }) => (
    <CanvasSubDocsContext.Provider value={api}>{children}</CanvasSubDocsContext.Provider>
  );
}

/** Node data after replaying every setNodes updater so far. */
function writtenNotes(): string[] {
  return mocks.setNodes.mock.calls.map(([update]) => {
    const [node] = (update as (nds: { id: string; data: object }[]) => { data: object }[])([
      { id: NODE_ID, data: {} },
    ]);
    return (node?.data as { subDoc?: { payload: NotesPayload } }).subDoc?.payload.text ?? '';
  });
}

function type(result: { current: ReturnType<typeof useSubDocSync> }, ...texts: string[]) {
  for (const text of texts) act(() => result.current.setPayload({ text }));
}

describe('useSubDocSync write coalescing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.role = 'host';
    mocks.isCollaborating = false;
    mocks.nodeData = undefined;
    mocks.setNodes.mockReset();
    mocks.emitSubDoc.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows every keystroke at once but writes node data once per window', () => {
    const { result } = renderHook(() => useSubDocSync('notes'), { wrapper: subDocsWrapper() });

    type(result, 'h', 'he', 'hel', 'hell');
    expect((result.current.payload as NotesPayload).text).toBe('hell');
    expect(mocks.setNodes).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(250));
    expect(writtenNotes()).toEqual(['hell']);
  });

  it('writes the last payload on unmount instead of dropping it', () => {
    const { result, unmount } = renderHook(() => useSubDocSync('notes'), {
      wrapper: subDocsWrapper(),
    });

    type(result, 'b', 'by', 'bye');
    unmount();
    expect(writtenNotes()).toEqual(['bye']);

    vi.advanceTimersByTime(1000);
    expect(mocks.setNodes).toHaveBeenCalledTimes(1);
  });

  it('writes the pending payload when the page is hidden', () => {
    const { result } = renderHook(() => useSubDocSync('notes'), { wrapper: subDocsWrapper() });

    type(result, 'x', 'xy');
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(writtenNotes()).toEqual(['xy']);
  });

  it('does not roll the panel back when its own earlier write lands mid-typing', () => {
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), {
      wrapper: subDocsWrapper(),
    });

    type(result, 'a');
    act(() => vi.advanceTimersByTime(250));
    const [update] = mocks.setNodes.mock.calls[0] as [
      (nds: { id: string; data: object }[]) => { data: object }[],
    ];
    type(result, 'ab');
    // React Flow applies the queued 'a' write only now, after 'ab' was typed.
    mocks.nodeData = update([{ id: NODE_ID, data: {} }])[0]?.data;
    rerender();
    expect((result.current.payload as NotesPayload).text).toBe('ab');

    act(() => vi.advanceTimersByTime(250));
    expect(writtenNotes()).toEqual(['a', 'ab']);
  });

  it('adopts an outside rewrite of node data over a pending write', () => {
    const { result, rerender } = renderHook(() => useSubDocSync('notes'), {
      wrapper: subDocsWrapper(),
    });

    type(result, 'draft');
    // An undo restores an older node-data snapshot while 'draft' is pending.
    mocks.nodeData = { subDoc: { kind: 'notes', rev: 0, payload: { text: 'restored' } } };
    rerender();
    expect((result.current.payload as NotesPayload).text).toBe('restored');

    act(() => vi.advanceTimersByTime(1000));
    expect(mocks.setNodes).not.toHaveBeenCalled();
  });

  it('sends a guest relay patch once per window, carrying the final text', () => {
    mocks.role = 'guest';
    mocks.isCollaborating = true;
    const { result } = renderHook(() => useSubDocSync('notes'), { wrapper: subDocsWrapper() });

    type(result, 'o', 'on', 'one');
    expect(mocks.emitSubDoc).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(150));
    expect(mocks.emitSubDoc).toHaveBeenCalledTimes(1);
    expect(mocks.emitSubDoc).toHaveBeenCalledWith(
      expect.objectContaining({ nodeId: NODE_ID, text: 'one' }),
    );

    type(result, 'one ', 'one t');
    act(() => vi.advanceTimersByTime(150));
    expect(mocks.emitSubDoc).toHaveBeenCalledTimes(2);
    expect(mocks.emitSubDoc).toHaveBeenLastCalledWith(expect.objectContaining({ text: 'one t' }));
  });

  it('sends a pending guest relay patch on unmount', () => {
    mocks.role = 'guest';
    mocks.isCollaborating = true;
    const { result, unmount } = renderHook(() => useSubDocSync('collab-code'), {
      wrapper: subDocsWrapper(),
    });

    act(() => result.current.setPayload({ text: 'fmt', language: 'go' }));
    unmount();
    expect(mocks.emitSubDoc).toHaveBeenCalledTimes(1);
    expect(mocks.emitSubDoc).toHaveBeenCalledWith(
      expect.objectContaining({ nodeId: NODE_ID, text: 'fmt', language: 'go' }),
    );
  });
});
