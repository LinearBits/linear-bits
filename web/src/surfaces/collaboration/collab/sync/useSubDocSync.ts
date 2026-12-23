import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useBoardNodeId, useBoard } from '@/surfaces/collaboration/board';
import { useOnPageHidden } from '@/lib/utils/onPageHidden';
import { useWorkspaceAppearance } from '@/store/workspace/useWorkspace';
import { useCanvasCollab } from '../CanvasCollabProvider';
import { useCanvasSubDocs, useSubDocsSelector } from '../canvasCollabContext';
import {
  SUBDOC_TAG,
  type EditorPayload,
  type NotesPayload,
  type SubDocKind,
  type SubDocPayload,
  type WhiteboardPayload,
} from '../protocol/subdocProtocol';
import { relayWhiteboardPatch, snapshotFromPayload } from '../protocol/subdocMerge';
import { mergePreSyncText } from '../protocol/textDiff';
import { canEditSubDoc } from '../protocol/subdocPermissions';
import { useYjsCollab } from '../yjs/YjsCollabContext';
import { yjsSubdocsEnabled } from '../yjs/yjsConfig';
import type * as Y from 'yjs';
import {
  bindSubdocRoot,
  observeSubdocPanel,
  readSubdocPanel,
  writeEditorSubdoc,
} from '../yjs/yjsSubdocBinding';
import { useLatchedHostRole, useTrailingWrite } from './subDocSyncHooks';
import {
  CURSOR_EMIT_MS,
  NODE_PERSIST_MS,
  RELAY_PATCH_MS,
  defaultPayload,
  diffWhiteboardActiveIds,
  hasContent,
  sameTextPayload,
  writeYjsSubdoc,
  type SubDocSyncResult,
} from './subDocSyncHelpers';

export { useLatchedHostRole, type SubDocSyncResult };

