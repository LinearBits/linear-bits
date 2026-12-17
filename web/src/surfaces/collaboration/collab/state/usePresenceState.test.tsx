/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CANVAS_TAG, isEditOp, type CanvasOp } from '../protocol/collabProtocol';
import { usePresenceState } from './usePresenceState';

const PEER = { id: 'peer-1', name: 'Ada' } as const;

function cursorOp(x: number, y: number): CanvasOp {
  return { [CANVAS_TAG]: 'cursor', x, y } as unknown as CanvasOp;
}

/** rAF under our control, so "one frame" is an explicit step in the test. */
let frames: FrameRequestCallback[] = [];

function runFrame(): void {
  const queued = frames;
  frames = [];
  for (const cb of queued) cb(performance.now());
}

// Stable identities, as the room gives: the prune effect keys on the rosters.
// The peer holds the host seat, the only one whose spotlight is honoured.
const PLAYERS = [{ id: PEER.id, name: PEER.name, role: 'host' }] as never;
const NO_SPECTATORS: never[] = [];
const send = vi.fn();
const onDragActivity = vi.fn();

function render(spectators: never[] = NO_SPECTATORS) {
  return renderHook(
    (props: { spectators: never[] }) =>
      usePresenceState({
        players: PLAYERS,
        spectators: props.spectators,
        selfId: 'me',
        isCollaborating: true,
        send,
        onDragActivity,
      }),
    { initialProps: { spectators } },
  );
}

describe('usePresenceState inbound batching', () => {
  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('collapses a frame of cursor ops into one peer update', () => {
    const { result } = render();
    const before = result.current.peers;

    act(() => {
      result.current.applyPresenceOp(cursorOp(1, 1), PEER.id, PEER.name);
      result.current.applyPresenceOp(cursorOp(2, 2), PEER.id, PEER.name);
      result.current.applyPresenceOp(cursorOp(3, 3), PEER.id, PEER.name);
    });

    // Nothing has re-rendered yet: three ops, zero state writes.
    expect(result.current.peers).toBe(before);

    act(() => {
      runFrame();
    });

    // …and the flush carries the newest position, not the first.
    expect(result.current.peers).toHaveLength(1);
    expect(result.current.peers[0]?.cursor).toEqual({ x: 3, y: 3 });
  });

  it('does not resurrect a peer who left before the frame flushed', () => {
    const { result, rerender } = render();
    act(() => {
      result.current.applyPresenceOp(cursorOp(5, 5), PEER.id, PEER.name);
    });
    rerender({ spectators: NO_SPECTATORS });
    act(() => {
      runFrame();
    });
    expect(result.current.peers.map((p) => p.id)).toEqual([PEER.id]);
  });

  it('drops the presence of a spectator who leaves while the players stay the same', () => {
    // Spectators' ops ride the relay too, and a watcher leaving keeps `players` identical.
    const watcher = { id: 'watcher', name: 'Watcher', role: 'spectator' } as never;
    const { result, rerender } = render([watcher]);
    act(() => {
      result.current.applyPresenceOp(cursorOp(4, 4), 'watcher', 'Peer');
    });
    act(() => {
      runFrame();
    });
    expect(result.current.peers.map((p) => p.id)).toEqual(['watcher']);

    rerender({ spectators: NO_SPECTATORS });
    expect(result.current.peers).toEqual([]);
  });
});

describe('usePresenceState malformed peer frames', () => {
  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps a non-list selection and a non-string ping label out of rendered state', () => {
    const { result } = render();
    act(() => {
      result.current.applyPresenceOp(
        { [CANVAS_TAG]: 'selection', ids: 'node-1' } as unknown as CanvasOp,
        PEER.id,
        PEER.name,
      );
      result.current.applyPresenceOp(
        {
          [CANVAS_TAG]: 'ping',
          id: { x: 1 },
          x: 4,
          y: 5,
          text: { html: '<b>' },
        } as unknown as CanvasOp,
        PEER.id,
        PEER.name,
      );
      result.current.applyPresenceOp(
        { [CANVAS_TAG]: 'ping', x: 'left', y: 5 } as unknown as CanvasOp,
        PEER.id,
        PEER.name,
      );
      runFrame();
    });
    expect(result.current.peers).toEqual([]);
    expect(result.current.pings).toHaveLength(1);
    const ping = result.current.pings[0]!;
    expect(typeof ping.id).toBe('string');
    expect(ping.text).toBeUndefined();
    expect([ping.x, ping.y]).toEqual([4, 5]);
  });
});

