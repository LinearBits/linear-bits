/**
 * Pure document mechanics for canvas collaboration: signatures (to decide when
 * the host republishes), {@link EditOp} appliers and the remote snapshot merge.
 * No React, no transport — every function here is a pure data transform so it
 * is trivially testable and reusable on both sides of the wire.
 */
import type { Edge } from '@xyflow/react';
import type { PanelFlowNode, PanelNodeData } from '@/lib/canvas/panelFlowTypes';
import { applyEdgeAppearance, edgeAppearanceSignature } from '@/lib/canvas/edgeAppearance';
import type { CanvasComment, CanvasCommentReply, EditOp } from './collabProtocol';

/**
 * The `data` fields that are collaborative (shared across peers). Everything
 * else on a node's data — notably `runState` and any panel-interior state — is
 * per-user and preserved locally when a remote update lands.
 */
const COLLAB_DATA_FIELDS = [
  'title',
  'collapsed',
  'accent',
  'locked',
  'style',
  'layoutSlots',
  'slotIndex',
  'layoutHost',
  'dockOrder',
  'dockPreset',
] as const;

const round = (n: number) => Math.round(n);

/**
 * A node as it goes on the wire: without React Flow's per-viewer flags. They
 * say what one client's pointer is doing, and shipped they leaked a writer's
 * selection onto peers' screens and pinned `resizing: true` on every peer —
 * a gesture's last change touches only that flag, which no signature covers.
 */
export function sharedNode(node: PanelFlowNode): PanelFlowNode {
  if (node.selected === undefined && node.dragging === undefined && node.resizing === undefined) {
    return node;
  }
  const { selected: _selected, dragging: _dragging, resizing: _resizing, ...shared } = node;
  return shared as PanelFlowNode;
}

/**
 * An edge as it goes on the wire: without React Flow's per-viewer `selected`.
 * Shipped, one writer's edge selection showed up selected on every peer, and
 * each remote update cleared the edge a viewer had just selected.
 */
export function sharedEdge(edge: Edge): Edge {
  if (edge.selected === undefined) return edge;
  const { selected: _selected, ...shared } = edge;
  return shared as Edge;
}

const EDGE_SELECTION_PREFIX = 'edge:';

/** How a selected edge appears in a peer's broadcast selection list. */
export function peerEdgeSelectionId(edgeId: string): string {
  return `${EDGE_SELECTION_PREFIX}${edgeId}`;
}

/** The edge id behind a selection entry, or null for a node id. */
export function edgeIdFromSelection(id: string): string | null {
  return id.startsWith(EDGE_SELECTION_PREFIX) ? id.slice(EDGE_SELECTION_PREFIX.length) : null;
}

/**
 * Take the room's edges while keeping this viewer's own edge selection, each
 * drawn to its own toolbar overrides (a client from before them restyles the
 * markers and animation from the board settings and writes that back). Remote
 * entries that need no change keep their identity, and when none does the
 * remote array itself comes back.
 */
export function mergeRemoteEdges(local: readonly Edge[], remote: Edge[]): Edge[] {
  const selected = new Set<string>();
  for (const e of local) if (e.selected) selected.add(e.id);
  let changed = false;
  const merged = remote.map((r) => {
    const drawn = applyEdgeAppearance(r);
    const want = selected.has(r.id);
    if (drawn === r && (want ? r.selected === true : r.selected === undefined)) return r;
    changed = true;
    const shared = sharedEdge(drawn);
    return want ? { ...shared, selected: true } : shared;
  });
  return changed ? merged : remote;
}

/** This viewer's own flags, to lay back over a node built from the wire. */
function viewerFlags(node: PanelFlowNode): Partial<PanelFlowNode> {
  return {
    ...(node.selected !== undefined ? { selected: node.selected } : {}),
    ...(node.dragging !== undefined ? { dragging: node.dragging } : {}),
    ...(node.resizing !== undefined ? { resizing: node.resizing } : {}),
  };
}

/**
 * A structural fingerprint of the document. Changes when a peer-visible aspect
 * changes (position, size, appearance, graph shape, comments) but NOT on
 * selection or an in-progress drag — so the host publishes once a drag settles,
 * not every animation frame.
 */
