import type { Peer, Role } from '@/surfaces/collaboration/realtime';
import {
  DEFAULT_INTERVIEW_SETTINGS,
  type InterviewSettings,
  type SessionMeta,
} from '@/lib/session/types';
import type { SubDocKind } from './subdocProtocol';
import { yjsCanvasGraphEnabled } from '../yjs/yjsConfig';

export interface SubDocPermissionContext {
  role: Role | null;
  session: SessionMeta;
  isCollaborating: boolean;
}

function guestInterviewSettings(session: SessionMeta): InterviewSettings {
  return session.interview ?? DEFAULT_INTERVIEW_SETTINGS;
}

export function canEditSubDoc(ctx: SubDocPermissionContext, kind: SubDocKind): boolean {
  if (!ctx.isCollaborating) return true;
  if (ctx.role === 'host') return true;
  if (ctx.role === 'spectator') return false;
  if (ctx.session.kind === 'solo') return true;
  // A locked board (host toggle, broadcast via the envelope) makes guests
  // view-only, in an interview or a collab room.
  if (ctx.session.interviewRuntime?.locked) return false;
  if (kind === 'collab-code') return guestInterviewSettings(ctx.session).guestCanEditCode !== false;
  // Whiteboard and shared notes follow the board: guests edit them, with Edit
  // or Comment access alike, until the host locks it. A session saved with the
  // old board-edit setting off (view-only guests) reads as Comment, so they are
  // editable there too.
  return true;
}

/** Role an inbound relay op is judged as; spectator is the deny role. */
export type SubDocSenderRole = 'host' | 'guest' | 'spectator';

/**
 * Resolve an inbound sender's role from the live rosters. Spectators are not on
 * the player roster, so a players-only lookup with a 'guest' fallback handed
 * every unknown sender — a watcher, a peer that already left, a forged id — an
 * editing role. Anything we cannot positively seat is denied.
 */
/**
 * A seated non-host: the hub names seat 1 `guest` and seats 2+ `player`, and
 * the interview chrome treats every seated candidate alike (as the sub-doc
 * gate already does below).
 */
export function isCandidateRole(role: string | null | undefined): boolean {
  return role === 'guest' || role === 'player';
}

export function resolveSubDocSenderRole(
  fromId: string,
  rosters: { players: readonly Peer[]; spectators: readonly Peer[] },
): SubDocSenderRole {
  if (rosters.spectators.some((p) => p.id === fromId)) return 'spectator';
  const seated = rosters.players.find((p) => p.id === fromId);
  if (!seated) return 'spectator';
  if (seated.role === 'host') return 'host';
  if (seated.role === 'spectator') return 'spectator';
  return 'guest';
}

export interface CanvasMovePolicyOptions {
  /**
   * Whether the shared graph has a two-way transport (Yjs). Defaults to the
   * live env flag; pass `true` to evaluate the host's settings alone.
   */
  graphSync?: boolean;
}

/**
 * Whether this client may mutate the shared graph (move, add, delete, connect).
 *
 * Guests only ever get this on the Yjs transport. On the relay-only fallback
 * (no `VITE_HOCUSPOCUS_URL`) the host publishes the whole graph and folds in
 * nothing but comment intents, so a guest's move would snap back on the next
 * publish; guests are view-only plus comments there whatever the toggle says.
 */
export function canMoveCanvasNodes(
  ctx: SubDocPermissionContext,
  { graphSync = yjsCanvasGraphEnabled() }: CanvasMovePolicyOptions = {},
): boolean {
  if (!ctx.isCollaborating) return true;
  if (ctx.role === 'host') return true;
  if (ctx.role === 'spectator') return false;
  if (!graphSync) return false;
  // Guests (interview or freeform collab): default deny unless explicitly enabled.
  if (ctx.session.interviewRuntime?.locked) return false;
  return guestInterviewSettings(ctx.session).guestCanMoveNodes === true;
}
