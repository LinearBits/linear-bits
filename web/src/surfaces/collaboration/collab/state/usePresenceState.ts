import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Peer } from '@/surfaces/collaboration/realtime';
import {
  CANVAS_TAG,
  CURSOR_CHAT_MAX,
  PRESENCE_MS,
  peerColor,
  type CanvasOp,
  type PeerWire,
  type PingOp,
  type ReactOp,
} from '../protocol/collabProtocol';
import { resolveSubDocSenderRole } from '../protocol/subdocPermissions';
import type { CanvasPing, CanvasReaction, PeerPresence, PeerSelection } from './collabTypes';

/** How long a reaction floats before it is dropped. */
const REACTION_MS = 2400;
/** Cursor chat that has not changed for this long is closed for everyone. */
const CURSOR_CHAT_IDLE_MS = 12_000;
/** An editing mark not refreshed for this long is stale (the sender went away). */
const EDITING_STALE_MS = 25_000;
const MAX_REACTIONS = 40;
/** Node ids one selection frame may highlight. */
const MAX_SELECTION = 500;
/** Outbound reactions per second, under the relay's per-peer budget. */
const REACTION_GAP_MS = 120;
/**
 * One outbound budget for all streamed presence (cursor, view, drag, laser,
 * selection, cursor chat): a frame at most every `PRESENCE_MS`, ~15 a second
 * sustained. The relay drops every frame a peer sends past 20 a second (burst
 * 40) — editing marks, summons and the host's session envelope too — and kinds
 * throttled one by one added up past that whenever two moved at once (panning
 * moves the cursor and the view).
 */
const PRESENCE_RATE_PER_S = 15;
const PRESENCE_BURST = 8;
/** Points of a laser trail sent or drawn; a fast pointer reports far more. */
const LASER_MAX_POINTS = 48;

const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** One grapheme-ish emoji token, never markup or a sentence. */
function cleanReactionEmoji(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 16 || /[<>&"'\s]/.test(trimmed)) return null;
  return trimmed;
}

function cleanCursorChat(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\x00-\x1F\x7F]/g, ' ').slice(0, CURSOR_CHAT_MAX);
}

/** Flow coordinates a peer may draw a wire to: finite and on any sane board. */
const WIRE_COORD_MAX = 1e7;
const wireCoord = (v: unknown): v is number => finite(v) && Math.abs(v) <= WIRE_COORD_MAX;

/** A peer's in-progress wire, or undefined (ended, or malformed). */
export function cleanPeerWire(value: unknown): (PeerWire & { at: number }) | undefined {
  const w = value as Partial<PeerWire> | null;
  if (!w || typeof w !== 'object') return undefined;
  if (!wireCoord(w.fx) || !wireCoord(w.fy) || !wireCoord(w.tx) || !wireCoord(w.ty)) {
    return undefined;
  }
  const valid = typeof w.valid === 'boolean' ? w.valid : null;
  return { fx: w.fx, fy: w.fy, tx: w.tx, ty: w.ty, valid, at: Date.now() };
}

/** At most `max` points of a trail, spread along it, the newest always kept. */
function thinTrail<T>(points: readonly T[], max = LASER_MAX_POINTS): T[] {
  if (points.length <= max) return [...points];
  const step = (points.length - 1) / (max - 1);
  const out: T[] = [];
  for (let i = 0; i < max - 1; i++) out.push(points[Math.round(i * step)]!);
  out.push(points[points.length - 1]!);
  return out;
}

/** A presence update; `undefined` on an optional field clears it. */
type PresencePatch = { [K in keyof PeerPresence]?: PeerPresence[K] | undefined };

function patchPeer(
  prev: PeerPresence | undefined,
  id: string,
  name: string,
  color: string,
  patch: PresencePatch,
): PeerPresence {
  const base: PeerPresence = {
    id,
    name,
    color,
    selection: prev?.selection ?? [],
    drags: prev?.drags ?? {},
    lastSeen: Date.now(),
  };
  if (prev?.cursor) base.cursor = prev.cursor;
  if (prev?.viewport) base.viewport = prev.viewport;
  if (prev?.chat) base.chat = prev.chat;
  if (prev?.editing) base.editing = prev.editing;
  if (prev?.summoning) base.summoning = prev.summoning;
  if (prev?.laser) base.laser = prev.laser;
  if (prev?.connecting) base.connecting = prev.connecting;
  // Patches only ever carry the optional fields, so the required ones stay set.
  const next = { ...base, ...patch, lastSeen: Date.now() } as PeerPresence;
  for (const key of [
    'cursor',
    'viewport',
    'chat',
    'editing',
    'summoning',
    'laser',
    'connecting',
  ] as const) {
    if (key in patch && patch[key] === undefined) delete next[key];
  }
  return next;
}

