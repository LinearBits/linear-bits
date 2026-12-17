/**
 * Wire contract for real-time canvas collaboration.
 *
 * Everything rides the shared room relay (learning-hub/src/shell/realtime). Two
 * kinds of traffic share one channel, distinguished by a `__canvas` tag so the
 * arcade's own `__arcade` room messages and any game moves never collide:
 *
 *  - EPHEMERAL presence (cursors, selections, viewports, live drags) is peer
 *    broadcast over `relay` frames — lossy and safe to drop.
 *  - The shared DOCUMENT (nodes, edges, comments) is host-authoritative: the
 *    host mirrors it into the room's persisted `state` (replayed to late
 *    joiners); non-hosts send node-granular {@link EditOp}s the host folds in.
 *
 * This file is pure types + guards — no React, no transport. The document
 * mechanics live in {@link ./canvasDoc}.
 */
import type { Edge } from '@xyflow/react';
import type { PanelFlowNode, PanelNodeData } from '@/lib/canvas/panelFlowTypes';
import type { CanvasComment, CanvasCommentReply, CanvasDoc } from '@/lib/canvas/canvasDocTypes';

export type { CanvasComment, CanvasCommentReply, CanvasDoc };

/** Discriminator every collaboration message carries. */
export const CANVAS_TAG = '__canvas' as const;

/**
 * How often a pane samples the pointer for its cursor broadcast. What reaches
 * the relay is paced again, across every presence kind, by `usePresenceState`.
 */
export const PRESENCE_MS = 45;

// ---- Ephemeral presence -----------------------------------------------------

/** Live cursor position, in flow coordinates. */
interface CursorOp {
  [CANVAS_TAG]: 'cursor';
  x: number;
  y: number;
}
/** The node ids a peer currently has selected. */
interface SelectionOp {
  [CANVAS_TAG]: 'selection';
  ids: string[];
}
/**
 * A peer's viewport, so followers can mirror it. `w`/`h` (the visible world
 * size) let others draw where it looks on their minimap; older clients omit them.
 */
interface ViewportOp {
  [CANVAS_TAG]: 'viewport';
  x: number;
  y: number;
  zoom: number;
  w?: number | undefined;
  h?: number | undefined;
  /** The board page it is on; older clients omit it (their first page). */
  page?: string | undefined;
}
/** A node being dragged live — high frequency, dropped for its owner's peers. */
interface DragOp {
  [CANVAS_TAG]: 'drag';
  id: string;
  x: number;
  y: number;
}
/** Ask everyone to re-announce (sent by late joiners). */
interface PresenceRequestOp {
  [CANVAS_TAG]: 'presence-request';
}

/** A live radar ping pulse at flow coordinates. */
export interface PingOp {
  [CANVAS_TAG]: 'ping';
  id?: string | undefined;
  x: number;
  y: number;
  text?: string | undefined;
}

/** Cursor chat: a short line shown beside the sender's cursor; '' clears it. */
interface ChatOp {
  [CANVAS_TAG]: 'chat';
  text: string;
}

/** An emoji reaction that floats up from a world point. */
export interface ReactOp {
  [CANVAS_TAG]: 'react';
  emoji: string;
  x: number;
  y: number;
}

/** The card the sender is typing in, or null once it stops (a soft lock for others). */
interface EditingOp {
  [CANVAS_TAG]: 'editing';
  id: string | null;
}

/** Spotlight: ask everyone to follow the sender's view; `on: false` lets them go. */
interface SummonOp {
  [CANVAS_TAG]: 'summon';
  on: boolean;
}

/** Laser pointer trail: points along the stroke in world coordinates. */
interface LaserOp {
  [CANVAS_TAG]: 'laser';
  points: { x: number; y: number; t: number }[];
}

/** A wire being dragged out, in flow coordinates; `valid` is null off any port. */
export interface PeerWire {
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  valid: boolean | null;
}

/** The wire the sender is dragging out right now; `null` once it ends. */
interface ConnectOp {
  [CANVAS_TAG]: 'connect';
  wire: PeerWire | null;
}

/** Active route/surface location for cross-surface peer follow and presence. */
export interface PeerLocationPayload {
  url: string;
  title: string;
  surface: string;
  section?: string;
  itemId?: string;
}

interface LocationOp extends PeerLocationPayload {
  [CANVAS_TAG]: 'location';
}

