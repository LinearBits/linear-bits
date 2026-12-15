/**
 * React Flow ↔ Yjs binding helpers for canvas collaboration.
 */
import type { Edge } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import type { CanvasComment } from '../protocol/collabProtocol';
import type {
  EditorPayload,
  NotesPayload,
  SubDocKind,
  SubDocPayload,
  WhiteboardPayload,
} from '../protocol/subdocProtocol';
import * as Y from 'yjs';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { sharedEdge, sharedNode } from '../protocol/canvasDoc';
import { snapshotFromPayload } from '../protocol/subdocMerge';
import {
  bindYjsCanvasMaps,
  readYjsComments,
  readYjsEdges,
  readYjsNodes,
  writeYjsComments,
  writeYjsNodes,
} from './yjsCanvasDoc';
import { syncEntities } from './yjsEntitySync';
import { bindSubdocRoot, pruneYjsSubdocsForNodes, seedSubdocPanel } from './yjsSubdocBinding';

export type CanvasGraph = { nodes: PanelFlowNode[]; edges: Edge[] };

export type CanvasDocLive = CanvasGraph & { comments: CanvasComment[] };

/** Upsert graph into Yjs maps inside a single transaction. */
export function writeCanvasGraph(doc: Y.Doc, graph: CanvasGraph): void {
  const { nodes, edges } = bindYjsCanvasMaps(doc);
  doc.transact(() => {
    writeYjsNodes(nodes, graph.nodes.map(sharedNode));
    pruneYjsSubdocsForNodes(doc, nodes);
    syncEntities(edges, graph.edges.map(sharedEdge));
  });
}

export interface CanvasDocWriteOptions {
  /**
   * Leave `data.subDoc` out of node entries. With sub-doc transport on, panel
   * content rides the `subdocs` map; the node-entry copy was discarded by every
   * peer that already had the node, yet re-shipped the whole board or editor
   * text with the first graph change after each edit.
   */
  omitSubDocs?: boolean;
  /**
   * Seed node-data content into the `subdocs` map for panels the room has no
   * entry for (host only), so late joiners still get a prepared board whose
   * panel never mounted on the host. An existing entry, even an emptied one,
   * is never overwritten.
   */
  seedSubDocs?: boolean;
}

function withoutSubDoc(node: PanelFlowNode): PanelFlowNode {
  if (node.data?.subDoc === undefined) return node;
  const { subDoc: _subDoc, ...data } = node.data;
  return { ...node, data } as PanelFlowNode;
}

const SEEDABLE_KINDS: ReadonlySet<string> = new Set<SubDocKind>([
  'whiteboard',
  'collab-code',
  'notes',
]);

function payloadHasContent(kind: SubDocKind, payload: SubDocPayload): boolean {
  if (kind === 'whiteboard') {
    const wb = payload as WhiteboardPayload;
    return (
      (wb.elements?.length ?? 0) > 0 ||
      (wb.strokes?.length ?? 0) > 0 ||
      (wb.sysElements?.length ?? 0) > 0
    );
  }
  return !!(payload as NotesPayload | EditorPayload).text;
}

function seedAbsentSubDocs(doc: Y.Doc, nodes: readonly PanelFlowNode[]): void {
  const root = bindSubdocRoot(doc);
  for (const node of nodes) {
    const sub = node.data?.subDoc;
    if (!sub?.payload || root.has(node.id)) continue;
    const kind = sub.kind as SubDocKind;
    if (kind !== node.data.kind || !SEEDABLE_KINDS.has(kind)) continue;
    const payload = sub.payload as SubDocPayload;
    if (!payloadHasContent(kind, payload)) continue;
    seedSubdocPanel(doc, snapshotFromPayload(node.id, kind, sub.rev ?? 0, payload));
  }
}

/** Upsert graph + comments (Phase D transport). */
export function writeCanvasDoc(
  doc: Y.Doc,
  live: CanvasDocLive,
  options: CanvasDocWriteOptions = {},
): void {
  const maps = bindYjsCanvasMaps(doc);
  doc.transact(() => {
    if (options.seedSubDocs) seedAbsentSubDocs(doc, live.nodes);
    const wire = live.nodes.map(sharedNode);
    writeYjsNodes(maps.nodes, options.omitSubDocs ? wire.map(withoutSubDoc) : wire);
    pruneYjsSubdocsForNodes(doc, maps.nodes);
    syncEntities(maps.edges, live.edges.map(sharedEdge));
    writeYjsComments(maps, live.comments);
  });
}

/**
 * Upsert comments only — used by locked/restricted guests who may still leave
 * comments but must not push graph mutations into the shared doc.
 */
export function writeCanvasComments(doc: Y.Doc, comments: CanvasComment[]): void {
  const maps = bindYjsCanvasMaps(doc);
  doc.transact(() => {
    writeYjsComments(maps, comments);
  });
}

/** Read current graph from Yjs maps (malformed entries are skipped). */
export function readCanvasGraph(doc: Y.Doc): CanvasGraph {
  const maps = bindYjsCanvasMaps(doc);
  return { nodes: readYjsNodes(maps), edges: readYjsEdges(maps) };
}

/**
 * Run an observer callback without letting it throw into Yjs: the throw would
 * surface from the provider's applyUpdate on every update, and on every reload.
 */
function guarded(where: string, run: () => void): () => void {
  return () => {
    try {
      run();
    } catch (err) {
      reportCrash(err, { where });
    }
  };
}

/** Read current comment pins from Yjs maps. */
export function readCanvasComments(doc: Y.Doc): CanvasComment[] {
  return readYjsComments(bindYjsCanvasMaps(doc));
}

/** Subscribe to node/edge map changes; returns unsubscribe. */
export function observeCanvasGraph(doc: Y.Doc, onChange: (graph: CanvasGraph) => void): () => void {
  const maps = bindYjsCanvasMaps(doc);
  const handler = guarded('yjs-canvas-observe', () => onChange(readCanvasGraph(doc)));
  maps.nodes.observeDeep(handler);
  maps.edges.observeDeep(handler);
  return () => {
    maps.nodes.unobserveDeep(handler);
    maps.edges.unobserveDeep(handler);
  };
}

/**
 * Subscribe to graph + comments (Phase D transport): once now, then once per
 * transaction that touched any of the four maps.
 */
export function observeCanvasDoc(doc: Y.Doc, onChange: (live: CanvasDocLive) => void): () => void {
  const maps = bindYjsCanvasMaps(doc);
  const emit = guarded('yjs-canvas-observe', () => {
    onChange({
      ...readCanvasGraph(doc),
      comments: readYjsComments(maps),
    });
  });
  // Yjs calls a deep observer once per changed type, so a transaction across
  // the graph and the comment layer (every sync, a peer's combined write) read
  // and merged the whole board up to four times. Report each transaction once.
  let reported: Y.Transaction | null = null;
  const handler = (_events: unknown, transaction: Y.Transaction) => {
    if (transaction === reported) return;
    reported = transaction;
    emit();
  };
  maps.nodes.observeDeep(handler);
  maps.edges.observeDeep(handler);
  maps.comments.observeDeep(handler);
  maps.commentReplies.observeDeep(handler);
  emit();
  return () => {
    maps.nodes.unobserveDeep(handler);
    maps.edges.unobserveDeep(handler);
    maps.comments.unobserveDeep(handler);
    maps.commentReplies.unobserveDeep(handler);
  };
}
