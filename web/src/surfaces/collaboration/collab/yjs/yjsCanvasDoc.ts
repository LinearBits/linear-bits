/**
 * Yjs document layout for canvas collaboration.
 *
 * Maps the host-authoritative {@link CanvasDoc} shape onto CRDT structures.
 * Used by shadow dual-write and Hocuspocus transport.
 */
import * as Y from 'yjs';
import type { Edge } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import type { CanvasComment, CanvasCommentReply, CanvasDoc } from '../protocol/collabProtocol';
import { isComment, isCommentReply } from '../protocol/canvasDoc';
import {
  forgetWrittenEntities,
  rememberWrittenEntities,
  sameEntity,
  syncEntities,
  writtenEntities,
} from './yjsEntitySync';
import { pruneYjsSubdocsForNodes } from './yjsSubdocBinding';

const YJS_CANVAS_KEYS = {
  nodes: 'nodes',
  edges: 'edges',
  comments: 'comments',
  commentReplies: 'commentReplies',
  meta: 'meta',
} as const;

/** One reply to a comment thread, stored as its own entry (`<thread id>/<reply id>`). */
interface YjsCommentReply {
  id: string;
  commentId: string;
  reply: CanvasCommentReply;
}

/**
 * A node's entry: a Y.Map with a key per node field and `data.<key>` per data
 * field, so concurrent edits to different fields of one panel (a rename and a
 * resize) both land; a whole-node value would be last-writer-wins.
 */
export type YjsNodeEntry = Y.Map<unknown>;

export type YjsCanvasMaps = {
  nodes: Y.Map<YjsNodeEntry>;
  edges: Y.Map<Edge>;
  /** Threads without their replies (each reply is its own `commentReplies` entry). */
  comments: Y.Map<CanvasComment>;
  commentReplies: Y.Map<YjsCommentReply>;
  meta: Y.Map<string | number | string[]>;
};

/** Attach named maps to a Y.Doc (idempotent). */
export function bindYjsCanvasMaps(doc: Y.Doc): YjsCanvasMaps {
  return {
    nodes: doc.getMap<YjsNodeEntry>(YJS_CANVAS_KEYS.nodes),
    edges: doc.getMap<Edge>(YJS_CANVAS_KEYS.edges),
    comments: doc.getMap<CanvasComment>(YJS_CANVAS_KEYS.comments),
    commentReplies: doc.getMap<YjsCommentReply>(YJS_CANVAS_KEYS.commentReplies),
    meta: doc.getMap<string | number | string[]>(YJS_CANVAS_KEYS.meta),
  };
}

const NO_REPLIES: CanvasCommentReply[] = [];

const DATA_FIELD = 'data.';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isOptional = (value: unknown, check: (v: unknown) => boolean) =>
  value === undefined || check(value);
const isText = (value: unknown): value is string => typeof value === 'string';

/** A node's fields as entry keys; an undefined value is a missing key. */
function nodeFields(node: PanelFlowNode): Map<string, unknown> {
  const fields = new Map<string, unknown>();
  for (const [key, value] of Object.entries(node)) {
    if (key !== 'data' && value !== undefined) fields.set(key, value);
  }
  const data = isRecord(node.data) ? node.data : {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) fields.set(DATA_FIELD + key, value);
  }
  return fields;
}

function nodeField(node: PanelFlowNode, key: string): unknown {
  if (!key.startsWith(DATA_FIELD)) return (node as unknown as Record<string, unknown>)[key];
  return isRecord(node.data) ? node.data[key.slice(DATA_FIELD.length)] : undefined;
}

/**
 * What every reader of a shared node dereferences. One entry without a position
 * or data threw in each peer's observe (and again on every reload of the room,
 * since it is persisted), so such an entry is skipped instead.
 */
function isSharedNode(id: string, value: Record<string, unknown>): boolean {
  const { position, data } = value;
  return (
    value.id === id &&
    isOptional(value.type, isText) &&
    isRecord(position) &&
    isFiniteNumber(position.x) &&
    isFiniteNumber(position.y) &&
    isOptional(value.width, isFiniteNumber) &&
    isOptional(value.height, isFiniteNumber) &&
    isRecord(data) &&
    isOptional(data.kind, isText) &&
    isOptional(data.title, isText)
  );
}

