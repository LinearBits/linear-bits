import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Y from 'yjs';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { useYjsCollab } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import {
  EMPTY_IDEA_BOARD,
  IDEA_NOTE_LIMIT,
  UNTRACKED_ORIGIN,
  addIdeaLink,
  addIdeaNote,
  addIdeaStroke,
  clearIdeaStrokes,
  addIdeaSection,
  addIdeaTemplate,
  arrangeIdeaBoard,
  canLinkIdeaNotes,
  duplicateIdeaNote,
  groupIdeaNotes,
  ideaBoardMaps,
  insertIdeaLink,
  insertIdeaNoteOnLink,
  moveIdeaNotes,
  createIdeaBoardReadCache,
  invalidateIdeaBoardCache,
  readIdeaBoard,
  readIdeaNote,
  reconnectIdeaLink,
  removeIdeaItems,
  removeIdeaLink,
  removeIdeaNote,
  removeIdeaNoteBridged,
  removeIdeaSection,
  removeIdeaStrokes,
  removeStrokesBySignatures,
  replaceIdeaStrokes,
  removeInterviewCardsFromBoard,
  reverseIdeaLink,
  setIdeaNoteMedia,
  setIdeaNoteMeta,
  setIdeaTimer,
  styleIdeaLink,
  toggleIdeaVote,
  updateIdeaLink,
  updateIdeaNote,
  updateIdeaNoteBlocks,
  ideaPageFits,
  updateIdeaNoteRich,
  updateIdeaSection,
  type IdeaBoardSnapshot,
  type IdeaLinkStyle,
  type IdeaNote,
  type IdeaNoteMetaPatch,
  type IdeaNotePreset,
  type IdeaSection,
  type IdeaTemplate,
  type IdeaVisibility,
} from './ideaBoardDocument';
import { pasteIdeaClipboard, type IdeaClipboard } from './ideaBoardClipboard';
import { isInterviewerCard, withoutInterviewCards } from './ideaInterviewPanels';
import type { Rect } from './ideaBoardGeometry';
import {
  OWNER_META_KEY,
  audienceSnapshot,
  boardSharePolicyOf,
  guestMay,
  guestMayAdd,
  readShareDefaults,
  sharedOnly,
  type GuestWrite,
} from './boardSharePolicy';
import { setAudiencePreview, useBoardShareView } from './boardShareView';
import {
  SOLO_LAYER_KEY,
  createPrivateLayerReadCache,
  invalidatePrivateLayerCache,
  lastRoomLayerKey,
  mergeBoardLayers,
  moveBetweenLayers,
  privateLayerDoc,
  privateLayerKey,
  readPrivateLayer,
  rememberRoomLayer,
  retagLocalItems,
  setLocalNoteSection,
  type LayerItems,
  type LayerMove,
} from './ideaBoardPrivateLayer';

import { getLocalIdeaBoardDoc, isLiveRoomCopy } from './localIdeaBoardDoc';
import { useBoardLocalOwner } from './boardLocalOwner';
import {
  DEFAULT_PAGE_ID,
  addIdeaPage,
  duplicateIdeaPage,
  duplicateLocalPageItems,
  ideaPagesMap,
  itemsOnPage,
  moveIdeaPage,
  moveToIdeaPage,
  pagesSideBySide,
  readIdeaPages,
  removeIdeaPage,
  renameIdeaPage,
  tagNewItemsWithPage,
  type IdeaBoardPage,
} from './ideaBoardPages';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { roomSyncStatus, type BoardSyncStatus } from './boardSyncStatus';
import { PIN_META_KEY, isLocked } from './ideaBoardNavigation';

/** Where a board item lives: the room's shared document, or this browser's local layer. */
export type IdeaBoardLayer = 'shared' | IdeaVisibility;

type HistoryEntry = 'shared' | 'local' | { undo: () => void; redo: () => void };

interface Layers {
  shared: IdeaBoardSnapshot;
  local: IdeaBoardSnapshot;
}

const EMPTY_LAYERS: Layers = { shared: EMPTY_IDEA_BOARD, local: EMPTY_IDEA_BOARD };

/** The part of the board on one page; links show when both ends do. */
/**
 * The page an item shows on. One whose page is gone (deleted by someone else
 * while it sat in a private layer, or written by an older client after the
 * first page was deleted) shows on the first page instead of vanishing.
 */
function pageResolver(pages: readonly IdeaBoardPage[]) {
  const known = new Set(pages.map((page) => page.id));
  const first = pages[0]?.id ?? DEFAULT_PAGE_ID;
  return (item: { page?: string | undefined }) => {
    const page = item.page ?? DEFAULT_PAGE_ID;
    return known.has(page) ? page : first;
  };
}

function onPage(
  view: IdeaBoardSnapshot,
  page: string,
  pageOf: (item: { page?: string | undefined }) => string,
): IdeaBoardSnapshot {
  const here = (item: { page?: string | undefined }) => pageOf(item) === page;
  if (view.notes.every(here) && view.sections.every(here)) return view;
  const notes = view.notes.filter(here);
  const ids = new Set(notes.map((note) => note.id));
  return {
    ...view,
    notes,
    sections: view.sections.filter(here),
    links: view.links.filter((link) => ids.has(link.source) && ids.has(link.target)),
  };
}
const DEBRIEF_LAYER_KEY = 'debrief';

