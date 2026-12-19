import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as Y from 'yjs';
import type { Role } from '@/surfaces/collaboration/realtime';
import type { SessionMeta } from '@/lib/session';
import { canEditSubDoc } from '../protocol/subdocPermissions';
import {
  SUBDOC_TAG,
  emptyEditorPayload,
  emptyNotesPayload,
  emptyWhiteboardPayload,
  isSubDocEditOp,
  type EditorPayload,
  type SubDocKind,
  type SubDocOp,
  type SubDocPayload,
  type SubDocSnapshot,
  type WhiteboardPayload,
} from '../protocol/subdocProtocol';
import {
  applyEditorPatch,
  applyWhiteboardPatch,
  diffWhiteboardElements,
  snapshotFromPayload,
} from '../protocol/subdocMerge';
import { readSubdocPanel, seedSubdocPanel, writeWhiteboardSubdoc } from '../yjs/yjsSubdocBinding';
import { yjsSubdocsEnabled } from '../yjs/yjsConfig';
import type { SubDocCursorMap, SubDocCursorPeers } from './collabTypes';
import { createSubDocStore } from './subDocStore';

const EMPTY_CURSORS: SubDocCursorPeers = {};

const MAX_SUBDOC_KEYS = 200;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const isSafeKey = (k: string): boolean => k.length > 0 && k.length <= 128 && !UNSAFE_KEYS.has(k);
const safeOpRev = (rev: unknown): number =>
  typeof rev === 'number' && Number.isSafeInteger(rev) && rev >= 0 && rev < 1e12 ? rev : 0;

function mergeSubDocSnapshot(
  current: SubDocSnapshot | undefined,
  incoming: SubDocSnapshot,
): SubDocSnapshot {
  if (!current) return incoming;
  if (current.kind !== incoming.kind) return current;
  return incoming.rev >= current.rev ? incoming : current;
}

type PayloadUpdater = (prev: SubDocPayload | null) => SubDocPayload;

/** What an update took off a board: element and system-element ids, and whole strokes. */
function removedFromBoard(prev: WhiteboardPayload, next: WhiteboardPayload): string[] {
  const removed = diffWhiteboardElements(prev.elements ?? [], next.elements ?? []).removedIds;
  const strokes = new Set(next.strokes ?? []);
  for (const stroke of prev.strokes ?? []) if (!strokes.has(stroke)) removed.push(stroke);
  const sysIds = new Set((next.sysElements ?? []).map((el) => el.id));
  for (const el of prev.sysElements ?? []) if (!sysIds.has(el.id)) removed.push(el.id);
  return removed;
}

interface SubDocOptions {
  isCollaborating: boolean;
  isHost: boolean;
  role: Role | null;
  send: (op: SubDocOp) => void;
  yjsDoc: Y.Doc | null;
  /** `yjsDoc` has merged the server's copy of the room; writes into it wait for that. */
  yjsSynced?: boolean;
  /** Read-only view of the live session, used for the guest edit-permission gate. */
  sessionMetaRef: { current: SessionMeta };
}

function patchKindOf(op: SubDocOp): SubDocKind {
  if (op[SUBDOC_TAG] === 'snapshot') return op.doc.kind;
  if (op[SUBDOC_TAG] === 'patch-editor') return 'collab-code';
  if (op[SUBDOC_TAG] === 'patch-notes') return 'notes';
  return 'whiteboard';
}

/**
 * Shared panel interiors (whiteboard/editor/notes) plus their ephemeral cursors:
 * inbound relay application, permission gating, and transport-agnostic writes.
 */