export function docSignature(
  nodes: PanelFlowNode[],
  edges: Edge[],
  comments: CanvasComment[],
): string {
  const n = nodes
    .map((node) => {
      const pos = node.dragging ? 'drag' : `${round(node.position.x)},${round(node.position.y)}`;
      const d = node.data;
      return `${node.id}:${node.parentId ?? ''}:${pos}:${round(node.width ?? 0)}:${round(node.height ?? 0)}:${d.collapsed ? 1 : 0}:${d.accent ?? ''}:${d.locked ? 1 : 0}:${JSON.stringify(d.style ?? '')}:${d.title ?? ''}:${JSON.stringify(d.layoutSlots ?? '')}:${d.slotIndex ?? ''}:${d.layoutHost ? 1 : 0}:${d.dockOrder ?? ''}:${d.dockPreset ?? ''}`;
    })
    .join('|');
  // Ports and the edge toolbar's styling are peer-visible too: without them a
  // reconnect onto another port of the same panel, or a recolour, never shipped.
  const e = edges
    .map(
      (edge) =>
        `${edge.id}>${edge.source}-${edge.target}:${(edge.data as { label?: string })?.label ?? ''}:${edge.sourceHandle ?? ''}:${edge.targetHandle ?? ''}:${edgeAppearanceSignature(edge)}`,
    )
    .join('|');
  const c = commentsSignature(comments);
  return `${n}#${e}#${c}`;
}

/** Fingerprint of the comments layer alone (for locked-guest Yjs writes). */
export function commentsSignature(comments: CanvasComment[]): string {
  return comments
    .map((cm) => {
      const repliesSig = cm.replies.map((r) => `${r.id}:${r.text}`).join('~');
      return `${cm.id}:${cm.resolved ? 1 : 0}:${cm.text}:${repliesSig}:${round(cm.x)},${round(cm.y)}`;
    })
    .join('|');
}

// ---- Ops → state (host folds a peer's op into its canonical document) -------

/** Apply an edit op's node effect, preserving local interior data (`runState`). */
export function applyEditToNodes(op: EditOp, nodes: PanelFlowNode[]): PanelFlowNode[] {
  switch (op.__canvas) {
    case 'node-add':
      if (nodes.some((n) => n.id === op.node.id)) return nodes;
      return [...nodes, op.node];
    case 'node-remove':
      return nodes.filter((n) => n.id !== op.id);
    case 'node-move':
      return nodes.map((n) => {
        if (n.id !== op.id) return n;
        const moved = {
          ...n,
          position: { x: op.x, y: op.y },
          ...(op.width != null ? { width: op.width } : {}),
          ...(op.height != null ? { height: op.height } : {}),
        };
        if (op.parentId === undefined) return moved as PanelFlowNode;
        if (op.parentId) {
          return { ...moved, parentId: op.parentId, extent: 'parent' as const } as PanelFlowNode;
        }
        const { parentId: _p, extent: _e, ...rest } = moved;
        return rest as PanelFlowNode;
      });
    case 'node-patch':
      return nodes.map((n) => (n.id === op.id ? { ...n, data: { ...n.data, ...op.data } } : n));
    default:
      return nodes;
  }
}

export function applyEditToEdges(op: EditOp, edges: Edge[]): Edge[] {
  switch (op.__canvas) {
    case 'node-add':
      return op.edges?.length ? mergeEdges(edges, op.edges) : edges;
    case 'node-remove':
      return edges.filter((e) => e.source !== op.id && e.target !== op.id);
    case 'edge-add':
      return edges.some((e) => e.id === op.edge.id) ? edges : [...edges, op.edge];
    case 'edge-remove':
      return edges.filter((e) => e.id !== op.id);
    default:
      return edges;
  }
}

export function applyEditToComments(op: EditOp, comments: CanvasComment[]): CanvasComment[] {
  switch (op.__canvas) {
    case 'comment-add':
      return comments.some((c) => c.id === op.comment.id) ? comments : [...comments, op.comment];
    case 'comment-reply':
      return comments.map((c) =>
        c.id === op.id && !c.replies.some((r) => r.id === op.reply.id)
          ? { ...c, replies: [...c.replies, op.reply] }
          : c,
      );
    case 'comment-resolve':
      return comments.map((c) => (c.id === op.id ? { ...c, resolved: op.resolved } : c));
    case 'comment-remove':
      return comments.filter((c) => c.id !== op.id);
    default:
      return comments;
  }
}

