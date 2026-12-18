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
  emptyEditorPayload,
  emptyNotesPayload,
  emptyWhiteboardPayload,
  type EditorPayload,
  type NotesPayload,
  type SubDocKind,
  type SubDocPayload,
  type WhiteboardPayload,
} from '../protocol/subdocProtocol';
import { relayWhiteboardPatch, snapshotFromPayload } from '../protocol/subdocMerge';
import { mergePreSyncText } from '../protocol/textDiff';
import { canEditSubDoc } from '../protocol/subdocPermissions';
import type { Role } from '@/surfaces/collaboration/realtime';
import { computeStrokeSignature } from '@/lib/canvas/ideaSketchBasics';
import { useYjsCollab } from '../yjs/YjsCollabContext';
import { yjsSubdocsEnabled } from '../yjs/yjsConfig';
import type * as Y from 'yjs';
import {
  bindSubdocRoot,
  observeSubdocPanel,
  readSubdocPanel,
  writeEditorSubdoc,
  writeNotesSubdoc,
  writeWhiteboardSubdoc,
} from '../yjs/yjsSubdocBinding';

function defaultPayload(kind: SubDocKind): SubDocPayload {
  if (kind === 'whiteboard') return emptyWhiteboardPayload();
  if (kind === 'notes') return emptyNotesPayload();
  return emptyEditorPayload();
}

