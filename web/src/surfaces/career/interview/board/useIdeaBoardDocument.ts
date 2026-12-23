import { useEffect, useMemo, useRef } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type * as Y from 'yjs';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { useYjsCollab } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import {
  EMPTY_IDEA_BOARD,
  IDEA_NOTE_LIMIT,
  addIdeaNote,
  addIdeaTemplate,
  ideaBoardMaps,
  readIdeaNote,
  setIdeaTimer,
  type IdeaNote,
  type IdeaNotePreset,
  type IdeaTemplate,
  type IdeaVisibility,
} from './ideaBoardDocument';
import { isInterviewerCard, withoutInterviewCards } from './ideaInterviewPanels';
import {
  OWNER_META_KEY,
  audienceSnapshot,
  boardSharePolicyOf,
  guestMay,
  readShareDefaults,
  sharedOnly,
  type GuestWrite,
} from './boardSharePolicy';
import { setAudiencePreview, useBoardShareView } from './boardShareView';
import {
  SOLO_LAYER_KEY,
  lastRoomLayerKey,
  privateLayerDoc,
  privateLayerKey,
  rememberRoomLayer,
  setLocalNoteSection,
  type LayerItems,
} from './ideaBoardPrivateLayer';
import { getLocalIdeaBoardDoc, isLiveRoomCopy } from './localIdeaBoardDoc';
import { useBoardLocalOwner } from './boardLocalOwner';
import { roomSyncStatus, type BoardSyncStatus } from './boardSyncStatus';
import { PIN_META_KEY } from './ideaBoardNavigation';
import {
  localLayerOf,
  relayerItems,
  restoreLayerMove,
  type IdeaBoardLayer,
} from './ideaBoardDocumentLayers';
import { buildIdeaBoardNoteAndSectionOps } from './ideaBoardDocumentNoteOps';
import { buildIdeaBoardLinkAndPageOps } from './ideaBoardDocumentLinkPageOps';
import { useIdeaBoardHistory } from './useIdeaBoardHistory';
import { useIdeaBoardSync } from './useIdeaBoardSync';

