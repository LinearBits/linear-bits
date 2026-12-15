/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSession, interviewSession } from '@/lib/session';
import { SUBDOC_TAG, type SubDocOp } from '../protocol/subdocProtocol';
import { snapshotFromPayload } from '../protocol/subdocMerge';
import { useSubDocState } from './useSubDocState';

vi.mock('../yjs/yjsConfig', () => ({ yjsSubdocsEnabled: () => false }));

let frames: FrameRequestCallback[] = [];

function cursor(nodeId: string, x: number): SubDocOp {
  return { [SUBDOC_TAG]: 'cursor', nodeId, kind: 'whiteboard', x, y: x };
}

describe('useSubDocState cursor isolation', () => {
  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('batches a frame and notifies only the changed node', () => {
    const { result } = renderHook(() =>
      useSubDocState({
        isCollaborating: true,
        isHost: false,
        role: 'guest',
        send: vi.fn(),
        yjsDoc: null,
        sessionMetaRef: { current: defaultSession('solo') },
      }),
    );
    const nodeA = vi.fn();
    const nodeB = vi.fn();
    result.current.subscribeSubDocCursors('a', nodeA);
    result.current.subscribeSubDocCursors('b', nodeB);

    act(() => {
      result.current.applySubDocOp(cursor('a', 1), 'peer', {
        name: 'Ada',
        color: '#fff',
        role: 'guest',
      });
      result.current.applySubDocOp(cursor('a', 2), 'peer', {
        name: 'Ada',
        color: '#fff',
        role: 'guest',
      });
    });

    expect(nodeA).not.toHaveBeenCalled();
    expect(frames).toHaveLength(1);
    act(() => frames.shift()?.(performance.now()));
    expect(nodeA).toHaveBeenCalledOnce();
    expect(nodeB).not.toHaveBeenCalled();
    expect(result.current.getSubDocCursors('a').peer?.x).toBe(2);
  });
});

describe('useSubDocState host revision authority', () => {
  const guest = { name: 'Ada', color: '#fff', role: 'guest' as const };

  function mountHost() {
    const sessionMetaRef = {
      current: interviewSession('two-sum', {
        hideHints: true,
        hideSolutions: true,
        guestCanEditBoard: true,
        guestCanEditCode: true,
      }),
    };
    return renderHook(() =>
      useSubDocState({
        isCollaborating: true,
        isHost: true,
        role: 'host',
        send: vi.fn(),
        yjsDoc: null,
        sessionMetaRef,
      }),
    );
  }

  it('moves the rev past the room copy instead of adopting a guest counter that trails it', () => {
    const { result } = mountHost();
    // The room has published this panel at rev 7 already.
    act(() =>
      result.current.setSubDocs({
        n1: snapshotFromPayload('n1', 'notes', 7, { text: 'room' }),
      }),
    );
    // A guest whose counter started later patches at rev 3: taking 3 made the
    // next envelope read as stale to every other guest.
    act(() =>
      result.current.applySubDocOp(
        { [SUBDOC_TAG]: 'patch-notes', nodeId: 'n1', text: 'room + guest', rev: 3 },
        'g1',
        guest,
      ),
    );
    expect(result.current.getSubDocs().n1).toMatchObject({
      rev: 8,
      payload: { text: 'room + guest' },
    });

    // A guest counter ahead of the room is still moved past.
    act(() =>
      result.current.applySubDocOp(
        { [SUBDOC_TAG]: 'patch-notes', nodeId: 'n1', text: 'more', rev: 20 },
        'g1',
        guest,
      ),
    );
    expect(result.current.getSubDocs().n1?.rev).toBe(21);
  });

  it('rejects a notes or editor patch aimed at a panel of another kind', () => {
    const { result } = mountHost();
    act(() =>
      result.current.setSubDocs({
        code: snapshotFromPayload('code', 'collab-code', 2, { text: 'fn()', language: 'go' }),
        notes: snapshotFromPayload('notes', 'notes', 2, { text: 'plan' }),
      }),
    );
    act(() => {
      result.current.applySubDocOp(
        { [SUBDOC_TAG]: 'patch-notes', nodeId: 'code', text: 'overwrite', rev: 9 },
        'g1',
        guest,
      );
      result.current.applySubDocOp(
        {
          [SUBDOC_TAG]: 'patch-editor',
          nodeId: 'notes',
          text: 'overwrite',
          language: 'go',
          rev: 9,
        },
        'g1',
        guest,
      );
      result.current.applySubDocOp(
        { [SUBDOC_TAG]: 'patch-whiteboard', nodeId: 'notes', elements: [], removedIds: [], rev: 9 },
        'g1',
        guest,
      );
    });
    expect(result.current.getSubDocs().code).toMatchObject({
      kind: 'collab-code',
      rev: 2,
      payload: { text: 'fn()' },
    });
    expect(result.current.getSubDocs().notes).toMatchObject({
      kind: 'notes',
      rev: 2,
      payload: { text: 'plan' },
    });
  });

  it('refuses guest code edits and snapshots while the host has the panel locked', () => {
    const { result } = mountHost();
    // The host just locked the panel; the envelope telling guests is still debounced.
    act(() =>
      result.current.setSubDocs({
        code: snapshotFromPayload('code', 'collab-code', 4, {
          text: 'host final',
          language: 'go',
          locked: true,
        }),
      }),
    );
    act(() => {
      result.current.applySubDocOp(
        { [SUBDOC_TAG]: 'patch-editor', nodeId: 'code', text: 'late edit', language: 'go', rev: 9 },
        'g1',
        guest,
      );
      result.current.applySubDocOp(
        {
          [SUBDOC_TAG]: 'snapshot',
          doc: snapshotFromPayload('code', 'collab-code', 9, {
            text: 'unlocked copy',
            language: 'go',
            locked: false,
          }),
        },
        'g1',
        guest,
      );
    });
    expect(result.current.getSubDocs().code).toMatchObject({
      rev: 4,
      payload: { text: 'host final', locked: true },
    });

    // Unlocked, guests edit again, but a guest snapshot never sets the lock.
    act(() =>
      result.current.setSubDocs({
        code: snapshotFromPayload('code', 'collab-code', 5, { text: 'host final', language: 'go' }),
      }),
    );
    act(() =>
      result.current.applySubDocOp(
        {
          [SUBDOC_TAG]: 'snapshot',
          doc: snapshotFromPayload('code', 'collab-code', 6, {
            text: 'guest edit',
            language: 'go',
            locked: true,
          }),
        },
        'g1',
        guest,
      ),
    );
    const code = result.current.getSubDocs().code!;
    expect(code.payload).toMatchObject({ text: 'guest edit' });
    expect((code.payload as { locked?: boolean }).locked).toBeFalsy();
  });

  it('creates the panel at rev 1 or past the guest rev when the room has none', () => {
    const { result } = mountHost();
    act(() =>
      result.current.applySubDocOp(
        { [SUBDOC_TAG]: 'patch-editor', nodeId: 'new', text: 'x', language: 'go', rev: 4 },
        'g1',
        guest,
      ),
    );
    expect(result.current.getSubDocs().new).toMatchObject({ kind: 'collab-code', rev: 5 });
  });
});