const isText = (value: unknown): value is string => typeof value === 'string';
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export function isCommentReply(value: unknown): value is CanvasCommentReply {
  const r = value as Partial<CanvasCommentReply> | null;
  return (
    !!r &&
    typeof r === 'object' &&
    isText(r.id) &&
    isText(r.authorId) &&
    isText(r.authorName) &&
    isText(r.text) &&
    isFiniteNumber(r.at)
  );
}

export function isComment(value: unknown): value is CanvasComment {
  const c = value as Partial<CanvasComment> | null;
  return (
    !!c &&
    typeof c === 'object' &&
    isText(c.id) &&
    isText(c.authorId) &&
    isText(c.authorName) &&
    isText(c.text) &&
    isFiniteNumber(c.x) &&
    isFiniteNumber(c.y) &&
    isFiniteNumber(c.at) &&
    typeof c.resolved === 'boolean' &&
    Array.isArray(c.replies) &&
    c.replies.every(isCommentReply)
  );
}

/**
 * Whether the host folds a guest's comment op from `fromId`. A relay frame is
 * untrusted: one without `reply`, or a comment without `replies`, threw in the
 * host's render and took its canvas down. A guest writes as itself, and
 * removes only its own pins (the only remove the UI offers it).
 */
export function guestCommentOpAllowed(
  op: EditOp,
  fromId: string,
  comments: readonly CanvasComment[],
): boolean {
  switch (op.__canvas) {
    case 'comment-add':
      return isComment(op.comment) && op.comment.authorId === fromId;
    case 'comment-reply':
      return isText(op.id) && isCommentReply(op.reply) && op.reply.authorId === fromId;
    case 'comment-resolve':
      return isText(op.id) && typeof op.resolved === 'boolean';
    case 'comment-remove':
      return isText(op.id) && comments.some((c) => c.id === op.id && c.authorId === fromId);
    default:
      return false;
  }
}

function mergeEdges(base: Edge[], add: Edge[]): Edge[] {
  const have = new Set(base.map((e) => e.id));
  return [...base, ...add.filter((e) => !have.has(e.id))];
}

// ---- Remote host snapshot → local state (non-host reconcile) ----------------

/**
 * Reconcile the local node array to the host's authoritative snapshot while
 * (a) preserving each node's local interior state and (b) never yanking a node
 * the local user is actively dragging.
 */
export function mergeRemoteNodes(local: PanelFlowNode[], remote: PanelFlowNode[]): PanelFlowNode[] {
  const localById = new Map(local.map((n) => [n.id, n]));
  return remote.map((r) => {
    const l = localById.get(r.id);
    // Docs written before the wire stripped viewer flags still carry them.
    if (!l) return sharedNode(r);
    if (l.dragging || l.resizing) return l; // owner keeps control until the gesture ends
    // Y.Map hands back the same object for an untouched entry. If the local node
    // is still exactly what we built from it last time, re-merging would give an
    // equal node under a new identity — and re-render that panel's whole body.
    if (mergedByRemote.get(r) === l) return l;
    const merged = {
      ...sharedNode(r),
      ...viewerFlags(l),
      data: { ...r.data, ...preserveLocalData(l.data) },
    } as PanelFlowNode;
    mergedByRemote.set(r, merged);
    return merged;
  });
}

/** Remote node object → the merged node built from it (keyed by object, never id). */
const mergedByRemote = new WeakMap<PanelFlowNode, PanelFlowNode>();

const COLLAB_DATA_FIELD_SET: ReadonlySet<string> = new Set(COLLAB_DATA_FIELDS);

/** Interior fields that stay local when a remote snapshot is merged in. */
function preserveLocalData(data: PanelNodeData): Partial<PanelNodeData> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(data)) {
    if (!COLLAB_DATA_FIELD_SET.has(k)) out[k] = (data as Record<string, unknown>)[k];
  }
  return out as Partial<PanelNodeData>;
}
