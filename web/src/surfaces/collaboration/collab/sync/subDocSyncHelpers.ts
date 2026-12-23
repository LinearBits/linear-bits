import type * as Y from 'yjs';
import { computeStrokeSignature } from '@/lib/canvas/ideaSketchBasics';
import {
  emptyEditorPayload,
  emptyNotesPayload,
  emptyWhiteboardPayload,
  type EditorPayload,
  type NotesPayload,
  type SubDocKind,
  type SubDocPayload,
  type WhiteboardPayload,
} from '../protocol/subdocProtocol';
import {
  writeEditorSubdoc,
  writeNotesSubdoc,
  writeWhiteboardSubdoc,
} from '../yjs/yjsSubdocBinding';

/** Hover-cursor stream cadence (~11/s) — well inside the relay's 20 msg/s budget. */
export const CURSOR_EMIT_MS = 90;
/** Node-data write window. */
export const NODE_PERSIST_MS = 250;
/** Guest relay-patch window (Yjs off). */
export const RELAY_PATCH_MS = 150;

export interface SubDocSyncResult {
  payload: SubDocPayload;
  setPayload: (next: SubDocPayload) => void;
  readOnly: boolean;
  isLive: boolean;
  locked: boolean;
  setLocked: (locked: boolean) => void;
  dark: boolean;
  /** Monotonic revision counter — changes on remote update. */
  rev: number;
  onPointerUpdate?: (payload: { pointer: { x: number; y: number }; button: 'up' | 'down' }) => void;
  remoteCursors: Array<{
    peerId: string;
    name: string;
    color: string;
    x: number;
    y: number;
    line?: number;
  }>;
}

export function defaultPayload(kind: SubDocKind): SubDocPayload {
  if (kind === 'whiteboard') return emptyWhiteboardPayload();
  if (kind === 'notes') return emptyNotesPayload();
  return emptyEditorPayload();
}

export function hasContent(payload: SubDocPayload | undefined, kind: SubDocKind): boolean {
  if (!payload) return false;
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

/** Returns what a text panel holds after the write. */
export function writeYjsSubdoc(
  doc: Y.Doc,
  nodeId: string,
  kind: SubDocKind,
  payload: SubDocPayload,
  rev: number,
  removedIds: string[] = [],
  origin?: unknown,
  base?: SubDocPayload,
): NotesPayload | EditorPayload | undefined {
  if (kind === 'whiteboard') {
    writeWhiteboardSubdoc(doc, nodeId, payload as WhiteboardPayload, rev, removedIds);
    return undefined;
  }
  if (kind === 'notes') {
    return writeNotesSubdoc(
      doc,
      nodeId,
      payload as NotesPayload,
      rev,
      origin,
      base as NotesPayload,
    );
  }
  return writeEditorSubdoc(
    doc,
    nodeId,
    payload as EditorPayload,
    rev,
    origin,
    base as EditorPayload,
  );
}

export function sameTextPayload(a: NotesPayload | EditorPayload, b: SubDocPayload): boolean {
  const x = a as EditorPayload;
  const y = b as EditorPayload;
  return x.text === y.text && x.language === y.language && !!x.locked === !!y.locked;
}

export function diffWhiteboardActiveIds(
  wb: WhiteboardPayload,
  previousIds: Set<string> | null,
): { activeIds: Set<string>; removedIds: string[] } {
  const activeIds = new Set<string>();
  for (const element of wb.elements ?? []) {
    if (element.isDeleted) activeIds.delete(element.id);
    else activeIds.add(element.id);
  }
  for (const element of wb.sysElements ?? []) {
    activeIds.add(element.id);
  }
  for (const stroke of wb.strokes ?? []) {
    activeIds.add(computeStrokeSignature(stroke));
    activeIds.add(stroke);
  }
  const removedIds: string[] = [];
  for (const id of previousIds ?? []) {
    if (!activeIds.has(id)) removedIds.push(id);
  }
  return { activeIds, removedIds };
}
