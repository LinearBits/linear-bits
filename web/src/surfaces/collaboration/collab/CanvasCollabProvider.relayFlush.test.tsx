/**
 * @vitest-environment happy-dom
 *
 * A guest's notes and editor patches wait a short window before going out on
 * the relay. One still waiting when the room goes away must reach the host
 * before the socket closes: when the guest leaves the session, and when the
 * whole collab tree unmounts — the room provider closes its socket in its own
 * unmount cleanup, which runs before the panel's.
 */
import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CanvasCollabProvider, useCanvasCollab, useCanvasPresence } from './CanvasCollabProvider';
import { CANVAS_TAG } from './protocol/collabProtocol';
import { useSubDocSync } from './sync/useSubDocSync';

const mocks = vi.hoisted(() => {
  const guest = { id: 'g1', name: 'Guest', role: 'guest' };
  const m = {
    socketOpen: true,
    status: 'open' as 'open' | 'idle',
    sent: [] as unknown[],
    players: [{ id: 'h1', name: 'Host', role: 'host' }, guest],
    spectators: [] as never[],
    guest,
    // Stable identities, as the real GameRoomProvider gives. A closed socket
    // drops what is sent, as useRoom does once it has stopped reconnecting.
    send: (data: unknown) => {
      if (m.socketOpen) m.sent.push(data);
    },
    disconnect: () => {
      m.socketOpen = false;
      m.status = 'idle';
    },
    noop: () => undefined,
    handlers: [] as ((data: unknown, fromId: string) => void)[],
    subscribes: 0,
    subscribe: (fn: (data: unknown, fromId: string) => void) => {
      m.subscribes += 1;
      m.handlers.push(fn);
      return () => {
        m.handlers = m.handlers.filter((h) => h !== fn);
      };
    },
  };
  return m;
});

vi.mock('@/surfaces/collaboration/realtime', async () => {
  const { useEffect } = await import('react');
  return {
    GameRoomProvider: ({ children }: { children: ReactNode }) => {
      // useRoom's provider closes its socket in a passive unmount cleanup.
      useEffect(
        () => () => {
          mocks.socketOpen = false;
        },
        [],
      );
      return children;
    },
    RoomCommsProvider: ({ children }: { children: ReactNode }) => children,
    RealtimeProfileBridge: ({ children }: { children: ReactNode }) => children,
    useGameRoom: () => ({
      status: mocks.status,
      room: mocks.status === 'open' ? 'ROOM' : null,
      role: 'guest',
      self: mocks.guest,
      players: mocks.players,
      spectators: mocks.spectators,
      send: mocks.send,
      connect: mocks.noop,
      disconnect: mocks.disconnect,
      sharedState: null,
      subscribe: mocks.subscribe,
    }),
    fetchNewRoomCode: vi.fn(async () => null),
    makeRoomCode: () => 'ROOM',
    normalizeRoomCode: (c: string) => c.toUpperCase(),
  };
});

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({ profile: null }),
}));

vi.mock('@xyflow/react', () => ({
  useNodeId: () => 'notes-1',
  useReactFlow: () => ({ getNode: () => undefined, setNodes: () => undefined }),
}));

vi.mock('@/store/workspace/useWorkspace', () => ({
  useWorkspaceAppearance: () => ({ theme: 'dark' }),
}));

vi.mock('./yjs/yjsConfig', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./yjs/yjsConfig')>()),
  yjsSubdocsEnabled: () => false,
}));

function renderGuestNotes() {
  const handles: {
    notes?: ReturnType<typeof useSubDocSync>;
    collab?: ReturnType<typeof useCanvasCollab>;
  } = {};
  function NotesPanel() {
    handles.notes = useSubDocSync('notes');
    handles.collab = useCanvasCollab();
    return null;
  }
  const view = render(
    <CanvasCollabProvider>
      <NotesPanel />
    </CanvasCollabProvider>,
  );
  const type = (text: string) => act(() => handles.notes!.setPayload({ text }));
  return { ...view, handles, type };
}

function sentNotes(): string[] {
  return mocks.sent.map((op) => (op as { text: string }).text);
}

describe('CanvasCollabProvider pending guest relay patches', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.socketOpen = true;
    mocks.status = 'open';
    mocks.sent = [];
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends the waiting patch when the collab tree unmounts', () => {
    const { type, unmount } = renderGuestNotes();
    type('last words');
    expect(mocks.sent).toEqual([]);

    unmount();
    act(() => vi.advanceTimersByTime(1000));
    expect(sentNotes()).toEqual(['last words']);
  });

  it('sends the waiting patch before leaving the session closes the socket', () => {
    const { type, handles } = renderGuestNotes();
    type('goodbye');
    expect(mocks.sent).toEqual([]);

    act(() => handles.collab!.leaveSession());
    act(() => vi.advanceTimersByTime(1000));
    expect(sentNotes()).toEqual(['goodbye']);
    expect(handles.collab!.isCollaborating).toBe(false);
  });
});

describe('CanvasCollabProvider inbound relay roster', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.status = 'open';
    mocks.players = [{ id: 'h1', name: 'Host', role: 'host' }, mocks.guest];
    mocks.handlers = [];
    mocks.subscribes = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('names a peer from the newest roster without resubscribing the handler', () => {
    let peers: ReturnType<typeof useCanvasPresence>['peers'] = [];
    function PresenceReader() {
      peers = useCanvasPresence().peers;
      return null;
    }
    const tree = () => (
      <CanvasCollabProvider>
        <PresenceReader />
      </CanvasCollabProvider>
    );
    const view = render(tree());
    const subscribed = mocks.subscribes;

    mocks.players = [...mocks.players, { id: 'g2', name: 'Late joiner', role: 'guest' }];
    view.rerender(tree());
    expect(mocks.subscribes).toBe(subscribed);

    act(() => {
      for (const handler of mocks.handlers) handler({ [CANVAS_TAG]: 'cursor', x: 3, y: 4 }, 'g2');
    });
    act(() => vi.advanceTimersByTime(50));
    expect(peers.map((p) => [p.id, p.name, p.cursor])).toEqual([
      ['g2', 'Late joiner', { x: 3, y: 4 }],
    ]);
  });
});
