import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Peer } from '@/surfaces/collaboration/realtime';
import {
  CANVAS_TAG,
  PRESENCE_MS,
  peerColor,
  type CanvasOp,
  type PeerLocationPayload,
  type PeerWire,
} from '../protocol/collabProtocol';
import {
  cleanCursorChat,
  cleanPeerLocation,
  cleanPeerWire,
  cleanReactionEmoji,
  safeCoord,
  thinTrail,
} from './presenceSanitizers';
import type { CanvasPing, CanvasReaction, PeerPresence, PeerSelection } from './collabTypes';
import {
  MAX_PINGS,
  patchPeer,
  samePeerSelections,
  type PresencePatch,
} from './presencePatchHelpers';
import {
  CURSOR_CHAT_IDLE_MS,
  EDITING_STALE_MS,
  MAX_REACTIONS,
  REACTION_MS,
  applyInboundPresenceOp,
} from './presenceOpHandler';

export { cleanPeerWire };

/** Outbound reactions per second, under the relay's per-peer budget. */
const REACTION_GAP_MS = 120;
const PRESENCE_RATE_PER_S = 15;
const PRESENCE_BURST = 8;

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
  const [summonedBy, setSummonedBy] = useState<string | null>(null);
  const summonedByRef = useRef(summonedBy);
  summonedByRef.current = summonedBy;
  const rosterRef = useRef({ players, spectators });
  rosterRef.current = { players, spectators };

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
      applyInboundPresenceOp(op, fromId, name, {
        rosterRef,
        colorForRef,
        summonedByRef,
        pendingPeersRef,
        peerMapRef,
        queuePeerPatch,
        setSummonedBy,
        setFollowId,
        setReactions,
        setPings,
      });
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

  useEffect(() => {
    if (!isCollaborating) {
      resetPresence();
      return;
    }
    const live = new Set([...players, ...spectators].map((p) => p.id));
    for (const id of pendingPeersRef.current.keys()) {
      if (!live.has(id) || id === selfId) pendingPeersRef.current.delete(id);
    }
    setFollowId((cur) => (cur && !live.has(cur) ? null : cur));
    setSummonedBy((cur) => (cur && !live.has(cur) ? null : cur));
    setPeerMap((m) => {
      let pruned = false;
      const next: Record<string, PeerPresence> = {};
      for (const [id, p] of Object.entries(m)) {
        if (live.has(id) && id !== selfId) next[id] = p;
        else pruned = true;
      }
      return pruned ? next : m;
    });
  }, [players, spectators, isCollaborating, selfId, resetPresence]);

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

  const sendRef = useRef(send);
  sendRef.current = send;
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
  const paced = useCallback(
    (kind: string, op: CanvasOp) => {
      queuedOut.current.set(kind, op);
      if (!paceTimer.current) sendPaced();
    },
    [sendPaced],
  );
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
      if (!safeCoord(x) || !safeCoord(y)) return;
      const now = Date.now();
      const pingId = `ping-${now}-${Math.random().toString(36).slice(2, 6)}`;
      send({ [CANVAS_TAG]: 'ping', id: pingId, x, y, ...(text ? { text } : {}) });
      const { players: curPlayers, spectators: curSpectators } = rosterRef.current;
      const myName =
        curPlayers.find((p) => p.id === selfId)?.name ??
        curSpectators.find((p) => p.id === selfId)?.name ??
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
        createdAt: now,
      };
      setPings((prev) =>
        [...prev.filter((p) => now - p.createdAt < 3500), localPing].slice(-MAX_PINGS),
      );
    },
    [send, selfId],
  );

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
      if (!safeCoord(x) || !safeCoord(y)) return;
      const clean = cleanReactionEmoji(emoji);
      const now = Date.now();
      if (!clean || now - lastReactionAt.current < REACTION_GAP_MS) return;
      lastReactionAt.current = now;
      send({ [CANVAS_TAG]: 'react', emoji: clean, x, y });
      const { players: curPlayers, spectators: curSpectators } = rosterRef.current;
      const myName =
        curPlayers.find((p) => p.id === selfId)?.name ??
        curSpectators.find((p) => p.id === selfId)?.name ??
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
    [send, selfId],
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

  const broadcastLocation = useCallback(
    (loc: PeerLocationPayload) => {
      const clean = cleanPeerLocation(loc);
      if (!clean) return;
      paced('location', { [CANVAS_TAG]: 'location', ...clean });
    },
    [paced],
  );

  const peers = useMemo(() => Object.values(peerMap), [peerMap]);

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
      broadcastLocation,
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
      broadcastLocation,
    ],
  );
}
