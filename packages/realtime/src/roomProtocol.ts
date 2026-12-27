import { makePlayerId } from './server';
import { isPlayerRole, type Peer, type Role } from './protocol';

export type RoomStatus = 'idle' | 'connecting' | 'open' | 'closed' | 'error' | 'full';

export type RelayHandler = (data: unknown, fromId: string) => void;
export type StateHandler = (state: unknown) => void;
export type SeatRequest = 'player' | 'spectator';
export type ConnectTarget = Readonly<{
  room: string;
  name: string;
  pid: string;
  asSpectator: boolean;
  capacity?: number;
  membersOnly?: boolean;
}>;

export interface RelayOptions {
  /** Deliver to the room's host only. */
  to?: 'host' | undefined;
}

const MAX_PENDING_RELAY = 50;
const MAX_PENDING_RELAY_BYTES = 4 * 1024 * 1024;
// Match Go hub limits: relay payloads <= 256 KiB; owned room state <= 1 MiB (minus framing headroom).
const MAX_RELAY_FRAME_BYTES = 256 * 1024;
const MAX_STATE_FRAME_BYTES = 1024 * 1024 - 4096;
const MAX_SOCKET_BUFFER_BYTES = 4 * 1024 * 1024;
export const JOIN_TIMEOUT_MS = 20_000;
const textEncoder = new TextEncoder();

export function roomFrame(type: 'relay' | 'state', data: unknown, to?: 'host'): string | null {
  let frame: string;
  try {
    frame = JSON.stringify(to ? { t: type, to, d: data } : { t: type, d: data });
  } catch {
    return null;
  }
  const limit = type === 'relay' ? MAX_RELAY_FRAME_BYTES : MAX_STATE_FRAME_BYTES;
  if (typeof frame !== 'string' || frame.length > limit) return null;
  if (frame.length * 3 > limit && textEncoder.encode(frame).byteLength > limit) return null;
  return frame;
}

export function sendBounded(ws: WebSocket, frame: string): boolean {
  if (ws.readyState !== WebSocket.OPEN) return false;
  const remaining = MAX_SOCKET_BUFFER_BYTES - ws.bufferedAmount;
  if (
    remaining <= 0 ||
    (frame.length * 3 > remaining && textEncoder.encode(frame).byteLength > remaining)
  ) {
    ws.close();
    return false;
  }
  ws.send(frame);
  return true;
}

export function detachAndCloseSocket(ws: WebSocket): void {
  ws.onclose = null;
  ws.onmessage = null;
  ws.onopen = null;
  ws.onerror = null;
  ws.close();
}

export function enqueueRelay(queue: string[], frame: string): void {
  queue.push(frame);
  if (queue.length > MAX_PENDING_RELAY) {
    queue.splice(0, queue.length - MAX_PENDING_RELAY);
  }
  let retainedBytes = 0;
  for (let i = queue.length - 1; i >= 0; i--) {
    retainedBytes += queue[i]!.length * 2;
    if (retainedBytes > MAX_PENDING_RELAY_BYTES) {
      queue.splice(0, i + 1);
      break;
    }
  }
}

/** How to join a room: watch instead of play, and how large a new room should be. */
export interface ConnectOptions {
  asSpectator?: boolean | undefined;
  capacity?: number | undefined;
  /** A collaboration board, which the server opens to signed-in accounts only. */
  membersOnly?: boolean | undefined;
}

/** What `error` says when the server refuses a members-only room to a joiner without an account. */
export const SIGN_IN_REQUIRED_ERROR = 'Sign in to join this room.';
export const KICKED_ERROR = 'The host removed you from this room.';
export const ROOM_CLOSED_ERROR = 'The owner closed this board.';
export const THROTTLED_ERROR = 'Some changes were sent too fast and did not reach the room.';
export const FRAME_TOO_LARGE_ERROR = 'That change was too large to send over the room relay.';
/**
 * What `error` says once the automatic reconnects are spent. The room was not
 * left: `room` and the target stay, and `retry` dials it again.
 */
export const CONNECTION_LOST_ERROR = 'Lost connection to the game server.';

export interface GameRoomApi {
  status: RoomStatus;
  room: string | null;
  self: Peer | null;
  /** Everyone holding an active player seat, in seat order (includes you if you play). */
  players: Peer[];
  /** Everyone watching without a seat (includes you if you spectate). */
  spectators: Peer[];
  role: Role | null;
  /** You are watching rather than occupying a player seat. */
  isSpectator: boolean;
  capacity: number;
  playerCount: number;
  spectatorCount: number;
  /** WebSocket is open (joined the room relay). */
  connected: boolean;
  /** Socket open but you are the only player so far. */
  waiting: boolean;
  /** Retrying after a transient drop while we still hold our prior identity — the game view stays up. */
  reconnecting: boolean;
  error: string | null;
  /** Host-authoritative shared state (which game is selected, room mode, etc.). */
  sharedState: unknown;
  /**
   * The room server's clock minus this device's, in ms, from the `now` the
   * server stamps on welcome and state frames; null until one arrives (or
   * from a server that predates it). Add it to `Date.now()` to read the
   * server's time, so an instant one client publishes (a shared timer's end)
   * means the same moment on every device. Stable identity; reads the latest
   * measurement.
   */
  serverClockOffset: () => number | null;
  welcomeEpoch?: number | undefined;

