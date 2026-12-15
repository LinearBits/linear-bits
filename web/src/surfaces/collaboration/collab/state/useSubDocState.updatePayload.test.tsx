/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { interviewSession } from '@/lib/session';
import { SUBDOC_TAG, type SubDocOp, type WhiteboardPayload } from '../protocol/subdocProtocol';
import { snapshotFromPayload } from '../protocol/subdocMerge';
import { readSubdocPanel, seedSubdocPanel, writeWhiteboardSubdoc } from '../yjs/yjsSubdocBinding';
import { useSubDocState } from './useSubDocState';

const flags = vi.hoisted(() => ({ subdocs: true }));
vi.mock('../yjs/yjsConfig', () => ({ yjsSubdocsEnabled: () => flags.subdocs }));

const sessionMetaRef = {
  current: interviewSession('two-sum', {
    hideHints: true,
    hideSolutions: true,
    guestCanEditBoard: true,
    guestCanEditCode: true,
  }),
};

const card = (id: string) => (prev: unknown) => {
  const board = (prev as WhiteboardPayload | null) ?? { elements: [] };
  return {
    ...board,
    strokes: [...(board.strokes ?? []), `stroke-${id}`],
    sysElements: [...(board.sysElements ?? []), { id: `card-${id}` }],
  } as WhiteboardPayload;
};

function mount(props: {
  role: 'host' | 'guest';
  yjsDoc: Y.Doc | null;
  yjsSynced?: boolean;
  send?: (op: SubDocOp) => void;
}) {
  return renderHook(
    ({ yjsSynced }: { yjsSynced: boolean }) =>
      useSubDocState({
        isCollaborating: true,
        isHost: props.role === 'host',
        role: props.role,
        send: props.send ?? vi.fn(),
        yjsDoc: props.yjsDoc,
        yjsSynced,
        sessionMetaRef,
      }),
    { initialProps: { yjsSynced: props.yjsSynced ?? true } },
  );
}

const exchange = (a: Y.Doc, b: Y.Doc) => {
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a, Y.encodeStateVector(b)));
  Y.applyUpdate(a, Y.encodeStateAsUpdate(b, Y.encodeStateVector(a)));
};

const board = (doc: Y.Doc) => readSubdocPanel(doc, 'wb')?.payload as WhiteboardPayload;

describe('useSubDocState updateSubDocPayload', () => {
  beforeEach(() => {
    flags.subdocs = true;
  });

  it("writes only its own change to a shared board, so a peer's erase is not undone", () => {
    const local = new Y.Doc();
    const peer = new Y.Doc();
    seedSubdocPanel(
      local,
      snapshotFromPayload('wb', 'whiteboard', 1, {
        elements: [],
        strokes: ['s1', 's2'],
        sysElements: [{ id: 'k1' } as never],
      }),
    );
    exchange(local, peer);
    const { result } = mount({ role: 'host', yjsDoc: local });

    // The peer erases a stroke and a card while the host drops a new card.
    writeWhiteboardSubdoc(peer, 'wb', { elements: [], strokes: ['s2'], sysElements: [] }, 2, [
      's1',
      'k1',
    ]);
    act(() => result.current.updateSubDocPayload('wb', 'whiteboard', card('a')));
    exchange(local, peer);

    for (const doc of [local, peer]) {
      expect([...(board(doc).strokes ?? [])].sort()).toEqual(['s2', 'stroke-a']);
      expect(board(doc).sysElements?.map((el) => el.id)).toEqual(['card-a']);
    }
  });

  it('keeps every update made before the first sync, however many', () => {
    const doc = new Y.Doc();
    const { result, rerender } = mount({ role: 'host', yjsDoc: doc, yjsSynced: false });
    act(() => {
      for (let i = 0; i < 60; i++)
        result.current.updateSubDocPayload('wb', 'whiteboard', card(`${i}`));
    });
    expect(readSubdocPanel(doc, 'wb')).toBeNull();

    rerender({ yjsSynced: true });
    expect(board(doc).strokes).toHaveLength(60);
    expect(board(doc).sysElements?.at(-1)?.id).toBe('card-59');
  });

  it("sends a relay guest's update to the host instead of keeping it in its own store", () => {
    flags.subdocs = false;
    const send = vi.fn();
    const { result } = mount({ role: 'guest', yjsDoc: null, send });
    act(() => result.current.updateSubDocPayload('wb', 'whiteboard', card('a')));

    expect(send).toHaveBeenCalledOnce();
    const op = send.mock.calls[0]![0] as Extract<SubDocOp, { [SUBDOC_TAG]: 'snapshot' }>;
    expect(op[SUBDOC_TAG]).toBe('snapshot');
    expect(op.doc.nodeId).toBe('wb');
    expect((op.doc.payload as WhiteboardPayload).strokes).toEqual(['stroke-a']);
  });
});
