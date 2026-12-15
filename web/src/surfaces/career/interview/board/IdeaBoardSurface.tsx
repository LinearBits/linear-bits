import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent,
} from 'react';
import type * as Y from 'yjs';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { usePeerSelectionsOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { peerAuthorId } from '@/surfaces/collaboration/collab/state/useCommentState';
import { useLiveCatalog } from '@/content/catalogStore';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { countLabel } from '@/lib/utils/plural';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';
import { copyTextToClipboard } from '../interviewControls';
import { useInterviewInviteUrl } from '@/surfaces/collaboration/collab/useInterviewInviteUrl';
import { useViewportBelow } from '../console/panels/prep/PrepLinearFallback';
import type { BoardToolkitTool } from './boardToolkitBridge';
import { sendBoardToToolkit } from './boardToolkitBridge';
import { getBoardMode, type BoardModeDefinition, type BoardModeId } from './boardModeRegistry';
import { CardListPeek } from './boardPeeks';
import { COMMENT_KINDS, boardSharePolicyOf } from './boardSharePolicy';
import type { IdeaMenuTarget } from './IdeaBoardContextMenu';
import { IdeaBoardFloatingBar } from './IdeaBoardFloatingBar';
import { IdeaBoardFloatingToolbar, type IdeaInteractionMode } from './IdeaBoardFloatingToolbar';
import type { IdeaLibraryTab } from './IdeaBoardLibrary';
import { IdeaBoardMinimap } from './IdeaBoardMinimap';
import { IdeaBoardOverlays } from './IdeaBoardOverlays';
import type { BoardSettingsTab } from './IdeaBoardSettingsDialog';
import { IdeaBoardStageWorld } from './IdeaBoardStageWorld';
import { IdeaBoardStarfield } from './IdeaBoardStarfield';
import type { IdeaRadialCategory } from './IdeaRadialMenu';
import type { IdeaNodeRunView } from './IdeaNodeCard';
import { NODE_NO_DRAG } from './IdeaNodeCard';
import { useBoardAppearance } from './ideaBoardAppearance';
import type { IdeaClipboard } from './ideaBoardClipboard';
import type { IdeaKind, IdeaLinkStyle, IdeaNote } from './ideaBoardDocument';
import {
  anchorsToPoint,
  boundsOf,
  floatingAnchors,
  linkGeometry,
  type Point,
} from './ideaBoardGeometry';
import { BOARD_PRESETS, hasBoardEditAccess } from './ideaBoardPresets';
import {
  defaultNoteSize,
  EDITABLE,
  FAR_ZOOM,
  GRID,
  hitSectionsOf,
  kindLabel,
  MAX_ZOOM,
  MIN_ZOOM,
  NO_PEERS,
  noteSize,
  type Viewport,
} from './ideaBoardSurfaceModel';
import {
  BoardMarkdownPeek,
  BoardSlidesPeek,
  computeBoardSaveState,
  EMPTY_BOARD_COPY,
  IdeaBoardConnectHint,
  IdeaBoardEmptyState,
  IdeaBoardLoadingState,
  INITIAL_BOARD_VIEWPORT,
} from './ideaBoardSurfaceParts';
import { problemHasDoodles } from './ideaDoodleRegistry';
import { IDEA_CATALOG, addsInterviewTool, type IdeaCatalogItem } from './ideaNodeCatalog';
import { nodeKind } from './ideaNodeKinds';
import { preloadNodeKinds } from './ideaNodeLoader';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import { SIMILARITY_PAGE } from './problemCanvasFamilyIds';
import {
  importedProblemIds,
  importProblemBlueprint,
  removeImportedProblem,
} from './problemBoardImport';
import { useBoardAudience } from './useBoardAudience';
import { useBoardFullWindow } from './useBoardFullWindow';
import { useHoverPeek } from './useHoverPeek';
import { useIdeaBoardActions } from './useIdeaBoardActions';
import { useIdeaBoardCamera, type BoardCamera } from './useIdeaBoardCamera';
import { useIdeaBoardCardHandlers } from './useIdeaBoardCardHandlers';
import { useIdeaBoardClipboard } from './useIdeaBoardClipboard';
import { useIdeaBoardDeck } from './useIdeaBoardDeck';
import { useIdeaBoardDerivedGeometry } from './useIdeaBoardDerivedGeometry';
import { useIdeaBoardDocument, type IdeaBoardApi } from './useIdeaBoardDocument';
import { useIdeaBoardDragSnap } from './useIdeaBoardDragSnap';
import { useIdeaBoardGestureState, useIdeaBoardGestures } from './useIdeaBoardGestures';
import { useIdeaBoardInbox } from './useIdeaBoardInbox';
import {
  useIdeaBoardCardLink,
  useIdeaBoardIntake,
  useIdeaBoardShareLink,
  type PendingToolRequest,
} from './useIdeaBoardIntake';
import { useIdeaBoardNavigation, useIdeaBoardSelectionState } from './useIdeaBoardSelection';
import { useIdeaBoardPlacement } from './useIdeaBoardPlacement';
import { useIdeaBoardPresentation } from './useIdeaBoardPresentation';
import { useIdeaBoardRun } from './useIdeaBoardRun';
import { useIdeaBoardSearch } from './useIdeaBoardSearch';
import { useIdeaBoardShortcuts } from './useIdeaBoardShortcuts';
import { useIdeaBoardStageDnd } from './useIdeaBoardStageDnd';
import {
  useCreativeBeatFocusSync,
  useHoverChainHighlight,
  useLegacyToolCardMigration,
} from './useIdeaBoardStageEffects';
import { useIdeaBoardViewportFit } from './useIdeaBoardViewportFit';
import { useProblemCanvasSeed } from './useProblemCanvasSeed';
import { candidatePolicy, useBoardViewer, withoutRoomHints } from './ideaBoardViewer';
import { whenIdle } from './whenIdle';
import './idea-board.css';
import './idea-board-surfaces.css';

export function IdeaBoardSurface({
  active = true,
  canEdit,
  onOpenTool,
  onSwitchToTools,
  seedTemplate,
  hideInterviewTools = false,
  debriefBoard = null,
  compactChrome = false,
  mode: propMode,
  onSelectMode,
  toolRailShared = false,
  problemCanvas,
  isolatedCanvas,
}: {
  active?: boolean;
  canEdit: boolean;
  onOpenTool?: ((tool: BoardToolkitTool, options?: { fullView?: boolean }) => void) | undefined;
  onSwitchToTools?: (() => void) | undefined;
  /** Template a brand-new board starts from (applied once per board, for whoever owns it). */
  seedTemplate?: string | undefined;
  /** A candidate in a live interview: interviewer tool cards stay off their board. */
  hideInterviewTools?: boolean | undefined;
  /** After a room ends: the room's board as it was left, shown for the debrief. */
  debriefBoard?: Y.Doc | null | undefined;
  /**
   * The top action bar shrinks to search, Present and sync status and opens
   * out on hover or focus (the page's top bars auto-hide alongside it).
   */
  compactChrome?: boolean | undefined;
  mode?: BoardModeDefinition | undefined;
  onSelectMode?: ((nextMode: BoardModeId) => void) | undefined;
  /** Guests on this board use the session tools too: the tool rail is shared with them. */
  toolRailShared?: boolean | undefined;
  /**
   * A problem's study canvas: its own document instead of the solo board, laid
   * out with the problem's study cards once (and again after a reset).
   */
  problemCanvas?: { itemId: string; doc: Y.Doc; key: string; ready: boolean } | undefined;
  /**
   * An isolated creative canvas (e.g. per-script Creative Collaboration Canvas):
   * uses its own Y.Doc and private layer key, never shares with the solo board
   * or study canvas, and ignores global board inbox drops.
   */
  isolatedCanvas?: { doc: Y.Doc; key: string } | undefined;
}) {
  const currentMode = propMode ?? getBoardMode('interview');
  const emptyBoardCopy = EMPTY_BOARD_COPY[currentMode.id];
  const collab = useCanvasCollab();
  const viewer = useBoardViewer();
  const dockTabs = currentMode.dockTabs;
  const interviewMode = currentMode.id === 'interview';
  const catalogAllowed = useCallback(
    (item: IdeaCatalogItem) => {
      if (item.category === 'video') return false;
      if (hideInterviewTools && addsInterviewTool(item)) return false;
      if (item.action.type !== 'note' || item.action.preset.kind !== 'interview') return true;
      const panel = (item.action.preset.meta?.panel as string | undefined) ?? 'setup';
      return interviewMode && dockTabs.includes(panel);
    },
    [hideInterviewTools, dockTabs, interviewMode],
  );
  const catalogItems = useMemo(() => IDEA_CATALOG.filter(catalogAllowed), [catalogAllowed]);
  const galleryPresets = useMemo(
    () =>
      hideInterviewTools
        ? BOARD_PRESETS.filter((preset) => !preset.notes.some((note) => note.kind === 'interview'))
        : BOARD_PRESETS,
    [hideInterviewTools],
  );
  const catalog = useLiveCatalog();
  const inviteUrl = useInterviewInviteUrl();
  const [showing, setShowing] = useState(false);
  const canvasDoc = isolatedCanvas?.doc ?? problemCanvas?.doc;
  const canvasKey = isolatedCanvas?.key ?? problemCanvas?.key;
  const soloBoard = useMemo(
    () => (canvasDoc && canvasKey ? { doc: canvasDoc, key: canvasKey } : null),
    [canvasDoc, canvasKey],
  );
  const board = useIdeaBoardDocument(
    collab.self?.name || 'Teammate',
    canEdit && !showing,
    collab.self ? peerAuthorId(collab.self) : '',
    hideInterviewTools,
    debriefBoard,
    (note) =>
      viewer.role === 'guest' &&
      note.kind === 'code' &&
      (note.meta.locked === true || !viewer.policy.codeEditable),
    soloBoard,
  );
  const boardKinds = useMemo(
    () => [...new Set(board.allNotes.map((note) => note.kind))].sort().join(','),
    [board.allNotes],
  );
  useEffect(
    () => whenIdle(() => void preloadNodeKinds(boardKinds.split(',') as IdeaKind[])),
    [boardKinds],
  );

  const editAccess = hasBoardEditAccess(board);
  const commentOnly = board.guestAccess === 'comment';
  const catalogFor = useCallback(
    (item: IdeaCatalogItem) =>
      catalogAllowed(item) &&
      (!commentOnly ||
        (item.action.type === 'note' && COMMENT_KINDS.includes(item.action.preset.kind ?? 'idea'))),
    [catalogAllowed, commentOnly],
  );
  const paletteItems = useMemo(
    () => (commentOnly ? catalogItems.filter(catalogFor) : catalogItems),
    [commentOnly, catalogItems, catalogFor],
  );
  const unshared =
    collab.isCollaborating && board.isSolo && board.ready && !board.awaitingRoom && !debriefBoard;
  const stageRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const [mountAll, setMountAll] = useState(false);
  const gestureState = useIdeaBoardGestureState();
  const {
    gestureRef,
    draft,
    dragging,
    suppressClickRef,
    groupDraft,
    selectionScaleDraft,
    marquee,
    connection,
    intersecting,
    eraserTrail,
    erasing,
  } = gestureState;
  const [viewport, setViewport] = useState<Viewport>(INITIAL_BOARD_VIEWPORT);
  const [pendingSource, setPendingSource] = useState<string | null>(null);
  const [libraryTab, setLibraryTab] = useState<IdeaLibraryTab | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const { copied, markCopied: markInviteCopied, reset: resetInviteCopied } = useCopyFeedback(2400);
  const compact = useViewportBelow(700);
  const [interactionMode, setInteractionModeState] = useState<IdeaInteractionMode>('select');
  const [spacePan, setSpacePan] = useState(false);
  const [menu, setMenu] = useState<{
    position: { x: number; y: number };
    target: IdeaMenuTarget;
  } | null>(null);
  const [localLaserTrail, setLocalLaserTrail] = useState<
    { x: number; y: number; t: number }[] | null
  >(null);
  const laserTrailRef = useRef<{ x: number; y: number; t: number }[]>([]);
  const laserFrameRef = useRef(0);
  useEffect(() => () => cancelAnimationFrame(laserFrameRef.current), []);
  const lastLaserBroadcastRef = useRef<number>(0);
  const [appearance, setAppearance] = useBoardAppearance();
  const run = useIdeaBoardRun(board);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [chromePopover, setChromePopover] = useState<'share' | null>(null);
  const [settingsTab, setSettingsTab] = useState<BoardSettingsTab | null>(null);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [bottomInset, setBottomInset] = useState(0);
  const boardRootRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const host = boardRootRef.current?.parentElement;
    if (!host) return;
    host.style.setProperty('--idea-bottom-inset', `${bottomInset}px`);
    return () => {
      host.style.removeProperty('--idea-bottom-inset');
    };
  }, [bottomInset]);
  const shareButtonRef = useRef<HTMLButtonElement>(null);
  const [radial, setRadial] = useState<{
    x: number;
    y: number;
    title: string;
    categories: IdeaRadialCategory[];
  } | null>(null);
  const density = appearance.density;
  const minimapOpen = appearance.minimap;
  const [exportOpen, setExportOpen] = useState(false);
  const [actionsExpanded, setActionsExpanded] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const linkDefaults: Partial<IdeaLinkStyle> = appearance.linkDefaults;
  const linkDefaultsRef = useRef(linkDefaults);
  linkDefaultsRef.current = linkDefaults;
  const clipboardRef = useRef<IdeaClipboard | null>(null);
  const pointerClientRef = useRef<Point | null>(null);
  const reducedMotion = useReducedMotion();
  const peers = usePeerSelectionsOptional() ?? NO_PEERS;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const presentingRef = useRef(false);
  const cancelShowMotionRef = useRef<() => void>(() => {});
  const pendingToolRef = useRef<PendingToolRequest | null>(null);
  const followingRef = useRef(false);
  const boardRef = useRef(board);
  boardRef.current = board;
  const panMode = interactionMode === 'pan' || spacePan;
  const connectMode = interactionMode === 'connect' && !spacePan && board.canEdit;
  const lassoMode = interactionMode === 'lasso' && !spacePan;
  const eraserMode = interactionMode === 'eraser' && !spacePan && board.canEdit;
  const laserMode = interactionMode === 'laser' && !spacePan;

  const {
    selectedLink,
    setSelectedLink,
    selectedId,
    setSelectedId,
    multi,
    setMulti,
    multiSections,
    setMultiSections,
    multiRef,
    multiSectionsRef,
    selectedRef,
  } = useIdeaBoardSelectionState();
  const setInteractionMode = (mode: IdeaInteractionMode) => {
    setInteractionModeState(mode);
    setPendingSource(null);
    if (mode === 'connect' || mode === 'eraser' || mode === 'laser') {
      setSelectedId(null);
      setSelectedLink(null);
      setMulti([]);
      setMultiSections([]);
    }
  };

  useEffect(() => {
    if (!laserMode) {
      laserTrailRef.current = [];
      setLocalLaserTrail(null);
    }
  }, [laserMode]);
  useEffect(() => {
    if (!localLaserTrail || localLaserTrail.length === 0) return;
    const timer = setTimeout(() => {
      const now = Date.now();
      const remaining = laserTrailRef.current.filter((pt) => now - pt.t < 1200);
      laserTrailRef.current = remaining;
      setLocalLaserTrail(remaining.length > 0 ? [...remaining] : null);
    }, 250);
    return () => clearTimeout(timer);
  }, [localLaserTrail]);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setStageSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const notesById = useMemo(
    () => new Map(board.notes.map((note) => [note.id, note])),
    [board.notes],
  );
  const multiSet = useMemo(() => new Set(multi), [multi]);
  const hitSections = useMemo(() => hitSectionsOf(board.sections), [board.sections]);

  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [jumpedId, setJumpedId] = useState<string | null>(null);
  const jumpTimerRef = useRef<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const notify = (message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2600);
  };
  useEffect(
    () => () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (jumpTimerRef.current) window.clearTimeout(jumpTimerRef.current);
    },
    [],
  );

  useLegacyToolCardMigration({
    doc: board.doc,
    ready: board.ready,
    canEdit: board.canEdit,
    notes: board.notes,
    allNotes: board.allNotes,
    debriefBoard,
    viewerRole: viewer.role,
    toolRailShared,
    isSolo: board.isSolo,
    removeItems: board.removeItems,
    notify,
  });

  const {
    peersByCard,
    farOut,
    visibleNotesById,
    sectionStacks,
    shownRects,
    renderedLinks,
    geomRef,
    shownList,
    selectionRects,
    visibleWorld,
    mountedIds,
    erasingNotes,
    intersectingNotes,
    minimapNotes,
    minimapSections,
    endRect,
  } = useIdeaBoardDerivedGeometry({
    notes: board.notes,
    sections: board.sections,
    links: board.links,
    notesById,
    draft,
    groupDraft,
    selectionScaleDraft,
    multi,
    multiSet,
    selectedId,
    connectionLinkId: connection?.linkId,
    density,
    viewport,
    stageSize,
    mountAll,
    erasingNotesList: erasing.notes,
    intersectingList: intersecting,
    peers,
  });

  useEffect(() => {
    if (!pendingSource) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPendingSource(null);
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [pendingSource]);

  const closeDrawers = () => setLibraryTab(null);
  const openLibrary = (tab: IdeaLibraryTab) => setLibraryTab(tab);

  const centerWorld = () => {
    const rect = stageRef.current?.getBoundingClientRect();
    const view = viewportRef.current;
    return {
      x: ((rect?.width ?? 900) / 2 - view.x) / view.zoom,
      y: ((rect?.height ?? 600) / 2 - view.y) / view.zoom,
    };
  };

  const toWorld = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    const view = viewportRef.current;
    return {
      x: Math.round((clientX - (rect?.left ?? 0) - view.x) / view.zoom),
      y: Math.round((clientY - (rect?.top ?? 0) - view.y) / view.zoom),
    };
  };
  const pointerWorld = (): Point | null => {
    const client = pointerClientRef.current;
    return client ? toWorld(client.x, client.y) : null;
  };

  const cameraRef = useRef<BoardCamera | null>(null);
  const runActiveId = run.status === 'running' ? run.activeId : null;
  const studyCanvas = !!problemCanvas;
  const similarityTab = studyCanvas && board.activePage === SIMILARITY_PAGE;
  const { reveal, revealRef, fit, fitRef, fitOpeningRef, stepPage, zoomTo } =
    useIdeaBoardViewportFit({
      active,
      board,
      boardRef,
      currentModeId: currentMode.id,
      hasProblemCanvas: studyCanvas,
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
    });

  useIdeaBoardCardLink({
    active,
    ready: board.ready,
    notesById,
    board,
    selectNotes: (ids) => selectNotes(ids),
    reveal,
    notify: (message) => notify(message),
  });

  const { pendingShare, acceptShare, dismissShare } = useIdeaBoardShareLink({
    active,
    ready: board.ready,
    canEdit: board.canEdit,
    boardRef,
    centerWorld,
    notify: (message) => notify(message),
    fit,
  });

  const camera = useIdeaBoardCamera({
    stageRef,
    viewportRef,
    setViewport,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    farZoom: FAR_ZOOM,
    enabled: active,
    reducedMotion,
    isPresenting: () => presentingRef.current,
    contentRects: () => [
      ...geomRef.current.shownRects.values(),
      ...hitSectionsOf(boardRef.current.sections),
    ],
    selectionRects: () => {
      const picked = selectedRef.current;
      if (picked?.kind === 'section')
        return hitSectionsOf(boardRef.current.sections).filter((item) => item.id === picked.id);
      return selectedNoteIds().flatMap((id) => geomRef.current.shownRects.get(id) ?? []);
    },
    rectOfElement: (element) => {
      const noteId = element.getAttribute('data-note-id');
      if (noteId) return geomRef.current.shownRects.get(noteId) ?? null;
      const sectionId = element.getAttribute('data-section-id');
      return hitSectionsOf(boardRef.current.sections).find((item) => item.id === sectionId) ?? null;
    },
    onUserCamera: () => cancelShowMotionRef.current(),
    abortGesture: () => abortGesture(),
  });
  cameraRef.current = camera;

  const fullWindow = useBoardFullWindow({
    enabled: active,
    canExitOnEscape: () =>
      !presentingRef.current &&
      !gestureRef.current &&
      !selectedRef.current &&
      !multiRef.current.length,
  });
  const dragSnap = useIdeaBoardDragSnap({
    rects: () => geomRef.current.shownRects,
    sections: () => hitSectionsOf(boardRef.current.sections),
    zoom: () => viewportRef.current.zoom,
    grid: () => (appearance.snap ? GRID : null),
  });

  const {
    occupiedRects,
    moveNoteToSection,
    addNote,
    addNoteRef,
    placeCards,
    dropToolResults,
    centredAt,
    insertOnLink,
    addCatalogItem,
    addConnectedAt,
    addLinkedCards,
    quickAdd,
    addSection,
    addImageFiles,
    addAnimationCard,
    duplicateNote,
    pasteClip,
    duplicateSelection,
  } = useIdeaBoardPlacement({
    appearance,
    board,
    boardRef,
    notesById,
    hitSections,
    centerWorld,
    reveal,
    notify,
    stageRef,
    viewportRef,
    linkDefaultsRef,
    setSelectedId,
    setSelectedLink,
    setRenamingId,
    openLibrary,
    nodeEnv: { reportActivity: (kind, id) => nodeEnv.reportActivity?.(kind, id) },
    selectNotes: (ids) => selectNotes(ids),
    selectedNoteIds: () => selectedNoteIds(),
    selectionRects: (ids) => selectionRects(ids),
    interviewAudience: collab.isCollaborating && collab.session.kind === 'interview',
  });

  useIdeaBoardInbox({
    enabled:
      active && hasBoardEditAccess(board) && !isolatedCanvas && !(problemCanvas && board.isSolo),
    place: (preset) => addNoteRef.current(undefined, preset),
    notify,
    full: () => board.noteRoom() <= 0,
  });

  // Drop stale selections if cards, sections, or links vanish remotely or via undo.
  useEffect(() => {
    const sectionIds = new Set(board.sections.map((section) => section.id));
    setSelectedId((current) =>
      !current || (current.kind === 'note' ? notesById.has(current.id) : sectionIds.has(current.id))
        ? current
        : null,
    );
    setMulti((current) => {
      const kept = current.filter((id) => notesById.has(id));
      return kept.length === current.length ? current : kept;
    });
    setMultiSections((current) => {
      const kept = current.filter((id) => sectionIds.has(id));
      return kept.length === current.length ? current : kept;
    });
    setSelectedLink((current) =>
      current && !board.links.some((link) => link.id === current) ? null : current,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- state setters (stable)
  }, [notesById, board.sections, board.links]);

  useCreativeBeatFocusSync({
    selectedId,
    isolatedCanvas: !!isolatedCanvas,
    notesById,
    boardRef,
    currentModeId: currentMode.id,
    setInlineEditId,
    setRenamingId,
    setSelectedId,
    setMulti,
    setJumpedId,
    jumpTimerRef,
    revealRef,
  });
  useHoverChainHighlight({ stageRef, boardRef });

  const focusIds = useMemo(() => {
    if (!appearance.focusLinks || selectedId?.kind !== 'note') return null;
    const ids = new Set([selectedId.id]);
    for (const link of board.links) {
      if (link.source === selectedId.id) ids.add(link.target);
      if (link.target === selectedId.id) ids.add(link.source);
    }
    return ids.size > 1 ? ids : null;
  }, [appearance.focusLinks, selectedId, board.links]);
  const activeLinkIds =
    run.status === 'running' || run.status === 'paused' ? run.activeLinkIds : undefined;

  const cardBoard = useMemo(
    () =>
      new Proxy({} as IdeaBoardApi, {
        get: (_target, key) => boardRef.current[key as keyof IdeaBoardApi],
      }),
    [],
  );
  const revision = useMemo(
    () => ({}),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- identity marks a document or viewer change
    [
      board.notes,
      board.links,
      board.sections,
      board.voterId,
      board.canEdit,
      board.guestAccess,
      viewer.role,
      viewer.policy,
    ],
  );
  const selfRevision = useMemo(
    () => ({}),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- identity marks a viewer change
    [board.voterId, board.canEdit, board.guestAccess, viewer.role, viewer.policy],
  );

  const membersRef = useRef(new Map<string, IdeaNote[]>());
  const membersBySection = useMemo(() => {
    const map = new Map<string, IdeaNote[]>();
    for (const note of board.notes) {
      if (!note.sectionId) continue;
      const list = map.get(note.sectionId);
      if (list) list.push(note);
      else map.set(note.sectionId, [note]);
    }
    const previous = membersRef.current;
    for (const [id, list] of map) {
      const old = previous.get(id);
      if (old && old.length === list.length && old.every((note, index) => note === list[index]))
        map.set(id, old);
    }
    membersRef.current = map;
    return map;
  }, [board.notes]);

  const runViewsRef = useRef(new Map<string, IdeaNodeRunView>());
  const runViews = useMemo(() => {
    const previous = runViewsRef.current;
    const views = new Map<string, IdeaNodeRunView>();
    for (const note of board.notes) {
      const state = run.runState(note.id);
      if (!state) continue;
      const activeRun = state === 'active';
      const next: IdeaNodeRunView = {
        state,
        order: run.status === 'idle' ? null : run.orderOf(note.id),
        ...(activeRun
          ? {
              stepMs: run.stepMs,
              elapsedMs: run.stepElapsedMs,
              paused: run.status !== 'running',
              stamp: run.measuredAt,
            }
          : {}),
      };
      const old = previous.get(note.id);
      views.set(
        note.id,
        old &&
          old.state === next.state &&
          old.order === next.order &&
          old.stepMs === next.stepMs &&
          old.elapsedMs === next.elapsedMs &&
          old.paused === next.paused &&
          old.stamp === next.stamp
          ? old
          : next,
      );
    }
    runViewsRef.current = views;
    return views;
  }, [run, board.notes]);
  const allNotesById = useMemo(
    () => new Map(board.allNotes.map((note) => [note.id, note])),
    [board.allNotes],
  );
  const lastWeightEditRef = useRef(0);

  const linkHandlersRef = useRef({
    remove: (_id: string) => {},
    insert: (_id: string, _at: Point) => {},
  });
  const deleteLink = useCallback((id: string) => linkHandlersRef.current.remove(id), []);
  const insertOnLinkAt = useCallback(
    (id: string, at: Point) => linkHandlersRef.current.insert(id, at),
    [],
  );
  const runSection = (sectionId: string) => {
    const members = boardRef.current.notes
      .filter((note) => note.sectionId === sectionId)
      .map((note) => note.id);
    if (members.length) run.start(undefined, members);
  };
  const linkCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const link of board.links) {
      counts.set(link.source, (counts.get(link.source) ?? 0) + 1);
      counts.set(link.target, (counts.get(link.target) ?? 0) + 1);
    }
    return counts;
  }, [board.links]);

  const inspectNote = (id: string) => {
    setSelectedId({ id, kind: 'note' });
    setMulti([]);
    setChromePopover(null);
    setSettingsTab('card');
  };

  const activityAtRef = useRef(new Map<string, number>());
  const scratchEnabled = useFeatureFlag('scratch');
  const roomsStudioEnabled = useFeatureFlag('rooms_studio');
  const similarProblemsEnabled = useFeatureFlag('similar_problems');
  const doodlesEnabled = useFeatureFlag('scribble_explainers');
  const importedProblemSetIds = useMemo(
    () => importedProblemIds({ allNotes: board.allNotes, allSections: board.allSections }),
    [board.allNotes, board.allSections],
  );
  const importProblem = async (id: string): Promise<boolean> => {
    const item = catalog.getItem(id);
    if (!hasBoardEditAccess(board) || !item || item.kind !== 'problem') {
      notify('This problem is not available to import');
      return false;
    }
    const targetDoc = board.doc;
    try {
      const [doodle, { sharedProblemCanvasBlueprint }] = await Promise.all([
        doodlesEnabled ? problemHasDoodles(id) : false,
        import('./problemCanvasBlueprint'),
      ]);
      if (boardRef.current.doc !== targetDoc || !hasBoardEditAccess(boardRef.current)) return false;
      const blueprint = sharedProblemCanvasBlueprint(item, {
        doodle,
        similar: similarProblemsEnabled,
      });
      const applied = importProblemBlueprint(boardRef.current, id, blueprint, centerWorld());
      if (applied.refused || applied.shortfall) {
        notify(applied.refused ?? applied.shortfall ?? 'Could not import the problem');
        return false;
      }
      if (applied.bounds) requestAnimationFrame(() => reveal(applied.bounds!, applied.bounds!));
      notify(`Imported ${item.title} with ${applied.noteIds.length} study cards`);
      return true;
    } catch {
      notify('Could not load this problem’s study cards');
      return false;
    }
  };
  const removeProblemImport = (id: string) => {
    if (removeImportedProblem(boardRef.current, id))
      notify('Removed the imported problem and its study cards');
  };
  const envImplRef = useRef<IdeaNodeEnv | null>(null);
  envImplRef.current = {
    board: () => boardRef.current,
    scratchEnabled: () => scratchEnabled,
    roomsStudioEnabled: () => roomsStudioEnabled,
    similarProblemsEnabled: () => similarProblemsEnabled,
    doodlesEnabled: () => doodlesEnabled,
    selfName: () => collab.self?.name || (boardRef.current.isSolo ? 'Me' : ''),
    selfId: () => collab.self?.id || '',
    role: () => viewer.role,
    candidatePolicy: () => viewer.policy,
    reportActivity: (kind, id) => {
      if (viewer.role !== 'guest') return;
      const key = `${kind}:${id ?? ''}`;
      const now = Date.now();
      if (now - (activityAtRef.current.get(key) ?? 0) < 5000) return;
      activityAtRef.current.set(key, now);
      collab.broadcastCandidateActivity(kind, id);
    },
    peers: () => peers.map((peer) => ({ id: peer.id, name: peer.name || 'Teammate' })),
    select: (id) => selectNote(id),
    openEditor: (id) => {
      if (!presentingRef.current) setEditingId(id);
    },
    inspect: inspectNote,
    pages: () => boardRef.current.pages,
    activePage: () => boardRef.current.activePage,
    moveToPage: (id, page) => {
      const current = boardRef.current;
      current.checkpoint();
      if (current.moveToPage({ notes: [id] }, page))
        notify(`Moved to ${current.pages.find((entry) => entry.id === page)?.title ?? 'the page'}`);
    },
    openSettings: (id) => {
      selectNotes([id]);
      setChromePopover(null);
      setSettingsTab('card');
    },
    addLinked: (fromId, preset, options) =>
      addLinkedCards(fromId, [{ preset, label: options?.label }], options?.side ?? 'right', {
        direction: options?.direction,
        style: options?.style,
      })[0],
    addLinkedMany: (fromId, presets, side = 'right') => addLinkedCards(fromId, presets, side),
    sendToToolkit: (request, confirmation) => {
      let problem: string | null = null;
      const handled = sendBoardToToolkit({
        ...request,
        onError: (message) => {
          problem = message;
          request.onError?.(message);
        },
      });
      notify(
        problem ??
          (handled
            ? (confirmation ?? 'Sent to Session tools')
            : 'Session tools are not available on this board'),
      );
    },
    openTool: (tool, options) => {
      if (onOpenTool) onOpenTool(tool, options);
      else onSwitchToTools?.();
    },
    notify,
    reveal: (id) => {
      const note = boardRef.current.notes.find((item) => item.id === id);
      if (note) reveal({ x: note.x, y: note.y }, noteSize(note));
    },
    revealArea: (area) => reveal(area, area),
    run: {
      start: (fromId) => run.start(fromId),
      toggleMute: (id) => run.toggleMute(id),
      isMuted: (id) => run.mutedIds.has(id),
      minutesFor: (id) => run.minutesFor(id),
      setMinutes: (id, minutes) => run.setMinutes(id, minutes),
    },
  };
  const nodeEnv = useMemo(
    () =>
      new Proxy({} as IdeaNodeEnv, {
        get: (_target, key) => envImplRef.current?.[key as keyof IdeaNodeEnv],
      }),
    [],
  );
  const hideRoomNames = candidatePolicy(nodeEnv).hideHints;
  const viewerBoard = useMemo(
    (): IdeaBoardApi =>
      hideRoomNames
        ? ({
            ...board,
            notes: withoutRoomHints(board.notes),
            allNotes: withoutRoomHints(board.allNotes),
            exportable: { ...board.exportable, notes: withoutRoomHints(board.exportable.notes) },
          } as IdeaBoardApi)
        : board,
    [board, hideRoomNames],
  );
  const titleOf = useCallback(
    (id: string) => {
      const note = allNotesById.get(id);
      if (hideRoomNames && note?.kind === 'room') return 'Memory room';
      return note?.title || 'Untitled';
    },
    [allNotesById, hideRoomNames],
  );
  const nodeBodyProps = useCallback(
    (note: IdeaNote): IdeaNodeBodyProps => ({
      note,
      board,
      env: nodeEnv,
      editing: inlineEditId === note.id,
      setEditing: (next) => {
        setSelectedId({ id: note.id, kind: 'note' });
        setInlineEditId(next ? note.id : null);
      },
      selected: selectedId?.kind === 'note' && selectedId.id === note.id,
      far: farOut,
    }),
    [board, nodeEnv, inlineEditId, selectedId, farOut, setSelectedId],
  );

  useIdeaBoardIntake({
    active,
    board,
    boardRef,
    catalog,
    addNote,
    centerWorld,
    occupiedRects,
    notify,
    placeCards,
    nodeEnv,
    stageRef,
    setViewport,
    pendingToolRef,
    hideInterviewTools,
    fitRef,
    seedTemplate,
    inRoom: viewer.inRoom,
    debriefBoard,
    collaborating: collab.isCollaborating,
    reveal,
    takesPending: !isolatedCanvas && !(problemCanvas && board.isSolo),
  });
  useProblemCanvasSeed({
    canvas: problemCanvas,
    board,
    enabled: active && board.isSolo && !debriefBoard,
    onSeeded: () => requestAnimationFrame(() => fitOpeningRef.current()),
    notify,
  });

  const revealTarget = (target: IdeaMenuTarget) => {
    if (target.kind === 'note') {
      const note = board.notes.find((item) => item.id === target.note.id) ?? target.note;
      reveal(note, noteSize(note));
    } else if (target.kind === 'section') {
      const section =
        board.sections.find((item) => item.id === target.section.id) ?? target.section;
      reveal(section, { width: section.width, height: section.height });
    }
  };

  const {
    selectedNoteIds,
    clearSelection,
    selectNotes,
    selectAll,
    selectNote,
    jumpTo,
    readingOrder,
    stepInOrder,
    followLink,
    completeSelected,
    togglePinSelected,
    selectLink,
  } = useIdeaBoardNavigation({
    board,
    notesById,
    shownRects,
    reveal,
    notify,
    stageRef,
    presentingRef,
    multiRef,
    selectedRef,
    setSelectedId,
    setSelectedLink,
    setMulti,
    setMultiSections,
    setJumpedId,
    jumpTimerRef,
  });

  const openSettings = (tab?: BoardSettingsTab) => {
    setChromePopover(null);
    setSettingsTab(
      tab ?? (selectedId ? (selectedId.kind === 'note' ? 'card' : 'section') : 'canvas'),
    );
  };

  const boardTitle = () => collab.session.boardTitle || 'Collaborative board';
  const {
    removeEmptySections,
    clearBoard,
    openStageRadial,
    openConnectRadial,
    openInsertRadial,
    nudgeSelected,
    deleteSelected,
    commitMoves,
    autoLayout,
    spreadOverlaps,
    groupSelection,
    exportBoard,
    exportImage,
    handleSaveBoardJson,
    menuTargetAt,
  } = useIdeaBoardActions({
    board,
    boardRef,
    viewerBoard,
    boardTitle,
    stageRef,
    worldRef,
    viewportRef,
    notesById,
    shownRects,
    hitSections,
    selectionRects,
    selectedNoteIds,
    selectedId,
    setSelectedId,
    multi,
    setMulti,
    multiSections,
    setMultiSections,
    selectedLink,
    setSelectedLink,
    clearSelection,
    selectAll,
    setRadial,
    clipboardRef,
    pasteClip,
    addCatalogItem,
    addConnectedAt,
    insertOnLink,
    catalogFor,
    editAccess,
    presentingRef,
    hasProblemCanvas: !!problemCanvas,
    setMountAll,
    toWorld,
    notify,
  });
  linkHandlersRef.current = {
    remove: (id) => {
      board.checkpoint();
      board.removeLink(id);
      if (selectedLink === id) setSelectedLink(null);
    },
    insert: (id, at) => openInsertRadial(id, at),
  };

  const {
    abortGesture,
    beginGesture,
    beginLinkDrag,
    beginReconnect,
    beginSelectionResize,
    beginStageGesture,
    markDropSection,
  } = useIdeaBoardGestures({
    state: gestureState,
    board,
    boardRef,
    stageRef,
    viewportRef,
    setViewport,
    toWorld,
    shownList,
    geomRef,
    multiRef,
    multiSectionsRef,
    selectNotes,
    selectedNoteIds,
    setSelectedId,
    setMulti,
    setMultiSections,
    setSelectedLink,
    notify,
    dragSnap,
    density,
    hitSections,
    commitMoves,
    openConnectRadial,
    linkDefaultsRef,
    panMode,
    laserMode,
    lassoMode,
    eraserMode,
    connectMode,
    selectionBounds: () => selectionBounds,
  });

  const connect = (id: string) => {
    if (!pendingSource) {
      setPendingSource(id);
      return;
    }
    if (pendingSource !== id) board.addLink(pendingSource, id, linkDefaults);
    setPendingSource(null);
  };

  const shownViewRef = useRef(viewport);
  const movingTimerRef = useRef(0);
  useLayoutEffect(() => {
    if (shownViewRef.current === viewport) return;
    shownViewRef.current = viewport;
    const world = worldRef.current;
    if (!world) return;
    world.setAttribute('data-moving', '');
    window.clearTimeout(movingTimerRef.current);
    movingTimerRef.current = window.setTimeout(() => world.removeAttribute('data-moving'), 160);
  }, [viewport]);
  useEffect(() => () => window.clearTimeout(movingTimerRef.current), []);

  const { live, saveState, offlineRetry } = computeBoardSaveState({
    status: board.status,
    awaitingRoom: board.awaitingRoom,
    isSolo: board.isSolo,
    ready: board.ready,
    persistenceError: board.persistenceError,
    unshared,
  });

  const share = async () => {
    if (!inviteUrl) return;
    if (await copyTextToClipboard(inviteUrl)) markInviteCopied();
    else resetInviteCopied();
  };

  const hasReferenceCards = useMemo(
    () => board.allNotes.some((note) => note.kind === 'code' && note.meta.reference === true),
    [board.allNotes],
  );
  const maskedRoom = useCallback(
    (note: IdeaNote) => hideRoomNames && note.kind === 'room',
    [hideRoomNames],
  );
  const search = useIdeaBoardSearch({ board, notesById, jumpTo, masked: maskedRoom });
  const { inputRef: searchRef, matchingIds, open: openSearchHit, focusOnly } = search;

  const isStageTarget = (target: EventTarget | null) => {
    const el = target as HTMLElement | null;
    return (
      el === stageRef.current ||
      !!el?.classList?.contains('idea-board__grid') ||
      !!el?.classList?.contains('idea-board__space') ||
      !!el?.classList?.contains('idea-board__world') ||
      !!el?.classList?.contains('idea-board__links')
    );
  };

  const handleStageContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (presentingRef.current) {
      event.preventDefault();
      return;
    }
    const target = menuTargetAt(event.target, event.clientX, event.clientY);
    if (!target) return;
    if ((event.target as HTMLElement).closest?.(EDITABLE)) return;
    event.preventDefault();
    if (target.kind === 'stage' && !event.shiftKey) {
      setMenu(null);
      openStageRadial(event.clientX, event.clientY);
      return;
    }
    if (target.kind === 'note') setSelectedId({ id: target.note.id, kind: 'note' });
    else if (target.kind === 'section') setSelectedId({ id: target.section.id, kind: 'section' });
    setMenu({ position: { x: event.clientX, y: event.clientY }, target });
  };

  const handleStageDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (presentingRef.current || !board.canEdit || !isStageTarget(event.target)) return;
    const point = toWorld(event.clientX, event.clientY);
    const size = defaultNoteSize('idea');
    addNote(
      undefined,
      { kind: 'idea', color: 'sun', title: 'Note' },
      { x: point.x - size.width / 2, y: point.y - size.height / 2 },
    );
  };

  const { dropGhost, handleStageDragOver, handleStageDragLeave, handleStageDrop } =
    useIdeaBoardStageDnd({
      canEdit: board.canEdit,
      presentingRef,
      stageRef,
      toWorld,
      hitSections,
      markDropSection,
      shownRects,
      notesById,
      addLinkedCards,
      placeCards,
      notify,
      addImageFiles,
      catalog,
      addNote,
      addSection,
      centredAt,
    });

  const handlePointerMoveWithPresence = (event: PointerEvent<HTMLDivElement>) => {
    const point = toWorld(event.clientX, event.clientY);
    pointerClientRef.current = { x: event.clientX, y: event.clientY };
    if (collab.isCollaborating && boardSharePolicyOf(collab.session).presence)
      collab.broadcastCursor(point.x, point.y);

    if (laserMode) {
      const now = Date.now();
      const newPoint = { x: Math.round(point.x), y: Math.round(point.y), t: now };
      const current = laserTrailRef.current.filter((pt) => now - pt.t < 1200);
      current.push(newPoint);
      laserTrailRef.current = current;
      if (!laserFrameRef.current)
        laserFrameRef.current = requestAnimationFrame(() => {
          laserFrameRef.current = 0;
          setLocalLaserTrail(laserTrailRef.current.length ? [...laserTrailRef.current] : null);
        });

      if (collab.isCollaborating && now - lastLaserBroadcastRef.current > 40) {
        lastLaserBroadcastRef.current = now;
        collab.broadcastLaser?.(current);
      }
    }
  };

  const { handleStageKeyDown } = useIdeaBoardShortcuts({
    active,
    presentingRef,
    board,
    camera,
    run,
    notesById,
    selectedId,
    multi,
    multiSections,
    selectedLink,
    inlineEditId,
    renamingId,
    settingsTab,
    interactionMode,
    spacePan,
    menu,
    exportOpen,
    pendingSource,
    connectMode,
    density,
    searchRef,
    setEditingId,
    setExportOpen,
    setGalleryOpen,
    setInlineEditId,
    setInteractionMode,
    setMenu,
    setPaletteOpen,
    setRenamingId,
    setSettingsTab,
    setSpacePan,
    abortGesture,
    addNote,
    addSection,
    clearSelection,
    closeDrawers,
    completeSelected,
    connect,
    deleteSelected,
    duplicateNote,
    duplicateSelection,
    followLink,
    groupSelection,
    jumpTo,
    notify,
    nudgeSelected,
    openLibrary,
    openSettings,
    quickAdd,
    selectAll,
    selectedNoteIds,
    stepInOrder,
    stepPage,
    togglePinSelected,
  });
  useIdeaBoardClipboard({
    active,
    board,
    presentingRef,
    clipboardRef,
    pointerWorld,
    centerWorld,
    selectedNoteIds,
    clearSelection,
    pasteClip,
    addImageFiles,
    addNote,
    centredAt,
    hideRoomNames,
    notify,
  });

  const editing = editingId ? notesById.get(editingId) : undefined;
  const selectedRendered = selectedLink
    ? renderedLinks.find((item) => item.link.id === selectedLink)
    : undefined;
  const selectionBounds =
    multi.length + multiSections.length > 1
      ? boundsOf([
          ...selectionRects(multi).map((item) => item.rect),
          ...board.sections.filter((section) => multiSections.includes(section.id)),
        ])
      : null;
  const connectionPreview = (() => {
    if (!connection) return null;
    const from = endRect(connection.sourceId)?.rect;
    if (!from) return null;
    const to = connection.targetId ? shownRects.get(connection.targetId) : undefined;
    const anchors = to ? floatingAnchors(from, to) : anchorsToPoint(from, connection.point);
    const moving = connection.linkId
      ? board.links.find((link) => link.id === connection.linkId)
      : undefined;
    return {
      d: linkGeometry(moving?.path ?? linkDefaults.path ?? 'bezier', anchors).d,
      valid: connection.valid,
    };
  })();

  const stageSizeRef = useRef(stageSize);
  stageSizeRef.current = stageSize;
  const centerOn = useCallback(
    (point: Point) =>
      setViewport((view) => ({
        ...view,
        x: (stageSizeRef.current.width || 900) / 2 - point.x * view.zoom,
        y: (stageSizeRef.current.height || 600) / 2 - point.y * view.zoom,
      })),
    [],
  );
  const minimapOpenRef = useRef(minimapOpen);
  minimapOpenRef.current = minimapOpen;
  const toggleMinimap = useCallback(
    () => setAppearance({ minimap: !minimapOpenRef.current }),
    [setAppearance],
  );

  const { cardHandlers, sectionHandlers, panInstead } = useIdeaBoardCardHandlers({
    presentingRef,
    cancelShowMotionRef,
    viewportRef,
    boardRef,
    notesById,
    collab,
    beginGesture,
    beginLinkDrag,
    reveal,
    notify,
    selectNote,
    selectNotes,
    setSelectedId,
    setInlineEditId,
    setRenamingId,
    quickAdd,
    connect,
    duplicateNote,
    addNote,
    runSection,
  });

  const mayPresent = canEdit && board.guestAccess === 'edit';
  const deck = useIdeaBoardDeck(
    board.doc,
    mayPresent,
    board.localDoc,
    (ref) => {
      const split = ref.indexOf(':');
      const kind = ref.slice(0, split);
      return (
        (kind === 'card' || kind === 'section') && board.layerOf(ref.slice(split + 1)) !== 'shared'
      );
    },
    board.activePage,
    board.isSolo || collab.isHost,
  );
  const [slidesOpen, setSlidesOpen] = useState(false);
  const othersShowRef = useRef<{ name: string } | null>(null);
  const presentation = useIdeaBoardPresentation({
    notes: board.notes,
    sections: board.sections,
    sizeOf: noteSize,
    kindLabel,
    deck: deck.deck,
    doc: board.doc,
    page: board.activePage,
    live: {
      selfId: collab.self?.id ?? '',
      name: collab.self?.name || 'Presenter',
      enabled: mayPresent && !board.isSolo,
      page: board.activePage,
    },
    active,
    ready: board.ready,
    stageRef,
    viewportRef,
    camera,
    minZoom: MIN_ZOOM,
    onStart: () => {
      const taken = othersShowRef.current;
      if (taken && mayPresent && !board.isSolo)
        notify(`You took over the show from ${taken.name} — the room follows yours now`);
      setShowing(true);
      setSlidesOpen(false);
      clearSelection();
      setMenu(null);
      setRadial(null);
      setPaletteOpen(false);
      setChromePopover(null);
      setExportOpen(false);
      setGalleryOpen(false);
      setOutlineOpen(false);
      closeDrawers();
      setInlineEditId(null);
      setInteractionMode('select');
      setPendingSource(null);
    },
    onEnd: () => setShowing(false),
    onTakenOver: (name) =>
      notify(`${name} took over the show — the room follows theirs; yours stays on this screen`),
  });
  presentingRef.current = presentation.presenting;
  cancelShowMotionRef.current = presentation.cancelMotion;

  const rosterIds = useMemo(() => (collab.players ?? []).map((p) => p.id), [collab.players]);
  const audience = useBoardAudience({
    doc: board.isSolo ? null : board.doc,
    selfId: collab.self?.id ?? '',
    rosterIds,
    presenting: presentation.presenting,
    active,
    stageRef,
    camera,
    minZoom: MIN_ZOOM,
    page: board.activePage,
    onPage: board.setActivePage,
  });
  othersShowRef.current = audience.live;

  const presentPeek = useHoverPeek({
    title: 'Preview · slides',
    placement: 'below-end',
    disabled: presentation.presenting,
    render: () => (
      <BoardSlidesPeek
        notes={viewerBoard.notes}
        sections={board.sections}
        deck={deck.deck}
        page={board.activePage}
      />
    ),
  });
  const exportPeek = useHoverPeek({
    title: 'Will export',
    placement: 'below-end',
    disabled: exportOpen || !board.ready,
    render: () => <BoardMarkdownPeek title={boardTitle()} board={viewerBoard} />,
  });
  const focusPeek = useHoverPeek({
    title: 'Starred',
    render: () => {
      const starred = viewerBoard.notes.filter((note) => note.priority);
      return (
        <CardListPeek
          headline={`${starred.length} starred ${starred.length === 1 ? 'card' : 'cards'}`}
          notes={starred}
          kindLabel={(kind) => nodeKind(kind).label}
          empty="Star a card (its ★ action) to keep it in focus."
          foot={focusOnly ? 'Click to show every card again' : 'Click to show only these'}
        />
      );
    },
  });
  const sharePeek = useHoverPeek({
    title: 'Share',
    placement: 'below-end',
    disabled: chromePopover === 'share',
    render: () => (
      <>
        <p className="hover-peek__headline">
          {countLabel(board.notes.length, 'card')} · {countLabel(board.sections.length, 'section')}{' '}
          · {countLabel(board.links.length, 'link')}
        </p>
        <span className="hover-peek__foot">
          A link that carries the whole board, or JSON and Markdown to import elsewhere
        </span>
      </>
    ),
  });

  return (
    <div
      ref={boardRootRef}
      className={`idea-board${active ? '' : ' idea-board--inactive'}${currentMode.id === 'study' ? ' idea-board--study-dock' : ''}`}
      role="region"
      aria-label="Collaborative ideas board"
      aria-hidden={!active}
      data-dragging={dragging ? '' : undefined}
      data-pan={panMode || undefined}
      data-connect={connectMode || undefined}
      data-tool={!panMode && (lassoMode || eraserMode || laserMode) ? interactionMode : undefined}
      data-linking={connection ? '' : undefined}
      data-lod={farOut ? 'far' : undefined}
      data-density={density}
      data-outline={outlineOpen || undefined}
      data-running={run.status === 'running' ? '' : run.status === 'paused' ? 'paused' : undefined}
      data-background={appearance.background}
      data-presenting={presentation.presenting || undefined}
      data-compact-chrome={compactChrome || undefined}
      style={{ ['--idea-bottom-inset' as string]: `${bottomInset}px` }}
    >
      <IdeaBoardFloatingToolbar
        canEdit={editAccess}
        canBrowse={editAccess || board.awaitingRoom}
        interactionMode={spacePan ? 'pan' : interactionMode}
        onInteractionModeChange={setInteractionMode}
        pendingSource={pendingSource}
        onCancelConnect={() => setPendingSource(null)}
        onImportProblem={() => openLibrary('problem')}
        onToggleComponents={() => setPaletteOpen((open) => !open)}
        componentsOpen={paletteOpen}
        onOrganize={() => {
          board.arrange();
          requestAnimationFrame(fit);
        }}
        onAutoLayout={(direction) => void autoLayout(direction)}
        onSpread={spreadOverlaps}
        canUndo={board.canUndo}
        canRedo={board.canRedo}
        onUndo={board.undo}
        onRedo={board.redo}
        hasContent={board.notes.length > 0 || board.sections.length > 0}
      />

      <IdeaBoardFloatingBar
        board={board}
        viewerBoard={viewerBoard}
        boardTitle={boardTitle()}
        collab={collab}
        currentMode={currentMode}
        onSelectMode={onSelectMode}
        isolatedCanvas={!!isolatedCanvas}
        problemCanvas={!!problemCanvas}
        editAccess={editAccess}
        mayPresent={mayPresent}
        hideRoomNames={hideRoomNames}
        search={search}
        filtersOpen={filtersOpen}
        setFiltersOpen={setFiltersOpen}
        outlineOpen={outlineOpen}
        setOutlineOpen={setOutlineOpen}
        slidesOpen={slidesOpen}
        setSlidesOpen={setSlidesOpen}
        chromePopover={chromePopover}
        setChromePopover={setChromePopover}
        settingsTab={settingsTab}
        openSettings={openSettings}
        setGalleryOpen={setGalleryOpen}
        exportOpen={exportOpen}
        setExportOpen={setExportOpen}
        actionsExpanded={actionsExpanded}
        setActionsExpanded={setActionsExpanded}
        shareButtonRef={shareButtonRef}
        centerWorld={centerWorld}
        fit={fit}
        notify={notify}
        presentation={presentation}
        presentPeek={presentPeek}
        exportPeek={exportPeek}
        focusPeek={focusPeek}
        sharePeek={sharePeek}
        onExportMarkdown={() => void exportBoard()}
        onExportImage={() => void exportImage()}
        onExportJson={handleSaveBoardJson}
        inviteUrl={inviteUrl}
        copied={copied}
        onShareInvite={() => void share()}
        compactChrome={compactChrome}
        compact={compact}
        offlineRetry={offlineRetry}
        unshared={unshared}
        saveState={saveState}
      />

      <div
        ref={stageRef}
        className="idea-board__stage"
        tabIndex={-1}
        role="group"
        aria-label="Board canvas"
        onDoubleClick={handleStageDoubleClick}
        onContextMenu={handleStageContextMenu}
        onDragOver={handleStageDragOver}
        onDragLeave={handleStageDragLeave}
        onDrop={handleStageDrop}
        onKeyDown={handleStageKeyDown}
        onClickCapture={(event) => {
          if (suppressClickRef.current) {
            event.stopPropagation();
            event.preventDefault();
          }
        }}
        onPointerDown={(event) => {
          setExportOpen(false);
          setActionsExpanded(false);
          if (presentingRef.current) {
            if (isStageTarget(event.target)) panInstead(event);
            return;
          }
          if (isStageTarget(event.target)) {
            if (!event.shiftKey) clearSelection();
            setMenu(null);
            beginStageGesture(event);
          } else if (panMode && !(event.target as HTMLElement).closest(NODE_NO_DRAG)) {
            beginGesture(event, 'pan', undefined, viewportRef.current.x, viewportRef.current.y);
          }
        }}
        onPointerMove={handlePointerMoveWithPresence}
        onPointerLeave={() => {
          pointerClientRef.current = null;
        }}
        style={{
          ['--grid-x' as string]: `${viewport.x}px`,
          ['--grid-y' as string]: `${viewport.y}px`,
          ['--grid-size' as string]: `${24 * viewport.zoom}px`,
          ['--view-zoom' as string]: viewport.zoom,
        }}
      >
        {appearance.background === 'space' ? (
          <IdeaBoardStarfield camX={viewport.x} camY={viewport.y} active={active} />
        ) : (
          <div className="idea-board__grid" aria-hidden />
        )}
        {board.ready ? (
          <IdeaBoardStageWorld
            worldRef={worldRef}
            viewport={viewport}
            board={board}
            cardBoard={cardBoard}
            isCollaborating={collab.isCollaborating}
            localLaserTrail={localLaserTrail}
            shownRects={shownRects}
            visibleNotesById={visibleNotesById}
            sectionStacks={sectionStacks}
            membersBySection={membersBySection}
            draft={draft}
            groupDraft={groupDraft}
            selectedId={selectedId}
            multi={multi}
            multiSet={multiSet}
            multiSections={multiSections}
            dragging={dragging}
            sectionHandlers={sectionHandlers}
            cardHandlers={cardHandlers}
            nodeEnv={nodeEnv}
            dropGhost={dropGhost}
            renderedLinks={renderedLinks}
            selectedLink={selectedLink}
            edgeLabels={appearance.edgeLabels}
            erasing={erasing}
            connectionPreview={connectionPreview}
            dragSnap={dragSnap}
            marquee={marquee}
            eraserTrail={eraserTrail}
            reducedMotion={reducedMotion}
            selectLink={selectLink}
            focusIds={focusIds}
            activeLinkIds={activeLinkIds}
            titleOf={titleOf}
            editAccess={editAccess}
            deleteLink={deleteLink}
            insertOnLinkAt={insertOnLinkAt}
            selectedRendered={selectedRendered}
            lastWeightEditRef={lastWeightEditRef}
            linkDefaultsRef={linkDefaultsRef}
            setAppearance={setAppearance}
            setSelectedLink={setSelectedLink}
            beginReconnect={beginReconnect}
            selectionBounds={selectionBounds}
            density={density}
            beginSelectionResize={beginSelectionResize}
            groupSelection={groupSelection}
            autoLayout={autoLayout}
            spreadOverlaps={spreadOverlaps}
            duplicateSelection={duplicateSelection}
            deleteSelected={deleteSelected}
            selectionRects={selectionRects}
            commitMoves={commitMoves}
            mountedIds={mountedIds}
            inlineEditId={inlineEditId}
            renamingId={renamingId}
            jumpedId={jumpedId}
            erasingNotes={erasingNotes}
            connectionTargetId={connection?.targetId}
            intersectingNotes={intersectingNotes}
            pendingSource={pendingSource}
            connectMode={connectMode}
            runViews={runViews}
            visibleWorld={visibleWorld}
            linkCounts={linkCounts}
            peersByCard={peersByCard}
            matchingIds={matchingIds}
            revision={revision}
            selfRevision={selfRevision}
          />
        ) : (
          <IdeaBoardLoadingState
            isStudyCanvas={!!problemCanvas}
            awaitingRoom={board.awaitingRoom}
            title={live.title}
            body={live.body}
            retry={live.retry}
            onRetry={board.retry}
          />
        )}
        {board.ready && (board.notes.length > 0 || board.sections.length > 0) ? (
          <IdeaBoardMinimap
            notes={minimapNotes}
            sections={minimapSections}
            view={visibleWorld}
            page={board.activePage}
            open={minimapOpen}
            onToggle={toggleMinimap}
            onCenter={centerOn}
          />
        ) : null}
        {board.ready && !board.notes.length && !board.sections.length ? (
          <IdeaBoardEmptyState
            canEdit={board.canEdit}
            isSolo={board.isSolo}
            problemItemId={problemCanvas?.itemId}
            catalog={catalog}
            mode={currentMode.id}
            emptyBoardCopy={emptyBoardCopy}
            catalogFor={catalogFor}
            onAddCatalogItem={(item) => addCatalogItem(item)}
            onOpenLibrary={openLibrary}
            onAddNote={() => addNote()}
            onOpenGallery={() => setGalleryOpen(true)}
          />
        ) : null}
        <IdeaBoardConnectHint
          pendingSource={pendingSource}
          connectMode={connectMode}
          onClearPending={() => setPendingSource(null)}
          onDoneConnect={() => setInteractionMode('select')}
        />
        <IdeaBoardOverlays
          active={active}
          board={board}
          viewerBoard={viewerBoard}
          boardTitle={boardTitle()}
          collab={collab}
          nodeEnv={nodeEnv}
          nodeBodyProps={nodeBodyProps}
          appearance={appearance}
          setAppearance={setAppearance}
          viewport={viewport}
          viewportRef={viewportRef}
          setViewport={setViewport}
          stageRef={stageRef}
          camera={camera}
          fullWindow={fullWindow}
          followingRef={followingRef}
          toolRailShared={toolRailShared}
          debriefBoard={debriefBoard}
          hideInterviewTools={hideInterviewTools}
          hideRoomNames={hideRoomNames}
          editAccess={editAccess}
          similarityTab={similarityTab}
          isProblemCanvas={!!problemCanvas}
          featuredPresetIds={currentMode.featuredTemplates}
          notesById={notesById}
          allNotesById={allNotesById}
          shownRects={shownRects}
          selectedId={selectedId}
          setSelectedId={setSelectedId}
          multi={multi}
          multiSections={multiSections}
          selectNote={selectNote}
          selectNotes={selectNotes}
          selectLink={selectLink}
          jumpTo={jumpTo}
          readingOrder={readingOrder}
          selectedNoteIds={selectedNoteIds}
          inlineEditId={inlineEditId}
          setInlineEditId={setInlineEditId}
          editingId={editingId}
          setEditingId={setEditingId}
          editing={editing}
          setRenamingId={setRenamingId}
          libraryTab={libraryTab}
          setLibraryTab={setLibraryTab}
          openLibrary={openLibrary}
          outlineOpen={outlineOpen}
          setOutlineOpen={setOutlineOpen}
          setBottomInset={setBottomInset}
          settingsTab={settingsTab}
          setSettingsTab={setSettingsTab}
          openSettings={openSettings}
          galleryOpen={galleryOpen}
          setGalleryOpen={setGalleryOpen}
          galleryPresets={galleryPresets}
          paletteOpen={paletteOpen}
          setPaletteOpen={setPaletteOpen}
          paletteItems={paletteItems}
          slidesOpen={slidesOpen}
          setSlidesOpen={setSlidesOpen}
          radial={radial}
          setRadial={setRadial}
          menu={menu}
          setMenu={setMenu}
          pendingSource={pendingSource}
          pendingShare={pendingShare}
          acceptShare={acceptShare}
          dismissShare={dismissShare}
          notice={notice}
          notify={notify}
          hasReferenceCards={hasReferenceCards}
          importedProblemSetIds={importedProblemSetIds}
          onImportProblem={importProblem}
          onRemoveProblem={removeProblemImport}
          addNote={addNote}
          addCatalogItem={addCatalogItem}
          addAnimationCard={addAnimationCard}
          duplicateNote={duplicateNote}
          moveNoteToSection={moveNoteToSection}
          pasteClip={pasteClip}
          clipboardRef={clipboardRef}
          connect={connect}
          autoLayout={autoLayout}
          spreadOverlaps={spreadOverlaps}
          selectAll={selectAll}
          removeEmptySections={removeEmptySections}
          clearBoard={clearBoard}
          revealTarget={revealTarget}
          run={run}
          deck={deck}
          presentation={presentation}
          audience={audience}
          presentPeek={presentPeek}
          exportPeek={exportPeek}
          focusPeek={focusPeek}
          sharePeek={sharePeek}
          zoomTo={zoomTo}
          fit={fit}
          titleOf={titleOf}
          pointerWorld={pointerWorld}
          centerWorld={centerWorld}
          openSearchHit={openSearchHit}
          dropToolResults={dropToolResults}
          onOpenTool={onOpenTool}
          onSwitchToTools={onSwitchToTools}
        />
      </div>
    </div>
  );
}
