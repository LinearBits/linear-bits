/**
 * Pure merge helpers for sub-document collaboration snapshots and patches.
 */
import {
  SUBDOC_TAG,
  type EditorPayload,
  type SubDocSnapshot,
  type SubDocWhiteboardPatchOp,
  type WhiteboardElement,
  type WhiteboardPayload,
} from './subdocProtocol';

function elementKey(el: WhiteboardElement): string {
  return `${el.id}:${el.version ?? 0}:${el.versionNonce ?? 0}`;
}

/** Upsert elements by id; honor tombstones via isDeleted. */
export function mergeWhiteboardElements(
  base: WhiteboardElement[],
  incoming: WhiteboardElement[],
  removedIds: string[] = [],
): WhiteboardElement[] {
  const byId = new Map(base.filter((e) => !e.isDeleted).map((e) => [e.id, e]));
  for (const id of removedIds) {
    const prev = byId.get(id);
    if (prev) byId.set(id, { ...prev, isDeleted: true });
    else byId.set(id, { id, type: 'rectangle', isDeleted: true, x: 0, y: 0, width: 0, height: 0 });
  }
  for (const el of incoming) {
    const prev = byId.get(el.id);
    if (!prev) {
      byId.set(el.id, el);
      continue;
    }
    const prevKey = elementKey(prev);
    const nextKey = elementKey(el);
    if (prevKey !== nextKey || el.isDeleted) byId.set(el.id, el);
  }
  return [...byId.values()];
}

export function applyWhiteboardPatch(
  payload: WhiteboardPayload,
  op: SubDocWhiteboardPatchOp,
): WhiteboardPayload {
  return {
    ...payload,
    elements: mergeWhiteboardElements(payload.elements, op.elements, op.removedIds),
  };
}

export function applyEditorPatch(
  payload: EditorPayload,
  text: string,
  language: string,
): EditorPayload {
  return { ...payload, text, language };
}

export function mergeSubDocSnapshot(
  local: SubDocSnapshot | undefined,
  remote: SubDocSnapshot,
): SubDocSnapshot {
  if (!local || remote.rev >= local.rev) return remote;
  return local;
}

export function snapshotFromPayload(
  nodeId: string,
  kind: SubDocSnapshot['kind'],
  rev: number,
  payload: SubDocSnapshot['payload'],
): SubDocSnapshot {
  return { nodeId, kind, rev, payload };
}

/** Diff element lists into upserts and explicit removals. */
export function diffWhiteboardElements(
  prev: WhiteboardElement[],
  next: WhiteboardElement[],
): { elements: WhiteboardElement[]; removedIds: string[] } {
  const prevById = new Map(prev.map((e) => [e.id, e]));
  const nextById = new Map(next.map((e) => [e.id, e]));
  const elements: WhiteboardElement[] = [];
  const removedIds: string[] = [];

  for (const el of next) {
    const before = prevById.get(el.id);
    if (!before || elementKey(before) !== elementKey(el)) elements.push(el);
  }
  for (const el of prev) {
    if (el.isDeleted) continue;
    const after = nextById.get(el.id);
    if (!after || after.isDeleted) removedIds.push(el.id);
  }
  return { elements, removedIds };
}

/**
 * A guest's relay patch (Yjs off) for one board edit, folded into the patch
 * still waiting to be sent; null when the edit changed nothing. `base` is the
 * board this client last relayed or adopted (a legacy payload may lack
 * `elements`). An edit is a delta, so a peer element that arrives while the
 * patch waits is never in it, and is never read as erased.
 */
export function relayWhiteboardPatch(
  base: WhiteboardElement[] | undefined,
  next: WhiteboardElement[],
  waiting: SubDocWhiteboardPatchOp | null,
  nodeId: string,
  rev: number,
): SubDocWhiteboardPatchOp | null {
  const edit = diffWhiteboardElements(base ?? [], next);
  if (edit.elements.length === 0 && edit.removedIds.length === 0) return null;
  const elements = new Map((waiting?.elements ?? []).map((el) => [el.id, el]));
  const removed = new Set(waiting?.removedIds ?? []);
  for (const id of edit.removedIds) {
    elements.delete(id);
    removed.add(id);
  }
  for (const el of edit.elements) {
    removed.delete(el.id);
    elements.set(el.id, el);
  }
  return {
    [SUBDOC_TAG]: 'patch-whiteboard',
    nodeId,
    elements: [...elements.values()],
    removedIds: [...removed],
    rev,
  };
}
