/**
 * @vitest-environment happy-dom
 *
 * Peer selection halos and drag ghosts subscribe to just their node's geometry in
 * the React Flow store: they follow that node, and ignore other store updates and
 * presence flushes.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ReactFlowProvider, useStoreApi, type Node } from '@xyflow/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CanvasCollabOverlays } from './CanvasCollabOverlays';
import type { PeerPresence } from './state/collabTypes';

const mocks = vi.hoisted(() => ({
  peers: [] as unknown[],
  pings: [] as unknown[],
  followId: null as string | null,
  setFollowId: vi.fn(),
  comments: [] as unknown[],
  role: 'guest' as string,
  replyComment: vi.fn(),
  /** Each render of an overlay that reads node geometry makes exactly one call. */
  geometryReads: 0,
  /** Each CommentPin render asks once whether this viewer wrote its thread. */
  pinRenders: 0,
  /** Bumped for a collab change the pins do not show (status, session, presence). */
  collabEpoch: 0,
  collabListeners: new Set<() => void>(),
}));

function notifyCollab() {
  mocks.collabListeners.forEach((listener) => listener());
}

vi.mock('./state/useCommentState', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./state/useCommentState')>();
  return {
    ...actual,
    isCommentAuthor: (...args: Parameters<typeof actual.isCommentAuthor>) => {
      mocks.pinRenders += 1;
      return actual.isCommentAuthor(...args);
    },
  };
});

vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/react')>();
  const useStore: typeof actual.useStore = (selector, equalityFn) => {
    mocks.geometryReads += 1;
    return actual.useStore(selector, equalityFn);
  };
  return {
    ...actual,
    useStore,
    // Inline, so the overlays render without a mounted <ReactFlow> viewport.
    ViewportPortal: ({ children }: { children: ReactNode }) => children,
  };
});

// A subscribed store, like the context it stands for: every reader re-renders
// when the value changes, and the value keeps its identity until then.
vi.mock('./CanvasCollabProvider', async () => {
  const { useSyncExternalStore } = await import('react');
  const noPeers: unknown[] = [];
  const resolveComment = vi.fn();
  const removeComment = vi.fn();
  let self = { id: 'me', name: 'Me', role: mocks.role };
  let cached: { comments: unknown; role: string; epoch: number; value: unknown } | null = null;
  const read = () => {
    if (self.role !== mocks.role) self = { id: 'me', name: 'Me', role: mocks.role };
    if (
      !cached ||
      cached.comments !== mocks.comments ||
      cached.role !== mocks.role ||
      cached.epoch !== mocks.collabEpoch
    ) {
      cached = {
        comments: mocks.comments,
        role: mocks.role,
        epoch: mocks.collabEpoch,
        value: {
          isCollaborating: true,
          comments: mocks.comments,
          role: mocks.role,
          self,
          players: noPeers,
          spectators: noPeers,
          replyComment: mocks.replyComment,
          resolveComment,
          removeComment,
        },
      };
    }
    return cached.value;
  };
  const subscribe = (listener: () => void) => {
    mocks.collabListeners.add(listener);
    return () => {
      mocks.collabListeners.delete(listener);
    };
  };
  return {
    useCanvasCollab: () => useSyncExternalStore(subscribe, read, read),
    useCanvasPresence: () => ({
      peers: mocks.peers,
      pings: mocks.pings,
      followId: mocks.followId,
      setFollowId: mocks.setFollowId,
      broadcastPing: vi.fn(),
    }),
  };
});

const panel = (id: string, x: number, y: number, width: number, height: number): Node => ({
  id,
  position: { x, y },
  width,
  height,
  data: {},
});

function peer(patch: Partial<PeerPresence>): PeerPresence {
  return { id: 'p1', name: 'Peer', color: '#f00', selection: [], drags: {}, lastSeen: 0, ...patch };
}

function renderOverlays(nodes: Node[]) {
  const handle: { store?: ReturnType<typeof useStoreApi> } = {};
  function StoreHandle() {
    handle.store = useStoreApi();
    return null;
  }
  const tree = () => (
    <ReactFlowProvider defaultNodes={nodes}>
      <StoreHandle />
      <CanvasCollabOverlays />
    </ReactFlowProvider>
  );
  const view = render(tree());
  const setNodes = (next: Node[]) => act(() => handle.store!.getState().setNodes(next));
  const rerender = () => view.rerender(tree());
  const find = (selector: string) => view.container.querySelector<HTMLElement>(selector)!;
  return { setNodes, rerender, find };
}

