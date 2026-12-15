/**
 * Board-game collaboration hooks — the same room infrastructure as the rest
 * of the arcade (Go WebSocket relay, host = seat 0) wired for the canvas
 * board games. Every board game syncs its moves through a scoped relay
 * channel; solo play (no room / alone in a room) degrades gracefully.
 */

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useArcadeStrings } from '../locale';
import { useGameRoom, type Peer } from '../realtime';

type GnFrame = { __gn: string; m: unknown };

function isGnFrame(value: unknown): value is GnFrame {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as GnFrame).__gn === 'string' &&
    'm' in (value as GnFrame)
  );
}

/**
 * Typed move channel scoped per game (like the arena's useGameChannel).
 * The handler is ref-held so games close over fresh state without
 * re-subscribing; returns a send() that relays to everyone else in the room.
 */
export function useGameNightChannel<M>(
  scope: string,
  onMessage: (msg: M, fromId: string) => void,
): (msg: M) => void {
  const { send, subscribe } = useGameRoom();
  const handlerRef = useRef(onMessage);
  handlerRef.current = onMessage;
  useEffect(
    () =>
      subscribe((data, fromId) => {
        if (isGnFrame(data) && data.__gn === scope) handlerRef.current(data.m as M, fromId);
      }),
    [scope, subscribe],
  );
  return useCallback((msg: M) => send({ __gn: scope, m: msg }), [scope, send]);
}

export interface Seat {
  /** True once the socket is open AND a friend is in the room. */
  connected: boolean;
  /** Socket open but still alone. */
  waiting: boolean;
  /** My seat index: 0 = host, 1 = guest, null = spectator/offline. */
  mySeat: 0 | 1 | null;
  isHost: boolean;
  /** Display names for seats 0 and 1 ("You" for your own), in the arcade's language. */
  seatName: (seat: 0 | 1) => string;
  self: Peer | null;
  players: Peer[];
}

/** Who am I in this room? Solo play returns connected=false and mySeat=null. */
export function useSeat(): Seat {
  const { connected, waiting, self, players } = useGameRoom();
  const t = useArcadeStrings().puzzle;
  return useMemo(() => {
    const mySeat: 0 | 1 | null =
      self && players[0]?.id === self.id ? 0 : self && players[1]?.id === self.id ? 1 : null;
    const seatName = (seat: 0 | 1): string => {
      const peer = players[seat];
      if (!peer) return t.player(seat + 1);
      if (self && peer.id === self.id) return t.you;
      return peer.name || t.player(seat + 1);
    };
    return {
      connected: connected && !waiting,
      waiting,
      mySeat,
      isHost: mySeat === 0,
      seatName,
      self,
      players,
    };
  }, [connected, waiting, self, players, t]);
}