const QUARANTINED_IDS_KEY = Symbol('yjs.quarantinedIds');

type WithQuarantinedIds = object & { [QUARANTINED_IDS_KEY]?: Set<string> };

/** Report a skipped entry once per map and id. */
function quarantine<V>(map: Y.Map<V>, layer: string, id: string): void {
  const holder = map as WithQuarantinedIds;
  let ids = holder[QUARANTINED_IDS_KEY];
  if (!ids) {
    ids = new Set();
    Object.defineProperty(holder, QUARANTINED_IDS_KEY, {
      value: ids,
      configurable: true,
      enumerable: false,
    });
  }
  if (ids.has(id)) return;
  ids.add(id);
  reportCrash(new Error('Skipped a malformed shared canvas entry'), {
    where: 'yjs-canvas-read',
    extra: { layer, id },
  });
}

type BuiltNode = { keys: string[]; values: unknown[]; node: PanelFlowNode | null };

/**
 * Entry → the node last built from it. Remote merges key on node identity, so
 * an entry whose fields are all still the very values it held hands back the
 * same node instead of re-rendering that panel.
 */
const BUILT_NODE_KEY = Symbol('yjs.builtNode');

type WithBuiltNode = Y.Map<unknown> & { [BUILT_NODE_KEY]?: BuiltNode };

function stillBuilt(entry: Y.Map<unknown>, built: BuiltNode): boolean {
  let i = 0;
  let same = true;
  entry.forEach((value, key) => {
    same = same && built.keys[i] === key && built.values[i] === value;
    i += 1;
  });
  return same && i === built.keys.length;
}

function readNode(nodes: Y.Map<YjsNodeEntry>, id: string, entry: unknown): PanelFlowNode | null {
  if (entry instanceof Y.Map) {
    const holder = entry as WithBuiltNode;
    const built = holder[BUILT_NODE_KEY];
    if (built && stillBuilt(entry, built)) return built.node;
    const keys: string[] = [];
    const values: unknown[] = [];
    const value: Record<string, unknown> = {};
    const data: Record<string, unknown> = {};
    entry.forEach((field, key) => {
      keys.push(key);
      values.push(field);
      const target = key.startsWith(DATA_FIELD) ? data : value;
      const name = target === data ? key.slice(DATA_FIELD.length) : key;
      // A peer-written `__proto__` field swapped the record's prototype, so a
      // node with no own id or position passed `isSharedNode` on inherited ones.
      if (name !== '__proto__') target[name] = field;
    });
    value.data = data;
    const node = isSharedNode(id, value) ? (value as unknown as PanelFlowNode) : null;
    Object.defineProperty(holder, BUILT_NODE_KEY, {
      value: { keys, values, node },
      configurable: true,
      writable: true,
      enumerable: false,
    });
    if (!node) quarantine(nodes, 'nodes', id);
    return node;
  }
  quarantine(nodes, 'nodes', id);
  return null;
}

/** The shared nodes, without entries no reader could render (each is reported once). */
export function readYjsNodes(maps: YjsCanvasMaps): PanelFlowNode[] {
  const out: PanelFlowNode[] = [];
  maps.nodes.forEach((entry, id) => {
    const node = readNode(maps.nodes, id, entry);
    if (node) out.push(node);
  });
  return out;
}

/** The shared edges, without entries missing an id or an endpoint. */
export function readYjsEdges(maps: YjsCanvasMaps): Edge[] {
  const out: Edge[] = [];
  maps.edges.forEach((edge, id) => {
    const value: unknown = edge;
    if (isRecord(value) && value.id === id && isText(value.source) && isText(value.target)) {
      out.push(edge);
    } else {
      quarantine(maps.edges, 'edges', id);
    }
  });
  return out;
}

