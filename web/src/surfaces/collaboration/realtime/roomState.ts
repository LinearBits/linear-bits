import { defaultSession, isSessionMeta, type SessionMeta } from '@/lib/session/types';
import { isCanvasDoc, type CanvasDoc } from '@/lib/canvas/canvasDocTypes';
import type { SubDocSnapshot } from '@/lib/session/subdocProtocol';

const ROOM_STATE_V = 1 as const;

/**
 * Host-authoritative room blob. Canvas collab publishes `session` + `canvas` +
 * optional `subDocs` for panel interiors (whiteboard, shared editor).
 */
export interface RoomSharedEnvelope {
  v: typeof ROOM_STATE_V;
  session: SessionMeta;
  canvas?: CanvasDoc;
  subDocs?: Record<string, SubDocSnapshot>;
  game?: unknown;
}

export function isRoomEnvelope(value: unknown): value is RoomSharedEnvelope {
  const e = value as Partial<RoomSharedEnvelope> | null;
  return !!e && e.v === ROOM_STATE_V && isSessionMeta(e.session);
}

export function extractCanvasDoc(value: unknown): CanvasDoc | null {
  if (!isRoomEnvelope(value)) return null;
  const doc = value.canvas;
  return doc && isCanvasDoc(doc) ? doc : null;
}

export function extractSubDocs(value: unknown): Record<string, SubDocSnapshot> {
  if (isRoomEnvelope(value) && value.subDocs && typeof value.subDocs === 'object') {
    return value.subDocs;
  }
  return {};
}

export function extractSessionMeta(value: unknown): SessionMeta {
  if (isRoomEnvelope(value)) return value.session;
  return defaultSession('solo');
}

/**
 * Session metadata as it may be broadcast to the room.
 *
 * `guestToken` is the interview invite capability the collab-token endpoint
 * authorizes against — relaying it to every peer would hand the token to anyone
 * who reached the room, which is exactly what that gate exists to prevent.
 * `sessionId` stays: it names the session, it does not grant access to it.
 */
export function publicSessionMeta(session: SessionMeta): SessionMeta {
  if (session.guestToken === undefined) return session;
  const { guestToken: _guestToken, ...rest } = session;
  return rest;
}

/** General builder — attach whichever content channels ride the relay envelope. */
export function buildRoomEnvelope(
  session: SessionMeta,
  content: { canvas?: CanvasDoc; subDocs?: Record<string, SubDocSnapshot> } = {},
): RoomSharedEnvelope {
  const env: RoomSharedEnvelope = { v: ROOM_STATE_V, session: publicSessionMeta(session) };
  if (content.canvas) env.canvas = content.canvas;
  if (content.subDocs && Object.keys(content.subDocs).length > 0) env.subDocs = content.subDocs;
  return env;
}

export function buildCanvasRoomState(
  session: SessionMeta,
  canvas: CanvasDoc,
  subDocs?: Record<string, SubDocSnapshot>,
): RoomSharedEnvelope {
  return buildRoomEnvelope(session, {
    canvas,
    ...(subDocs !== undefined ? { subDocs } : {}),
  });
}

/** Session + interview metadata only — canvas/subDocs live in Yjs when transport is on. */
export function buildSessionRoomState(session: SessionMeta): RoomSharedEnvelope {
  return { v: ROOM_STATE_V, session: publicSessionMeta(session) };
}
