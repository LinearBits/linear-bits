/**
 * Hub presence protocol — live cursors, tap pings and game suggestions,
 * relayed to everyone in the room over the existing game-room WebSocket.
 * Frames are scoped with a `__hub` discriminator so they never collide with
 * per-game channels (`useGameChannel`, `__gn`, `__arcade`).
 */
import { useCallback, useEffect, useRef } from 'react';
import { avatarHue } from '../../design/components/Avatar';
import { useGameRoom } from '../net/useGameRoom';

/** Stable identity color for a peer's cursor, ping, and name chip. */
export function hubPeerColor(peerId: string): string {
  return `hsl(${avatarHue(peerId)} 72% 44%)`;
}

/** A peer browsing a game card in their swipe deck. */
export interface HubWatcher {
  readonly id: string;
  readonly name: string;
  readonly color: string;
}

/** Who is browsing which card (everyone but you), from the latest `focus` frame per peer. */
export function groupWatchersByGame(
  focusByPeer: ReadonlyMap<string, string>,
  selfId: string | undefined,
  names: ReadonlyMap<string, string>,
): Record<string, HubWatcher[]> {
  const out: Record<string, HubWatcher[]> = {};
  for (const [peerId, gameId] of focusByPeer) {
    if (peerId === selfId) continue;
    (out[gameId] ??= []).push({
      id: peerId,
      name: names.get(peerId) ?? 'Player',
      color: hubPeerColor(peerId),
    });
  }
  return out;
}

export type HubFrame =
  | { __hub: 'cursor'; x: number; y: number }
  | { __hub: 'ping'; x: number; y: number }
  | { __hub: 'suggest'; game: string }
  /** "I'm looking at this card" — deck browsers appear on peers' maps/cards. */
  | { __hub: 'focus'; game: string | null };

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Parse an inbound relay frame; returns null for anything not hub-scoped. */
export function parseHubFrame(value: unknown): HubFrame | null {
  if (typeof value !== 'object' || value === null) return null;
  const kind = (value as { __hub?: unknown }).__hub;
  if (kind === 'cursor' || kind === 'ping') {
    const { x, y } = value as { x?: unknown; y?: unknown };
    if (!isFiniteNumber(x) || !isFiniteNumber(y)) return null;
    return { __hub: kind, x, y };
  }
  if (kind === 'suggest') {
    const game = (value as { game?: unknown }).game;
    if (typeof game !== 'string' || !game) return null;
    return { __hub: 'suggest', game };
  }
  if (kind === 'focus') {
    const game = (value as { game?: unknown }).game;
    if (game !== null && typeof game !== 'string') return null;
    return { __hub: 'focus', game: game === '' ? null : game };
  }
  return null;
}

type HubFrameHandler = (frame: HubFrame, fromId: string) => void;

/**
 * Subscribe to hub frames from peers and get a `send` for your own. The
 * handler is ref-held so callers can close over fresh state freely.
 */
export function useHubFrames(onFrame?: HubFrameHandler): (frame: HubFrame) => void {
  const { send, subscribe } = useGameRoom();
  const handlerRef = useRef(onFrame);
  handlerRef.current = onFrame;

  useEffect(
    () =>
      subscribe((data, fromId) => {
        const frame = parseHubFrame(data);
        if (frame) handlerRef.current?.(frame, fromId);
      }),
    [subscribe],
  );

  return useCallback((frame: HubFrame) => send(frame), [send]);
}

export const CURSOR_SEND_INTERVAL_MS = 60;
/** Peer cursors older than this are dropped from the canvas. */
export const CURSOR_STALE_MS = 4000;

/**
 * Wrap a frame sender with a trailing-edge throttle for cursor spam. Leading
 * frame goes out immediately; the newest position always lands within one
 * interval. Pure factory so it's unit-testable with a fake clock.
 */
export function makeCursorThrottle(
  sendFrame: (frame: HubFrame) => void,
  now: () => number = () => performance.now(),
  schedule: (fn: () => void, ms: number) => ReturnType<typeof setTimeout> = setTimeout,
): { send: (x: number, y: number) => void; cancel: () => void } {
  let lastSent = -Infinity;
  let pending: { x: number; y: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    timer = null;
    if (!pending) return;
    lastSent = now();
    sendFrame({ __hub: 'cursor', x: pending.x, y: pending.y });
    pending = null;
  };

  return {
    send(x: number, y: number) {
      const elapsed = now() - lastSent;
      if (elapsed >= CURSOR_SEND_INTERVAL_MS) {
        lastSent = now();
        sendFrame({ __hub: 'cursor', x, y });
        return;
      }
      pending = { x, y };
      if (timer === null) timer = schedule(flush, CURSOR_SEND_INTERVAL_MS - elapsed);
    },
    cancel() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      pending = null;
    },
  };
}