/**
 * Write one node's local changes field by field. Only fields this client
 * changed since its last write go out (all of them for a node it has not
 * written before), so a peer's concurrent change to another field survives,
 * and so does one that reached the document before this client's graph did.
 */
function writeNode(
  nodes: Y.Map<YjsNodeEntry>,
  node: PanelFlowNode,
  before: PanelFlowNode | undefined,
): void {
  if (before !== undefined && sameEntity(before, node)) return;
  const current: unknown = nodes.get(node.id);
  if (current === undefined) {
    // A peer deleted it since this client last wrote it: the delete stands, as
    // it does against a concurrent field write.
    if (before === undefined) nodes.set(node.id, new Y.Map(nodeFields(node)));
    return;
  }
  const fields = nodeFields(node);
  if (!(current instanceof Y.Map)) {
    // A malformed peer entry: replaced whole.
    nodes.set(node.id, new Y.Map(fields));
    return;
  }
  const keys = new Set(fields.keys());
  for (const key of before !== undefined ? nodeFields(before).keys() : current.keys())
    keys.add(key);
  for (const key of keys) {
    const value = fields.get(key);
    if (before !== undefined && sameEntity(nodeField(before, key), value)) continue;
    if (sameEntity(current.get(key), value)) continue;
    if (value === undefined) current.delete(key);
    else current.set(key, value);
  }
}

/**
 * Write the local nodes as deltas against this client's last write: nodes it
 * wrote and has since dropped are deleted, changed fields are set, and nodes
 * the local graph has not caught up with yet are left alone.
 */
export function writeYjsNodes(nodes: Y.Map<YjsNodeEntry>, next: readonly PanelFlowNode[]): void {
  const written = writtenEntities(nodes) as ReadonlyMap<string, PanelFlowNode>;
  const nextIds = new Set(next.map((node) => node.id));
  for (const id of written.keys()) {
    if (!nextIds.has(id) && nodes.has(id)) nodes.delete(id);
  }
  for (const node of next) writeNode(nodes, node, written.get(node.id));
  rememberWrittenEntities(nodes, next);
}

/**
 * Write the comment layer. Each reply is its own entry and the thread's entry
 * holds no replies, so concurrent replies all land and a resolve never races
 * one (a whole thread as one entry would keep only one of two writers).
 *
 * Like the graph, the layer is written as a delta against this client's last
 * write, so a pin or reply a peer posted that this client's list has not
 * caught up with is never deleted by it.
 */
export function writeYjsComments(maps: YjsCanvasMaps, comments: readonly CanvasComment[]): void {
  const live = new Set(comments.map((comment) => comment.id));
  const removed = new Set([...writtenEntities(maps.comments).keys()].filter((id) => !live.has(id)));
  if (removed.size > 0) {
    // A thread this client removes takes every reply with it, peers' included.
    const orphans: string[] = [];
    maps.commentReplies.forEach((entry, key) => {
      if (isStoredReply(entry) && removed.has(entry.commentId)) orphans.push(key);
    });
    for (const key of orphans) maps.commentReplies.delete(key);
  }
  syncEntities(
    maps.comments,
    comments.map((comment) =>
      comment.replies.length ? { ...comment, replies: NO_REPLIES } : comment,
    ),
  );
  syncEntities(
    maps.commentReplies,
    comments.flatMap((comment) =>
      comment.replies.map((reply) => ({
        id: `${comment.id}/${reply.id}`,
        commentId: comment.id,
        reply,
      })),
    ),
  );
}

function isStoredReply(entry: unknown): entry is YjsCommentReply {
  const value = entry as Partial<YjsCommentReply> | null;
  return !!value && typeof value.commentId === 'string' && isCommentReply(value.reply);
}

/**
 * The comment layer with each thread's replies (its own reply entries),
 * threads and replies oldest first. Malformed threads and replies are skipped.
 */
