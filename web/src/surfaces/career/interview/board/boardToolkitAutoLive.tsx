/**
 * One live board, one live toolkit. The session tools run on their own
 * realtime room, so without this bridge a shared board's tools would sit in
 * "Solo" until the host pressed Go live on the rail and every teammate then
 * pressed Join. While the board is live it does that for them:
 *
 * - the board's host goes live as soon as a tool is pinned to the board's
 *   rail for everyone (and comes back to its own session after a reload);
 * - everyone else joins the session the rail advertises (or, on an older
 *   board, a tool card), while whoever put it up is still on the board.
 *
 * Going live goes through `startToolkitRoom`, the tab's one room start, so
 * the rail's "Show everyone" (which pins for everyone and goes live itself)
 * never opens a second room.
 *
 * A person who leaves the toolkit session on purpose is not pulled back in for
 * that board room. Candidates in an interview are never brought in (the
 * interviewer's toolkit holds notes and panel scores): the stage passes
 * `enabled={false}` for them.
 */
import { safeSession } from '@/lib/persistence/safeStorage';
import { useEffect, useRef } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { useGameRoom } from '@/surfaces/collaboration/realtime';
import { readPlayerName } from '../planning-poker/playerName';
import { TOOLKIT_CAPACITY } from '../toolkit/toolkitRoom';
import {
  claimToolkitJoin,
  isToolkitRoomStarting,
  readRememberedRoom,
  startToolkitRoom,
} from '../toolkit/useToolkitSession';
import { useAdvertisedToolkitSession, useToolsOnBoard } from './ideaToolCards';
import { advertiserOnBoard, followsBoardHost, useRailSnapshot } from './boardToolRail';

const LEFT_KEY = 'lp-toolkit-auto-left';
function leftRooms(): Set<string> {
  const raw = safeSession.getItem(LEFT_KEY);
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : []);
  } catch {
    return new Set();
  }
}

function rememberLeft(boardRoom: string): void {
  const rooms = leftRooms();
  rooms.add(boardRoom);
  safeSession.setItem(LEFT_KEY, JSON.stringify([...rooms].slice(-20)));
}

/** Mount inside both the board's collab provider and the toolkit's room scope. */
export function BoardToolkitAutoLive({
  enabled,
  followBoard = false,
}: {
  enabled: boolean;
  /**
   * The tools go live with the board itself (a problem's study canvas), not
   * only once one is pinned for everyone.
   */
  followBoard?: boolean;
}): null {
  const runtime = useAppRuntime();
  const collab = useCanvasCollabOptional();
  const { status, room, connect } = useGameRoom();
  const cardTools = useToolsOnBoard();
  const cardAdvertised = useAdvertisedToolkitSession();
  const rail = useRailSnapshot();
  const advertised = rail.shared.session ?? cardAdvertised;
  const sharedTools = (rail.sharedLayer ? rail.shared.pins.length : 0) + cardTools.size;
  const boardRoom = collab?.isCollaborating ? collab.room : null;
  const isBoardHost = !!collab?.isHost;
  const selfId = collab?.self?.id ?? '';
  const selfName = collab?.self?.name ?? '';
  const attempted = useRef<Set<string>>(new Set());
  // Still out of every room when the new room's code comes back.
  const idle = useRef(true);
  useEffect(() => {
    idle.current = status === 'idle' && !room;
  }, [status, room]);

  // Leaving the toolkit by hand (open → idle) opts this board room out.
  // A failed connect clears the code from `attempted` so a retry can proceed.
  const lastStatus = useRef(status);
  useEffect(() => {
    if (lastStatus.current === 'open' && status === 'idle' && boardRoom) rememberLeft(boardRoom);
    if ((status === 'error' || status === 'closed' || status === 'full') && room) {
      attempted.current.delete(room);
    }
    lastStatus.current = status;
  }, [status, boardRoom, room]);

  useEffect(() => {
    if (!enabled || !boardRoom || status !== 'idle' || room) return;
    if (leftRooms().has(boardRoom)) return;
    const name = readPlayerName() || selfName || 'Guest';
    const join = (code: string) => {
      if (attempted.current.has(code) || !claimToolkitJoin(code, runtime)) return;
      attempted.current.add(code);
      idle.current = false;
      connect(code, name, { capacity: TOOLKIT_CAPACITY });
    };
    // A host comes back to its own session; anyone else joins it — but only
    // one put up by someone on this board now (a stale code would make the
    // joiner the host of an empty room). A stale one left by a host who
    // closed their tab is no session: the board's host starts a fresh one,
    // and the rail replaces the stale code with it.
    const peers = [...(collab?.players ?? []), ...(collab?.spectators ?? [])];
    // Only a session the board's host (or this viewer) put up pulls people in.
    // `by` is not signed: one in this viewer's own name counts only when it is
    // the room this tab was live in (a reload), never a code someone else wrote.
    if (
      advertised &&
      advertiserOnBoard(advertised, selfId, peers) &&
      followsBoardHost(advertised.by, selfId, peers) &&
      (advertised.by !== selfId || advertised.code === readRememberedRoom())
    ) {
      join(advertised.code);
      return;
    }
    if (!isBoardHost || (sharedTools === 0 && !followBoard) || isToolkitRoomStarting(runtime))
      return;
    void startToolkitRoom(connect, name, () => idle.current, runtime).catch(() => undefined);
  }, [
    enabled,
    boardRoom,
    status,
    room,
    advertised,
    isBoardHost,
    sharedTools,
    selfId,
    selfName,
    connect,
    collab?.players,
    collab?.spectators,
    followBoard,
    runtime,
  ]);

  return null;
}