describe('usePresenceState peer selections', () => {
  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps its identity through cursor flushes and changes with a selection', () => {
    const { result } = render();
    act(() => {
      result.current.applyPresenceOp(
        { [CANVAS_TAG]: 'selection', ids: ['n1'] } as unknown as CanvasOp,
        PEER.id,
        PEER.name,
      );
      runFrame();
    });
    const selected = result.current.peerSelections;
    expect(selected).toEqual([
      expect.objectContaining({ id: PEER.id, name: PEER.name, selection: ['n1'] }),
    ]);

    act(() => {
      result.current.applyPresenceOp(cursorOp(10, 20), PEER.id, PEER.name);
      runFrame();
    });
    expect(result.current.peers[0]!.cursor).toEqual({ x: 10, y: 20 });
    expect(result.current.peerSelections).toBe(selected);

    act(() => {
      result.current.applyPresenceOp(
        { [CANVAS_TAG]: 'selection', ids: [] } as unknown as CanvasOp,
        PEER.id,
        PEER.name,
      );
      runFrame();
    });
    expect(result.current.peerSelections).not.toBe(selected);
    expect(result.current.peerSelections[0]!.selection).toEqual([]);
  });
});

describe('usePresenceState collaboration signals', () => {
  const op = (value: Record<string, unknown>) =>
    ({ [CANVAS_TAG]: value.kind, ...value, kind: undefined }) as unknown as CanvasOp;

  beforeEach(() => {
    frames = [];
    send.mockClear();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows a peer cursor chat and the card they are editing, and clears them', () => {
    const { result } = render();
    act(() => {
      result.current.applyPresenceOp(op({ kind: 'chat', text: 'look here' }), PEER.id, PEER.name);
      result.current.applyPresenceOp(op({ kind: 'editing', id: 'card-7' }), PEER.id, PEER.name);
      runFrame();
    });
    const peer = result.current.peers[0]!;
    expect(peer.chat?.text).toBe('look here');
    expect(peer.editing?.id).toBe('card-7');

    act(() => {
      result.current.applyPresenceOp(op({ kind: 'chat', text: '' }), PEER.id, PEER.name);
      result.current.applyPresenceOp(op({ kind: 'editing', id: null }), PEER.id, PEER.name);
      runFrame();
    });
    expect(result.current.peers[0]!.chat).toBeUndefined();
    expect(result.current.peers[0]!.editing).toBeUndefined();
  });

  it('a spotlight pulls this screen to the peer and its end lets go', () => {
    const { result } = render();
    act(() => {
      result.current.applyPresenceOp(op({ kind: 'summon', on: true }), PEER.id, PEER.name);
      runFrame();
    });
    expect(result.current.followId).toBe(PEER.id);
    expect(result.current.summonedBy).toBe(PEER.id);
    expect(result.current.peers[0]!.summoning).toBe(true);
    act(() => {
      result.current.applyPresenceOp(op({ kind: 'summon', on: false }), PEER.id, PEER.name);
      runFrame();
    });
    expect(result.current.followId).toBeNull();
    expect(result.current.summonedBy).toBeNull();
  });

  it('ignores a spotlight from anyone but the host', () => {
    const guest = { id: 'guest-1', name: 'Eve', role: 'guest' };
    const watcher = { id: 'watcher-1', name: 'Mal', role: 'spectator' };
    const { result } = renderHook(() =>
      usePresenceState({
        players: [...(PLAYERS as unknown as object[]), guest] as never,
        spectators: [watcher] as never,
        selfId: 'me',
        isCollaborating: true,
        send,
        onDragActivity,
      }),
    );
    act(() => {
      result.current.applyPresenceOp(op({ kind: 'summon', on: true }), guest.id, guest.name);
      result.current.applyPresenceOp(op({ kind: 'summon', on: true }), watcher.id, watcher.name);
      result.current.applyPresenceOp(op({ kind: 'summon', on: true }), 'gone', 'Ghost');
      runFrame();
    });
    expect(result.current.followId).toBeNull();
    expect(result.current.summonedBy).toBeNull();
  });

  it('a spotlight ending does not undo a follow the viewer chose', () => {
    const { result } = render();
    act(() => result.current.setFollowId(PEER.id));
    act(() => {
      result.current.applyPresenceOp(op({ kind: 'summon', on: false }), PEER.id, PEER.name);
    });
    expect(result.current.followId).toBe(PEER.id);
  });

  it('collects reactions, refuses markup, and sends our own', () => {
    const { result } = render();
    act(() => {
      result.current.applyPresenceOp(
        op({ kind: 'react', emoji: '🎉', x: 5, y: 6 }),
        PEER.id,
        'Ada',
      );
      result.current.applyPresenceOp(
        op({ kind: 'react', emoji: '<img src=x>', x: 1, y: 1 }),
        PEER.id,
        'Ada',
      );
    });
    expect(result.current.reactions.map((r) => [r.emoji, r.x, r.y, r.name])).toEqual([
      ['🎉', 5, 6, 'Ada'],
    ]);
    act(() => result.current.broadcastReaction('👍', 10, 20));
    expect(send).toHaveBeenCalledWith({ [CANVAS_TAG]: 'react', emoji: '👍', x: 10, y: 20 });
    expect(result.current.reactions).toHaveLength(2);
  });

  it('keeps the visible world size a viewport op carries', () => {
    const { result } = render();
    act(() => {
      result.current.applyPresenceOp(
        op({ kind: 'viewport', x: 10, y: 20, zoom: 2, w: 640, h: 400 }),
        PEER.id,
        PEER.name,
      );
      runFrame();
    });
    expect(result.current.peers[0]!.viewport).toEqual({ x: 10, y: 20, zoom: 2, w: 640, h: 400 });
  });

  it('is presence, not an edit, and survives the cursor op sent with each stroke', () => {
    const points = [{ x: 1, y: 2, t: 1 }];
    expect(isEditOp(op({ kind: 'laser', points }))).toBe(false);
    const { result } = render();
    act(() => {
      result.current.applyPresenceOp(op({ kind: 'laser', points }), PEER.id, PEER.name);
      result.current.applyPresenceOp(cursorOp(1, 2), PEER.id, PEER.name);
      runFrame();
    });
    expect(result.current.peers[0]!.laser?.points).toEqual(points);
    expect(result.current.peers[0]!.cursor).toEqual({ x: 1, y: 2 });
  });

  it('is presence, not an edit, and tracks sanitized peer location ops', () => {
    const loc = {
      kind: 'location',
      url: '/learn/problems/two-sum',
      title: 'Two Sum',
      surface: 'problem',
      section: 'editor',
    };
    expect(isEditOp(op(loc))).toBe(false);
    const { result } = render();
    act(() => {
      result.current.applyPresenceOp(op(loc), PEER.id, PEER.name);
      result.current.applyPresenceOp(
        op({ kind: 'location', url: 'https://evil.example', title: 'Bad', surface: 'problem' }),
        PEER.id,
        PEER.name,
      );
      runFrame();
    });
    expect(result.current.peers[0]!.location).toMatchObject({
      url: '/learn/problems/two-sum',
      title: 'Two Sum',
      surface: 'problem',
      section: 'editor',
    });
  });
});

