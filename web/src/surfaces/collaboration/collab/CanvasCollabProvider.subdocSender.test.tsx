/**
 * @vitest-environment happy-dom
 *
 * Inbound sub-doc ops are gated by the *sender's* role. A sender missing from
 * the player roster — a spectator, or a peer that already left — used to fall
 * back to 'guest', which is an editing role, so a spectator could patch the
 * shared board through the relay.
 */
import { render, act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { CanvasCollabProvider, useCanvasCollab } from './CanvasCollabProvider';
import { SUBDOC_TAG } from './protocol/subdocProtocol';

const mocks = vi.hoisted(() => ({
  handlers: [] as ((data: unknown, fromId: string) => void)[],
  players: [{ id: 'me', name: 'Host', role: 'host' }],
  spectators: [{ id: 'watcher', name: 'Watcher', role: 'spectator' }],
}));

vi.mock('@/surfaces/collaboration/realtime', () => ({
  GameRoomProvider: ({ children }: { children: ReactNode }) => children,
  RoomCommsProvider: ({ children }: { children: ReactNode }) => children,
  RealtimeProfileBridge: ({ children }: { children: ReactNode }) => children,
  useGameRoom: () => ({
    status: 'open',
    room: 'ROOM',
    role: 'host',
    self: { id: 'me', name: 'Host', role: 'host' },
    players: mocks.players,
    spectators: mocks.spectators,
    send: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    sharedState: null,
    subscribe: (fn: (data: unknown, fromId: string) => void) => {
      mocks.handlers.push(fn);
      return () => {
        mocks.handlers = mocks.handlers.filter((h) => h !== fn);
      };
    },
  }),
  fetchNewRoomCode: vi.fn(async () => null),
  makeRoomCode: () => 'ROOM',
  normalizeRoomCode: (c: string) => c.toUpperCase(),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({ profile: null }),
}));

function notesPatch(nodeId: string) {
  return { [SUBDOC_TAG]: 'patch-notes', nodeId, rev: 1, text: 'spectator edit' };
}

function renderCollab() {
  let api: ReturnType<typeof useCanvasCollab> | null = null;
  function Probe() {
    api = useCanvasCollab();
    return null;
  }
  render(
    <CanvasCollabProvider>
      <Probe />
    </CanvasCollabProvider>,
  );
  return () => api!;
}

describe('CanvasCollabProvider sub-doc sender roles', () => {
  it('drops a sub-doc patch from a spectator', () => {
    const api = renderCollab();
    act(() => {
      for (const h of mocks.handlers) h(notesPatch('n1'), 'watcher');
    });
    expect(api().subDocs.n1).toBeUndefined();
  });

  it('drops a sub-doc patch from a sender on neither roster', () => {
    const api = renderCollab();
    act(() => {
      for (const h of mocks.handlers) h(notesPatch('n2'), 'ghost');
    });
    expect(api().subDocs.n2).toBeUndefined();
  });

  it('still applies a sub-doc patch from a seated guest', () => {
    mocks.players = [
      { id: 'me', name: 'Host', role: 'host' },
      { id: 'g1', name: 'Guest', role: 'guest' },
    ];
    const api = renderCollab();
    act(() => {
      for (const h of mocks.handlers) h(notesPatch('n3'), 'g1');
    });
    expect(api().subDocs.n3).toBeDefined();
    mocks.players = [{ id: 'me', name: 'Host', role: 'host' }];
  });
});