export function useSubDocSync(kind: SubDocKind): SubDocSyncResult {
  const rfNodeId = useBoardNodeId();
  const fallbackNodeId = useRef(`local-${kind}-${Math.random().toString(36).slice(2, 9)}`).current;
  const nodeId = rfNodeId ?? fallbackNodeId;
  const { role, isCollaborating, session, isHost, broadcastCandidateActivity } = useCanvasCollab();
  const subDocsStore = useCanvasSubDocs();
  const { setSubDocs, emitSubDoc, getSubDocCursors, subscribeSubDocCursors, registerRelayFlush } =
    subDocsStore;
  const { theme } = useWorkspaceAppearance();
  const { getNode, setNodes } = useBoard();
  const { doc: yjsDoc, synced: yjsDocSynced } = useYjsCollab();
  const yjsSubdoc = yjsSubdocsEnabled();
  const sharedDoc = yjsSubdoc ? yjsDoc : null;
  const yjsSynced = !!sharedDoc && yjsDocSynced === true;
  const inRoom = isCollaborating || !!sharedDoc;

  const editRole = useLatchedHostRole(role, sharedDoc);
  const canEdit = canEditSubDoc({ role: editRole, session, isCollaborating: inRoom }, kind);
  const nodeData = getNode(nodeId)?.data as
    { subDoc?: { kind: string; rev: number; payload: unknown } } | undefined;
  const persisted =
    nodeData?.subDoc?.kind === kind ? (nodeData.subDoc.payload as SubDocPayload) : undefined;

  const remote = useSubDocsSelector(subDocsStore, (docs) => docs[nodeId]);
  const remotePayload = remote?.kind === kind ? remote.payload : undefined;

  const [local, setLocal] = useState<SubDocPayload>(
    () => remotePayload ?? persisted ?? defaultPayload(kind),
  );
  const [locked, setLockedState] = useState(
    () =>
      !!(remotePayload as EditorPayload | undefined)?.locked ||
      !!(persisted as EditorPayload | undefined)?.locked,
  );
  const applyingRemote = useRef(false);
  const editBase = useRef<SubDocPayload | undefined>(undefined);
  useLayoutEffect(() => {
    editBase.current = local;
  }, [local]);
  const lastBoardWriteIdsRef = useRef<Set<string> | null>(null);
  const relayBoard = useRef((local as Partial<WhiteboardPayload>).elements ?? []);
  const appliedRemote = useRef(false);
  const revRef = useRef(remote?.rev ?? nodeData?.subDoc?.rev ?? 0);
  const [revState, setRevState] = useState(revRef.current);
  const effectiveHost = editRole === 'host';
  const prevDocIdentityRef = useRef<unknown>(sharedDoc);

  useEffect(() => {
    const prevDoc = prevDocIdentityRef.current;
    if (prevDoc === sharedDoc) return;
    prevDocIdentityRef.current = sharedDoc;
    appliedRemote.current = false;
    lastBoardWriteIdsRef.current = null;
    seededToYjs.current = false;
    if (prevDoc !== null) {
      heldWrite.current = null;
    }
    if (prevDoc !== null || heldWrite.current === null) {
      const nextPayload = remotePayload ?? persisted ?? defaultPayload(kind);
      editBase.current = nextPayload;
      setLocal(nextPayload);
      if (kind === 'whiteboard') {
        relayBoard.current = (nextPayload as WhiteboardPayload).elements ?? [];
      }
      revRef.current = remote?.rev ?? nodeData?.subDoc?.rev ?? 0;
      setRevState(revRef.current);
    }
  }, [sharedDoc, kind, remotePayload, persisted, remote?.rev, nodeData?.subDoc?.rev]);

  const holdApplyingRemote = useCallback(() => {
    applyingRemote.current = true;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      applyingRemote.current = false;
    };
    queueMicrotask(release);
    const raf =
      typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => release()) : 0;
    return () => {
      if (raf) cancelAnimationFrame(raf);
      release();
    };
  }, []);

  useEffect(() => {
    if (!remotePayload) return;
    const nextRev = remote?.rev ?? 0;
    if (yjsSubdoc) return;
    if (appliedRemote.current && nextRev <= revRef.current) return;
    appliedRemote.current = true;
    const stopHold = holdApplyingRemote();
    setLocal(remotePayload);
    if (kind === 'whiteboard') {
      const elements = (remotePayload as WhiteboardPayload).elements ?? [];
      relayBoard.current = elements;
      lastBoardWriteIdsRef.current = new Set(elements.map((el) => el.id));
    }
    revRef.current = nextRev;
    setRevState(nextRev);
    if ((remotePayload as EditorPayload).locked != null) {
      setLockedState(!!(remotePayload as EditorPayload).locked);
    }
    return stopHold;
  }, [remotePayload, remote?.rev, isHost, yjsSubdoc, holdApplyingRemote, kind]);

  const writeOrigin = useRef({}).current;

  useEffect(() => {
    if (!sharedDoc) return;
    const skipOrigin = kind === 'whiteboard' ? undefined : writeOrigin;
    return observeSubdocPanel(
      sharedDoc,
      nodeId,
      (snap) => {
        if (!snap || snap.kind !== kind) return;
        const stopHold = holdApplyingRemote();
        try {
          setLocal(snap.payload);
          revRef.current = snap.rev;
          setRevState((shown) => Math.max(shown + 1, snap.rev));
          if ((snap.payload as EditorPayload).locked != null) {
            setLockedState(!!(snap.payload as EditorPayload).locked);
          }
        } finally {
          stopHold();
        }
      },
      skipOrigin,
    );
  }, [sharedDoc, nodeId, kind, holdApplyingRemote, writeOrigin]);

  const lastNodeWrite = useRef<SubDocPayload | null>(null);
  const writeNode = useCallback(
    ({ payload, rev }: { payload: SubDocPayload; rev: number }) => {
      const snap = snapshotFromPayload(nodeId, kind, rev, payload);
      lastNodeWrite.current = payload;
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, subDoc: snap as typeof n.data.subDoc } } : n,
        ),
      );
    },
    [nodeId, kind, setNodes],
  );
  const nodePersist = useTrailingWrite(NODE_PERSIST_MS, writeNode);
  const persistToNode = useCallback(
    (payload: SubDocPayload, rev: number) => nodePersist.schedule({ payload, rev }),
    [nodePersist],
  );

  const seenPersisted = useRef(persisted);
  useEffect(() => {
    const outsideWrite = persisted !== seenPersisted.current && persisted !== lastNodeWrite.current;
    seenPersisted.current = persisted;
    if (inRoom || !persisted) return;
    const pending = nodePersist.pending.current;
    if (pending && !outsideWrite) {
      setLocal(pending.value.payload);
      return;
    }
    nodePersist.cancel();
    setLocal(persisted);
  }, [persisted, inRoom, nodePersist]);

  const heldWrite = useRef<{
    payload: SubDocPayload;
    removedIds: string[];
    base: SubDocPayload | undefined;
  } | null>(null);
  useEffect(() => {
    if (!inRoom) heldWrite.current = null;
  }, [inRoom]);
  useEffect(() => {
    if (!sharedDoc || !yjsSynced) return;
    const held = heldWrite.current;
    heldWrite.current = null;
    if (!held) return;
    const shared = readSubdocPanel(sharedDoc, nodeId);
    if (kind !== 'whiteboard' && shared?.kind === kind && hasContent(shared.payload, kind)) {
      const roomText = (shared.payload as NotesPayload | EditorPayload).text ?? '';
      const heldText = (held.payload as NotesPayload | EditorPayload).text ?? '';
      const baseText = (held.base as NotesPayload | EditorPayload | undefined)?.text ?? '';
      const merged = mergePreSyncText(roomText, heldText, baseText);
      if (merged === roomText) return;
      writeYjsSubdoc(sharedDoc, nodeId, kind, { ...held.payload, text: merged }, revRef.current);
      return;
    }
    writeYjsSubdoc(sharedDoc, nodeId, kind, held.payload, revRef.current, held.removedIds);
  }, [sharedDoc, yjsSynced, nodeId, kind]);

  const seededToYjs = useRef(false);
  useEffect(() => {
    if (!isCollaborating) {
      seededToYjs.current = false;
      return;
    }
    if (!isHost || !sharedDoc || !yjsSynced || seededToYjs.current) return;
    const prepared = nodePersist.pending.current?.value.payload ?? persisted;
    if (!hasContent(prepared, kind)) return;
    if (bindSubdocRoot(sharedDoc).has(nodeId)) return;
    seededToYjs.current = true;
    writeYjsSubdoc(sharedDoc, nodeId, kind, prepared as SubDocPayload, revRef.current);
  }, [isCollaborating, isHost, sharedDoc, yjsSynced, nodeId, kind, persisted, nodePersist]);

  const wasCollaborating = useRef(isCollaborating);
  useEffect(() => {
    const started = isCollaborating && !wasCollaborating.current;
    wasCollaborating.current = isCollaborating;
    const pending = nodePersist.pending.current;
    if (!started || !isHost || !pending) return;
    const { payload, rev } = pending.value;
    setSubDocs((docs) => ({ ...docs, [nodeId]: snapshotFromPayload(nodeId, kind, rev, payload) }));
  }, [isCollaborating, isHost, nodeId, kind, nodePersist, setSubDocs]);

  const publishLocal = useCallback(
    (next: SubDocPayload) => {
      revRef.current += 1;
      const snap = snapshotFromPayload(nodeId, kind, revRef.current, next);
      persistToNode(next, revRef.current);
      if (isCollaborating && isHost) {
        setSubDocs((docs) => ({ ...docs, [nodeId]: snap }));
      }
    },
    [nodeId, kind, persistToNode, isCollaborating, isHost, setSubDocs],
  );

  const relayPatch = useTrailingWrite(RELAY_PATCH_MS, emitSubDoc);
  useEffect(() => registerRelayFlush(relayPatch.flush), [registerRelayFlush, relayPatch]);
  useOnPageHidden(() => {
    nodePersist.flush();
    relayPatch.flush();
  });

  const setPayload = useCallback(
    (next: SubDocPayload) => {
      if (!canEdit || locked || applyingRemote.current) return;
      setLocal(next);

      if (!inRoom) {
        persistToNode(next, revRef.current);
        return;
      }

      let removedIds: string[] = [];
      if (kind === 'whiteboard') {
        const diff = diffWhiteboardActiveIds(
          next as WhiteboardPayload,
          lastBoardWriteIdsRef.current,
        );
        removedIds = diff.removedIds;
        lastBoardWriteIdsRef.current = diff.activeIds;
      }

      const accumulateHeldWrite = () => {
        const mergedRemovedIds =
          removedIds.length > 0 || (heldWrite.current?.removedIds.length ?? 0) > 0
            ? Array.from(new Set([...(heldWrite.current?.removedIds ?? []), ...removedIds]))
            : [];
        heldWrite.current = {
          payload: next,
          removedIds: mergedRemovedIds,
          base: heldWrite.current ? heldWrite.current.base : editBase.current,
        };
      };

      const writeShared = (doc: Y.Doc) => {
        if (!yjsSynced) {
          accumulateHeldWrite();
          return;
        }
        const base = editBase.current;
        editBase.current = next;
        const stored = writeYjsSubdoc(
          doc,
          nodeId,
          kind,
          next,
          revRef.current,
          removedIds,
          writeOrigin,
          base,
        );
        if (!stored || sameTextPayload(stored, next)) return;
        setLocal(stored);
        persistToNode(stored, revRef.current);
        if (effectiveHost && isCollaborating) {
          setSubDocs((docs) => ({
            ...docs,
            [nodeId]: snapshotFromPayload(nodeId, kind, revRef.current, stored),
          }));
        }
      };

      if (effectiveHost) {
        publishLocal(next);
        if (sharedDoc) writeShared(sharedDoc);
        else if (yjsSubdoc) accumulateHeldWrite();
        return;
      }

      revRef.current += 1;
      persistToNode(next, revRef.current);
      if (kind === 'whiteboard') broadcastCandidateActivity('board', nodeId);
      else if (kind === 'collab-code') broadcastCandidateActivity('code', nodeId);

      if (sharedDoc) {
        writeShared(sharedDoc);
        return;
      }
      if (yjsSubdoc) {
        accumulateHeldWrite();
        return;
      }

      if (kind === 'whiteboard') {
        const board = (next as WhiteboardPayload).elements ?? [];
        const waiting = relayPatch.pending.current?.value;
        const patch = relayWhiteboardPatch(
          relayBoard.current,
          board,
          waiting?.[SUBDOC_TAG] === 'patch-whiteboard' ? waiting : null,
          nodeId,
          revRef.current,
        );
        relayBoard.current = board;
        if (patch) relayPatch.schedule(patch);
      } else if (kind === 'notes') {
        relayPatch.schedule({
          [SUBDOC_TAG]: 'patch-notes',
          nodeId,
          text: (next as NotesPayload).text,
          rev: revRef.current,
        });
      } else {
        const ed = next as EditorPayload;
        relayPatch.schedule({
          [SUBDOC_TAG]: 'patch-editor',
          nodeId,
          text: ed.text,
          language: ed.language,
          rev: revRef.current,
        });
      }
    },
    [
      canEdit,
      locked,
      inRoom,
      effectiveHost,
      kind,
      nodeId,
      relayPatch,
      persistToNode,
      publishLocal,
      sharedDoc,
      yjsSubdoc,
      yjsSynced,
      broadcastCandidateActivity,
      writeOrigin,
      isCollaborating,
      setSubDocs,
    ],
  );

  const setLocked = useCallback(
    (value: boolean) => {
      if (!effectiveHost) return;
      setLockedState(value);
      if (kind !== 'collab-code') return;
      const basePayload = (editBase.current ?? local) as EditorPayload;
      const next = { ...basePayload, locked: value };
      editBase.current = next;
      publishLocal(next);
      setLocal(next);
      if (sharedDoc && yjsSynced) {
        writeEditorSubdoc(sharedDoc, nodeId, next, revRef.current, writeOrigin, basePayload);
      } else if (sharedDoc || yjsSubdoc) {
        heldWrite.current = {
          payload: next,
          removedIds: [],
          base: heldWrite.current ? heldWrite.current.base : local,
        };
      }
    },
    [
      effectiveHost,
      kind,
      local,
      publishLocal,
      sharedDoc,
      yjsSubdoc,
      yjsSynced,
      nodeId,
      writeOrigin,
    ],
  );

  const lastCursorEmit = useRef(0);
  const onPointerUpdate = useCallback(
    (payload: { pointer: { x: number; y: number }; button: 'up' | 'down' }) => {
      if (!isCollaborating) return;
      const now = Date.now();
      if (now - lastCursorEmit.current < CURSOR_EMIT_MS) return;
      lastCursorEmit.current = now;
      emitSubDoc({
        [SUBDOC_TAG]: 'cursor',
        nodeId,
        kind,
        x: payload.pointer.x,
        y: payload.pointer.y,
      });
    },
    [isCollaborating, emitSubDoc, nodeId, kind],
  );

  const cursorSubscribe = useCallback(
    (listener: () => void) => subscribeSubDocCursors(nodeId, listener),
    [nodeId, subscribeSubDocCursors],
  );
  const cursorSnapshot = useCallback(() => getSubDocCursors(nodeId), [getSubDocCursors, nodeId]);
  const cursors = useSyncExternalStore(cursorSubscribe, cursorSnapshot, cursorSnapshot);
  const remoteCursors = useMemo(() => {
    return Object.entries(cursors).map(([peerId, c]) => ({
      peerId,
      name: c.name,
      color: c.color,
      x: c.x,
      y: c.y,
      ...(c.line != null ? { line: c.line } : {}),
    }));
  }, [cursors]);

  return useMemo(
    () => ({
      payload: local,
      setPayload,
      readOnly: !canEdit || locked,
      isLive: isCollaborating,
      locked,
      setLocked,
      dark: theme !== 'light',
      rev: revState,
      ...(kind === 'whiteboard' ? { onPointerUpdate } : {}),
      remoteCursors,
    }),
    [
      local,
      setPayload,
      canEdit,
      locked,
      isCollaborating,
      setLocked,
      theme,
      revState,
      kind,
      onPointerUpdate,
      remoteCursors,
    ],
  );
}