export function useIdeaBoardDocument(
  author: string,
  canEdit: boolean,
  voterId = '',
  /** A candidate in a live interview: interviewer tool cards stay out of their board. */
  hideInterviewTools = false,
  /** Out of a room: show this document instead of the solo board (the debrief's room copy). */
  soloOverride: Y.Doc | null = null,
  /** Cards this viewer may not delete or retype (a code card locked by the interviewer). */
  isProtected: (note: IdeaNote) => boolean = () => false,
  /**
   * Out of a room: this board instead of the solo one (a problem's study
   * canvas), with its own private layer and page keys.
   */
  solo: { doc: Y.Doc; key: string } | null = null,
) {
  const { doc: remoteDoc, synced, mode, status, persistenceError, retry, rejoin } = useYjsCollab();
  const collab = useCanvasCollabOptional();
  // The room document is the board only after it has synced. Until then the
  // host of a NEW room keeps editing the device-local document (the prep board
  // or their problem canvas), which seeds the empty room. A host rejoining a
  // room this device already held waits for it: the device copy is not the
  // room, and nothing staged there would reach a room already seeded. A guest
  // never writes into their own board (a `?canvas=` guest has their own canvas
  // for the problem) while waiting to join someone else's.
  const inRoom = mode === 'transport';
  const soloDoc = solo?.doc ?? null;
  // The solo board and the local layer are the signed-in account's own: when
  // another account (or a guest) takes over this browser, this re-renders and
  // the getters below hand back that owner's documents (`boardLocalOwner`).
  useBoardLocalOwner();
  const localDoc = soloDoc ?? getLocalIdeaBoardDoc();
  const attached = inRoom && !!remoteDoc && synced;
  const stageLocally = inRoom && !attached && !rejoin && (!collab || collab.isHost);
  const doc = attached
    ? remoteDoc
    : stageLocally
      ? localDoc
      : inRoom
        ? null
        : (soloOverride ?? localDoc);
  const isRemote = attached;
  const debrief = !!soloOverride && doc === soloOverride;
  // Who writes to the shared document: a guest's writes go through the room's policy.
  const isGuest = isRemote && !!collab && !collab.isHost;
  const isHost = isRemote && !!collab?.isHost;
  const session = collab?.session;
  // A spectator watches: under Comment access it was still handed the comment
  // tools, and the relay refuses what its read-only seat writes.
  const seatRole = collab?.role;
  const policy = useMemo(() => boardSharePolicyOf(session, seatRole), [session, seatRole]);
  // Whether interviewer cards stay off the room's board (in the host's dock):
  // the room's policy, or this host's saved default before the room has one
  // (the room is seeded from that default). Off a room they always live in the dock.
  const keepInterviewCards = useMemo(
    () =>
      !isRemote ||
      (session?.interviewRuntime?.boardShare
        ? policy.hideInterviewCards
        : readShareDefaults().hideInterviewCards),
    [isRemote, session, policy],
  );
  const keepInterviewCardsRef = useRef(keepInterviewCards);
  keepInterviewCardsRef.current = keepInterviewCards;
  const shareView = useBoardShareView();
  const audience = shareView.audiencePreview;
  const screenSafe = shareView.screenSafe && !audience;

  // This viewer's local layer: per room, the solo board, or (debrief) the room just left.
  // A debrief reopened later (a saved board) has no room layer here: it never
  // shows the solo board's private cards, nor those of the last room this tab was in.
  const layerKey = debrief
    ? ((isLiveRoomCopy(soloOverride) ? lastRoomLayerKey() : null) ?? DEBRIEF_LAYER_KEY)
    : inRoom
      ? privateLayerKey(collab?.room)
      : (solo?.key ?? SOLO_LAYER_KEY);
  const local = privateLayerDoc(layerKey);
  useEffect(() => rememberRoomLayer(layerKey), [layerKey]);
  // The audience preview belongs to the board it was turned on for: leaving it
  // (another room, the solo board, closing) never opens the next one read-only.
  useEffect(() => () => setAudiencePreview(false), [layerKey]);

  // Ready once this document's first snapshot is read: a board that reported
  // ready on the empty placeholder looked new (no fit-to-content on joining).
  const [loadedDoc, setLoadedDoc] = useState<Y.Doc | null>(null);
  const ready = !!doc && loadedDoc === doc && (!inRoom || attached || stageLocally);
  // The debrief copy is for reading: edits there would vanish when it is dropped.
  // A solo board honours canEdit too (read-only while this viewer presents).
  const effectiveCanEdit = canEdit && !debrief;
  // Solo boards still vote: one local voter, never written into a shared room.
  const effectiveVoter = isRemote ? voterId : voterId || 'local-self';
  const [layers, setLayers] = useState<Layers>(EMPTY_LAYERS);
  const [pages, setPages] = useState<IdeaBoardPage[]>(() => readIdeaPages(null));
  // Which page this viewer is on: theirs alone, remembered per board.
  const pageKey = `linear-pad:board-page:${layerKey}`;
  const [pickedPage, setPickedPage] = useState<{ key: string; page: string }>(() => ({
    key: pageKey,
    page: readStorageJson<string>(pageKey, DEFAULT_PAGE_ID),
  }));
  // Another board (solo to room): read its remembered page once, not every render.
  let picked = pickedPage;
  if (picked.key !== pageKey) {
    picked = { key: pageKey, page: readStorageJson<string>(pageKey, DEFAULT_PAGE_ID) };
    setPickedPage(picked);
  }
  const wantedPage = picked.page;
  // A page someone else deleted (or one this board never had) falls back to the first.
  const activePage = pages.some((page) => page.id === wantedPage)
    ? wantedPage
    : (pages[0]?.id ?? DEFAULT_PAGE_ID);
  const activePageRef = useRef(activePage);
  activePageRef.current = activePage;
  const setActivePage = useCallback(
    (page: string) => {
      activePageRef.current = page;
      setPickedPage({ key: pageKey, page });
      writeStorageJson(pageKey, page);
    },
    [pageKey],
  );
  const [history, setHistory] = useState({ canUndo: false, canRedo: false });
  const managers = useRef<{ shared: Y.UndoManager; local: Y.UndoManager } | null>(null);
  const undoOrder = useRef<HistoryEntry[]>([]);
  const redoOrder = useRef<HistoryEntry[]>([]);
  const replaying = useRef(false);
  const migratedDocs = useRef(new WeakSet<Y.Doc>());

  const docReady = !!doc && (!inRoom || attached || stageLocally);
  // Its own effect, ahead of the read below: edit access flipping (presenting,
  // a policy change) must not tear down and re-read the whole board.
  useEffect(() => {
    if (!doc || !docReady || migratedDocs.current.has(doc)) return;
    if (!effectiveCanEdit || isGuest || !keepInterviewCardsRef.current) return;
    migratedDocs.current.add(doc);
    removeInterviewCardsFromBoard(doc);
  }, [doc, docReady, effectiveCanEdit, isGuest]);
  useEffect(() => {
    if (!doc || !docReady) {
      setLayers(EMPTY_LAYERS);
      setLoadedDoc(null);
      return;
    }
    // While a host stages on the device copy `isHost` is still false; the room
    // layer holds their interviewer cards, so it is only cleaned once attached.
    if (local && !isHost && !stageLocally && !migratedDocs.current.has(local)) {
      migratedDocs.current.add(local);
      removeInterviewCardsFromBoard(local);
    }
    const maps = ideaBoardMaps(doc);
    const localMaps = ideaBoardMaps(local);
    // Observers only mark what changed; the board is re-read once per
    // transaction (a delete that touches a card and its links used to re-read
    // it once per map), and untouched cards keep their objects.
    const cache = createIdeaBoardReadCache();
    // The local layer is re-read only when it changed itself; a peer's
    // keystroke leaves its cards' objects as they were.
    const localCache = createPrivateLayerReadCache();
    let dirty = false;
    const refresh = () => {
      dirty = false;
      const shared = readIdeaBoard(doc, cache);
      setLayers({
        shared,
        local: readPrivateLayer(local, new Set(shared.notes.map((note) => note.id)), localCache),
      });
    };
    const markShared = (events: Y.YEvent<Y.AbstractType<unknown>>[]) => {
      invalidateIdeaBoardCache(cache, doc, events);
      dirty = true;
    };
    const markLocal = (events: Y.YEvent<Y.AbstractType<unknown>>[]) => {
      invalidatePrivateLayerCache(localCache, local, events);
      dirty = true;
    };
    const markSession = () => {
      dirty = true;
    };
    const flush = () => {
      if (dirty) refresh();
    };
    // New cards land on this viewer's page; registered before `flush` so the
    // tag is in the same read.
    const tagShared = (transaction: Y.Transaction) =>
      tagNewItemsWithPage(doc, transaction, activePageRef.current);
    const tagLocal = (transaction: Y.Transaction) =>
      tagNewItemsWithPage(local, transaction, activePageRef.current);
    const pagesMap = ideaPagesMap(doc);
    const readPages = () => setPages(readIdeaPages(doc));
    readPages();
    refresh();
    setLoadedDoc(doc);
    pagesMap.observeDeep(readPages);
    doc.on('afterTransaction', tagShared);
    if (local !== doc) local.on('afterTransaction', tagLocal);
    const shared = [maps.notes, maps.sections, maps.links];
    const own = [localMaps.notes, localMaps.sections, localMaps.links];
    for (const map of shared) map.observeDeep(markShared);
    for (const map of own) map.observeDeep(markLocal);
    maps.session.observe(markSession);
    doc.on('afterTransaction', flush);
    if (local !== doc) local.on('afterTransaction', flush);
    return () => {
      pagesMap.unobserveDeep(readPages);
      doc.off('afterTransaction', tagShared);
      if (local !== doc) local.off('afterTransaction', tagLocal);
      for (const map of shared) map.unobserveDeep(markShared);
      for (const map of own) map.unobserveDeep(markLocal);
      maps.session.unobserve(markSession);
      doc.off('afterTransaction', flush);
      if (local !== doc) local.off('afterTransaction', flush);
    };
  }, [doc, docReady, local, isHost, stageLocally]);

  // What this screen shows. A guest's view of the shared document goes through
  // the room's policy; the audience preview shows the host exactly that.
  // Every page as this viewer may see it; the screen shows one page of it.
  const fullView = useMemo<IdeaBoardSnapshot>(() => {
    const shared = isGuest || audience ? audienceSnapshot(layers.shared, policy) : layers.shared;
    let view = audience ? shared : mergeBoardLayers(shared, layers.local);
    if (screenSafe) view = withoutInterviewCards(sharedOnly(view), isInterviewerCard);
    // An interview's guests are candidates, who never get interviewer or tool
    // cards: the host's audience preview leaves them out too.
    const candidateView = hideInterviewTools || (audience && session?.kind === 'interview');
    return candidateView ? withoutInterviewCards(view, isInterviewerCard) : view;
  }, [layers, isGuest, audience, policy, screenSafe, hideInterviewTools, session?.kind]);
  const pageOf = useMemo(() => pageResolver(pages), [pages]);
  const snapshot = useMemo(
    () => onPage(fullView, activePage, pageOf),
    [fullView, activePage, pageOf],
  );
  // Cards per page, for the page tabs.
  const pageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of fullView.notes) {
      const page = pageOf(note);
      counts.set(page, (counts.get(page) ?? 0) + 1);
    }
    return counts;
  }, [fullView, pageOf]);
  // Files, links and the room get the whole board: every page, side by side.
  const exportable = useMemo(
    () =>
      sharedOnly(
        pagesSideBySide(
          {
            ...fullView,
            notes: fullView.notes.map((note) => ({ ...note, page: pageOf(note) })),
            sections: fullView.sections.map((section) => ({ ...section, page: pageOf(section) })),
          },
          pages,
        ),
      ),
    [fullView, pageOf, pages],
  );
  const latest = useRef({ layers, snapshot, fullView, pageOf });
  latest.current = { layers, snapshot, fullView, pageOf };

  const syncHistory = useCallback(
    () =>
      setHistory({
        canUndo: undoOrder.current.length > 0,
        canRedo: redoOrder.current.length > 0,
      }),
    [],
  );

  // Local history: only this client's edits (default transaction origin)
  // undo, so Cmd+Z never rewinds a teammate's move. Drags commit once at
  // pointer-up, so one undo restores the pre-drag spot. The shared document
  // and the local layer each have a manager; one ordered list replays them
  // (and layer moves) in the order they happened.
  useEffect(() => {
    undoOrder.current = [];
    redoOrder.current = [];
    if (!doc || !ready) {
      managers.current = null;
      syncHistory();
      return;
    }
    const scope = (target: Y.Doc) => {
      const maps = ideaBoardMaps(target);
      return [maps.notes, maps.sections, maps.links, ideaPagesMap(target)];
    };
    const shared = new Y.UndoManager(scope(doc), { captureTimeout: 300 });
    const own = new Y.UndoManager(scope(local), { captureTimeout: 300 });
    const pair = { shared, local: own };
    managers.current = pair;
    const watch =
      (which: 'shared' | 'local', other: Y.UndoManager) => (event: { type: string }) => {
        if (replaying.current || event.type !== 'undo') return;
        undoOrder.current.push(which);
        redoOrder.current = [];
        other.clear(false, true);
        syncHistory();
      };
    shared.on('stack-item-added', watch('shared', own));
    own.on('stack-item-added', watch('local', shared));
    syncHistory();
    return () => {
      shared.destroy();
      own.destroy();
      if (managers.current === pair) managers.current = null;
    };
  }, [doc, ready, local, syncHistory]);

  const editable = !!doc && ready && effectiveCanEdit && !audience;

  /** A write to the shared document; a guest's is checked against the room's policy. */
  const writeShared = <T>(
    fn: (active: Y.Doc) => T,
    check: GuestWrite = { op: 'board' },
  ): T | undefined => {
    if (!editable || !doc) return undefined;
    if (isGuest && !guestMay(policy.guestAccess, check, voterId)) return undefined;
    // Until the room knows who this guest is, nothing they add is stamped as
    // theirs, and a vote keyed '' would be every such guest's.
    if (isGuest && !voterId && (check.op === 'add' || check.op === 'vote')) return undefined;
    return fn(doc);
  };
  /** A write to this browser's local layer (never leaves it). */
  const writeLocal = <T>(fn: (active: Y.Doc) => T): T | undefined =>
    editable ? fn(local) : undefined;

  const localMaps = () => ideaBoardMaps(local);
  const isLocalNote = (id: string) => localMaps().notes.has(id);
  const isLocalSection = (id: string | null | undefined) => !!id && localMaps().sections.has(id);
  const isLocalLink = (id: string) => localMaps().links.has(id);
  const localLayerOf = (map: Y.Map<Y.Map<unknown>>, id: string): IdeaVisibility =>
    map.get(id)?.get('layer') === 'host' ? 'host' : 'private';
  /** A shared card as this viewer sees it (undefined when filtered out for a guest). */
  const visibleNote = (id: string) => {
    const seen = latest.current.snapshot.notes.find((note) => note.id === id);
    if (seen || !doc || !ideaBoardMaps(doc).notes.has(id)) return seen;
    // Not on screen yet (added this tick, then linked) or on another page: read
    // that one card from the document (not the whole board), through the same
    // filters as the screen.
    const fresh = readIdeaNote(doc, id);
    if (!fresh) return undefined;
    let view = audienceSnapshot({ ...EMPTY_IDEA_BOARD, notes: [fresh] }, policy);
    if (screenSafe) view = withoutInterviewCards(sharedOnly(view), isInterviewerCard);
    if (hideInterviewTools || (audience && session?.kind === 'interview'))
      view = withoutInterviewCards(view, isInterviewerCard);
    return view.notes.find((note) => note.id === id);
  };
  const sharedNote = (id: string) =>
    isGuest ? visibleNote(id) : latest.current.layers.shared.notes.find((note) => note.id === id);

  /** Run `fn` on the document holding card `id` (a guest may not touch cards it cannot see). */
  const onNote = <T>(
    id: string,
    fn: (active: Y.Doc) => T,
    check: (note: IdeaNote | undefined) => GuestWrite = (note) => ({ op: 'note', note }),
  ): T | undefined => {
    if (isLocalNote(id)) return writeLocal(fn);
    const note = sharedNote(id);
    if (isGuest && !note) return undefined;
    return writeShared(fn, check(note));
  };
  const onLink = <T>(id: string, fn: (active: Y.Doc) => T): T | undefined =>
    isLocalLink(id) ? writeLocal(fn) : writeShared(fn, { op: 'link-edit' });

  const protectedIds = () =>
    new Set(snapshot.notes.filter((note) => isProtected(note)).map((note) => note.id));

  /** A guest's new card carries their id, so comment access can tell it is theirs. */
  const stamped = (preset: IdeaNotePreset): IdeaNotePreset =>
    isGuest && voterId
      ? { ...preset, meta: { ...preset.meta, [OWNER_META_KEY]: voterId } }
      : preset;
  /** A copy is the copier's (a guest's id, nobody's for a host) and is not pinned. */
  const copyMeta = (meta: IdeaNote['meta']): IdeaNote['meta'] => {
    const { [OWNER_META_KEY]: _owner, [PIN_META_KEY]: _pin, ...rest } = meta;
    return isGuest && voterId ? { ...rest, [OWNER_META_KEY]: voterId } : rest;
  };

  /**
   * Fold the history steps recorded since `from` (one per document) into one,
   * so a change that touched the shared board and the local layer undoes at once.
   */
  const joinSteps = (from: number) => {
    const steps = undoOrder.current.slice(from);
    if (steps.length < 2 || steps.some((step) => typeof step !== 'string')) return;
    const docs = steps as ('shared' | 'local')[];
    undoOrder.current.splice(from, steps.length, {
      undo: () => [...docs].reverse().forEach((which) => managers.current?.[which].undo()),
      redo: () => docs.forEach((which) => managers.current?.[which].redo()),
    });
    syncHistory();
  };

  const pushEntry = (entry: HistoryEntry) => {
    undoOrder.current.push(entry);
    redoOrder.current = [];
    managers.current?.shared.clear(false, true);
    managers.current?.local.clear(false, true);
    syncHistory();
  };

  const recordWithLayerMoves = (from: number, moves: { move: LayerMove; to: IdeaVisibility }[]) => {
    if (!moves.length) return;
    const steps = undoOrder.current.slice(from);
    const docs = steps.filter((step): step is 'shared' | 'local' => typeof step === 'string');
    let currentMoves = moves;
    const entry: HistoryEntry = {
      undo: () => {
        for (const which of [...docs].reverse()) managers.current?.[which].undo();
        for (const { move } of [...currentMoves].reverse()) restore(move);
      },
      redo: () => {
        currentMoves = currentMoves.map(({ move, to }) => ({
          move: relayer({ notes: move.notes, sections: move.sections }, to) ?? move,
          to,
        }));
        for (const which of docs) managers.current?.[which].redo();
      },
    };
    if (steps.length > 0) {
      undoOrder.current.splice(from, steps.length, entry);
      syncHistory();
    } else {
      pushEntry(entry);
    }
  };

  /** Move items between the shared document and the local layer (no history entry). */
  const relayer = (items: LayerItems, to: IdeaBoardLayer): LayerMove | null => {
    if (!doc) return null;
    const maps = localMaps();
    if (to === 'shared') {
      const move = moveBetweenLayers(local, doc, items, null);
      return move.notes.length || move.sections.length ? move : null;
    }
    // Local items only change their tag; shared ones move in.
    const retag = [
      ...(items.notes ?? []).filter((id) => maps.notes.has(id)),
      ...(items.sections ?? []).filter((id) => maps.sections.has(id)),
    ];
    const before = new Map<string, IdeaVisibility | null>();
    for (const id of retag)
      before.set(id, localLayerOf(maps.notes.has(id) ? maps.notes : maps.sections, id));
    if (retag.length) retagLocalItems(local, retag, to);
    const move = moveBetweenLayers(doc, local, items, to);
    for (const [id, layer] of before) move.before.set(id, layer);
    move.notes.push(...retag.filter((id) => maps.notes.has(id) && !move.notes.includes(id)));
    move.sections.push(
      ...retag.filter((id) => maps.sections.has(id) && !move.sections.includes(id)),
    );
    return move.notes.length || move.sections.length ? move : null;
  };

  /** Put items back where `move` found them. */
  const restore = (move: LayerMove) => {
    if (!doc) return;
    const wasLocal = [...move.notes, ...move.sections].filter((id) => move.before.get(id));
    const toShared = {
      notes: move.notes.filter((id) => !move.before.get(id) && isLocalNote(id)),
      sections: move.sections.filter((id) => !move.before.get(id) && isLocalSection(id)),
    };
    if (toShared.notes.length || toShared.sections.length)
      moveBetweenLayers(local, doc, toShared, null);
    const shared = ideaBoardMaps(doc);
    const toLocal = {
      notes: wasLocal.filter((id) => shared.notes.has(id)),
      sections: wasLocal.filter((id) => shared.sections.has(id)),
    };
    if (toLocal.notes.length || toLocal.sections.length)
      moveBetweenLayers(doc, local, toLocal, 'private');
    for (const layer of ['private', 'host'] as const) {
      const ids = wasLocal.filter((id) => move.before.get(id) === layer);
      if (ids.length) retagLocalItems(local, ids, layer);
    }
  };

  /** Whether this viewer may move these items into `to`. */
  const mayRelayer = (items: LayerItems, to: IdeaBoardLayer): boolean => {
    if (!editable) return false;
    if (!isGuest) return true;
    // Sharing adds to the room's board; making a shared card private removes it from it.
    if (to === 'shared') return policy.guestAccess === 'edit';
    if (policy.guestAccess === 'edit') return true;
    if ((items.sections ?? []).some((id) => !isLocalSection(id))) return false;
    return (items.notes ?? []).every(
      (id) =>
        isLocalNote(id) ||
        guestMay(policy.guestAccess, { op: 'note', note: sharedNote(id) }, voterId),
    );
  };

  // Interviewer tools live in the host's mode dock while the host keeps them
  // (the default): any interviewer card in the room's document is taken out.
  // With "Interviewer cards stay with you" off they are the room's (still
  // hidden in a candidate's view), so the host leaves them on the board.
  const sharedInterview =
    keepInterviewCards && layers.shared.notes.some((note) => note.kind === 'interview');
  useEffect(() => {
    if (!isHost || !doc || !ready || !sharedInterview) return;
    removeInterviewCardsFromBoard(doc);
  }, [isHost, doc, ready, sharedInterview]);

  /** The layer a new card joins: a local section's, or the host layer for interview tools. */
  const newCardLayer = (
    sectionId: string | null,
    preset: IdeaNotePreset,
  ): IdeaVisibility | null => {
    if (isLocalSection(sectionId)) return localLayerOf(localMaps().sections, sectionId!);
    if (isHost && preset.kind === 'interview' && keepInterviewCards) return 'host';
    return null;
  };

  const addLocalNote = (
    layer: IdeaVisibility,
    point: { x: number; y: number },
    sectionId: string | null,
    preset: IdeaNotePreset,
  ) =>
    writeLocal((active) => {
      const id = addIdeaNote(active, point, author, null, preset);
      if (!id) return undefined;
      active.transact(() => {
        ideaBoardMaps(active).notes.get(id)?.set('layer', layer);
        if (sectionId) setLocalNoteSection(active, id, sectionId);
      });
      return id;
    });

  /** Section changes for local cards, which may sit in shared sections. */
  const placeLocal = (id: string, sectionId: string | null | undefined) => {
    if (sectionId !== undefined) setLocalNoteSection(local, id, sectionId);
  };

  return {
    ...snapshot,
    ready,
    canEdit: ready && effectiveCanEdit && !audience,
    /** Editing the device copy: no room yet, or the room has not synced. */
    isSolo: !attached && (!inRoom || stageLocally),
    /** Transport is up but this viewer is not on the synced room document yet. */
    awaitingRoom: inRoom && !attached,
    /**
     * `local` on a solo board (saved on this device); in a room, the room
     * document's state with a dropped relay folded in (`boardSyncStatus.ts`).
     * Waiting for the first sync is `connecting`, not `local`.
     */
    status: (attached
      ? roomSyncStatus(status, collab?.status)
      : inRoom
        ? status === 'idle'
          ? 'connecting'
          : status
        : 'local') as BoardSyncStatus,
    persistenceError,
    retry,
    /** What a guest may do on this board (hosts and solo boards: everything). */
    guestAccess: isGuest ? policy.guestAccess : ('edit' as const),
    /** How many more cards the shared board takes before it is full (`IDEA_NOTE_LIMIT`). */
    noteRoom: (): number =>
      doc ? Math.max(0, IDEA_NOTE_LIMIT - ideaBoardMaps(doc).notes.size) : IDEA_NOTE_LIMIT,
    /**
     * Whether this viewer's edits to card `id` would land: a commenting guest
     * edits only its own cards (and local ones), so every other card reads as
     * view-only instead of taking typing the document then drops.
     */
    mayEditNote: (id: string): boolean => {
      if (!(ready && effectiveCanEdit && !audience)) return false;
      if (!isGuest || policy.guestAccess === 'edit' || isLocalNote(id)) return true;
      const note = sharedNote(id);
      return !!note && guestMay(policy.guestAccess, { op: 'note', note }, voterId);
    },
    /** The board without this browser's local layer: what links, files and the room get. */
    exportable,
    /** Where an item lives (a card, section or link id). */
    layerOf: (id: string): IdeaBoardLayer => {
      const maps = localMaps();
      if (maps.notes.has(id)) return localLayerOf(maps.notes, id);
      if (maps.sections.has(id)) return localLayerOf(maps.sections, id);
      if (maps.links.has(id)) return localLayerOf(maps.links, id);
      return 'shared';
    },
    /**
     * Move cards and sections (with their cards) between the shared board and
     * this browser's local layer — "Make private", "Host only", "Share this".
     * One undo step. Returns false when nothing moved or it is not allowed.
     */
    setVisibility: (items: LayerItems, to: IdeaBoardLayer): boolean => {
      if (!mayRelayer(items, to)) return false;
      managers.current?.shared.stopCapturing();
      managers.current?.local.stopCapturing();
      const move = relayer(items, to);
      if (!move) return false;
      let current = move;
      pushEntry({
        undo: () => restore(current),
        redo: () => {
          current = relayer({ notes: move.notes, sections: move.sections }, to) ?? current;
        },
      });
      return true;
    },
    addNote: (
      point: { x: number; y: number },
      sectionId: string | null = null,
      preset: IdeaNotePreset = {},
      /** Put the card in the same layer as this one (a linked card from a private card stays private). */
      options?: {
        like?: string | undefined;
        /** A fixed id for a shared card (see `addIdeaNote`). */
        id?: string | undefined;
      },
    ) => {
      // A candidate's board never takes interviewer tool cards (template, palette, paste).
      if (hideInterviewTools && isInterviewerCard({ kind: preset.kind ?? '' })) return undefined;
      const like = options?.like && isLocalNote(options.like) ? options.like : null;
      const layer = like ? localLayerOf(localMaps().notes, like) : newCardLayer(sectionId, preset);
      if (layer) return addLocalNote(layer, point, sectionId, preset);
      return writeShared(
        (active) => addIdeaNote(active, point, author, sectionId, stamped(preset), options?.id),
        { op: 'add', kind: preset.kind ?? 'idea' },
      );
    },
    updateNote: (
      id: string,
      change: Partial<
        Pick<
          IdeaNote,
          | 'title'
          | 'body'
          | 'color'
          | 'kind'
          | 'status'
          | 'assignee'
          | 'tags'
          | 'priority'
          | 'referenceId'
          | 'palaceId'
          | 'language'
          | 'shape'
          | 'x'
          | 'y'
          | 'width'
          | 'height'
          | 'sectionId'
        >
      >,
    ) => {
      if (
        (hideInterviewTools &&
          change.kind !== undefined &&
          isInterviewerCard({ kind: change.kind })) ||
        ((change.body !== undefined ||
          change.kind !== undefined ||
          change.language !== undefined) &&
          protectedIds().has(id))
      )
        return undefined;
      // A shared card dropped into a private section becomes private with it.
      const sunkMoves: { move: LayerMove; to: IdeaVisibility }[] = [];
      if (
        !isLocalNote(id) &&
        isLocalSection(change.sectionId) &&
        mayRelayer({ notes: [id] }, 'private')
      ) {
        managers.current?.shared.stopCapturing();
        managers.current?.local.stopCapturing();
        const to = localLayerOf(localMaps().sections, change.sectionId!);
        const move = relayer({ notes: [id] }, to);
        if (move) sunkMoves.push({ move, to });
      }
      const from = undoOrder.current.length;
      if (isLocalNote(id)) {
        const res = writeLocal((active) =>
          active.transact(() => {
            const { sectionId, ...rest } = change;
            updateIdeaNote(active, id, rest);
            placeLocal(id, sectionId);
          }),
        );
        recordWithLayerMoves(from, sunkMoves);
        return res;
      }
      return onNote(id, (active) => updateIdeaNote(active, id, change));
    },
    updateNoteBlocks: (id: string, json: string, baseJson?: string) =>
      onNote(id, (active) => updateIdeaNoteBlocks(active, id, json, baseJson)),
    /** Whether that page fits its cap and the board what the room keeps (see `ideaPageFits`). */
    pageFits: (id: string, json: string, baseJson?: string): boolean =>
      onNote(id, (active) => ideaPageFits(active, id, json, baseJson)) ?? true,
    /** Text cards' Draft.js content; the plain body follows it. */
    updateNoteRich: (id: string, rawJson: string) =>
      onNote(id, (active) => updateIdeaNoteRich(active, id, rawJson)),
    /** Merge per-kind settings; `null` removes a key. `untracked` keeps it out of undo. */
    setNoteMeta: (id: string, patch: IdeaNoteMetaPatch, options?: { untracked?: boolean }) => {
      // Ownership is stamped once; nobody rewrites it through settings.
      if (isGuest && OWNER_META_KEY in patch) return undefined;
      return onNote(id, (active) =>
        setIdeaNoteMeta(active, id, patch, options?.untracked ? UNTRACKED_ORIGIN : null),
      );
    },
    /** Image cards. Returns false when the picture is not an allowed image. */
    setNoteMedia: (id: string, media: string) =>
      onNote(id, (active) => setIdeaNoteMedia(active, id, media)) ?? false,
    addStroke: (id: string, stroke: string) =>
      onNote(id, (active) => addIdeaStroke(active, id, stroke)) ?? false,
    removeStrokes: (id: string, targets: readonly (number | string)[]) =>
      onNote(id, (active) => removeIdeaStrokes(active, id, targets)),
    removeStrokesBySignatures: (id: string, signatures: readonly string[]) =>
      onNote(id, (active) => removeStrokesBySignatures(active, id, signatures)),
    clearStrokes: (id: string) => onNote(id, (active) => clearIdeaStrokes(active, id)),
    replaceStrokes: (id: string, strokes: readonly string[]) =>
      onNote(id, (active) => replaceIdeaStrokes(active, id, strokes)) ?? false,
    removeNote: (id: string) => {
      if (protectedIds().has(id)) return undefined;
      const steps = undoOrder.current.length;
      const removed = onNote(id, (active) => {
        removeIdeaNote(active, id);
        return true;
      });
      // Local links that ended on a removed shared card, in the same undo step.
      if (removed && doc && !ideaBoardMaps(doc).notes.has(id)) {
        removeIdeaNote(local, id);
        joinSteps(steps);
      }
      return undefined;
    },
    duplicateNote: (id: string) => {
      if (isLocalNote(id)) {
        const layer = localLayerOf(localMaps().notes, id);
        return writeLocal((active) => {
          // The layer as last read (cached): a duplicate re-reads no cards.
          const copy = duplicateIdeaNote(active, id, author, latest.current.layers.local);
          if (copy) ideaBoardMaps(active).notes.get(copy)?.set('layer', layer);
          return copy;
        });
      }
      const note = sharedNote(id);
      return writeShared(
        (active) => {
          let copy: string | undefined;
          active.transact(() => {
            copy = duplicateIdeaNote(active, id, author, latest.current.layers.shared);
            // Never the original's owner: a guest's card copied by the host stays the host's.
            if (copy)
              setIdeaNoteMeta(active, copy, {
                [OWNER_META_KEY]: isGuest ? voterId : null,
                [PIN_META_KEY]: null,
              });
          });
          return copy;
        },
        { op: 'add', kind: note?.kind ?? 'idea' },
      );
    },
    toggleVote: (id: string) =>
      // A vote keyed '' (no seat id yet) would be every such viewer's.
      effectiveVoter
        ? onNote(
            id,
            (active) => toggleIdeaVote(active, id, effectiveVoter),
            () => ({ op: 'vote' }),
          )
        : undefined,
    voterId: effectiveVoter,
    addSection: (
      point: { x: number; y: number },
      options?: {
        id?: string | undefined;
        /** Put the frame in the same layer as this one (a private frame's copy stays private). */
        like?: string | undefined;
      },
    ) => {
      if (options?.like && isLocalSection(options.like)) {
        const layer = localLayerOf(localMaps().sections, options.like);
        return writeLocal((active) => {
          const id = addIdeaSection(active, point);
          if (id) ideaBoardMaps(active).sections.get(id)?.set('layer', layer);
          return id;
        });
      }
      return writeShared((active) => addIdeaSection(active, point, options?.id), {
        op: 'section',
      });
    },
    updateSection: (
      id: string,
      change: Partial<
        Pick<
          IdeaSection,
          | 'title'
          | 'color'
          | 'x'
          | 'y'
          | 'width'
          | 'height'
          | 'collapsed'
          | 'stacked'
          | 'label'
          | 'description'
        >
      >,
      options?: { carryNotes?: boolean },
    ) => {
      if (isLocalSection(id))
        return writeLocal((active) => updateIdeaSection(active, id, change, options));
      const before = latest.current.layers.shared.sections.find((section) => section.id === id);
      const steps = undoOrder.current.length;
      const done = writeShared(
        (active) => {
          updateIdeaSection(active, id, change, options);
          return true;
        },
        { op: 'section' },
      );
      // Private cards inside a shared section move with it.
      if (
        done &&
        before &&
        options?.carryNotes !== false &&
        (change.x !== undefined || change.y !== undefined)
      ) {
        const dx = (change.x ?? before.x) - before.x;
        const dy = (change.y ?? before.y) - before.y;
        const riders = latest.current.layers.local.notes.filter((note) => note.sectionId === id);
        if ((dx || dy) && riders.length) {
          moveIdeaNotes(
            local,
            riders.map((note) => ({ id: note.id, x: note.x + dx, y: note.y + dy })),
          );
          joinSteps(steps);
        }
      }
      return undefined;
    },
    removeSection: (id: string) => {
      if (isLocalSection(id)) return writeLocal((active) => removeIdeaSection(active, id));
      const steps = undoOrder.current.length;
      const done = writeShared(
        (active) => {
          removeIdeaSection(active, id);
          return true;
        },
        { op: 'section' },
      );
      if (done) {
        local.transact(() => {
          for (const note of latest.current.layers.local.notes)
            if (note.sectionId === id) setLocalNoteSection(local, note.id, null);
        });
        joinSteps(steps);
      }
      return undefined;
    },
    addLink: (
      source: string,
      target: string,
      style?: Partial<IdeaLinkStyle>,
      label?: string,
      options?: { id?: string | undefined },
    ) => {
      if (isLocalNote(source) || isLocalNote(target)) {
        const layer: IdeaVisibility = [source, target].some(
          (id) => isLocalNote(id) && localLayerOf(localMaps().notes, id) === 'private',
        )
          ? 'private'
          : 'host';
        return writeLocal((active) => {
          const id = insertIdeaLink(active, source, target, style, label);
          if (id) ideaBoardMaps(active).links.get(id)?.set('layer', layer);
          return id;
        });
      }
      return writeShared(
        (active) => addIdeaLink(active, source, target, style, label, options?.id),
        {
          op: 'link',
          source: sharedNote(source),
          target: sharedNote(target),
        },
      );
    },
    canLink: (source: string, target: string, except?: string) => {
      if (!doc || !ready) return false;
      // Reconnecting a shared link is a link edit, which comment access refuses.
      if (
        except &&
        isGuest &&
        !isLocalLink(except) &&
        !guestMay(policy.guestAccess, { op: 'link-edit' }, voterId)
      )
        return false;
      const sourceLocal = isLocalNote(source);
      const targetLocal = isLocalNote(target);
      if (!sourceLocal && !targetLocal) {
        if (
          isGuest &&
          !guestMay(
            policy.guestAccess,
            { op: 'link', source: sharedNote(source), target: sharedNote(target) },
            voterId,
          )
        )
          return false;
        return canLinkIdeaNotes(doc, source, target, except);
      }
      if (sourceLocal && targetLocal) return canLinkIdeaNotes(local, source, target, except);
      const known = (id: string) => isLocalNote(id) || ideaBoardMaps(doc).notes.has(id);
      if (source === target || !known(source) || !known(target)) return false;
      for (const [id, link] of localMaps().links.entries())
        if (id !== except && link.get('source') === source && link.get('target') === target)
          return false;
      return true;
    },
    updateLink: (id: string, label: string) =>
      onLink(id, (active) => updateIdeaLink(active, id, label)),
    styleLink: (id: string, style: Partial<IdeaLinkStyle>) =>
      onLink(id, (active) => styleIdeaLink(active, id, style)),
    reconnectLink: (id: string, end: 'source' | 'target', noteId: string) =>
      onLink(id, (active) => reconnectIdeaLink(active, id, end, noteId)) ?? false,
    reverseLink: (id: string) => onLink(id, (active) => reverseIdeaLink(active, id)),
    /** Split link `id` around `noteId` (insert a card on a connection). */
    insertOnLink: (id: string, noteId: string) =>
      onLink(id, (active) => insertIdeaNoteOnLink(active, id, noteId)) ?? false,
    /**
     * Escape hatch for board features that keep their own Yjs maps (the flow
     * runner): runs `fn` only when the board is ready and editable.
     */
    transact: <T>(fn: (active: Y.Doc) => T): T | undefined => writeShared(fn),
    /** Read-only access to the live document (null until ready). */
    doc: ready ? doc : null,
    /** This browser's local layer (private cards, speaker notes): never synced. */
    localDoc: local,
    removeLink: (id: string) => onLink(id, (active) => removeIdeaLink(active, id)),
    /** Delete a card and wire its inputs straight to its outputs (one undo step). */
    removeNoteBridged: (id: string) => {
      if (protectedIds().has(id)) return 0;
      if (isLocalNote(id)) return writeLocal((active) => removeIdeaNoteBridged(active, id)) ?? 0;
      // A shared card's links in this browser's layer (to or from private cards).
      const { shared, local: own } = latest.current.layers;
      const through = [...shared.links, ...own.links];
      const into = through.filter((link) => link.target === id && link.source !== id);
      const outOf = through.filter((link) => link.source === id && link.target !== id);
      const steps = undoOrder.current.length;
      let bridged = onNote(id, (active) => removeIdeaNoteBridged(active, id)) ?? 0;
      if (!doc || ideaBoardMaps(doc).notes.has(id)) return bridged;
      local.transact(() => {
        removeIdeaNote(local, id);
        // Bridges over a local link stay local (the shared document bridged the rest).
        for (const a of into)
          for (const b of outOf) {
            if (!a.visibility && !b.visibility) continue;
            const link = insertIdeaLink(
              local,
              a.source,
              b.target,
              {
                path: a.path,
                color: a.color,
                dash: a.dash,
                marker: a.marker,
                animated: a.animated,
                weight: a.weight,
                relation: a.relation,
              },
              b.label,
            );
            if (!link) continue;
            const layer =
              a.visibility === 'private' || b.visibility === 'private' ? 'private' : 'host';
            ideaBoardMaps(local).links.get(link)?.set('layer', layer);
            bridged++;
          }
      });
      joinSteps(steps);
      return bridged;
    },
    removeItems: (items: { notes?: string[]; sections?: string[]; links?: string[] }) => {
      const locked = protectedIds();
      const notes = (items.notes ?? []).filter((id) => !locked.has(id));
      const sharedNotes = notes
        .filter((id) => !isLocalNote(id))
        .filter(
          (id) =>
            !isGuest || guestMay(policy.guestAccess, { op: 'note', note: sharedNote(id) }, voterId),
        );
      const sharedSections = (items.sections ?? []).filter((id) => !isLocalSection(id));
      const sharedLinks = (items.links ?? []).filter((id) => !isLocalLink(id));
      const steps = undoOrder.current.length;
      writeLocal((active) =>
        removeIdeaItems(active, {
          notes: notes.filter(isLocalNote),
          sections: (items.sections ?? []).filter(isLocalSection),
          links: (items.links ?? []).filter(isLocalLink),
        }),
      );
      if (!sharedNotes.length && !sharedSections.length && !sharedLinks.length) return undefined;
      const removed = writeShared(
        (active) => {
          removeIdeaItems(active, {
            notes: sharedNotes,
            sections: sharedSections,
            links: sharedLinks,
          });
          return true;
        },
        sharedSections.length || sharedLinks.length ? { op: 'section' } : { op: 'filtered' },
      );
      // Local links that ended on the removed shared cards go too.
      if (removed)
        local.transact(() => {
          for (const id of sharedNotes) removeIdeaNote(local, id);
        });
      joinSteps(steps);
      return undefined;
    },
    moveNotes: (moves: { id: string; x: number; y: number; sectionId?: string | null }[]) => {
      // Shared cards dropped into a private section go private with it.
      const sinking = moves.filter(
        (move) => !isLocalNote(move.id) && isLocalSection(move.sectionId),
      );
      const sunkMoves: { move: LayerMove; to: IdeaVisibility }[] = [];
      if (sinking.length) {
        managers.current?.shared.stopCapturing();
        managers.current?.local.stopCapturing();
      }
      for (const move of sinking) {
        if (mayRelayer({ notes: [move.id] }, 'private')) {
          const to = localLayerOf(localMaps().sections, move.sectionId!);
          const moved = relayer({ notes: [move.id] }, to);
          if (moved) sunkMoves.push({ move: moved, to });
        }
      }
      const from = undoOrder.current.length;
      const localMoves = moves.filter((move) => isLocalNote(move.id));
      const sharedMoves = moves
        .filter((move) => !isLocalNote(move.id))
        .filter(
          (move) =>
            !isGuest ||
            guestMay(policy.guestAccess, { op: 'note', note: sharedNote(move.id) }, voterId),
        );
      if (localMoves.length)
        writeLocal((active) =>
          active.transact(() => {
            moveIdeaNotes(
              active,
              localMoves.map(({ sectionId: _s, ...move }) => move),
            );
            for (const move of localMoves) placeLocal(move.id, move.sectionId);
          }),
        );
      if (!sharedMoves.length) {
        recordWithLayerMoves(from, sunkMoves);
        return undefined;
      }
      const res = writeShared((active) => moveIdeaNotes(active, sharedMoves), { op: 'filtered' });
      if (sunkMoves.length) recordWithLayerMoves(from, sunkMoves);
      else joinSteps(from);
      return res;
    },
    groupNotes: (ids: string[], bounds: Rect, title?: string) => {
      if (ids.length && ids.every(isLocalNote)) {
        const layer = ids.every((id) => localLayerOf(localMaps().notes, id) === 'host')
          ? 'host'
          : 'private';
        return writeLocal((active) => {
          const id = groupIdeaNotes(active, ids, bounds, title);
          if (id) ideaBoardMaps(active).sections.get(id)?.set('layer', layer);
          return id;
        });
      }
      const steps = undoOrder.current.length;
      const section = writeShared(
        (active) =>
          groupIdeaNotes(
            active,
            ids.filter((id) => !isLocalNote(id)),
            bounds,
            title,
          ),
        { op: 'section' },
      );
      if (section) {
        local.transact(() => {
          for (const id of ids) if (isLocalNote(id)) setLocalNoteSection(local, id, section);
        });
        joinSteps(steps);
      }
      return section;
    },
    paste: (
      clip: IdeaClipboard,
      anchor: { x: number; y: number },
      sizeOf: (note: IdeaClipboard['notes'][number]) => { width: number; height: number },
    ) => {
      const kept = hideInterviewTools
        ? { ...clip, notes: clip.notes.filter((note) => !isInterviewerCard(note)) }
        : clip;
      // Comment access pastes what it may duplicate (plain notes); the rest of
      // the clipboard, and the links that ran to it, stay out. Copies headed for
      // this browser's own layer are never refused.
      // A guest the room does not know yet adds nothing shared (it could not be theirs).
      const pasteable =
        isGuest && (policy.guestAccess !== 'edit' || !voterId)
          ? kept.notes.filter(
              (note) =>
                note.visibility || (!!voterId && guestMayAdd(policy.guestAccess, note.kind)),
            )
          : kept.notes;
      const pasteableIds = new Set(pasteable.map((note) => note.id));
      // A paste is the paster's, as a duplicate is: the clipboard's owner does not carry over.
      const allowed = {
        ...kept,
        notes: pasteable.map((note) => ({ ...note, meta: copyMeta(note.meta) })),
        links: kept.links.filter(
          (link) => pasteableIds.has(link.source) && pasteableIds.has(link.target),
        ),
      };
      if (!allowed.notes.length) return [];
      // Cards were checked one by one above; the paste itself is then allowed.
      const pasteCheck: GuestWrite = { op: 'filtered' };
      // Copies of private and host-only cards stay in this browser's layer: the
      // room's document reaches every peer, so pasting them there shared them.
      const own = allowed.notes.filter((note) => note.visibility);
      if (!own.length)
        return (
          writeShared(
            (active) =>
              pasteIdeaClipboard(active, allowed, anchor, author, sizeOf, activePageRef.current),
            pasteCheck,
          ) ?? []
        );
      const minX = Math.min(...allowed.notes.map((note) => note.x));
      const minY = Math.min(...allowed.notes.map((note) => note.y));
      const part = (notes: IdeaClipboard['notes']) => {
        const ids = new Set(notes.map((note) => note.id));
        return {
          clip: {
            ...allowed,
            notes,
            links: allowed.links.filter((link) => ids.has(link.source) && ids.has(link.target)),
          },
          at: {
            x: anchor.x + Math.min(...notes.map((note) => note.x)) - minX,
            y: anchor.y + Math.min(...notes.map((note) => note.y)) - minY,
          },
        };
      };
      const idMap = new Map<string, string>();
      const steps = undoOrder.current.length;
      const shared = allowed.notes.filter((note) => !note.visibility);
      const sharedIds = shared.length
        ? (writeShared((active) => {
            const { clip: sharedClip, at } = part(shared);
            return pasteIdeaClipboard(
              active,
              sharedClip,
              at,
              author,
              sizeOf,
              activePageRef.current,
              idMap,
            );
          }, pasteCheck) ?? [])
        : [];
      const ownIds =
        writeLocal((active) => {
          const { clip: ownClip, at } = part(own);
          let ids: string[] = [];
          active.transact(() => {
            ids = pasteIdeaClipboard(
              active,
              ownClip,
              at,
              author,
              sizeOf,
              activePageRef.current,
              idMap,
            );
            const maps = ideaBoardMaps(active);
            const layers = new Map<string, IdeaVisibility>();
            for (const note of own) {
              const id = idMap.get(note.id);
              if (!id) continue;
              const layer = note.visibility === 'host' ? 'host' : 'private';
              layers.set(id, layer);
              maps.notes.get(id)?.set('layer', layer);
            }
            // The paste's own links: host-only when both ends are (as `addLink` tags them).
            maps.links.forEach((link) => {
              const source = layers.get(String(link.get('source')));
              const target = layers.get(String(link.get('target')));
              if (source && target && !link.has('layer'))
                link.set('layer', source === 'host' && target === 'host' ? 'host' : 'private');
            });
            // Links between a local copy and a shared one live in the local layer.
            for (const link of allowed.links) {
              const source = idMap.get(link.source);
              const target = idMap.get(link.target);
              if (!source || !target || (layers.has(source) && layers.has(target))) continue;
              if (!layers.has(source) && !layers.has(target)) continue;
              const id = insertIdeaLink(
                active,
                source,
                target,
                {
                  path: link.path,
                  color: link.color,
                  dash: link.dash,
                  marker: link.marker,
                  animated: link.animated,
                  weight: link.weight ?? null,
                  relation: link.relation ?? 'none',
                },
                link.label ?? '',
              );
              if (id) maps.links.get(id)?.set('layer', layers.get(source) ?? layers.get(target)!);
            }
          });
          return ids;
        }) ?? [];
      joinSteps(steps);
      return [...sharedIds, ...ownIds];
    },
    // A candidate's arrange would also move the interviewer's hidden cards.
    arrange: () =>
      hideInterviewTools
        ? undefined
        : writeShared((active) => arrangeIdeaBoard(active, activePageRef.current)),
    /** The board's pages in tab order, and the one this viewer is on. */
    pages,
    activePage,
    pageCounts,
    /** Cards on every page (search looks across pages). */
    allNotes: fullView.notes,
    allSections: fullView.sections,
    allLinks: fullView.links,
    /** A guest in a room, who may see fewer cards than the host (private, host-only, hidden). */
    isGuest,
    /** The page a card or section shows on (a missing page reads as the first). */
    pageOf,
    /** Deleting a page takes everything on it: hosts and solo boards, never a guest. */
    canDeletePages: editable && !isGuest,
    setActivePage,
    /** A new page after the last; this viewer moves to it. */
    addPage: (title?: string) => {
      const id = writeShared((active) => addIdeaPage(active, title), { op: 'section' });
      if (id) setActivePage(id);
      return id;
    },
    renamePage: (id: string, title: string) =>
      writeShared((active) => renameIdeaPage(active, id, title), { op: 'section' }),
    movePage: (id: string, by: -1 | 1) =>
      writeShared((active) => moveIdeaPage(active, id, by), { op: 'section' }),
    /** Copy a page (cards, sections, links) right after it; this viewer moves to the copy. */
    duplicatePage: (id: string) => {
      const steps = undoOrder.current.length;
      const copies = new Map<string, string>();
      const copy = writeShared((active) => duplicateIdeaPage(active, id, copies), {
        op: 'section',
      });
      if (copy) {
        // This browser's private cards on the page come along, in the same undo step.
        if (local !== doc) duplicateLocalPageItems(local, id, copy, copies);
        joinSteps(steps);
        setActivePage(copy);
      }
      return copy;
    },
    /** Delete a page with everything on it (one undo step). Hosts and solo boards only. */
    removePage: (id: string) => {
      if (isGuest) return false;
      const steps = undoOrder.current.length;
      const removed = writeShared((active) => removeIdeaPage(active, id)) ?? false;
      if (removed) {
        // This browser's private cards on the page go too, in the same undo step.
        const { notes, sections } = itemsOnPage(local, id);
        if (notes.length || sections.length) removeIdeaItems(local, { notes, sections });
        joinSteps(steps);
        if (activePageRef.current === id) {
          const next = readIdeaPages(doc).find((page) => page.id !== id);
          if (next) setActivePage(next.id);
        }
      }
      return removed;
    },
    /**
     * Put cards and sections (with their cards, from both layers) on another
     * page, as one undo step.
     */
    moveToPage: (items: { notes?: string[]; sections?: string[] }, page: string) => {
      const sections = items.sections ?? [];
      const sharedNotes = (items.notes ?? []).filter((id) => !isLocalNote(id));
      const localNotes = (items.notes ?? []).filter(isLocalNote);
      const steps = undoOrder.current.length;
      // A link end in the other layer: where it will be once this move is done.
      const moving = new Set([
        ...(items.notes ?? []),
        ...latest.current.fullView.notes
          .filter((note) => note.sectionId && sections.includes(note.sectionId))
          .map((note) => note.id),
      ]);
      // A locked card stays where it is.
      for (const note of latest.current.fullView.notes) if (isLocked(note)) moving.delete(note.id);
      const pageOfOther = (id: string) => {
        if (moving.has(id)) return page;
        const note = latest.current.fullView.notes.find((item) => item.id === id);
        return note ? latest.current.pageOf(note) : undefined;
      };
      const moved =
        writeShared(
          (active) => moveToIdeaPage(active, { notes: sharedNotes, sections }, page, pageOfOther),
          { op: 'section' },
        ) ?? 0;
      const movedLocal =
        writeLocal((active) =>
          moveToIdeaPage(active, { notes: localNotes, sections }, page, pageOfOther),
        ) ?? 0;
      joinSteps(steps);
      return moved + movedLocal;
    },
    /** Drop this viewer's undo history (a lock arrived; the template was seeded). */
    clearHistory: () => {
      managers.current?.shared.clear();
      managers.current?.local.clear();
      undoOrder.current = [];
      redoOrder.current = [];
      syncHistory();
    },
    addTemplate: (template: IdeaTemplate, point: { x: number; y: number }) =>
      writeShared((active) => addIdeaTemplate(active, template, point, author)),
    setTimer: (minutes: number | null) => writeShared((active) => setIdeaTimer(active, minutes)),
    /** Close the current undo step so the next write starts a new one. */
    checkpoint: () => {
      managers.current?.shared.stopCapturing();
      managers.current?.local.stopCapturing();
    },
    canUndo: history.canUndo && editable,
    canRedo: history.canRedo && editable,
    undo: () => replay(undoOrder.current, redoOrder.current, 'undo'),
    redo: () => replay(redoOrder.current, undoOrder.current, 'redo'),
  };

  function replay(from: HistoryEntry[], to: HistoryEntry[], direction: 'undo' | 'redo') {
    if (!editable) return;
    replaying.current = true;
    try {
      for (let entry = from.pop(); entry; entry = from.pop()) {
        const manager = typeof entry === 'string' ? managers.current?.[entry] : undefined;
        if (typeof entry !== 'string' || !manager) {
          if (typeof entry !== 'string') entry[direction]();
          to.push(entry);
          break;
        }
        const stack = direction === 'undo' ? manager.undoStack : manager.redoStack;
        const before = stack.length;
        const done = manager[direction]();
        // Yjs passes over steps a peer made moot (their cards deleted) and
        // replays an earlier one: those steps' entries go too, up to the first
        // joined entry (which may hold one of them).
        for (
          let extra = before - stack.length - 1, at = from.length - 1;
          extra > 0 && at >= 0;
          at--
        ) {
          const step = from[at];
          if (typeof step !== 'string') break;
          if (step !== entry) continue;
          from.splice(at, 1);
          extra--;
        }
        if (done) {
          to.push(entry);
          break;
        }
        // Nothing left to change for this step: the click goes to the one before it.
      }
    } finally {
      replaying.current = false;
    }
    syncHistory();
  }
}

export type IdeaBoardApi = ReturnType<typeof useIdeaBoardDocument>;
