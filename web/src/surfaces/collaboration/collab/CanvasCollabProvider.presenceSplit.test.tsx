/**
 * @vitest-environment happy-dom
 *
 * Presence (peers/followId) rides its own context. On the main collab context
 * it gave the value a new identity on every rAF presence flush, re-rendering
 * every useCanvasCollab() consumer — CanvasStage included — up to 60×/s while a
 * peer moved their cursor.
 */
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { CanvasCollabProvider, useCanvasCollab, useCanvasPresence } from './CanvasCollabProvider';
import { CANVAS_TAG } from './protocol/collabProtocol';

const mocks = vi.hoisted(() => {
  const players = [
    { id: 'me', name: 'Host', role: 'host' },
    { id: 'g1', name: 'Guest', role: 'guest' },
  ];
  const noop = () => {};
  return {
    handlers: [] as ((data: unknown, fromId: string) => void)[],
    // Stable identities, as the real GameRoomProvider gives: a fresh `send`
    // per render would churn the broadcasters and the value on its own.
    room: {
      status: 'open',
      room: 'ROOM',
      role: 'host',
      self: players[0],
      players,
      spectators: [],
      send: noop,
      connect: noop,
      disconnect: noop,
      sharedState: null,
    },
  };
});

vi.mock('@/surfaces/collaboration/realtime', () => ({
  GameRoomProvider: ({ children }: { children: ReactNode }) => children,
  RoomCommsProvider: ({ children }: { children: ReactNode }) => children,
  RealtimeProfileBridge: ({ children }: { children: ReactNode }) => children,
  useGameRoom: () => ({
    ...mocks.room,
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

let frames: FrameRequestCallback[] = [];

describe('CanvasCollabProvider presence split', () => {
  beforeEach(() => {
    frames = [];
    mocks.handlers = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('a presence flush re-renders presence readers but not plain collab consumers', () => {
    const counts = { collab: 0, presence: 0 };
    let api: ReturnType<typeof useCanvasCollab> | null = null;
    let peers: ReturnType<typeof useCanvasPresence>['peers'] = [];

    function CollabConsumer() {
      api = useCanvasCollab();
      counts.collab += 1;
      return null;
    }
    function PresenceConsumer() {
      peers = useCanvasPresence().peers;
      counts.presence += 1;
      return null;
    }

    render(
      <CanvasCollabProvider>
        <CollabConsumer />
        <PresenceConsumer />
      </CanvasCollabProvider>,
    );
    const apiBefore = api;
    const collabBefore = counts.collab;
    const presenceBefore = counts.presence;

    act(() => {
      for (const h of mocks.handlers) h({ [CANVAS_TAG]: 'cursor', x: 4, y: 7 }, 'g1');
    });
    act(() => {
      const queued = frames;
      frames = [];
      for (const cb of queued) cb(performance.now());
    });

    expect(peers.map((p) => [p.id, p.cursor])).toEqual([['g1', { x: 4, y: 7 }]]);
    expect(counts.presence).toBeGreaterThan(presenceBefore);
    expect(counts.collab).toBe(collabBefore);
    expect(api).toBe(apiBefore);
  });
});