export type { IdeaBoardLayer };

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
  const runtime = useAppRuntime();
  const { doc: remoteDoc, synced, mode, status, persistenceError, retry, rejoin } = useYjsCollab();
  const collab = useCanvasCollabOptional();
  const inRoom = mode === 'transport';
  const soloDoc = solo?.doc ?? null;
  useBoardLocalOwner();
  const localDoc = soloDoc ?? getLocalIdeaBoardDoc(runtime);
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
  const isGuest = isRemote && !!collab && !collab.isHost;
  const isHost = isRemote && !!collab?.isHost;
  const session = collab?.session;
  const seatRole = collab?.role;
  const policy = useMemo(() => boardSharePolicyOf(session, seatRole), [session, seatRole]);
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

  const layerKey = debrief
    ? ((isLiveRoomCopy(soloOverride, runtime) ? lastRoomLayerKey(runtime) : null) ??
      DEBRIEF_LAYER_KEY)
    : inRoom
      ? privateLayerKey(collab?.room)
      : (solo?.key ?? SOLO_LAYER_KEY);
  const local = privateLayerDoc(layerKey, runtime);
  useEffect(() => rememberRoomLayer(layerKey, runtime), [layerKey, runtime]);
  useEffect(() => () => setAudiencePreview(false, runtime), [layerKey, runtime]);

  const effectiveCanEdit = canEdit && !debrief;
  const effectiveVoter = isRemote ? voterId : voterId || 'local-self';
  const docReady = !!doc && (!inRoom || attached || stageLocally);

  const {
    ready,
    pages,
    activePage,
    activePageRef,
    setActivePage,
    fullView,
    snapshot,
    pageOf,
    pageCounts,
    exportable,
    latest,
  } = useIdeaBoardSync({
    doc,
    docReady,
    local,
    layerKey,
    isHost,
    isGuest,
    stageLocally,
    effectiveCanEdit,
    audience,
    screenSafe,
    hideInterviewTools,
    policy,
    sessionKind: session?.kind,
    keepInterviewCards,
    keepInterviewCardsRef,
  });

  const editable = !!doc && ready && effectiveCanEdit && !audience;
  const {
    history,
    stepCount,
    joinSteps,
    pushEntry,
    recordWithLayerMoves,
    checkpoint,
    clearHistory,
    undo,
    redo,
  } = useIdeaBoardHistory({ doc, local, ready, editable });

  const writeShared = <T>(
    fn: (active: Y.Doc) => T,
    check: GuestWrite = { op: 'board' },
  ): T | undefined => {
    if (!editable || !doc) return undefined;
    if (isGuest && !guestMay(policy.guestAccess, check, voterId)) return undefined;
    if (isGuest && !voterId && (check.op === 'add' || check.op === 'vote')) return undefined;
    return fn(doc);
  };
  const writeLocal = <T>(fn: (active: Y.Doc) => T): T | undefined =>
    editable ? fn(local) : undefined;

  const localMaps = () => ideaBoardMaps(local);
  const isLocalNote = (id: string) => localMaps().notes.has(id);
  const isLocalSection = (id: string | null | undefined) => !!id && localMaps().sections.has(id);
  const isLocalLink = (id: string) => localMaps().links.has(id);
  const visibleNote = (id: string) => {
    const seen = latest.current.snapshot.notes.find((note) => note.id === id);
    if (seen || !doc || !ideaBoardMaps(doc).notes.has(id)) return seen;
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

  const stamped = (preset: IdeaNotePreset): IdeaNotePreset =>
    isGuest && voterId
      ? { ...preset, meta: { ...preset.meta, [OWNER_META_KEY]: voterId } }
      : preset;
  const copyMeta = (meta: IdeaNote['meta']): IdeaNote['meta'] => {
    const { [OWNER_META_KEY]: _owner, [PIN_META_KEY]: _pin, ...rest } = meta;
    return isGuest && voterId ? { ...rest, [OWNER_META_KEY]: voterId } : rest;
  };

  const mayRelayer = (items: LayerItems, to: IdeaBoardLayer): boolean => {
    if (!editable) return false;
    if (!isGuest) return true;
    if (to === 'shared') return policy.guestAccess === 'edit';
    if (policy.guestAccess === 'edit') return true;
    if ((items.sections ?? []).some((id) => !isLocalSection(id))) return false;
    return (items.notes ?? []).every(
      (id) =>
        isLocalNote(id) ||
        guestMay(policy.guestAccess, { op: 'note', note: sharedNote(id) }, voterId),
    );
  };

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

  const placeLocal = (id: string, sectionId: string | null | undefined) => {
    if (sectionId !== undefined) setLocalNoteSection(local, id, sectionId);
  };

  const noteOps = buildIdeaBoardNoteAndSectionOps({
    doc,
    local,
    author,
    voterId,
    effectiveVoter,
    isGuest,
    guestAccess: policy.guestAccess,
    hideInterviewTools,
    latest,
    isLocalNote,
    isLocalSection,
    sharedNote,
    protectedIds,
    stamped,
    newCardLayer,
    addLocalNote,
    placeLocal,
    mayRelayer,
    relayerItems,
    writeShared,
    writeLocal,
    onNote,
    checkpoint,
    stepCount,
    joinSteps,
    recordWithLayerMoves,
  });

  const linkAndPageOps = buildIdeaBoardLinkAndPageOps({
    doc,
    local,
    author,
    voterId,
    isGuest,
    guestAccess: policy.guestAccess,
    hideInterviewTools,
    ready,
    activePageRef,
    setActivePage,
    latest,
    isLocalNote,
    isLocalSection,
    isLocalLink,
    sharedNote,
    protectedIds,
    mayRelayer,
    relayerItems,
    guestMay,
    copyMeta,
    writeShared,
    writeLocal,
    onNote,
    onLink,
    placeLocal,
    checkpoint,
    stepCount,
    joinSteps,
    recordWithLayerMoves,
  });

  return {
    ...snapshot,
    ready,
    canEdit: ready && effectiveCanEdit && !audience,
    isSolo: !attached && (!inRoom || stageLocally),
    awaitingRoom: inRoom && !attached,
    status: (attached
      ? roomSyncStatus(status, collab?.status)
      : inRoom
        ? status === 'idle'
          ? 'connecting'
          : status
        : 'local') as BoardSyncStatus,
    persistenceError,
    retry,
    guestAccess: isGuest ? policy.guestAccess : ('edit' as const),
    noteRoom: (): number =>
      doc ? Math.max(0, IDEA_NOTE_LIMIT - ideaBoardMaps(doc).notes.size) : IDEA_NOTE_LIMIT,
    mayEditNote: (id: string): boolean => {
      if (!(ready && effectiveCanEdit && !audience)) return false;
      if (!isGuest || policy.guestAccess === 'edit' || isLocalNote(id)) return true;
      const note = sharedNote(id);
      return !!note && guestMay(policy.guestAccess, { op: 'note', note }, voterId);
    },
    exportable,
    layerOf: (id: string): IdeaBoardLayer => {
      const maps = localMaps();
      if (maps.notes.has(id)) return localLayerOf(maps.notes, id);
      if (maps.sections.has(id)) return localLayerOf(maps.sections, id);
      if (maps.links.has(id)) return localLayerOf(maps.links, id);
      return 'shared';
    },
    setVisibility: (items: LayerItems, to: IdeaBoardLayer): boolean => {
      if (!mayRelayer(items, to)) return false;
      checkpoint();
      const move = relayerItems(doc, local, items, to);
      if (!move) return false;
      let current = move;
      pushEntry({
        undo: () => restoreLayerMove(doc, local, current),
        redo: () => {
          current =
            relayerItems(doc, local, { notes: move.notes, sections: move.sections }, to) ?? current;
        },
      });
      return true;
    },
    voterId: effectiveVoter,
    ...noteOps,
    ...linkAndPageOps,
    transact: <T>(fn: (active: Y.Doc) => T): T | undefined => writeShared(fn),
    doc: ready ? doc : null,
    localDoc: local,
    pages,
    activePage,
    pageCounts,
    allNotes: fullView.notes,
    allSections: fullView.sections,
    allLinks: fullView.links,
    isGuest,
    pageOf,
    canDeletePages: editable && !isGuest,
    setActivePage,
    clearHistory,
    addTemplate: (template: IdeaTemplate, point: { x: number; y: number }) =>
      writeShared((active) => addIdeaTemplate(active, template, point, author)),
    setTimer: (minutes: number | null) => writeShared((active) => setIdeaTimer(active, minutes)),
    checkpoint,
    canUndo: history.canUndo && editable,
    canRedo: history.canRedo && editable,
    undo,
    redo,
  };
}

export type IdeaBoardApi = ReturnType<typeof useIdeaBoardDocument>;
