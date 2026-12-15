/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CANVAS_TAG, type CanvasOp } from '../protocol/collabProtocol';
import { cleanPeerWire, usePresenceState } from './usePresenceState';

const PEER = { id: 'peer-1', name: 'Ada' } as const;
const PLAYERS = [{ id: PEER.id, name: PEER.name, role: 'guest' }] as never;
const NO_SPECTATORS: never[] = [];

let frames: FrameRequestCallback[] = [];
function runFrame(): void {
  const queued = frames;
  frames = [];
  for (const cb of queued) cb(performance.now());
}

const connectOp = (wire: unknown): CanvasOp =>
  ({ [CANVAS_TAG]: 'connect', wire }) as unknown as CanvasOp;

describe('live peer wires', () => {
  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows a teammate’s wire while they drag it and clears it when they let go', () => {
    const { result } = renderHook(() =>
      usePresenceState({
        players: PLAYERS,
        spectators: NO_SPECTATORS,
        selfId: 'me',
        isCollaborating: true,
        send: vi.fn(),
        onDragActivity: vi.fn(),
      }),
    );
    act(() => {
      result.current.applyPresenceOp(
        connectOp({ fx: 10, fy: 20, tx: 300, ty: 40, valid: true }),
        PEER.id,
        PEER.name,
      );
      runFrame();
    });
    expect(result.current.peers[0]?.connecting).toMatchObject({
      fx: 10,
      fy: 20,
      tx: 300,
      ty: 40,
      valid: true,
    });
    act(() => {
      result.current.applyPresenceOp(connectOp(null), PEER.id, PEER.name);
      runFrame();
    });
    expect(result.current.peers[0]).not.toHaveProperty('connecting');
  });

  it('paces outbound wire frames like the rest of streamed presence', () => {
    const send = vi.fn();
    const { result } = renderHook(() =>
      usePresenceState({
        players: PLAYERS,
        spectators: NO_SPECTATORS,
        selfId: 'me',
        isCollaborating: true,
        send,
        onDragActivity: vi.fn(),
      }),
    );
    act(() => {
      result.current.broadcastConnecting({ fx: 1, fy: 2, tx: 3, ty: 4, valid: null });
    });
    expect(send).toHaveBeenCalledWith({
      [CANVAS_TAG]: 'connect',
      wire: { fx: 1, fy: 2, tx: 3, ty: 4, valid: null },
    });
  });

  it('drops malformed or absurd wires from a peer', () => {
    expect(cleanPeerWire({ fx: 1, fy: 2, tx: 'x', ty: 4 })).toBeUndefined();
    expect(cleanPeerWire({ fx: 1, fy: 2, tx: 1e9, ty: 4 })).toBeUndefined();
    expect(cleanPeerWire('wire')).toBeUndefined();
    expect(cleanPeerWire({ fx: 1, fy: 2, tx: 3, ty: 4, valid: 'yes' })).toMatchObject({
      valid: null,
    });
  });

  it('prunes stale peer.connecting wire ghosts when the release frame never arrives', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    try {
      const { result } = renderHook(() =>
        usePresenceState({
          players: PLAYERS,
          spectators: NO_SPECTATORS,
          selfId: 'me',
          isCollaborating: true,
          send: vi.fn(),
          onDragActivity: vi.fn(),
        }),
      );
      act(() => {
        result.current.applyPresenceOp(
          connectOp({ fx: 5, fy: 6, tx: 70, ty: 80, valid: true }),
          PEER.id,
          PEER.name,
        );
        runFrame();
      });
      expect(result.current.peers[0]?.connecting).toBeTruthy();

      act(() => {
        vi.advanceTimersByTime(6000);
      });
      expect(result.current.peers[0]?.connecting ?? null).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
