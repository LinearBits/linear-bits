/**
 * @vitest-environment happy-dom
 *
 * The host folds a guest's relay comment op into the room's thread only when
 * that seat may comment: never a spectator's, and never a guest's while the
 * board is locked. The relay is meant to hold both read-only, but a host that
 * took whatever it forwarded put the pin in front of everyone anyway.
 */
import { render, act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { CanvasCollabProvider, useCanvasCollab } from './CanvasCollabProvider';

const mocks = vi.hoisted(() => ({
  handlers: [] as ((data: unknown, fromId: string) => void)[],
  players: [
    { id: 'me', name: 'Host', role: 'host' },
    { id: 'g1', name: 'Guest', role: 'guest' },
    { id: 'g2', name: 'Member', role: 'player', pid: 'profile-g2' },
  ],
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

function pin(id: string, authorId: string) {
  return {
    __canvas: 'comment-add',
    comment: {
      id,
      authorId,
      authorName: authorId,
      text: 'note',
      x: 10,
      y: 20,
      at: 1,
      resolved: false,
      replies: [],
    },
  };
}

async function renderHostRoom() {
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
  act(() => {
    api!.joinSession('LEGACYROOM01', 'Host');
  });
  return () => api!;
}

function relay(op: unknown, fromId: string) {
  act(() => {
    for (const h of mocks.handlers) h(op, fromId);
  });
}

describe('CanvasCollabProvider comment senders', () => {
  it("folds a seated guest's pin while the board is open", async () => {
    const api = await renderHostRoom();
    expect(api().session.kind).toBe('collab');
    relay(pin('c1', 'g1'), 'g1');
    expect(api().comments.map((c) => c.id)).toEqual(['c1']);
  });

  // The connection id is recycled after a relay restart; a guest the server
  // knows by profile writes as that profile, and only as it.
  it("folds a guest's pin only under the stable id the server gave it", async () => {
    const api = await renderHostRoom();
    relay(pin('c5', 'g2'), 'g2');
    expect(api().comments).toEqual([]);
    relay(pin('c6', 'profile-g2'), 'g2');
    expect(api().comments.map((c) => c.id)).toEqual(['c6']);
    relay(pin('c7', 'profile-g2'), 'g1');
    expect(api().comments.map((c) => c.id)).toEqual(['c6']);
  });

  it("drops a spectator's pin", async () => {
    const api = await renderHostRoom();
    relay(pin('c2', 'watcher'), 'watcher');
    expect(api().comments).toEqual([]);
  });

  it("drops a guest's pin while the host has the board locked, and takes it again once unlocked", async () => {
    const api = await renderHostRoom();
    act(() => api().setLocked(true));
    expect(api().session.interviewRuntime?.locked).toBe(true);
    relay(pin('c3', 'g1'), 'g1');
    expect(api().comments).toEqual([]);

    act(() => api().setLocked(false));
    relay(pin('c4', 'g1'), 'g1');
    expect(api().comments.map((c) => c.id)).toEqual(['c4']);
  });
});