function samePeerSelections(prev: PeerSelection[], peers: PeerPresence[]): boolean {
  if (prev.length !== peers.length) return false;
  for (let i = 0; i < peers.length; i++) {
    const p = peers[i];
    const s = prev[i];
    if (!p || !s || s.id !== p.id || s.name !== p.name || s.color !== p.color) return false;
    if (s.selection.length !== p.selection.length) return false;
    for (let j = 0; j < p.selection.length; j++) {
      if (s.selection[j] !== p.selection[j]) return false;
    }
  }
  return true;
}

interface PresenceOptions {
  players: Peer[];
  spectators: Peer[];
  selfId: string | undefined;
  isCollaborating: boolean;
  send: (op: CanvasOp) => void;
  /** Guest-side activity signal fired alongside drag broadcasts. */
  onDragActivity: (nodeId: string) => void;
}

/**
 * Remote cursor/selection/viewport/drag presence: inbound application, staleness
 * pruning, and the paced outbound broadcasters.
 */
export function usePresenceState({
  players,
  spectators,
  selfId,
  isCollaborating,
  send,
  onDragActivity,
}: PresenceOptions) {
  const [peerMap, setPeerMap] = useState<Record<string, PeerPresence>>({});
  const [pings, setPings] = useState<CanvasPing[]>([]);
  const [reactions, setReactions] = useState<CanvasReaction[]>([]);
  const [followId, setFollowId] = useState<string | null>(null);
  // Whose spotlight pulled this screen along: their "off" lets it go, and a
  // follow the viewer chose themselves is never undone by someone else's off.
  const [summonedBy, setSummonedBy] = useState<string | null>(null);
  const summonedByRef = useRef(summonedBy);
  summonedByRef.current = summonedBy;
  // Read by the inbound handler, which keeps its identity across roster changes.
  const rosterRef = useRef({ players, spectators });
  rosterRef.current = { players, spectators };

  // Roster order → stable peer color assignment shared across clients.
  const colorForRef = useRef<(id: string) => string>(() => peerColor('', -1));
  const colorOrderRef = useRef<{ players: Peer[]; index: Map<string, number> } | null>(null);
  colorForRef.current = (id: string) => {
    let cache = colorOrderRef.current;
    if (!cache || cache.players !== players) {
      const order = [...players].sort((a, b) => a.id.localeCompare(b.id));
      cache = { players, index: new Map(order.map((p, i) => [p.id, i])) };
      colorOrderRef.current = cache;
    }
    return peerColor(id, cache.index.get(id) ?? -1);
  };
  const colorFor = useCallback((id: string) => colorForRef.current(id), []);

  /**
   * Inbound presence is coalesced to one state write per animation frame.
   *
   * The outbound pace limits what we *broadcast*, not what we receive, so every
   * arriving cursor op used to replace `peerMap` on its own — a new `peers`
   * array, a new `presence` memo, a new `CanvasCollabApi` value, and therefore a
   * re-render of every `useCanvasCollab()` consumer, including CanvasStage's
   * ~800-line render body. Two peers moving cursors meant ~45 full re-renders a
   * second. Cursor/selection/viewport are last-write-wins and drags merge into
   * the accumulated peer, so a frame's worth of ops collapses to one write with
   * no loss.
   */
  const peerMapRef = useRef(peerMap);
  peerMapRef.current = peerMap;
  const pendingPeersRef = useRef(new Map<string, PeerPresence>());
  const flushFrameRef = useRef<number | null>(null);

  const flushPresence = useCallback(() => {
    flushFrameRef.current = null;
    const pending = pendingPeersRef.current;
    if (pending.size === 0) return;
    const batch = Object.fromEntries(pending);
    pending.clear();
    setPeerMap((m) => {
      const next = { ...m, ...batch };
      // Keep the mirror current here, not just on the next render: ops that
      // arrive between this flush and React re-rendering would otherwise build
      // their patch on the pre-flush peer and drop the drags we just applied.
      peerMapRef.current = next;
      return next;
    });
  }, []);

  const queuePeerPatch = useCallback(
    (fromId: string, name: string, patch: PresencePatch) => {
      const pending = pendingPeersRef.current;
      const base = pending.get(fromId) ?? peerMapRef.current[fromId];
      pending.set(fromId, patchPeer(base, fromId, name, colorForRef.current(fromId), patch));
      if (flushFrameRef.current === null) {
        flushFrameRef.current =
          typeof requestAnimationFrame === 'function'
            ? requestAnimationFrame(flushPresence)
            : (setTimeout(flushPresence, 16) as unknown as number);
      }
    },
    [flushPresence],
  );

  const cancelPendingPresence = useCallback(() => {
    if (flushFrameRef.current !== null) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(flushFrameRef.current);
      else clearTimeout(flushFrameRef.current);
      flushFrameRef.current = null;
    }
    pendingPeersRef.current.clear();
  }, []);

  useEffect(() => cancelPendingPresence, [cancelPendingPresence]);

  const applyPresenceOp = useCallback(
    (op: CanvasOp, fromId: string, name: string) => {
      switch (op[CANVAS_TAG]) {
        case 'presence-request':
          return; // answered by the broadcasters below via their own effects
        case 'cursor':
          if (!finite(op.x) || !finite(op.y)) break;
          queuePeerPatch(fromId, name, { cursor: { x: op.x, y: op.y } });
          break;
        case 'selection': {
          // Rendered as `selection.map(...)` by every halo layer: a peer frame
          // carrying anything but a list of ids crashed each viewer's board.
          if (!Array.isArray(op.ids)) break;
          const ids = (op.ids as unknown[])
            .filter((id): id is string => typeof id === 'string')
            .slice(0, MAX_SELECTION);
          queuePeerPatch(fromId, name, { selection: ids });
          break;
        }
        case 'viewport': {
          if (!finite(op.x) || !finite(op.y) || !finite(op.zoom) || op.zoom <= 0) break;
          const sized = finite(op.w) && finite(op.h) && op.w > 0 && op.h > 0;
          const page =
            typeof op.page === 'string' && op.page && op.page.length <= 64 ? op.page : undefined;
          queuePeerPatch(fromId, name, {
            viewport: {
              x: op.x,
              y: op.y,
              zoom: op.zoom,
              ...(sized ? { w: op.w!, h: op.h! } : {}),
              ...(page ? { page } : {}),
            },
          });
          break;
        }
        case 'chat': {
          const text = cleanCursorChat(op.text);
          if (text === null) break;
          queuePeerPatch(fromId, name, {
            chat: text.trim() ? { text, at: Date.now() } : undefined,
          });
          break;
        }
        case 'editing': {
          const id = typeof op.id === 'string' && op.id.length <= 128 ? op.id : null;
          queuePeerPatch(fromId, name, { editing: id ? { id, at: Date.now() } : undefined });
          break;
        }
        case 'summon': {
          if (typeof op.on !== 'boolean') break;
          // Only the host may pull everyone's screen along: any peer, a
          // spectator included, could otherwise pin every viewer's canvas to
          // its own viewport. The hub drops anyone else's too.
          if (op.on && resolveSubDocSenderRole(fromId, rosterRef.current) !== 'host') break;
          queuePeerPatch(fromId, name, { summoning: op.on || undefined });
          if (op.on) {
            setSummonedBy(fromId);
            setFollowId(fromId);
          } else if (summonedByRef.current === fromId) {
            setSummonedBy(null);
            setFollowId((current) => (current === fromId ? null : current));
          }
          break;
        }
        case 'react': {
          const reactOp = op as ReactOp;
          const emoji = cleanReactionEmoji(reactOp.emoji);
          if (!emoji || !finite(reactOp.x) || !finite(reactOp.y)) break;
          const now = Date.now();
          const reaction: CanvasReaction = {
            id: `react-${fromId}-${now}-${Math.random().toString(36).slice(2, 6)}`,
            peerId: fromId,
            name,
            color: colorForRef.current(fromId),
            emoji,
            x: reactOp.x,
            y: reactOp.y,
            createdAt: now,
          };
          setReactions((prev) =>
            [...prev.filter((item) => now - item.createdAt < REACTION_MS), reaction].slice(
              -MAX_REACTIONS,
            ),
          );
          break;
        }
        case 'drag': {
          if (typeof op.id !== 'string' || !finite(op.x) || !finite(op.y)) break;
          const prev = pendingPeersRef.current.get(fromId) ?? peerMapRef.current[fromId];
          queuePeerPatch(fromId, name, {
            drags: { ...(prev?.drags ?? {}), [op.id]: { x: op.x, y: op.y, at: Date.now() } },
          });
          break;
        }
        case 'connect': {
          queuePeerPatch(fromId, name, { connecting: cleanPeerWire(op.wire) });
          break;
        }
        case 'laser': {
          const raw = Array.isArray((op as { points?: unknown }).points)
            ? (op as { points: { x: number; y: number; t: number }[] }).points
            : [];
          const points = thinTrail(
            raw.filter((p) => p && finite(p.x) && finite(p.y) && finite(p.t)),
          );
          queuePeerPatch(fromId, name, {
            laser: points.length ? { points, at: Date.now() } : undefined,
          });
          break;
        }
        case 'ping': {
          const pingOp = op as PingOp;
          if (!finite(pingOp.x) || !finite(pingOp.y)) break;
          // `text` is rendered as a React child: an object there threw for
          // every viewer of the room, so only a short plain string is kept.
          const text = cleanCursorChat(pingOp.text)?.trim();
          const pingId =
            typeof pingOp.id === 'string' && pingOp.id && pingOp.id.length <= 64
              ? pingOp.id
              : `ping-${fromId}-${Date.now()}`;
          const newPing: CanvasPing = {
            id: pingId,
            peerId: fromId,
            name,
            color: colorForRef.current(fromId),
            x: pingOp.x,
            y: pingOp.y,
            ...(text ? { text } : {}),
            createdAt: Date.now(),
          };
          setPings((prev) => [...prev.filter((p) => Date.now() - p.createdAt < 3500), newPing]);
          break;
        }
      }
    },
    [queuePeerPatch],
  );

  const resetPresence = useCallback(() => {
    cancelPendingPresence();
    setPeerMap({});
    setPings([]);
    setReactions([]);
    setFollowId(null);
    setSummonedBy(null);
  }, [cancelPendingPresence]);

  // Prune presence for peers who left; clear all when we disconnect. Spectator
  // events are a trigger too: a watcher's ops ride the relay, and its leaving
  // does not give `players` a new identity.
  useEffect(() => {
    if (!isCollaborating) {
      resetPresence();
      return;
    }
    // Spectators broadcast presence too; built from players alone, every
    // join/leave/role change pruned their cursors until their next op.
    const live = new Set([...players, ...spectators].map((p) => p.id));
    // Drop queued patches for peers who left, or the next frame's flush would
    // put them straight back.
    for (const id of pendingPeersRef.current.keys()) {
      if (!live.has(id) || id === selfId) pendingPeersRef.current.delete(id);
    }
    // A follow target who left has no roster row to unfollow from; a reload
    // with the same session id would yank the viewport again.
    setFollowId((cur) => (cur && !live.has(cur) ? null : cur));
    setSummonedBy((cur) => (cur && !live.has(cur) ? null : cur));
    setPeerMap((m) => {
      let pruned = false;
      const next: Record<string, PeerPresence> = {};
      for (const [id, p] of Object.entries(m)) {
        if (live.has(id) && id !== selfId) next[id] = p;
        else pruned = true;
      }
      // Most roster events remove no one: keep the map, so presence readers do not re-render.
      return pruned ? next : m;
    });
  }, [players, spectators, isCollaborating, selfId, resetPresence]);

  // Prune stale drag ghosts while collaborating (idle when tab hidden).
  useEffect(() => {
    if (!isCollaborating) return;
    const iv = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const now = Date.now();
      const dragCutoff = now - 500;
      setPeerMap((m) => {
        let changed = false;
        const next: Record<string, PeerPresence> = {};
        for (const [id, original] of Object.entries(m)) {
          let p = original;
          // A quiet cursor chat or an editing mark nobody refreshed has gone stale.
          if (p.chat && now - p.chat.at > CURSOR_CHAT_IDLE_MS) {
            p = { ...p };
            delete p.chat;
            changed = true;
          }
          if (p.editing && now - p.editing.at > EDITING_STALE_MS) {
            p = { ...p };
            delete p.editing;
            changed = true;
          }
          if (p.laser && now - p.laser.at > 2000) {
            p = { ...p };
            delete p.laser;
            changed = true;
          }
          if (p.connecting && now - p.connecting.at > 5000) {
            p = { ...p };
            delete p.connecting;
            changed = true;
          }
          const dragKeys = Object.keys(p.drags);
          if (dragKeys.length === 0) {
            next[id] = p;
            continue;
          }
          let dragChanged = false;
          const keptDrags: typeof p.drags = {};
          for (let i = 0; i < dragKeys.length; i++) {
            const key = dragKeys[i]!;
            const d = p.drags[key]!;
            if (d.at >= dragCutoff) {
              keptDrags[key] = d;
            } else {
              dragChanged = true;
            }
          }
          if (dragChanged) {
            changed = true;
            next[id] = { ...p, drags: keptDrags };
          } else {
            next[id] = p;
          }
        }
        return changed ? next : m;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [isCollaborating]);

  // Prune finished reactions & expired radar pings.
  const hasReactions = reactions.length > 0;
  useEffect(() => {
    if (!hasReactions) return;
    const iv = setInterval(() => {
      const cutoff = Date.now() - REACTION_MS;
      setReactions((prev) =>
        prev.some((item) => item.createdAt < cutoff)
          ? prev.filter((item) => item.createdAt >= cutoff)
          : prev,
      );
    }, 400);
    return () => clearInterval(iv);
  }, [hasReactions]);
  const hasPings = pings.length > 0;
  useEffect(() => {
    if (!hasPings) return;
    const iv = setInterval(() => {
      const cutoff = Date.now() - 3500;
      setPings((prev) =>
        prev.some((p) => p.createdAt < cutoff) ? prev.filter((p) => p.createdAt >= cutoff) : prev,
      );
    }, 500);
    return () => clearInterval(iv);
  }, [hasPings]);

  // ---- outbound presence (one paced slot for every streamed kind) ----
  const sendRef = useRef(send);
  sendRef.current = send;
  /** The newest op of each kind waiting to go, longest-waiting first. */
  const queuedOut = useRef(new Map<string, CanvasOp>());
  const pace = useRef({ tokens: PRESENCE_BURST, refilledAt: 0, sentAt: -Infinity });
  const paceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendPaced = useCallback(() => {
    paceTimer.current = null;
    const queue = queuedOut.current;
    if (!queue.size) return;
    const now = Date.now();
    const state = pace.current;
    state.tokens = Math.min(
      PRESENCE_BURST,
      state.tokens + ((now - state.refilledAt) * PRESENCE_RATE_PER_S) / 1000,
    );
    state.refilledAt = now;
    const wait = Math.max(
      state.sentAt + PRESENCE_MS - now,
      state.tokens >= 1 ? 0 : Math.ceil(((1 - state.tokens) * 1000) / PRESENCE_RATE_PER_S),
    );
    if (wait > 0) {
      paceTimer.current = setTimeout(sendPaced, wait);
      return;
    }
    const [kind, op] = queue.entries().next().value!;
    queue.delete(kind);
    state.tokens -= 1;
    state.sentAt = now;
    sendRef.current(op);
    if (queue.size) paceTimer.current = setTimeout(sendPaced, PRESENCE_MS);
  }, []);
  /**
   * Last write wins per kind, and the last one always goes out: a throttle
   * that only dropped left peers on a cursor, view or chat line short of
   * where it stopped. A kind that just went rejoins the back of the line.
   */
  const paced = useCallback(
    (kind: string, op: CanvasOp) => {
      queuedOut.current.set(kind, op);
      if (!paceTimer.current) sendPaced();
    },
    [sendPaced],
  );
  // Leaving the room drops what had not gone out: it belongs to that room.
  useEffect(() => {
    if (isCollaborating) return;
    queuedOut.current.clear();
    if (paceTimer.current) clearTimeout(paceTimer.current);
    paceTimer.current = null;
  }, [isCollaborating]);
  useEffect(
    () => () => {
      if (paceTimer.current) clearTimeout(paceTimer.current);
      paceTimer.current = null;
    },
    [],
  );

  const broadcastCursor = useCallback(
    (x: number, y: number) => paced('cursor', { [CANVAS_TAG]: 'cursor', x, y }),
    [paced],
  );
  // A marquee re-selects on every pointer move.
  const broadcastSelection = useCallback(
    (ids: string[]) => paced('selection', { [CANVAS_TAG]: 'selection', ids }),
    [paced],
  );
  const broadcastViewport = useCallback(
    (v: { x: number; y: number; zoom: number }) =>
      paced('viewport', { [CANVAS_TAG]: 'viewport', ...v }),
    [paced],
  );
  const broadcastDrag = useCallback(
    (id: string, x: number, y: number) => {
      paced('drag', { [CANVAS_TAG]: 'drag', id, x, y });
      onDragActivity(id);
    },
    [paced, onDragActivity],
  );

  const broadcastPing = useCallback(
    (x: number, y: number, text?: string) => {
      const pingId = `ping-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      send({ [CANVAS_TAG]: 'ping', id: pingId, x, y, ...(text ? { text } : {}) });
      const myName =
        players.find((p) => p.id === selfId)?.name ??
        spectators.find((p) => p.id === selfId)?.name ??
        'You';
      const myColor = colorForRef.current(selfId ?? '');
      const localPing: CanvasPing = {
        id: pingId,
        peerId: selfId ?? 'me',
        name: myName,
        color: myColor,
        x,
        y,
        ...(text ? { text } : {}),
        createdAt: Date.now(),
      };
      setPings((prev) => [...prev.filter((p) => Date.now() - p.createdAt < 3500), localPing]);
    },
    [send, players, spectators, selfId],
  );

  // Sent as it is typed: the pace keeps a fast typist under the relay's budget.
  const broadcastChat = useCallback(
    (text: string) => {
      const clean = cleanCursorChat(text) ?? '';
      paced('chat', { [CANVAS_TAG]: 'chat', text: clean });
    },
    [paced],
  );

  const lastReactionAt = useRef(0);
  const broadcastReaction = useCallback(
    (emoji: string, x: number, y: number) => {
      const clean = cleanReactionEmoji(emoji);
      const now = Date.now();
      if (!clean || now - lastReactionAt.current < REACTION_GAP_MS) return;
      lastReactionAt.current = now;
      send({ [CANVAS_TAG]: 'react', emoji: clean, x, y });
      const myName =
        players.find((p) => p.id === selfId)?.name ??
        spectators.find((p) => p.id === selfId)?.name ??
        'You';
      const own: CanvasReaction = {
        id: `react-self-${now}`,
        peerId: selfId ?? 'me',
        name: myName,
        color: colorForRef.current(selfId ?? ''),
        emoji: clean,
        x,
        y,
        createdAt: now,
      };
      setReactions((prev) =>
        [...prev.filter((item) => now - item.createdAt < REACTION_MS), own].slice(-MAX_REACTIONS),
      );
    },
    [send, players, spectators, selfId],
  );

  const broadcastEditing = useCallback(
    (id: string | null) => send({ [CANVAS_TAG]: 'editing', id }),
    [send],
  );

  const broadcastSummon = useCallback(
    (on: boolean) => send({ [CANVAS_TAG]: 'summon', on }),
    [send],
  );

  const broadcastLaser = useCallback(
    (points: { x: number; y: number; t: number }[]) =>
      paced('laser', { [CANVAS_TAG]: 'laser', points: thinTrail(points) }),
    [paced],
  );

  const broadcastConnecting = useCallback(
    (wire: PeerWire | null) => paced('connect', { [CANVAS_TAG]: 'connect', wire }),
    [paced],
  );

  const peers = useMemo(() => Object.values(peerMap), [peerMap]);

  // Same array until a selection, name or color changes: cursor, viewport and
  // drag flushes must not wake the readers of every panel header.
  const peerSelectionsRef = useRef<PeerSelection[]>([]);
  const peerSelections = useMemo(() => {
    if (samePeerSelections(peerSelectionsRef.current, peers)) {
      return peerSelectionsRef.current;
    }
    const next = peers.map(({ id, name, color, selection }) => ({
      id,
      name,
      color,
      selection,
    }));
    peerSelectionsRef.current = next;
    return next;
  }, [peers]);

  // Memoized so the provider's context value stays referentially stable.
  return useMemo(
    () => ({
      peers,
      pings,
      reactions,
      summonedBy,
      peerSelections,
      followId,
      setFollowId,
      colorFor,
      applyPresenceOp,
      resetPresence,
      broadcastCursor,
      broadcastSelection,
      broadcastViewport,
      broadcastDrag,
      broadcastPing,
      broadcastChat,
      broadcastReaction,
      broadcastEditing,
      broadcastSummon,
      broadcastLaser,
      broadcastConnecting,
    }),
    [
      peers,
      pings,
      reactions,
      summonedBy,
      peerSelections,
      followId,
      colorFor,
      applyPresenceOp,
      resetPresence,
      broadcastCursor,
      broadcastSelection,
      broadcastViewport,
      broadcastDrag,
      broadcastPing,
      broadcastChat,
      broadcastReaction,
      broadcastEditing,
      broadcastSummon,
      broadcastLaser,
      broadcastConnecting,
    ],
  );
}
