/**
 * @vitest-environment happy-dom
 *
 * On the relay (Yjs off) a guest's board edits reach the room as patches the
 * host merges. Each patch was diffed against the guest's store copy, which
 * keeps a host envelope the panel dropped as stale (its rev had not climbed
 * past the guest's own): an element a peer added while the guest's patch was
 * still on its way sat in that copy but never on the guest's board, and the
 * guest's next patch erased it for everyone.
 */
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionMeta } from '@/lib/session';
import { useSubDocSync } from './useSubDocSync';
import { CanvasSubDocsContext } from '../canvasCollabContext';
import { createSubDocStore } from '../state/subDocStore';
import { useSubDocState } from '../state/useSubDocState';
import type { CanvasSubDocsApi } from '../state/collabTypes';
import type { SubDocOp, WhiteboardPayload } from '../protocol/subdocProtocol';

const NODE_ID = 'wb-1';
/** The guest relay-patch window in useSubDocSync. */
const RELAY_PATCH_MS = 150;

vi.mock('@xyflow/react', () => ({
  useNodeId: () => NODE_ID,
  useReactFlow: () => ({
    getNode: () => ({ id: NODE_ID, data: undefined }),
    setNodes: () => undefined,
  }),
}));

vi.mock('@/store/workspace/useWorkspace', () => ({
  useWorkspaceAppearance: () => ({ theme: 'dark' }),
}));

vi.mock('../CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    role: 'guest',
    isCollaborating: true,
    session: { kind: 'interview' },
    isHost: false,
    broadcastCandidateActivity: () => undefined,
  }),
}));

vi.mock('../yjs/YjsCollabContext', () => ({ useYjsCollab: () => ({ doc: null }) }));
vi.mock('../yjs/yjsConfig', () => ({
  yjsSubdocsEnabled: () => false,
  yjsCanvasGraphEnabled: () => false,
}));

function board(...ids: string[]): WhiteboardPayload {
  return { elements: ids.map((id) => ({ id, type: 'rectangle' })) };
}

function activeIds(payload: WhiteboardPayload | undefined): string[] {
  return (payload?.elements ?? [])
    .filter((el) => !el.isDeleted)
    .map((el) => el.id)
    .sort();
}

const NO_CURSORS = {};

/** The host's sub-doc state and a relay to it. Nothing crosses until the test says so. */
function room() {
  const host = renderHook(() =>
    useSubDocState({
      isCollaborating: true,
      isHost: true,
      role: 'host',
      send: () => undefined,
      yjsDoc: null,
      sessionMetaRef: { current: { kind: 'interview' } as SessionMeta },
    }),
  );
  const hostBoard = () =>
    host.result.current.getSubDocs()[NODE_ID]?.payload as WhiteboardPayload | undefined;

  function join(name: string) {
    const store = createSubDocStore();
    /** Patches this guest has sent that the host has not merged yet. */
    const inFlight: SubDocOp[] = [];
    const api: CanvasSubDocsApi = {
      getSubDocs: store.get,
      subscribeSubDocs: store.subscribe,
      setSubDocs: store.set,
      updateSubDocPayload: () => undefined,
      getSubDocCursors: () => NO_CURSORS,
      subscribeSubDocCursors: () => () => undefined,
      emitSubDoc: (op) => inFlight.push(op),
      registerRelayFlush: () => () => undefined,
    };
    const wrapper = ({ children }: { children: ReactNode }) => (
      <CanvasSubDocsContext.Provider value={api}>{children}</CanvasSubDocsContext.Provider>
    );
    const { result } = renderHook(() => useSubDocSync('whiteboard'), { wrapper });
    return {
      inFlight,
      draw: (...ids: string[]) => act(() => result.current.setPayload(board(...ids))),
      shown: () => activeIds(result.current.payload as WhiteboardPayload),
      /** The relay hands this guest's patches to the host. */
      reachHost: () =>
        act(() => {
          for (const op of inFlight.splice(0)) {
            host.result.current.applySubDocOp(op, name, { name, color: '#888', role: 'guest' });
          }
        }),
      /** The host's envelope reaches this guest. */
      receive: () =>
        act(async () => {
          const snap = host.result.current.getSubDocs()[NODE_ID];
          if (snap) store.set((docs) => ({ ...docs, [NODE_ID]: snap }));
        }),
    };
  }

  return { join, hostIds: () => activeIds(hostBoard()) };
}

function elapse(ms = RELAY_PATCH_MS) {
  act(() => vi.advanceTimersByTime(ms));
}

describe('useSubDocSync guest whiteboard on the relay', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps a peer's element that landed while this guest's patch was pending", async () => {
    const { join, hostIds } = room();
    const alice = join('alice');
    const bob = join('bob');
    bob.draw('b0');
    elapse();
    bob.reachHost();
    await alice.receive();
    await bob.receive();

    alice.draw('b0', 'a1');
    alice.draw('b0', 'a1', 'a2');
    elapse();
    // Alice's patch is on its way; Bob's element reaches the host first.
    bob.draw('b0', 'x');
    elapse();
    bob.reachHost();
    await alice.receive();
    // That envelope's rev does not climb past Alice's own: her panel keeps her board.
    expect(alice.shown()).toEqual(['a1', 'a2', 'b0']);

    alice.draw('b0', 'a1', 'a2', 'a3');
    elapse();
    alice.reachHost();

    expect(hostIds()).toEqual(['a1', 'a2', 'a3', 'b0', 'x']);
  });

  it("keeps a peer's element the panel adopted while its own patch waited out the window", async () => {
    const { join, hostIds } = room();
    const alice = join('alice');
    const bob = join('bob');

    bob.draw('x');
    elapse(RELAY_PATCH_MS - 50);
    alice.draw('a1');
    elapse(50);
    bob.reachHost();
    await alice.receive();
    expect(alice.shown()).toEqual(['x']);

    elapse();
    alice.reachHost();

    expect(hostIds()).toEqual(['a1', 'x']);
  });

  it('still relays erasing its own element before the echo, and a peer element it was shown', async () => {
    const { join, hostIds } = room();
    const alice = join('alice');
    const bob = join('bob');

    alice.draw('a1');
    elapse();
    alice.draw();
    elapse();
    alice.reachHost();
    expect(hostIds()).toEqual([]);

    bob.draw('x');
    elapse();
    bob.reachHost();
    await alice.receive();
    expect(alice.shown()).toEqual(['x']);
    alice.draw();
    elapse();
    alice.reachHost();

    expect(hostIds()).toEqual([]);
  });

  it('sends one patch per window for a burst of board edits', () => {
    const { join, hostIds } = room();
    const alice = join('alice');

    const ids: string[] = [];
    for (const id of ['a1', 'a2', 'a3', 'a4', 'a5']) {
      ids.push(id);
      alice.draw(...ids);
      elapse(20);
    }
    expect(alice.inFlight).toHaveLength(0);

    elapse();
    expect(alice.inFlight).toHaveLength(1);
    alice.reachHost();
    expect(hostIds()).toEqual(['a1', 'a2', 'a3', 'a4', 'a5']);
  });
});