  connect: (room: string, name: string, opts?: ConnectOptions) => void;
  disconnect: () => void;
  /**
   * Send a game move to the room (relayed to every other member). `to: 'host'`
   * delivers it to the host alone (a ballot the room must not see); a server
   * that predates targeted relays ignores it and relays to everyone.
   */
  send: (data: unknown, options?: RelayOptions) => void;
  /**
   * Publish shared room state (survives late joins); updates locally too. Host only server-side.
   * Returns true when the frame was handed to the open socket in this call — a
   * caller about to `disconnect` can rely on it being sent first — and false
   * when it was refused, dropped, or only queued for a reconnect.
   */
  publishState: (state: unknown) => boolean;
  /** Ask to switch between playing and spectating. */
  requestSeat: (want: SeatRequest) => void;
  /** Subscribe to peer relay messages. Returns an unsubscribe fn. */
  subscribe: (fn: RelayHandler) => () => void;
  /** Subscribe to shared-state changes. Returns an unsubscribe fn. */
  subscribeState: (fn: StateHandler) => () => void;
  /** Restart reconnection after the automatic attempts gave up. No-op with no room. */
  retry: () => void;
}

/**
 * Automatic reconnects before the room is declared lost. Five attempts spent the
 * whole budget in ~12s, which a phone changing networks or a relay restart
 * routinely outlasts — and the only recovery left was a full page reload. Only
 * failures seen by a VISIBLE tab spend this budget; a backgrounded tab pauses
 * instead (see retryPausedForHiddenTab), so the ceiling no longer has to also
 * stand in for "stop burning retries nobody is watching".
 */
export const MAX_RECONNECT_ATTEMPTS = 10;

/**
 * How long a welcomed socket must stay up before its reconnect budget resets.
 * Resetting on the welcome itself let two tabs of the same account replace
 * each other forever: each join was counted as a fresh success, so the
 * attempt cap never arrived.
 */
export const RECONNECT_STABLE_MS = 3_000;

export const HIDDEN_RETRY_GRACE_MS = 30_000;

export function retryPausedForHiddenTab(
  hidden: boolean,
  hiddenSince: number | null,
  now = Date.now(),
): boolean {
  return hidden && hiddenSince != null && now - hiddenSince >= HIDDEN_RETRY_GRACE_MS;
}

/** Ceiling on a single wait; past this a slow recovery is indistinguishable from a hang. */
const MAX_RECONNECT_DELAY_MS = 15_000;

/**
 * Exponential backoff with full jitter. Without jitter every peer of a dropped
 * relay retried on the same tick, so the server came back to a stampede that
 * knocked it over again.
 */
export function reconnectDelayMs(attempt: number): number {
  const base = Math.min(500 * 2 ** Math.max(0, attempt - 1), MAX_RECONNECT_DELAY_MS);
  return Math.round(base / 2 + Math.random() * (base / 2));
}

/**
 * One stable pid per room per tab, so a reload of this tab reclaims its seat.
 * Guests are seated by this id. A signed-in account is seated by its profile
 * instead, so two tabs of that account share one seat: the newer connection
 * replaces the older, and the older must not connect again.
 */
const memoryPidCache = new Map<string, string>();

export function clearCachedRoomPids(): void {
  memoryPidCache.clear();
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = sessionStorage.key(i);
      if (key?.startsWith('linear-pad:room-pid:')) {
        sessionStorage.removeItem(key);
      }
    }
  } catch {
    // ignore restricted storage
  }
}

export function reclaimablePid(room: string): string {
  const key = `linear-pad:room-pid:${room}`;
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) {
      memoryPidCache.set(room, existing);
      return existing;
    }
    const pid = makePlayerId();
    sessionStorage.setItem(key, pid);
    memoryPidCache.set(room, pid);
    return pid;
  } catch {
    const cached = memoryPidCache.get(room);
    if (cached) return cached;
    const pid = makePlayerId();
    memoryPidCache.set(room, pid);
    return pid;
  }
}

/**
 * The list without the peer — the same array when the peer was never in it, so a
 * roster event that leaves a list untouched does not give it a new identity.
 */
export function withoutPeer(list: Peer[], id: string): Peer[] {
  return list.some((p) => p.id === id) ? list.filter((p) => p.id !== id) : list;
}

/** Add or replace a peer in the roster, moving it to the list its role implies. */
export function bucketPeer(players: Peer[], spectators: Peer[], peer: Peer): [Peer[], Peer[]] {
  if (isPlayerRole(peer.role)) {
    const nextSpectators = withoutPeer(spectators, peer.id);
    if (players.some((p) => p.id === peer.id)) {
      if (peer.role === 'host' && players[0]?.id !== peer.id) {
        return [[peer, ...withoutPeer(players, peer.id)], nextSpectators];
      }
      return [players.map((p) => (p.id === peer.id ? peer : p)), nextSpectators];
    }
    return [peer.role === 'host' ? [peer, ...players] : [...players, peer], nextSpectators];
  }
  const nextPlayers = withoutPeer(players, peer.id);
  if (spectators.some((p) => p.id === peer.id)) {
    return [nextPlayers, spectators.map((p) => (p.id === peer.id ? peer : p))];
  }
  return [nextPlayers, [...spectators, peer]];
}
