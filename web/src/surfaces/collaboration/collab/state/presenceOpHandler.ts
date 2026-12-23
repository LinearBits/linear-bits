import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { Peer } from '@/surfaces/collaboration/realtime';
import { CANVAS_TAG, type CanvasOp, type PingOp, type ReactOp } from '../protocol/collabProtocol';
import { resolveSubDocSenderRole } from '../protocol/subdocPermissions';
import type { CanvasPing, CanvasReaction, PeerPresence } from './collabTypes';
import { MAX_DRAGS, MAX_PINGS, isSafeDragKey, type PresencePatch } from './presencePatchHelpers';
import {
  cleanCursorChat,
  cleanPeerLocation,
  cleanPeerWire,
  cleanReactionEmoji,
  finite,
  safeCoord,
  safeZoom,
  thinTrail,
} from './presenceSanitizers';

export const REACTION_MS = 2400;
export const CURSOR_CHAT_IDLE_MS = 12_000;
export const EDITING_STALE_MS = 25_000;
export const MAX_REACTIONS = 40;
const MAX_SELECTION = 500;

export function applyInboundPresenceOp(
  op: CanvasOp,
  fromId: string,
  name: string,
  {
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
  }: {
    rosterRef: MutableRefObject<{ players: Peer[]; spectators: Peer[] }>;
    colorForRef: MutableRefObject<(id: string) => string>;
    summonedByRef: MutableRefObject<string | null>;
    pendingPeersRef: MutableRefObject<Map<string, PeerPresence>>;
    peerMapRef: MutableRefObject<Record<string, PeerPresence>>;
    queuePeerPatch: (fromId: string, name: string, patch: PresencePatch) => void;
    setSummonedBy: Dispatch<SetStateAction<string | null>>;
    setFollowId: Dispatch<SetStateAction<string | null>>;
    setReactions: Dispatch<SetStateAction<CanvasReaction[]>>;
    setPings: Dispatch<SetStateAction<CanvasPing[]>>;
  },
) {
  switch (op[CANVAS_TAG]) {
    case 'presence-request':
      return;
    case 'cursor':
      if (!safeCoord(op.x) || !safeCoord(op.y)) break;
      queuePeerPatch(fromId, name, { cursor: { x: op.x, y: op.y } });
      break;
    case 'selection': {
      if (!Array.isArray(op.ids)) break;
      const ids = (op.ids as unknown[])
        .filter((id): id is string => typeof id === 'string')
        .slice(0, MAX_SELECTION);
      queuePeerPatch(fromId, name, { selection: ids });
      break;
    }
    case 'viewport': {
      if (!safeCoord(op.x) || !safeCoord(op.y) || !safeZoom(op.zoom)) break;
      const sized =
        finite(op.w) && finite(op.h) && op.w > 0 && op.h > 0 && op.w <= 1e5 && op.h <= 1e5;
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
      if (!emoji || !safeCoord(reactOp.x) || !safeCoord(reactOp.y)) break;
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
      if (
        typeof op.id !== 'string' ||
        !isSafeDragKey(op.id) ||
        !safeCoord(op.x) ||
        !safeCoord(op.y)
      )
        break;
      const prev = pendingPeersRef.current.get(fromId) ?? peerMapRef.current[fromId];
      const nextDrags: PeerPresence['drags'] = { ...prev?.drags };
      delete nextDrags[op.id];
      const keys = Object.keys(nextDrags);
      if (keys.length >= MAX_DRAGS) {
        for (const oldKey of keys.slice(0, keys.length - MAX_DRAGS + 1)) {
          delete nextDrags[oldKey];
        }
      }
      nextDrags[op.id] = { x: op.x, y: op.y, at: Date.now() };
      queuePeerPatch(fromId, name, { drags: nextDrags });
      break;
    }
    case 'connect': {
      queuePeerPatch(fromId, name, { connecting: cleanPeerWire(op.wire) });
      break;
    }
    case 'location': {
      const loc = cleanPeerLocation(op);
      if (!loc) break;
      queuePeerPatch(fromId, name, { location: { ...loc, at: Date.now() } });
      break;
    }
    case 'laser': {
      const raw = Array.isArray((op as { points?: unknown }).points)
        ? (op as { points: { x: number; y: number; t: number }[] }).points
        : [];
      const points = thinTrail(
        raw.filter((p) => p && safeCoord(p.x) && safeCoord(p.y) && finite(p.t)),
      );
      queuePeerPatch(fromId, name, {
        laser: points.length ? { points, at: Date.now() } : undefined,
      });
      break;
    }
    case 'ping': {
      const pingOp = op as PingOp;
      if (!safeCoord(pingOp.x) || !safeCoord(pingOp.y)) break;
      const text = cleanCursorChat(pingOp.text)?.trim();
      const rawId =
        typeof pingOp.id === 'string' && pingOp.id && pingOp.id.length <= 64
          ? pingOp.id
          : `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const pingId = `${fromId}:${rawId}`;
      const now = Date.now();
      const newPing: CanvasPing = {
        id: pingId,
        peerId: fromId,
        name,
        color: colorForRef.current(fromId),
        x: pingOp.x,
        y: pingOp.y,
        ...(text ? { text } : {}),
        createdAt: now,
      };
      setPings((prev) =>
        [...prev.filter((p) => now - p.createdAt < 3500 && p.id !== pingId), newPing].slice(
          -MAX_PINGS,
        ),
      );
      break;
    }
  }
}
