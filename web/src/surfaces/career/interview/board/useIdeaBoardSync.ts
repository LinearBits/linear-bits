import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import type * as Y from 'yjs';
import {
  createIdeaBoardReadCache,
  ideaBoardMaps,
  invalidateIdeaBoardCache,
  readIdeaBoard,
  removeInterviewCardsFromBoard,
  type IdeaBoardSnapshot,
} from './ideaBoardDocument';
import { isInterviewerCard, withoutInterviewCards } from './ideaInterviewPanels';
import { audienceSnapshot, sharedOnly, type BoardSharePolicy } from './boardSharePolicy';
import {
  createPrivateLayerReadCache,
  invalidatePrivateLayerCache,
  mergeBoardLayers,
  readPrivateLayer,
} from './ideaBoardPrivateLayer';
import {
  DEFAULT_PAGE_ID,
  ideaPagesMap,
  pagesSideBySide,
  readIdeaPages,
  tagNewItemsWithPage,
  type IdeaBoardPage,
} from './ideaBoardPages';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { EMPTY_LAYERS, onPage, pageResolver, type Layers } from './ideaBoardDocumentLayers';

export function useIdeaBoardSync({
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
  sessionKind,
  keepInterviewCards,
  keepInterviewCardsRef,
}: {
  doc: Y.Doc | null;
  docReady: boolean;
  local: Y.Doc;
  layerKey: string;
  isHost: boolean;
  isGuest: boolean;
  stageLocally: boolean;
  effectiveCanEdit: boolean;
  audience: boolean;
  screenSafe: boolean;
  hideInterviewTools: boolean;
  policy: BoardSharePolicy;
  sessionKind: string | undefined;
  keepInterviewCards: boolean;
  keepInterviewCardsRef: MutableRefObject<boolean>;
}) {
  // Ready once this document's first snapshot is read: a board that reported
  // ready on the empty placeholder looked new (no fit-to-content on joining).
  const [loadedDoc, setLoadedDoc] = useState<Y.Doc | null>(null);
  const ready = docReady && loadedDoc === doc;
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
  const migratedDocs = useRef(new WeakSet<Y.Doc>());

  // Its own effect, ahead of the read below: edit access flipping (presenting,
  // a policy change) must not tear down and re-read the whole board.
  useEffect(() => {
    if (!doc || !docReady || migratedDocs.current.has(doc)) return;
    if (!effectiveCanEdit || isGuest || !keepInterviewCardsRef.current) return;
    migratedDocs.current.add(doc);
    removeInterviewCardsFromBoard(doc);
  }, [doc, docReady, effectiveCanEdit, isGuest, keepInterviewCardsRef]);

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

  // What this screen shows. A guest's view of the shared document goes through
  // the room's policy; the audience preview shows the host exactly that.
  // Every page as this viewer may see it; the screen shows one page of it.
  const fullView = useMemo<IdeaBoardSnapshot>(() => {
    const shared = isGuest || audience ? audienceSnapshot(layers.shared, policy) : layers.shared;
    let view = audience ? shared : mergeBoardLayers(shared, layers.local);
    if (screenSafe) view = withoutInterviewCards(sharedOnly(view), isInterviewerCard);
    // An interview's guests are candidates, who never get interviewer or tool
    // cards: the host's audience preview leaves them out too.
    const candidateView = hideInterviewTools || (audience && sessionKind === 'interview');
    return candidateView ? withoutInterviewCards(view, isInterviewerCard) : view;
  }, [layers, isGuest, audience, policy, screenSafe, hideInterviewTools, sessionKind]);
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

  return {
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
  };
}