function hasContent(payload: SubDocPayload | undefined, kind: SubDocKind): boolean {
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
function writeYjsSubdoc(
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

function sameTextPayload(a: NotesPayload | EditorPayload, b: SubDocPayload): boolean {
  const x = a as EditorPayload;
  const y = b as EditorPayload;
  return x.text === y.text && x.language === y.language && !!x.locked === !!y.locked;
}

/** Hover-cursor stream cadence (~11/s) — well inside the relay's 20 msg/s budget. */
const CURSOR_EMIT_MS = 90;

/**
 * Node-data write window. The panel shows each keystroke at once (local state)
 * and the transports publish it at once; only the copy in React Flow node data
 * waits, because each write re-renders the whole canvas stage and re-runs every
 * hook keyed on `nodes`.
 */
const NODE_PERSIST_MS = 250;

/**
 * Guest relay-patch window (Yjs off). Notes and editor patches carry the whole
 * text and board edits fold into one patch, so neither typing nor drawing uses up
 * the relay's 20 msg/s room budget. Mirrors the host's content publish (CONTENT_PUBLISH_MS).
 */
const RELAY_PATCH_MS = 150;

/**
 * Coalesce writes into one per window: the first call arms a timer, later calls
 * replace the pending value, and the timer (or `flush`) delivers the newest one.
 * The window is not reset by later calls, so a steady typist is never starved.
 */
function useTrailingWrite<T>(windowMs: number, deliver: (value: T) => void) {
  const pending = useRef<{ value: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deliverRef = useRef(deliver);
  deliverRef.current = deliver;

  const flush = useCallback(() => {
    if (timer.current != null) clearTimeout(timer.current);
    timer.current = null;
    const next = pending.current;
    pending.current = null;
    if (next) deliverRef.current(next.value);
  }, []);

  const schedule = useCallback(
    (value: T) => {
      pending.current = { value };
      if (timer.current == null) timer.current = setTimeout(flush, windowMs);
    },
    [flush, windowMs],
  );

  const cancel = useCallback(() => {
    if (timer.current != null) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
  }, []);

  // Whatever is still pending when the panel goes away is delivered, not dropped,
  // and from a layout cleanup: a commit runs all of those before any passive one.
  // On a whole-tree unmount the room provider, an ancestor, closes its socket in
  // a passive cleanup that would otherwise run before the panel's.
  useLayoutEffect(() => flush, [flush]);

  return useMemo(() => ({ schedule, flush, cancel, pending }), [schedule, flush, cancel]);
}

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

/**
 * The seat's role for its own edit rights, with the host remembered across a
 * relay blip: `role` is null until the next welcome, and on a locked board a
 * null role read as a locked guest, so the host's editor went read-only and
 * refused keystrokes. The latch belongs to one shared document (`scope`).
 */
export function useLatchedHostRole(role: Role | null, scope: unknown): Role | null {
  const latch = useRef<{ scope: unknown; host: boolean }>({ scope, host: false });
  if (latch.current.scope !== scope) latch.current = { scope, host: false };
  if (role === 'host') latch.current.host = true;
  return role ?? (latch.current.host ? 'host' : null);
}

export function useSubDocSync(kind: SubDocKind): SubDocSyncResult {
  // Prefer React Flow node id; fall back to a per-mount id so panels without a
  // node id do not share one 'unknown' subdoc namespace and overwrite each other.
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
  /**
   * The room's shared document. It outlives a relay-socket blip (during which
   * `isCollaborating` is false), so its presence — not the relay's status — is
   * what says this panel is still in a room.
   */
  const sharedDoc = yjsSubdoc ? yjsDoc : null;
  /**
   * Nothing is written into the shared document before it has merged the
   * server's copy. A panel map created locally before then does not merge with
   * the one the room already has under this node id: Yjs keeps one of the two,
   * and when it kept the local one, a stale or half-typed copy replaced the live
   * code, notes or board for everyone.
   */
  const yjsSynced = !!sharedDoc && yjsDocSynced === true;
  const inRoom = isCollaborating || !!sharedDoc;

  const editRole = useLatchedHostRole(role, sharedDoc);
  const canEdit = canEditSubDoc({ role: editRole, session, isCollaborating: inRoom }, kind);
  const nodeData = getNode(nodeId)?.data as
    | { subDoc?: { kind: string; rev: number; payload: unknown } }
    | undefined;
  const persisted =
    nodeData?.subDoc?.kind === kind ? (nodeData.subDoc.payload as SubDocPayload) : undefined;

  // This node's snapshot only: another panel's keystroke must not re-render this one.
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
  /**
   * The payload the panel last showed: what its next edit is made from. A text
   * write applies only the change made on top of it, since the shared text can
   * already hold a peer's edit the panel has not rendered, and writing the
   * keystroke's whole payload reverted that edit for everyone.
   */
  const editBase = useRef<SubDocPayload | undefined>(undefined);
  useLayoutEffect(() => {
    editBase.current = local;
  }, [local]);
  /**
   * Active IDs of the last board this client wrote. Whiteboard removals are
   * diffed against it rather than against `local` or the shared map: an
   * Excalidraw payload is debounced, so it is routinely captured before a
   * peer's element arrives and must not be read as "the peer's element is gone".
   */
  const lastBoardWriteIdsRef = useRef<Set<string> | null>(null);
  // Relay fallback: the board this guest last relayed or adopted, its patches' base. The store's
  // copy can hold an envelope the panel dropped as stale, whose elements it never showed.
  const relayBoard = useRef((local as Partial<WhiteboardPayload>).elements ?? []);
  /** Whether any remote envelope has been adopted; the first one always wins. */
  const appliedRemote = useRef(false);
  const revRef = useRef(remote?.rev ?? nodeData?.subDoc?.rev ?? 0);
  const [revState, setRevState] = useState(revRef.current);

  const holdApplyingRemote = useCallback(() => {
    applyingRemote.current = true;
    // Echoes may land on a microtask — hold the guard across that tick (and one
    // frame) like canvas sync so local setPayload doesn't bounce the remote write.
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
    // Only apply remote if it has a newer revision. The `&& isHost` on this guard
    // exempted guests entirely, so a re-broadcast of an older envelope overwrote
    // edits the guest had already made locally. The first envelope is always
    // applied, since an unbumped host doc legitimately arrives at rev 0.
    if (appliedRemote.current && nextRev <= revRef.current) return;
    appliedRemote.current = true;
    const stopHold = holdApplyingRemote();
    setLocal(remotePayload);
    if (kind === 'whiteboard') relayBoard.current = (remotePayload as WhiteboardPayload).elements;
    revRef.current = nextRev;
    setRevState(nextRev);
    if ((remotePayload as EditorPayload).locked != null) {
      setLockedState(!!(remotePayload as EditorPayload).locked);
    }
    return stopHold;
  }, [remotePayload, remote?.rev, isHost, yjsSubdoc, holdApplyingRemote, kind]);

  /**
   * Tags this panel's own text writes. Their echo re-read the whole document
   * and re-rendered the panel with text it already shows. A whiteboard keeps
   * its echo: its debounced payload can predate a peer's element, and the
   * read-back is what restores it.
   */
  const writeOrigin = useRef({}).current;

  // Phase B.4: reconcile panel state from Yjs subdoc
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
          // Every read-back is news to the panel. Two people drawing at once
          // both write the same next rev, so the board — which redraws only
          // when `rev` climbs — never showed the other one's stroke.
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

  /** The payload this hook last wrote into node data, to tell its own echo from an outside write. */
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
      // Node data trails local state while a write is pending: our own earlier
      // write landing, or the session ending, must not roll the panel back over
      // what was typed since.
      setLocal(pending.value.payload);
      return;
    }
    // An outside write (undo, a restored board) replaces a pending write, as it
    // would have replaced a landed one.
    nodePersist.cancel();
    setLocal(persisted);
  }, [persisted, inRoom, nodePersist]);

  /**
   * The newest edit made while the shared document had not synced yet. It is
   * not written then (see `yjsSynced`); the first sync decides what becomes of it.
   */
  const heldWrite = useRef<{
    payload: SubDocPayload;
    removedIds: string[];
    /** What the panel showed when the held typing began: the merge base for its text. */
    base: SubDocPayload | undefined;
  } | null>(null);
  // Dropped when the panel leaves the room, not when the document is detached:
  // a guest in the waiting room has no document yet, and the edits made there
  // are what the first sync after admission replays.
  useEffect(() => {
    if (!inRoom) heldWrite.current = null;
  }, [inRoom]);
  useEffect(() => {
    if (!sharedDoc || !yjsSynced) return;
    const held = heldWrite.current;
    heldWrite.current = null;
    if (!held) return;
    const shared = readSubdocPanel(sharedDoc, nodeId);
    // Not tagged `writeOrigin`: the sync already put the room's text in the
    // panel, so the replay has to echo back, or the panel keeps the room's
    // text and the typist's next keystroke diffs the replayed part away.
    // A board is a set of elements, so the early strokes are simply added.
    // Text that extends the room is kept. Divergent text typed before the
    // first sync does not replace or append to notes the room already holds.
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

  // A host who prepares a board *before* opening the room only has that content
  // in node data — nothing writes it to Yjs until the host next edits, so guests
  // used to join to a blank board. (It previously arrived in the unauthenticated
  // invite-token response, which meant anything that followed the link could
  // read the whole board.) Publish it once on connect — after the first sync,
  // and only when the room has no entry for this panel at all. Seeding a document
  // that had not synced yet (every reconnect used to hand the host a new, empty
  // one) put the host's node-data copy up against the room's live panel, and an
  // entry the room holds but someone emptied is their edit, not a gap to refill.
  const seededToYjs = useRef(false);
  useEffect(() => {
    if (!isCollaborating) {
      seededToYjs.current = false;
      return;
    }
    if (!isHost || !sharedDoc || !yjsSynced || seededToYjs.current) return;
    // Node data trails the panel while a write is pending; seeding it rolled the
    // panel back over the last edits (the seed echoes into local state).
    const prepared = nodePersist.pending.current?.value.payload ?? persisted;
    if (!hasContent(prepared, kind)) return;
    if (bindSubdocRoot(sharedDoc).has(nodeId)) return;
    seededToYjs.current = true;
    writeYjsSubdoc(sharedDoc, nodeId, kind, prepared as SubDocPayload, revRef.current);
  }, [isCollaborating, isHost, sharedDoc, yjsSynced, nodeId, kind, persisted, nodePersist]);

  // The relay seed (useCanvasDocSync) builds the host's first envelope from node
  // data too, and the panel adopts that envelope. Publish the pending write to
  // the store as well: the seed never overwrites an entry the store holds.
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
        const wb = next as WhiteboardPayload;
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
        for (const id of lastBoardWriteIdsRef.current ?? []) {
          if (!activeIds.has(id)) removedIds.push(id);
        }
        lastBoardWriteIdsRef.current = activeIds;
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

      // Into the shared document once it has synced — also while its connection
      // is down, since edits on top of a synced document merge when it returns.
      const writeShared = (doc: Y.Doc) => {
        if (!yjsSynced) {
          accumulateHeldWrite();
          return;
        }
        const base = editBase.current;
        // Until the panel re-renders, its next keystroke is made on top of `next`.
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
        // The write kept a peer's edit `next` was missing; the panel shows it too.
        setLocal(stored);
        persistToNode(stored, revRef.current);
        if (isHost && isCollaborating) {
          setSubDocs((docs) => ({
            ...docs,
            [nodeId]: snapshotFromPayload(nodeId, kind, revRef.current, stored),
          }));
        }
      };

      // On the Yjs transport a detached document (the guest is not admitted
      // yet, or the first mint failed) is not a reason to fall back to relay
      // patches: the host drops those while Yjs is on, and the first sync then
      // replaced what was typed. Hold the edit for that sync instead.
      const holdDetached = () => {
        accumulateHeldWrite();
      };

      if (isHost) {
        publishLocal(next);
        if (sharedDoc) writeShared(sharedDoc);
        else if (yjsSubdoc) holdDetached();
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
        holdDetached();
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
      isHost,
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
      if (!isHost) return;
      setLockedState(value);
      if (kind !== 'collab-code') return;
      const next = { ...(local as EditorPayload), locked: value };
      publishLocal(next);
      setLocal(next);
      if (sharedDoc && yjsSynced) {
        writeEditorSubdoc(
          sharedDoc,
          nodeId,
          next,
          revRef.current,
          writeOrigin,
          local as EditorPayload,
        );
      } else if (sharedDoc || yjsSubdoc) {
        heldWrite.current = {
          payload: next,
          removedIds: [],
          base: heldWrite.current ? heldWrite.current.base : local,
        };
      }
    },
    [isHost, kind, local, publishLocal, sharedDoc, yjsSubdoc, yjsSynced, nodeId, writeOrigin],
  );

  // Presence streams on hover as well as while drawing, throttled per panel.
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