export function readYjsComments(maps: YjsCanvasMaps): CanvasComment[] {
  const byThread = new Map<string, CanvasCommentReply[]>();
  maps.commentReplies.forEach((entry, key) => {
    if (!isStoredReply(entry)) {
      quarantine(maps.commentReplies, 'commentReplies', key);
      return;
    }
    const list = byThread.get(entry.commentId);
    if (list) list.push(entry.reply);
    else byThread.set(entry.commentId, [entry.reply]);
  });
  const out: CanvasComment[] = [];
  maps.comments.forEach((entry, id) => {
    const value: unknown = entry;
    // Replies live in `commentReplies`; whatever a thread entry carries inline is ignored.
    const comment: unknown =
      isRecord(value) && Array.isArray(value.replies) && value.replies.length === 0
        ? value
        : isRecord(value)
          ? { ...value, replies: NO_REPLIES }
          : value;
    if (!isComment(comment) || comment.id !== id) {
      quarantine(maps.comments, 'comments', id);
      return;
    }
    const stored = byThread.get(comment.id);
    if (!stored) {
      out.push(comment);
      return;
    }
    const seen = new Set<string>();
    const replies = stored
      .filter((reply) => !seen.has(reply.id) && !!seen.add(reply.id))
      .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
    out.push({ ...comment, replies });
  });
  // Oldest first, like the replies. A Y.Map iterates in the order this client
  // integrated its keys, so the list differed between peers and, after a
  // reload, came back grouped by whichever session wrote each thread.
  return out.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}

export type SeedYjsCanvasOptions = {
  /**
   * Force a hard clear+replace even when seeding an empty snapshot over a
   * non-empty remote doc. Default false — empty host seeds must not wipe
   * peer-authored graph state that already landed via CRDT sync.
   */
  replace?: boolean;
};

/** Hydrate Yjs maps from a persisted {@link CanvasDoc} snapshot. */
export function seedYjsCanvasDoc(
  doc: Y.Doc,
  snapshot: CanvasDoc,
  opts?: SeedYjsCanvasOptions,
): void {
  const maps = bindYjsCanvasMaps(doc);
  const remoteHasGraph = maps.nodes.size > 0 || maps.edges.size > 0 || maps.comments.size > 0;
  const snapshotEmpty =
    snapshot.nodes.length === 0 && snapshot.edges.length === 0 && snapshot.comments.length === 0;
  // Avoid hard-clear when an empty local seed would erase non-empty remote state.
  if (snapshotEmpty && remoteHasGraph && !opts?.replace) return;

  doc.transact(() => {
    maps.nodes.clear();
    maps.edges.clear();
    maps.comments.clear();
    maps.commentReplies.clear();
    forgetWrittenEntities(maps.nodes);
    forgetWrittenEntities(maps.edges);
    forgetWrittenEntities(maps.comments);
    forgetWrittenEntities(maps.commentReplies);
    writeYjsNodes(maps.nodes, snapshot.nodes);
    pruneYjsSubdocsForNodes(doc, maps.nodes);
    syncEntities(maps.edges, snapshot.edges);
    writeYjsComments(maps, snapshot.comments);
    maps.meta.set('rev', snapshot.rev);
    maps.meta.set('removedPanels', snapshot.removedPanels);
    maps.meta.set('removedEdges', snapshot.removedEdges);
  });
}

const idList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];

/** Materialize a {@link CanvasDoc} from the current Yjs state. */
export function readYjsCanvasDoc(doc: Y.Doc): CanvasDoc {
  const maps = bindYjsCanvasMaps(doc);
  return {
    v: 1,
    rev: Number(maps.meta.get('rev') ?? 0),
    nodes: readYjsNodes(maps),
    edges: readYjsEdges(maps),
    removedPanels: idList(maps.meta.get('removedPanels')),
    removedEdges: idList(maps.meta.get('removedEdges')),
    comments: readYjsComments(maps),
  };
}

/** Encode document for Postgres persistence (binary CRDT update or snapshot). */
export function encodeYjsCanvasState(doc: Y.Doc): Uint8Array {
  return Y.encodeStateAsUpdate(doc);
}

/** Restore from persisted binary state. */
export function applyYjsCanvasState(doc: Y.Doc, update: Uint8Array): void {
  Y.applyUpdate(doc, update);
}
