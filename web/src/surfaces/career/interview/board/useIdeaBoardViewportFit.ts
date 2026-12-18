import {
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react';
import type { BoardModeId } from './boardModeRegistry';
import {
  computeHudSafeInsets,
  INITIAL_BOARD_VIEWPORT,
  isUnframedView,
  STUDY_OPENING_SECTION_IDS,
  STUDY_OPENING_ZOOM,
} from './ideaBoardSurfaceParts';
import type { IdeaNote } from './ideaBoardDocument';
import type { Point } from './ideaBoardGeometry';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  noteSize,
  type Selection,
  type Viewport,
} from './ideaBoardSurfaceModel';
import type { IdeaMenuTarget } from './IdeaBoardContextMenu';
import { SIMILARITY_PAGE, TREE_NODE_PREFIX } from './problemCanvasFamilyIds';
import { treeLayoutOf, treeRootOf } from './similarityTreeView';
import type { BoardCamera } from './useIdeaBoardCamera';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { PendingToolRequest } from './useIdeaBoardIntake';

/** Reveal, fit-to-content, initial study/mobile framing, page camera memory, and zoom helpers. */
export function useIdeaBoardViewportFit({
  active,
  board,
  boardRef,
  currentModeId,
  hasProblemCanvas,
  stageRef,
  stageSize,
  viewportRef,
  setViewport,
  cameraRef,
  presentingRef,
  pendingToolRef,
  followingRef,
  runActiveId,
  setSelectedId,
  setMulti,
  setMultiSections,
  setSelectedLink,
  setInlineEditId,
  setRenamingId,
  setPendingSource,
  setMenu,
}: {
  active: boolean;
  board: IdeaBoardApi;
  boardRef: MutableRefObject<IdeaBoardApi>;
  currentModeId: BoardModeId;
  hasProblemCanvas: boolean;
  stageRef: RefObject<HTMLDivElement | null>;
  stageSize: { width: number; height: number };
  viewportRef: MutableRefObject<Viewport>;
  setViewport: Dispatch<SetStateAction<Viewport>>;
  cameraRef: MutableRefObject<BoardCamera | null>;
  presentingRef: MutableRefObject<boolean>;
  pendingToolRef: MutableRefObject<PendingToolRequest | null>;
  followingRef: MutableRefObject<boolean>;
  runActiveId: string | null;
  setSelectedId: Dispatch<SetStateAction<Selection | null>>;
  setMulti: Dispatch<SetStateAction<string[]>>;
  setMultiSections: Dispatch<SetStateAction<string[]>>;
  setSelectedLink: Dispatch<SetStateAction<string | null>>;
  setInlineEditId: Dispatch<SetStateAction<string | null>>;
  setRenamingId: Dispatch<SetStateAction<string | null>>;
  setPendingSource: Dispatch<SetStateAction<string | null>>;
  setMenu: Dispatch<
    SetStateAction<{
      position: Point;
      target: IdeaMenuTarget;
    } | null>
  >;
}) {
  const viewportInitialized = useRef(false);

  const usableStageHeight = (height: number) => {
    if (currentModeId !== 'study' || !stageRef.current) return height;
    const reserve = Number.parseFloat(
      getComputedStyle(stageRef.current).getPropertyValue('--board-footer-reserve'),
    );
    return height - (Number.isFinite(reserve) ? reserve : 0);
  };

  const reveal = (point: { x: number; y: number }, size: { width: number; height: number }) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 100 || rect.height < 100) return;
    const view = viewportRef.current;
    const margin = 36;
    const usableHeight = usableStageHeight(rect.height);
    // An open tool panel or creative HUD window covers the stage's sides: reveal beside it.
    const panel = stageRef.current?.querySelector('.idea-tool-panel')?.getBoundingClientRect();
    const { extraLeft, extraRight } = computeHudSafeInsets(rect);
    const leftBound = Math.max(margin, extraLeft);
    const rightBound = panel
      ? Math.max(200, Math.min(rect.width, panel.left - rect.left))
      : Math.max(leftBound + 200, rect.width - Math.max(margin, extraRight));
    const availW = Math.max(200, rightBound - leftBound);
    const left = point.x * view.zoom + view.x;
    const top = point.y * view.zoom + view.y;
    if (
      left >= leftBound &&
      top >= margin &&
      left + size.width * view.zoom <= rightBound - margin &&
      top + size.height * view.zoom <= usableHeight - margin
    )
      return;
    const zoom = Math.max(
      MIN_ZOOM,
      Math.min(
        view.zoom,
        (availW - margin * 2) / size.width,
        (usableHeight - margin * 2) / size.height,
      ),
    );
    cameraRef.current?.moveTo({
      zoom,
      x: leftBound + availW / 2 - (point.x + size.width / 2) * zoom,
      y: usableHeight / 2 - (point.y + size.height / 2) * zoom,
    });
  };
  const revealRef = useRef(reveal);
  revealRef.current = reveal;

  const fitContent = (openingRow: boolean) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const studyCanvas = hasProblemCanvas;
    const narrowOpening = openingRow && studyCanvas && rect.width < 600;
    // The Similarity tab opens on its main problem at reading zoom — with the
    // first problem under it when the tree stands vertical. Fit all shows the tree.
    const familyPrefix = boardRef.current.activePage === SIMILARITY_PAGE ? TREE_NODE_PREFIX : null;
    const treeCards = familyPrefix
      ? boardRef.current.notes.filter((note) => note.id.startsWith(familyPrefix))
      : [];
    const treeRoot = treeRootOf(treeCards);
    const firstBranch =
      treeRoot && treeLayoutOf(treeRoot) === 'vertical'
        ? treeCards
            .filter((note) => note.meta.treeParent === treeRoot.id)
            .sort((a, b) => a.y - b.y)
            .slice(0, 1)
        : [];
    const openingTree = treeRoot ? [treeRoot, ...firstBranch] : [];
    const familyRowCount = openingTree.length;
    const firstFamilyRow = openingRow && studyCanvas ? openingTree : [];
    const firstStudyRow =
      openingRow &&
      studyCanvas &&
      !familyPrefix &&
      boardRef.current.activePage === boardRef.current.pages[0]?.id
        ? STUDY_OPENING_SECTION_IDS.flatMap((id) =>
            boardRef.current.sections.filter((section) => section.id === id),
          ).slice(0, narrowOpening ? 1 : 3)
        : [];
    const frameFamilyRow = familyRowCount > 0 && firstFamilyRow.length === familyRowCount;
    const frameStudyRow = firstStudyRow.some((section) => section.id === 'study-section:read');
    const boxes = [
      ...(frameFamilyRow ? firstFamilyRow : frameStudyRow ? [] : boardRef.current.notes).map(
        (note) => ({
          x: note.x,
          y: note.y,
          ...noteSize(note),
        }),
      ),
      ...(frameFamilyRow ? [] : frameStudyRow ? firstStudyRow : boardRef.current.sections).map(
        (section) => ({
          x: section.x,
          y: section.y,
          width: section.width,
          height: section.height,
        }),
      ),
    ];
    if (!boxes.length) {
      setViewport(INITIAL_BOARD_VIEWPORT);
      return;
    }
    const minX = Math.min(...boxes.map((box) => box.x));
    const minY = Math.min(...boxes.map((box) => box.y));
    const maxX = Math.max(...boxes.map((box) => box.x + box.width));
    const maxY = Math.max(...boxes.map((box) => box.y + box.height));
    // Frame inside the board's own chrome: the tool rail on the left, the
    // action bar above, the zoom/pages controls below, the right tool rail, and
    // any docked creative HUD windows.
    const { extraLeft, extraRight } = computeHudSafeInsets(rect);
    const leftRail = stageRef.current?.querySelector('.idea-dock')?.getBoundingClientRect();
    const rightRail = stageRef.current?.querySelector('.idea-tool-rail')?.getBoundingClientRect();
    const inset = {
      left: Math.max(
        narrowOpening ? 48 : 72,
        leftRail ? Math.ceil(leftRail.right - rect.left + 8) : 0,
        extraLeft,
      ),
      right: Math.max(
        narrowOpening ? 46 : 56,
        rightRail ? Math.ceil(rect.right - rightRail.left + 8) : 0,
        extraRight,
      ),
      top: rect.width < 700 ? 96 : 86,
      bottom: (rect.width < 700 ? 110 : 76) + rect.height - usableStageHeight(rect.height),
    };
    const roomX = Math.max(100, rect.width - inset.left - inset.right);
    const roomY = Math.max(100, rect.height - inset.top - inset.bottom);
    const fitZoom = Math.max(
      MIN_ZOOM,
      Math.min(1.3, Math.min(roomX / (maxX - minX), roomY / (maxY - minY))),
    );
    const zoom = openingRow && (frameFamilyRow || frameStudyRow) ? STUDY_OPENING_ZOOM : fitZoom;
    const overflow = zoom > fitZoom;
    const next = {
      x: inset.left + (overflow ? 0 : (roomX - (maxX - minX) * zoom) / 2) - minX * zoom,
      y: inset.top + (overflow ? 0 : (roomY - (maxY - minY) * zoom) / 2) - minY * zoom,
      zoom,
    };
    setViewport(next);
    return next;
  };
  const fit = () => fitContent(false);
  const openingFitRef = useRef<Viewport | null>(null);
  const fitOpening = () => {
    const next = fitContent(true) ?? null;
    openingFitRef.current = next;
    return next;
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const fitOpeningRef = useRef(fitOpening);
  fitOpeningRef.current = fitOpening;

  // The opening fit follows the stage while nobody has moved the camera (the
  // page's top bars tucking away right after load, a window resize).
  useEffect(() => {
    const opening = openingFitRef.current;
    if (!opening || !stageSize.width) return;
    const view = viewportRef.current;
    if (view.x !== opening.x || view.y !== opening.y || view.zoom !== opening.zoom) {
      openingFitRef.current = null;
      return;
    }
    fitOpeningRef.current();
  }, [stageSize, viewportRef]);

  // Joining a room swaps the private board for the room's: frame that one too.
  useEffect(() => {
    viewportInitialized.current = false;
  }, [board.isSolo]);

  const openingPageId = board.pages[0]?.id;
  useEffect(() => {
    if (!board.ready || viewportInitialized.current) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 100 || rect.height < 100) return;
    // A tool asked for (the debrief's scorecard) frames the view instead.
    if (pendingToolRef.current) {
      viewportInitialized.current = true;
      return;
    }
    if (hasProblemCanvas && !board.notes.length && !board.sections.length) return;
    if (hasProblemCanvas) {
      const page = board.activePage;
      const prefix = page === SIMILARITY_PAGE ? TREE_NODE_PREFIX : null;
      if (prefix) {
        if (!board.notes.some((note) => note.id.startsWith(prefix))) return;
      } else if (
        page === openingPageId &&
        !(
          rect.width < 600
            ? STUDY_OPENING_SECTION_IDS.slice(0, 1)
            : STUDY_OPENING_SECTION_IDS.slice(0, 2)
        ).every((id) => board.sections.some((section) => section.id === id))
      )
        return;
    }
    // A fresh board keeps the default viewport: the first card should land
    // where it was placed, not trigger a fit-to-content zoom.
    if (!board.notes.length && !board.sections.length) {
      viewportInitialized.current = true;
      return;
    }
    viewportInitialized.current = true;
    if (rect.width < 600 && !hasProblemCanvas) {
      const first: IdeaNote | undefined = [...board.notes].sort(
        (a, b) => a.y - b.y || a.x - b.x,
      )[0];
      const target = first ?? board.sections[0];
      if (target) {
        const targetSize = first
          ? noteSize(first)
          : { width: target.width || 360, height: target.height || 240 };
        const leftRail = stageRef.current?.querySelector('.idea-dock')?.getBoundingClientRect();
        const rightRail = stageRef.current
          ?.querySelector('.idea-tool-rail')
          ?.getBoundingClientRect();
        const insetLeft = Math.max(46, leftRail ? Math.ceil(leftRail.right - rect.left + 8) : 0);
        const insetRight = Math.max(46, rightRail ? Math.ceil(rect.right - rightRail.left + 8) : 0);
        const roomX = Math.max(120, rect.width - insetLeft - insetRight);
        const zoom = Math.min(1, Math.max(MIN_ZOOM, roomX / Math.max(1, targetSize.width)));
        setViewport({
          x: insetLeft + (roomX - targetSize.width * zoom) / 2 - target.x * zoom,
          // Below the floating actions island and the run pill.
          y: 136 - target.y * zoom,
          zoom,
        });
      }
    } else {
      fitOpeningRef.current();
    }
  }, [
    board.ready,
    board.notes,
    board.sections,
    board.activePage,
    hasProblemCanvas,
    openingPageId,
    pendingToolRef,
    setViewport,
    stageRef,
  ]);

  // Pages: each keeps its own camera for this viewer; switching drops the
  // selection (it belonged to the page you left) and frames a page seen for
  // the first time.
  const pageViewsRef = useRef(new Map<string, Viewport>());
  const shownPageRef = useRef(board.activePage);
  useEffect(() => {
    const previous = shownPageRef.current;
    if (previous === board.activePage) return;
    if (!isUnframedView(viewportRef.current))
      pageViewsRef.current.set(previous, viewportRef.current);
    shownPageRef.current = board.activePage;
    // A glide still running belongs to the page that was left.
    cameraRef.current?.cancel();
    setSelectedId(null);
    setMulti([]);
    setMultiSections([]);
    setSelectedLink(null);
    setInlineEditId(null);
    setRenamingId(null);
    setPendingSource(null);
    setMenu(null);
    if (followingRef.current) return;
    const saved = pageViewsRef.current.get(board.activePage);
    if (saved && !isUnframedView(saved)) setViewport(saved);
    else requestAnimationFrame(() => fitOpeningRef.current());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the page changes, not the camera
  }, [board.activePage]);

  const stepPage = (by: -1 | 1) => {
    const at = board.pages.findIndex((page) => page.id === board.activePage);
    const next = board.pages[at + by];
    if (next) board.setActivePage(next.id);
  };

  const zoomAt = (factor: number, clientX?: number, clientY?: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = (clientX ?? rect.left + rect.width / 2) - rect.left;
    const py = (clientY ?? rect.top + rect.height / 2) - rect.top;
    setViewport((view) => {
      const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.zoom * factor));
      return {
        x: px - ((px - view.x) / view.zoom) * zoom,
        y: py - ((py - view.y) / view.zoom) * zoom,
        zoom,
      };
    });
  };
  const zoomAtRef = useRef(zoomAt);
  zoomAtRef.current = zoomAt;
  const zoomTo = (zoom: number) => zoomAtRef.current(zoom / viewportRef.current.zoom);

  // Playing the board keeps its current card in view.
  useEffect(() => {
    if (!runActiveId || !active || presentingRef.current) return;
    const note = boardRef.current.notes.find((item) => item.id === runActiveId);
    if (note) revealRef.current({ x: note.x, y: note.y }, noteSize(note));
  }, [runActiveId, active, boardRef, presentingRef]);

  return {
    reveal,
    revealRef,
    fit,
    fitRef,
    fitOpeningRef,
    stepPage,
    zoomTo,
  };
}