export function useSubDocState({
  isCollaborating,
  isHost,
  role,
  send,
  yjsDoc,
  yjsSynced = false,
  sessionMetaRef,
}: SubDocOptions) {
  const [store] = useState(createSubDocStore);
  const setSubDocs = store.set;
  const subDocCursorsRef = useRef<SubDocCursorMap>({});
  const cursorListenersRef = useRef(new Map<string, Set<() => void>>());
  const pendingCursorUpdatesRef = useRef<SubDocCursorMap>({});
  const cursorFrameRef = useRef<number | null>(null);

  const resetSubDocs = useCallback(() => {
    setSubDocs((docs) => (Object.keys(docs).length === 0 ? docs : {}));
    const changedNodeIds = Object.keys(subDocCursorsRef.current);
    subDocCursorsRef.current = {};
    pendingCursorUpdatesRef.current = {};
    if (cursorFrameRef.current != null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(cursorFrameRef.current);
    } else if (cursorFrameRef.current != null) {
      clearTimeout(cursorFrameRef.current);
    }
    cursorFrameRef.current = null;
    for (const nodeId of changedNodeIds) {
      cursorListenersRef.current.get(nodeId)?.forEach((listener) => listener());
    }
  }, [setSubDocs]);

  const flushCursorUpdates = useCallback(() => {
    cursorFrameRef.current = null;
    const pending = pendingCursorUpdatesRef.current;
    pendingCursorUpdatesRef.current = {};
    const nodeIds = Object.keys(pending);
    if (nodeIds.length === 0) return;
    const next = { ...subDocCursorsRef.current };
    for (const nodeId of nodeIds) next[nodeId] = pending[nodeId] ?? EMPTY_CURSORS;
    subDocCursorsRef.current = next;
    for (const nodeId of nodeIds) {
      cursorListenersRef.current.get(nodeId)?.forEach((listener) => listener());
    }
  }, []);

  const scheduleCursorFlush = useCallback(() => {
    if (cursorFrameRef.current != null) return;
    if (typeof requestAnimationFrame === 'function') {
      cursorFrameRef.current = requestAnimationFrame(flushCursorUpdates);
      return;
    }
    cursorFrameRef.current = window.setTimeout(flushCursorUpdates, 16);
  }, [flushCursorUpdates]);

  const getSubDocCursors = useCallback(
    (nodeId: string): SubDocCursorPeers => subDocCursorsRef.current[nodeId] ?? EMPTY_CURSORS,
    [],
  );

  const subscribeSubDocCursors = useCallback((nodeId: string, listener: () => void) => {
    const listeners = cursorListenersRef.current.get(nodeId) ?? new Set<() => void>();
    listeners.add(listener);
    cursorListenersRef.current.set(nodeId, listeners);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) cursorListenersRef.current.delete(nodeId);
    };
  }, []);

  useEffect(() => {
    if (!isCollaborating) resetSubDocs();
  }, [isCollaborating, resetSubDocs]);

  // Prune stale in-panel cursors while collaborating (idle when tab hidden).
  useEffect(() => {
    if (!isCollaborating) return;
    const iv = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const cursorCutoff = Date.now() - 2000;
      const current = subDocCursorsRef.current;
      const nodeIds = Object.keys(current);
      if (nodeIds.length === 0) return;
      const next: SubDocCursorMap = {};
      const changedNodeIds = new Set<string>();
      for (let i = 0; i < nodeIds.length; i++) {
        const nodeId = nodeIds[i]!;
        const peers = current[nodeId]!;
        const pids = Object.keys(peers);
        if (pids.length === 0) {
          changedNodeIds.add(nodeId);
          continue;
        }
        const kept: SubDocCursorMap[string] = {};
        let nodeChanged = false;
        for (let j = 0; j < pids.length; j++) {
          const pid = pids[j]!;
          const c = peers[pid]!;
          if (c.at >= cursorCutoff) {
            kept[pid] = c;
          } else {
            nodeChanged = true;
            changedNodeIds.add(nodeId);
          }
        }
        if (Object.keys(kept).length > 0) next[nodeId] = nodeChanged ? kept : peers;
        else if (pids.length > 0) changedNodeIds.add(nodeId);
      }
      if (changedNodeIds.size === 0) return;
      subDocCursorsRef.current = next;
      changedNodeIds.forEach((nodeId) => {
        cursorListenersRef.current.get(nodeId)?.forEach((listener) => listener());
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [isCollaborating]);

  const applySubDocOp = useCallback(
    (
      op: SubDocOp,
      fromId: string,
      sender: { name: string; color: string; role: 'host' | 'guest' | 'spectator' },
    ) => {
      if (op[SUBDOC_TAG] === 'cursor') {
        if (!isSafeKey(op.nodeId)) return;
        const pending = pendingCursorUpdatesRef.current;
        const currentNode = pending[op.nodeId] ?? subDocCursorsRef.current[op.nodeId] ?? {};
        pending[op.nodeId] = {
          ...currentNode,
          [fromId]: {
            name: sender.name,
            color: sender.color,
            x: op.x,
            y: op.y,
            at: Date.now(),
            ...(op.line != null ? { line: op.line } : {}),
          },
        };
        scheduleCursorFlush();
        return;
      }
      if (!isHost || !isSubDocEditOp(op)) return;
      if (yjsSubdocsEnabled()) return;
      // Gate: reject guest patches when interview settings deny edit
      const patchKind = patchKindOf(op);
      if (
        !canEditSubDoc(
          { role: sender.role, session: sessionMetaRef.current, isCollaborating },
          patchKind,
        )
      )
        return;
      setSubDocs((docs) => {
        // The host is the revision authority. Adopting the guest's own counter
        // let a patch land below the rev the room already published — every
        // other guest then dropped the envelope as stale (useSubDocSync keeps
        // the remote only when its rev climbs). Each accepted op moves the
        // room's rev strictly past both.
        const nextRev = (prevRev: number, opRev: number) => Math.max(prevRev, safeOpRev(opRev)) + 1;
        // A code panel the host locked takes nothing from guests: their client
        // learns of the lock only with the next debounced envelope, and kept
        // sending edits (or a snapshot that unlocked it) until then.
        const guest = sender.role !== 'host';
        const lockOf = (snap: SubDocSnapshot | undefined) =>
          !!(snap?.payload as EditorPayload | undefined)?.locked;
        if (op[SUBDOC_TAG] === 'snapshot') {
          if (!isSafeKey(op.doc.nodeId)) return docs;
          if (!(op.doc.nodeId in docs) && Object.keys(docs).length >= MAX_SUBDOC_KEYS) return docs;
          const held = docs[op.doc.nodeId];
          if (held && held.kind !== op.doc.kind) return docs;
          if (guest && lockOf(held)) return docs;
          // Nor does a guest's snapshot touch the lock: that is the host's.
          let doc = op.doc;
          if (guest && op.doc.kind === 'collab-code') {
            const { locked: _locked, ...payload } = op.doc.payload as EditorPayload;
            doc = { ...op.doc, payload };
          }
          return {
            ...docs,
            [op.doc.nodeId]: { ...doc, rev: nextRev(held?.rev ?? 0, op.doc.rev) },
          };
        }
        const nodeId = op.nodeId;
        const held = docs[nodeId];
        // A patch for another kind of panel than the one under this id is not
        // merged into it, whatever the kind: a notes patch used to replace a
        // code panel's snapshot outright.
        if (held && held.kind !== patchKind) return docs;
        if (guest && lockOf(held)) return docs;
        const prev =
          held ??
          snapshotFromPayload(
            nodeId,
            patchKind,
            0,
            patchKind === 'collab-code'
              ? emptyEditorPayload()
              : patchKind === 'notes'
                ? emptyNotesPayload()
                : emptyWhiteboardPayload(),
          );
        const rev = nextRev(prev.rev, op.rev);
        if (op[SUBDOC_TAG] === 'patch-notes') {
          return {
            ...docs,
            [nodeId]: snapshotFromPayload(nodeId, 'notes', rev, { text: op.text }),
          };
        }
        if (op[SUBDOC_TAG] === 'patch-whiteboard') {
          return {
            ...docs,
            [nodeId]: snapshotFromPayload(
              nodeId,
              'whiteboard',
              rev,
              applyWhiteboardPatch(prev.payload as WhiteboardPayload, op),
            ),
          };
        }
        if (op[SUBDOC_TAG] === 'patch-editor') {
          return {
            ...docs,
            [nodeId]: snapshotFromPayload(
              nodeId,
              'collab-code',
              rev,
              applyEditorPatch(prev.payload as EditorPayload, op.text, op.language),
            ),
          };
        }
        return docs;
      });
    },
    [isHost, isCollaborating, sessionMetaRef, scheduleCursorFlush, setSubDocs],
  );

  /** Merge sub-docs mirrored from the host envelope (relay transport only). */
  const mergeRemoteSubDocs = useCallback(
    (remote: Record<string, SubDocSnapshot>) => {
      if (yjsSubdocsEnabled() || Object.keys(remote).length === 0) return;
      setSubDocs((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const [key, snap] of Object.entries(remote)) {
          if (!isSafeKey(key) || !snap || snap.nodeId !== key) continue;
          if (!(key in next) && Object.keys(next).length >= MAX_SUBDOC_KEYS) continue;
          const merged = mergeSubDocSnapshot(next[key], snap);
          if (merged !== next[key]) {
            next[key] = merged;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    },
    [setSubDocs],
  );

  const emitSubDoc = useCallback(
    (op: SubDocOp) => {
      if (!isCollaborating) return;
      if (isSubDocEditOp(op) && (role === 'host' || role === 'spectator')) return;
      send(op);
    },
    [send, isCollaborating, role],
  );

  // Panels coalesce their relay patches; a patch still waiting when the session
  // is left would fire into a closed socket, so leaving flushes them first.
  const relayFlushesRef = useRef(new Set<() => void>());
  const registerRelayFlush = useCallback((flush: () => void) => {
    relayFlushesRef.current.add(flush);
    return () => {
      relayFlushesRef.current.delete(flush);
    };
  }, []);
  const flushRelayWrites = useCallback(() => {
    for (const flush of [...relayFlushesRef.current]) flush();
  }, []);

  // Transport-agnostic sub-doc write: reads the freshest snapshot (live Yjs map
  // when the Yjs transport is on, the store otherwise), applies the updater,
  // then writes back through Yjs and/or the store. On the relay fallback the
  // host's content publish (useCanvasDocSync) carries the new snapshot to guests.
  const heldYjsUpdates = useRef(
    new Map<string, { nodeId: string; kind: SubDocKind; updater: PayloadUpdater }>(),
  );
  const updateSubDocPayload = useCallback(
    (nodeId: string, kind: SubDocKind, updater: PayloadUpdater) => {
      if (
        isCollaborating &&
        !canEditSubDoc({ role, session: sessionMetaRef.current, isCollaborating }, kind)
      ) {
        return;
      }
      const yjsLive = yjsSubdocsEnabled() && yjsDoc ? yjsDoc : null;
      // Before the first sync the document cannot say what the room already
      // holds for this panel, and a panel map created now would replace the
      // room's instead of merging with it. Apply the update once it has synced.
      // The same holds while the document is detached in a live room (a guest
      // in the waiting room, a dropped first mint): the store the update would
      // otherwise land in never reaches the room on the Yjs transport.
      const yjsDetached = yjsSubdocsEnabled() && isCollaborating && !yjsDoc;
      if ((yjsLive && !yjsSynced) || yjsDetached) {
        // One held update per panel, later updaters composed onto it: a capped
        // queue dropped everything past the cap without a word.
        const key = `${kind}:${nodeId}`;
        const earlier = heldYjsUpdates.current.get(key)?.updater;
        heldYjsUpdates.current.set(key, {
          nodeId,
          kind,
          updater: earlier ? (prev) => updater(earlier(prev)) : updater,
        });
        return;
      }
      const live = yjsLive ? readSubdocPanel(yjsLive, nodeId) : null;
      const held = store.get()[nodeId];
      const prev = live?.kind === kind ? live : held?.kind === kind ? held : null;
      const next = snapshotFromPayload(
        nodeId,
        kind,
        (prev?.rev ?? 0) + 1,
        updater(prev?.payload ?? null),
      );
      if (yjsLive && kind === 'whiteboard') {
        // Write only what this update changed. The full seed pruned every
        // element and stroke missing from `next`, so a peer's stroke not yet
        // received was erased, and one they had just erased came back.
        const base = live?.kind === kind ? (live.payload as WhiteboardPayload) : null;
        const board = next.payload as WhiteboardPayload;
        writeWhiteboardSubdoc(
          yjsLive,
          nodeId,
          board,
          next.rev,
          base ? removedFromBoard(base, board) : [],
        );
      } else if (yjsLive) {
        seedSubdocPanel(yjsLive, next);
      }
      setSubDocs((docs) => ({ ...docs, [nodeId]: next }));
      // On the relay a guest's store is not the room's: send the panel to the
      // host, or the next host envelope replaces it.
      if (!yjsLive && !isHost) emitSubDoc({ [SUBDOC_TAG]: 'snapshot', doc: next });
    },
    [
      yjsDoc,
      yjsSynced,
      isCollaborating,
      isHost,
      role,
      sessionMetaRef,
      store,
      setSubDocs,
      emitSubDoc,
    ],
  );
  // Held updates outlive a detached document: they are dropped when the room is
  // left, not when the transport is rebuilt behind a new mint.
  useEffect(() => {
    if (!isCollaborating && !yjsDoc) heldYjsUpdates.current.clear();
  }, [isCollaborating, yjsDoc]);
  useEffect(() => {
    if (!yjsDoc || !yjsSynced) return;
    const held = [...heldYjsUpdates.current.values()];
    heldYjsUpdates.current.clear();
    for (const { nodeId, kind, updater } of held) updateSubDocPayload(nodeId, kind, updater);
  }, [yjsDoc, yjsSynced, updateSubDocPayload]);

  // Memoized so the provider's context values stay referentially stable: nothing
  // here changes with the sub-docs themselves, only with the session.
  return useMemo(
    () => ({
      getSubDocs: store.get,
      subscribeSubDocs: store.subscribe,
      liveSubDocs: store.live,
      setSubDocs,
      getSubDocCursors,
      subscribeSubDocCursors,
      applySubDocOp,
      mergeRemoteSubDocs,
      emitSubDoc,
      registerRelayFlush,
      flushRelayWrites,
      updateSubDocPayload,
      resetSubDocs,
    }),
    [
      store,
      setSubDocs,
      getSubDocCursors,
      subscribeSubDocCursors,
      applySubDocOp,
      mergeRemoteSubDocs,
      emitSubDoc,
      registerRelayFlush,
      flushRelayWrites,
      updateSubDocPayload,
      resetSubDocs,
    ],
  );
}