/** Longest cursor-chat line. */
export const CURSOR_CHAT_MAX = 120;

type PresenceOp =
  | CursorOp
  | SelectionOp
  | ViewportOp
  | DragOp
  | PresenceRequestOp
  | PingOp
  | ChatOp
  | ReactOp
  | EditingOp
  | SummonOp
  | LaserOp
  | ConnectOp
  | LocationOp;

// ---- Document edits (optimistic intents non-hosts send the host) ------------

interface NodeAddOp {
  [CANVAS_TAG]: 'node-add';
  node: PanelFlowNode;
  edges?: Edge[];
}
interface NodeRemoveOp {
  [CANVAS_TAG]: 'node-remove';
  id: string;
}
interface NodeMoveOp {
  [CANVAS_TAG]: 'node-move';
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  parentId?: string;
}
interface NodePatchOp {
  [CANVAS_TAG]: 'node-patch';
  id: string;
  data: Partial<PanelNodeData>;
}
interface EdgeAddOp {
  [CANVAS_TAG]: 'edge-add';
  edge: Edge;
}
interface EdgeRemoveOp {
  [CANVAS_TAG]: 'edge-remove';
  id: string;
}
interface CommentAddOp {
  [CANVAS_TAG]: 'comment-add';
  comment: CanvasComment;
}
interface CommentReplyOp {
  [CANVAS_TAG]: 'comment-reply';
  id: string;
  reply: CanvasCommentReply;
}
interface CommentResolveOp {
  [CANVAS_TAG]: 'comment-resolve';
  id: string;
  resolved: boolean;
}
interface CommentRemoveOp {
  [CANVAS_TAG]: 'comment-remove';
  id: string;
}

export type EditOp =
  | NodeAddOp
  | NodeRemoveOp
  | NodeMoveOp
  | NodePatchOp
  | EdgeAddOp
  | EdgeRemoveOp
  | CommentAddOp
  | CommentReplyOp
  | CommentResolveOp
  | CommentRemoveOp;

export type CanvasOp = PresenceOp | EditOp;

/**
 * Structural edits change the document; presence never does. The relay hub
 * keeps the same presence list (`backend/realtime/hub/viewonly.go`
 * `canvasPresenceKinds`): a kind missing there is charged and gated as an edit.
 */
export function isEditOp(op: CanvasOp): op is EditOp {
  switch (op[CANVAS_TAG]) {
    case 'cursor':
    case 'selection':
    case 'viewport':
    case 'drag':
    case 'presence-request':
    case 'ping':
    case 'chat':
    case 'react':
    case 'editing':
    case 'summon':
    case 'laser':
    case 'connect':
    case 'location':
      return false;
    default:
      return true;
  }
}

/** Comment intents the host folds into local comment state on the relay path. */
export function isCommentEditOp(op: EditOp): boolean {
  switch (op[CANVAS_TAG]) {
    case 'comment-add':
    case 'comment-reply':
    case 'comment-resolve':
    case 'comment-remove':
      return true;
    default:
      return false;
  }
}

/** Narrow an unknown relay payload to a canvas message. */
export function isCanvasOp(value: unknown): value is CanvasOp {
  return (
    !!value &&
    typeof value === 'object' &&
    typeof (value as Record<string, unknown>)[CANVAS_TAG] === 'string'
  );
}

/**
 * Stable, high-contrast palette for peer identity (cursor, selection halo,
 * roster dot). Assigned by a peer's position in the sorted roster so colors are
 * consistent across clients without any negotiation.
 */
const PEER_COLORS = [
  '#e5484d', // red
  '#0090ff', // blue
  '#30a46c', // green
  '#f76b15', // orange
  '#8e4ec6', // purple
  '#e93d82', // pink
  '#ffb224', // amber
  '#00a2c7', // cyan
] as const;

export function peerColor(peerId: string, index: number): string {
  if (index >= 0) return PEER_COLORS[index % PEER_COLORS.length] ?? PEER_COLORS[0]!;
  // Fallback: hash the id when roster order is unavailable.
  let h = 0;
  for (let i = 0; i < peerId.length; i++) h = (h * 31 + peerId.charCodeAt(i)) | 0;
  return PEER_COLORS[Math.abs(h) % PEER_COLORS.length] ?? PEER_COLORS[0]!;
}