describe('usePresenceState outbound pace', () => {
  const tagOf = (call: unknown[]) => (call[0] as Record<string, unknown>)[CANVAS_TAG];

  beforeEach(() => {
    vi.useFakeTimers();
    send.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // The relay drops a peer's frames past 20 a second (burst 40), and kinds
  // throttled one by one added up past it: a pan streamed cursor and view at
  // ~22 a second each, and the overflow could be an editing mark or a summons.
  it('keeps every streamed kind together under the relay budget', () => {
    const { result } = render();
    act(() => {
      for (let t = 0; t < 4000; t += 8) {
        result.current.broadcastCursor(t, t);
        result.current.broadcastViewport({ x: t, y: t, zoom: 1 });
        result.current.broadcastSelection([`n${t}`]);
        vi.advanceTimersByTime(8);
      }
    });
    // 15 a second after a short burst, leaving room for everything else.
    expect(send.mock.calls.length).toBeLessThanOrEqual(8 + 4 * 15 + 1);
    const kinds = new Set(send.mock.calls.map(tagOf));
    expect(kinds).toEqual(new Set(['cursor', 'viewport', 'selection']));
  });

  it('always sends where the cursor, the view and the chat line stopped', () => {
    const { result } = render();
    act(() => {
      result.current.broadcastCursor(1, 1);
      result.current.broadcastCursor(2, 2);
      result.current.broadcastCursor(3, 3);
      result.current.broadcastChat('hel');
      result.current.broadcastChat('hello');
    });
    expect(send).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(send.mock.calls.map((call) => call[0])).toEqual([
      { [CANVAS_TAG]: 'cursor', x: 1, y: 1 },
      { [CANVAS_TAG]: 'cursor', x: 3, y: 3 },
      { [CANVAS_TAG]: 'chat', text: 'hello' },
    ]);
  });

  it('thins a long laser trail, keeping its newest point', () => {
    const { result } = render();
    const points = Array.from({ length: 200 }, (_, i) => ({ x: i, y: i, t: i }));
    act(() => result.current.broadcastLaser(points));
    const sent = (send.mock.calls[0]![0] as { points: { x: number }[] }).points;
    expect(sent.length).toBeLessThanOrEqual(48);
    expect(sent[0]!.x).toBe(0);
    expect(sent[sent.length - 1]!.x).toBe(199);
  });

  it('drops what had not gone out when the room is left', () => {
    const { result, rerender } = renderHook(
      ({ collaborating }: { collaborating: boolean }) =>
        usePresenceState({
          players: PLAYERS,
          spectators: NO_SPECTATORS,
          selfId: 'me',
          isCollaborating: collaborating,
          send,
          onDragActivity,
        }),
      { initialProps: { collaborating: true } },
    );
    act(() => {
      result.current.broadcastCursor(1, 1);
      result.current.broadcastCursor(2, 2);
    });
    rerender({ collaborating: false });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(send).toHaveBeenCalledTimes(1);
  });
});