describe('CanvasCollabOverlays node geometry', () => {
  beforeEach(() => {
    mocks.geometryReads = 0;
  });

  it('keeps a selection halo on its node as the node moves and resizes', () => {
    mocks.peers = [peer({ selection: ['a'] })];
    const { setNodes, find } = renderOverlays([panel('a', 10, 20, 100, 50)]);
    const halo = () => find('.selection-halo').style;
    expect([halo().left, halo().top, halo().width, halo().height]).toEqual([
      '7px',
      '17px',
      '106px',
      '56px',
    ]);

    setNodes([panel('a', 50, 60, 100, 50)]);
    expect([halo().left, halo().top]).toEqual(['47px', '57px']);

    setNodes([panel('a', 50, 60, 140, 80)]);
    expect([halo().width, halo().height]).toEqual(['146px', '86px']);
  });

  it('sizes a drag ghost from its node and re-renders only when that size changes', () => {
    const a = panel('a', 10, 20, 100, 50);
    const b = panel('b', 300, 20, 80, 40);
    const c = panel('c', 600, 20, 80, 40);
    mocks.peers = [peer({ selection: ['a'], drags: { b: { x: 1, y: 2, at: 0 } } })];
    const { setNodes, rerender, find } = renderOverlays([a, b, c]);
    const ghost = () => find('.drag-ghost').style;
    expect([ghost().width, ghost().height]).toEqual(['80px', '40px']);
    expect(mocks.geometryReads).toBe(2);

    // Another node moving, and the ghost's own node moving: neither changes what
    // the halo on `a` or the ghost's size shows.
    setNodes([a, b, panel('c', 640, 60, 80, 40)]);
    setNodes([a, panel('b', 320, 30, 80, 40), panel('c', 640, 60, 80, 40)]);
    // A presence flush hands every peer a new object with the same selection and drag.
    mocks.peers = [peer({ selection: ['a'], drags: { b: { x: 1, y: 2, at: 5 } }, lastSeen: 5 })];
    rerender();
    expect(mocks.geometryReads).toBe(2);

    setNodes([a, panel('b', 320, 30, 120, 90), panel('c', 640, 60, 80, 40)]);
    expect([ghost().width, ghost().height]).toEqual(['120px', '90px']);
    expect(mocks.geometryReads).toBe(3);
  });
});

describe('CanvasCollabOverlays comment pins by role', () => {
  const comment = {
    id: 'c1',
    authorId: 'other',
    authorName: 'Ada',
    text: 'Why not a heap?',
    x: 10,
    y: 10,
    at: 1,
    resolved: false,
    replies: [],
  };

  beforeEach(() => {
    mocks.peers = [];
    mocks.comments = [comment];
    mocks.replyComment.mockReset();
  });

  function openPin() {
    const view = render(
      <ReactFlowProvider defaultNodes={[]}>
        <CanvasCollabOverlays />
      </ReactFlowProvider>,
    );
    fireEvent.click(view.container.querySelector('.comment-pin__trigger')!);
    return view;
  }

  it('lets a seated guest reply and resolve', () => {
    mocks.role = 'guest';
    openPin();
    expect(document.querySelector('.comment-pin__reply')).not.toBeNull();
    expect(document.querySelector('.comment-pin__footer')).not.toBeNull();
    expect(screen.getByText('Resolve')).toBeTruthy();
  });

  it('shows a spectator the thread with no reply box or resolve control', () => {
    mocks.role = 'spectator';
    openPin();
    expect(screen.getByText('Why not a heap?')).toBeTruthy();
    expect(document.querySelector('.comment-pin__reply')).toBeNull();
    expect(document.querySelector('.comment-pin__footer')).toBeNull();
    expect(screen.queryByText('Resolve')).toBeNull();
  });
});

describe('CanvasCollabOverlays comment pin renders', () => {
  const thread = (id: string, patch: Record<string, unknown> = {}) => ({
    id,
    authorId: 'other',
    authorName: 'Ada',
    text: `Thread ${id}`,
    x: 10,
    y: 10,
    at: 1,
    resolved: false,
    replies: [],
    ...patch,
  });

  beforeEach(() => {
    mocks.peers = [];
    mocks.role = 'guest';
    mocks.pinRenders = 0;
  });

  // Each pin read the collab context, so any change it carries (a comment on
  // another thread, the roster, the relay status, the session) re-rendered
  // every pin on the board.
  it('re-renders only the pin whose thread changed', () => {
    const [a, b, c] = [thread('a'), thread('b'), thread('c')];
    mocks.comments = [a, b, c];
    render(
      <ReactFlowProvider defaultNodes={[]}>
        <CanvasCollabOverlays />
      </ReactFlowProvider>,
    );
    expect(mocks.pinRenders).toBe(3);

    act(() => {
      mocks.collabEpoch += 1;
      notifyCollab();
    });
    expect(mocks.pinRenders).toBe(3);

    act(() => {
      mocks.comments = [a, b, thread('c', { resolved: true })];
      notifyCollab();
    });
    expect(mocks.pinRenders).toBe(4);
  });
});

describe('CanvasCollabOverlays radar pings and follow mode', () => {
  beforeEach(() => {
    mocks.peers = [];
    mocks.pings = [];
    mocks.followId = null;
    mocks.setFollowId.mockReset();
  });

  it('renders radar pings with peer label', () => {
    mocks.pings = [
      {
        id: 'ping-1',
        peerId: 'p1',
        name: 'Grace Hopper',
        color: '#ff0055',
        x: 150,
        y: 250,
        text: 'Look here',
        createdAt: Date.now(),
      },
    ];
    const { getByTestId, getByText } = render(
      <ReactFlowProvider defaultNodes={[]}>
        <CanvasCollabOverlays />
      </ReactFlowProvider>,
    );
    expect(getByTestId('radar-ping')).toBeTruthy();
    expect(getByText('Grace Hopper')).toBeTruthy();
    expect(getByText(/Look here/)).toBeTruthy();
  });

  it('renders active follow banner when following a peer and stops on click', () => {
    mocks.peers = [peer({ id: 'p2', name: 'Alan Turing', color: '#00cc88' })];
    mocks.followId = 'p2';
    const { getByTestId, getByText, getByLabelText } = render(
      <ReactFlowProvider defaultNodes={[]}>
        <CanvasCollabOverlays />
      </ReactFlowProvider>,
    );
    expect(getByTestId('active-follow-banner')).toBeTruthy();
    expect(getByText('Alan Turing')).toBeTruthy();
    const stopBtn = getByLabelText('Stop following');
    fireEvent.click(stopBtn);
    expect(mocks.setFollowId).toHaveBeenCalledWith(null);
  });
});
