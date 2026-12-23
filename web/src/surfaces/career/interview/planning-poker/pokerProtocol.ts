/**
 * Planning Poker relay protocol — a commit-then-reveal scheme.
 *
 * The room socket only ever *broadcasts* relay frames to every member, so a
 * naive "send my value to the host" frame would leak everyone's estimate to any
 * peer with a network inspector — defeating the whole point of hidden voting.
 * Instead:
 *
 *   voting:  a voter sends `lock` / `unlock` — NO value on the wire. The host
 *            tracks who has locked and publishes only `votedIds`.
 *   reveal:  the host broadcasts `collect`; every locked voter replies with
 *            `reveal { face }` addressed to the host alone (`to: 'host'`), so a
 *            value never crosses the room before the host publishes the fold.
 *   resync:  after a host reload (which loses the in-memory lock set), the host
 *            broadcasts `resync`; locked voters re-send `lock` so `votedIds`
 *            heals instead of claiming voters whose state was lost.
 *
 * Frames are scoped with a `__poker` discriminator so they never collide with
 * hub (`__hub`), board-game (`__gn`) or arcade (`__arcade`) frames.
 */
import { useCallback, useEffect, useRef } from 'react';
import { useGameRoom, type RelayOptions } from '@/surfaces/collaboration/realtime';
import type { VoteConfidence } from './logic';

export type PokerFrame =
  // voter → room (host acts): I locked / retracted a vote (value withheld)
  | { __poker: 'lock'; round: number }
  | { __poker: 'unlock'; round: number }
  // host → room: rebuild the lock set / ask everyone to reveal their value
  | { __poker: 'resync'; round: number }
  | { __poker: 'collect'; round: number }
  // voter → room (only in response to `collect`): my value, now that voting is over
  | {
      __poker: 'reveal';
      round: number;
      face: string;
      confidence?: VoteConfidence | undefined;
      note?: string | undefined;
    }
  // host → room: nudge unvoted participants
  | { __poker: 'nudge'; round: number; fromName?: string | undefined }
  // host → room: revote outliers
  | { __poker: 'revote_outliers'; round: number; outlierPeerIds: string[] };

function parsePokerFrame(value: unknown): PokerFrame | null {
  if (typeof value !== 'object' || value === null) return null;
  const kind = (value as { __poker?: unknown }).__poker;
  const round = (value as { round?: unknown }).round;
  if (typeof round !== 'number' || !Number.isFinite(round)) return null;
  if (kind === 'lock' || kind === 'unlock' || kind === 'resync' || kind === 'collect') {
    return { __poker: kind, round };
  }
  if (kind === 'reveal') {
    const face = (value as { face?: unknown }).face;
    if (typeof face !== 'string' || !face) return null;
    const confidence = (value as { confidence?: unknown }).confidence;
    const note = (value as { note?: unknown }).note;
    return {
      __poker: 'reveal',
      round,
      face,
      ...(confidence === 'high' || confidence === 'med' || confidence === 'low'
        ? { confidence }
        : {}),
      ...(typeof note === 'string' && note ? { note: note.slice(0, 200) } : {}),
    };
  }
  if (kind === 'nudge') {
    const fromName = (value as { fromName?: unknown }).fromName;
    return {
      __poker: 'nudge',
      round,
      ...(typeof fromName === 'string' && fromName ? { fromName } : {}),
    };
  }
  if (kind === 'revote_outliers') {
    const ids = (value as { outlierPeerIds?: unknown }).outlierPeerIds;
    return {
      __poker: 'revote_outliers',
      round,
      outlierPeerIds: Array.isArray(ids)
        ? ids.filter((x): x is string => typeof x === 'string')
        : [],
    };
  }
  return null;
}

export type PokerFrameHandler = (frame: PokerFrame, fromId: string) => void;

export type PokerFrameSender = (frame: PokerFrame, options?: RelayOptions) => void;

/** Subscribe to `__poker` relay frames and get a sender. Handler is ref-held. */
export function usePokerFrames(onFrame?: PokerFrameHandler): PokerFrameSender {
  const { send, subscribe } = useGameRoom();
  const handlerRef = useRef(onFrame);
  handlerRef.current = onFrame;

  useEffect(
    () =>
      subscribe((data, fromId) => {
        const frame = parsePokerFrame(data);
        if (frame) handlerRef.current?.(frame, fromId);
      }),
    [subscribe],
  );

  return useCallback<PokerFrameSender>((frame, options) => send(frame, options), [send]);
}
