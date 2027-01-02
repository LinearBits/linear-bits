import { useCallback, useMemo, useRef } from 'react';
import type * as Y from 'yjs';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { useLiveCatalog } from '@/content/catalogStore';
import type { BoardToolkitTool } from './boardToolkitBridge';
import type { BoardModeDefinition, BoardModeId } from './boardModeRegistry';
import { IdeaBoardFloatingChrome } from './IdeaBoardFloatingChrome';
import { IdeaBoardOverlays } from './IdeaBoardOverlays';
import { IdeaBoardSurfaceStage } from './IdeaBoardSurfaceStage';
import type { Point } from './ideaBoardGeometry';
import { hasBoardEditAccess } from './ideaBoardPresets';
import { hitSectionsOf } from './ideaBoardSurfaceModel';
import { SIMILARITY_PAGE } from './problemCanvasFamilyIds';
import { useIdeaBoardBoardSetup } from './useIdeaBoardBoardSetup';
import { useIdeaBoardCameraSystem } from './useIdeaBoardCameraSystem';
import { useIdeaBoardDerivedGeometry } from './useIdeaBoardDerivedGeometry';
import { useIdeaBoardInbox } from './useIdeaBoardInbox';
import { useIdeaBoardInteractionWiring } from './useIdeaBoardInteractionWiring';
import { useIdeaBoardNodeEnv } from './useIdeaBoardNodeEnv';
import { useIdeaBoardNavigation } from './useIdeaBoardSelection';
import { useIdeaBoardPlacement } from './useIdeaBoardPlacement';
import { useIdeaBoardPresentationFlow } from './useIdeaBoardPresentationFlow';
import { useIdeaBoardRun } from './useIdeaBoardRun';
import { useIdeaBoardStageChrome } from './useIdeaBoardStageChrome';
import { useCreativeBeatFocusSync, useHoverChainHighlight } from './useIdeaBoardStageEffects';
import { useIdeaBoardStageRenderState } from './useIdeaBoardStageRenderState';
import { useIdeaBoardUiState } from './useIdeaBoardUiState';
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
  const collab = useCanvasCollab();
  const catalog = useLiveCatalog();
  const ui = useIdeaBoardUiState();
  const { selection, gestureState } = ui;

  const setup = useIdeaBoardBoardSetup({
    propMode,
    hideInterviewTools,
    canEdit,
    showing: ui.showing,
    debriefBoard,
    problemCanvas,
    isolatedCanvas,
    toolRailShared,
    collab,
    notify: ui.notify,
  });
  const { board, currentMode, viewer, editAccess } = setup;

  const run = useIdeaBoardRun(board);
  const boardRef = useRef(board);
  boardRef.current = board;
  const panMode = ui.interactionMode === 'pan' || ui.spacePan;
  const connectMode = ui.interactionMode === 'connect' && !ui.spacePan && board.canEdit;
  const lassoMode = ui.interactionMode === 'lasso' && !ui.spacePan;
  const eraserMode = ui.interactionMode === 'eraser' && !ui.spacePan && board.canEdit;
  const laserMode = ui.interactionMode === 'laser' && !ui.spacePan;

  const notesById = useMemo(
    () => new Map(board.notes.map((note) => [note.id, note])),
    [board.notes],
  );
  const allNotesById = useMemo(
    () => new Map(board.allNotes.map((note) => [note.id, note])),
    [board.allNotes],
  );
  const multiSet = useMemo(() => new Set(selection.multi), [selection.multi]);
  const hitSections = useMemo(() => hitSectionsOf(board.sections), [board.sections]);

  const chrome = useIdeaBoardStageChrome({
    board,
    notesById,
    collab,
    stageRef: ui.stageRef,
    worldRef: ui.worldRef,
    boardRootRef: ui.boardRootRef,
    viewport: ui.viewport,
    viewportRef: ui.viewportRef,
    setViewport: ui.setViewport,
    presentingRef: ui.presentingRef,
    laserMode,
    pendingSource: ui.pendingSource,
    setPendingSource: ui.setPendingSource,
    setSelectedId: selection.setSelectedId,
    setMulti: selection.setMulti,
    setMultiSections: selection.setMultiSections,
    setSelectedLink: selection.setSelectedLink,
    minimapOpen: ui.minimapOpen,
    setAppearance: ui.setAppearance,
  });

  const derived = useIdeaBoardDerivedGeometry({
    notes: board.notes,
    sections: board.sections,
    links: board.links,
    notesById,
    draft: gestureState.draft,
    groupDraft: gestureState.groupDraft,
    selectionScaleDraft: gestureState.selectionScaleDraft,
    multi: selection.multi,
    multiSet,
    selectedId: selection.selectedId,
    connectionLinkId: gestureState.connection?.linkId,
    density: ui.density,
    viewport: ui.viewport,
    stageSize: chrome.stageSize,
    mountAll: ui.mountAll,
    erasingNotesList: gestureState.erasing.notes,
    intersectingList: gestureState.intersecting,
    peers: ui.peers,
  });

  const studyCanvas = !!problemCanvas;
  const similarityTab = studyCanvas && board.activePage === SIMILARITY_PAGE;
  const abortGestureRef = useRef<() => void>(() => {});
  const cam = useIdeaBoardCameraSystem({
    active,
    board,
    boardRef,
    notesById,
    currentModeId: currentMode.id,
    studyCanvas,
    stageRef: ui.stageRef,
    stageSize: chrome.stageSize,
    viewportRef: ui.viewportRef,
    setViewport: ui.setViewport,
    reducedMotion: ui.reducedMotion,
    snapEnabled: ui.appearance.snap,
    presentingRef: ui.presentingRef,
    cancelShowMotionRef: ui.cancelShowMotionRef,
    pendingToolRef: ui.pendingToolRef,
    followingRef: ui.followingRef,
    runActiveId: run.status === 'running' ? run.activeId : null,
    geomRef: derived.geomRef,
    gestureRef: gestureState.gestureRef,
    selectedRef: selection.selectedRef,
    multiRef: selection.multiRef,
    centerWorld: chrome.centerWorld,
    notify: ui.notify,
    selectNotes: (ids) => nav.selectNotes(ids),
    selectedNoteIds: () => nav.selectedNoteIds(),
    abortGesture: () => abortGestureRef.current(),
    setSelectedId: selection.setSelectedId,
    setMulti: selection.setMulti,
    setMultiSections: selection.setMultiSections,
    setSelectedLink: selection.setSelectedLink,
    setInlineEditId: ui.setInlineEditId,
    setRenamingId: ui.setRenamingId,
    setPendingSource: ui.setPendingSource,
    setMenu: ui.setMenu,
  });

  const placement = useIdeaBoardPlacement({
    appearance: ui.appearance,
    board,
    boardRef,
    notesById,
    hitSections,
    centerWorld: chrome.centerWorld,
    reveal: cam.reveal,
    notify: ui.notify,
    stageRef: ui.stageRef,
    viewportRef: ui.viewportRef,
    linkDefaultsRef: ui.linkDefaultsRef,
    setSelectedId: selection.setSelectedId,
    setSelectedLink: selection.setSelectedLink,
    setRenamingId: ui.setRenamingId,
    openLibrary: ui.openLibrary,
    nodeEnv: { reportActivity: (kind, id) => env.nodeEnv.reportActivity?.(kind, id) },
    selectNotes: (ids) => nav.selectNotes(ids),
    selectedNoteIds: () => nav.selectedNoteIds(),
    selectionRects: (ids) => derived.selectionRects(ids),
    interviewAudience: collab.isCollaborating && collab.session.kind === 'interview',
  });

  useIdeaBoardInbox({
    enabled:
      active && hasBoardEditAccess(board) && !isolatedCanvas && !(problemCanvas && board.isSolo),
    place: (preset) => placement.addNoteRef.current(undefined, preset),
    notify: ui.notify,
    full: () => board.noteRoom() <= 0,
  });
  useCreativeBeatFocusSync({
    selectedId: selection.selectedId,
    isolatedCanvas: !!isolatedCanvas,
    notesById,
    boardRef,
    currentModeId: currentMode.id,
    setInlineEditId: ui.setInlineEditId,
    setRenamingId: ui.setRenamingId,
    setSelectedId: selection.setSelectedId,
    setMulti: selection.setMulti,
    setJumpedId: chrome.setJumpedId,
    jumpTimerRef: chrome.jumpTimerRef,
    revealRef: cam.revealRef,
  });
  useHoverChainHighlight({ stageRef: ui.stageRef, boardRef });

  const renderState = useIdeaBoardStageRenderState({
    board,
    boardRef,
    viewer,
    run,
    focusLinks: ui.appearance.focusLinks,
    selectedId: selection.selectedId,
    selectedLink: selection.selectedLink,
    editingId: ui.editingId,
    notesById,
    multi: selection.multi,
    multiSections: selection.multiSections,
    selectionRects: derived.selectionRects,
    renderedLinks: derived.renderedLinks,
    shownRects: derived.shownRects,
    endRect: derived.endRect,
    connection: gestureState.connection,
    linkDefaults: ui.linkDefaults,
  });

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

  const nav = useIdeaBoardNavigation({
    board,
    notesById,
    shownRects: derived.shownRects,
    reveal: cam.reveal,
    notify: ui.notify,
    stageRef: ui.stageRef,
    presentingRef: ui.presentingRef,
    multiRef: selection.multiRef,
    selectedRef: selection.selectedRef,
    setSelectedId: selection.setSelectedId,
    setSelectedLink: selection.setSelectedLink,
    setMulti: selection.setMulti,
    setMultiSections: selection.setMultiSections,
    setJumpedId: chrome.setJumpedId,
    jumpTimerRef: chrome.jumpTimerRef,
  });

  const env = useIdeaBoardNodeEnv({
    board,
    boardRef,
    catalog,
    collab,
    viewer,
    peers: ui.peers,
    allNotesById,
    inlineEditId: ui.inlineEditId,
    selectedId: selection.selectedId,
    farOut: derived.farOut,
    presentingRef: ui.presentingRef,
    run,
    centerWorld: chrome.centerWorld,
    reveal: cam.reveal,
    notify: ui.notify,
    selectNote: nav.selectNote,
    selectNotes: nav.selectNotes,
    addLinkedCards: placement.addLinkedCards,
    setSelectedId: selection.setSelectedId,
    setMulti: selection.setMulti,
    setChromePopover: ui.setChromePopover,
    setSettingsTab: ui.setSettingsTab,
    setEditingId: ui.setEditingId,
    setInlineEditId: ui.setInlineEditId,
    onOpenTool,
    onSwitchToTools,
  });

  const wiring = useIdeaBoardInteractionWiring({
    active,
    seedTemplate,
    hideInterviewTools,
    debriefBoard,
    problemCanvas,
    isolatedCanvas,
    collab,
    catalog,
    ui,
    setup,
    boardRef,
    notesById,
    hitSections,
    chrome,
    derived,
    cam,
    placement,
    nav,
    env,
    renderState,
    run,
    linkHandlersRef,
    abortGestureRef,
    runSection,
    panMode,
    connectMode,
    lassoMode,
    eraserMode,
    laserMode,
  });

  const show = useIdeaBoardPresentationFlow({
    active,
    canEdit,
    board,
    viewerBoard: env.viewerBoard,
    boardTitle: wiring.boardTitle,
    collab,
    stageRef: ui.stageRef,
    viewportRef: ui.viewportRef,
    camera: cam.camera,
    presentingRef: ui.presentingRef,
    cancelShowMotionRef: ui.cancelShowMotionRef,
    exportOpen: ui.exportOpen,
    focusOnly: wiring.search.focusOnly,
    chromePopover: ui.chromePopover,
    setShowing: ui.setShowing,
    onStartShow: () => {
      nav.clearSelection();
      ui.setMenu(null);
      ui.setRadial(null);
      ui.setPaletteOpen(false);
      ui.setChromePopover(null);
      ui.setExportOpen(false);
      ui.setGalleryOpen(false);
      ui.setOutlineOpen(false);
      ui.closeDrawers();
      ui.setInlineEditId(null);
      ui.setInteractionMode('select');
      ui.setPendingSource(null);
    },
    notify: ui.notify,
  });

  return (
    <div
      ref={ui.boardRootRef}
      className={`idea-board${active ? '' : ' idea-board--inactive'}${currentMode.id === 'study' ? ' idea-board--study-dock' : ''}`}
      role="region"
      aria-label="Collaborative ideas board"
      aria-hidden={!active}
      data-dragging={gestureState.dragging ? '' : undefined}
      data-pan={panMode || undefined}
      data-connect={connectMode || undefined}
      data-tool={
        !panMode && (lassoMode || eraserMode || laserMode) ? ui.interactionMode : undefined
      }
      data-linking={gestureState.connection ? '' : undefined}
      data-lod={derived.farOut ? 'far' : undefined}
      data-density={ui.density}
      data-outline={ui.outlineOpen || undefined}
      data-running={run.status === 'running' ? '' : run.status === 'paused' ? 'paused' : undefined}
      data-background={ui.appearance.background}
      data-presenting={show.presentation.presenting || undefined}
      data-compact-chrome={compactChrome || undefined}
      style={{ ['--idea-bottom-inset' as string]: `${chrome.bottomInset}px` }}
    >
      <IdeaBoardFloatingChrome
        ui={ui}
        setup={setup}
        collab={collab}
        chrome={chrome}
        cam={cam}
        env={env}
        wiring={wiring}
        show={show}
        onAddCatalogItem={(item) => placement.addCatalogItem(item)}
        onSelectMode={onSelectMode}
        isolatedCanvas={!!isolatedCanvas}
        problemCanvas={!!problemCanvas}
        compactChrome={compactChrome}
      />

      <IdeaBoardSurfaceStage
        active={active}
        ui={ui}
        setup={setup}
        collab={collab}
        catalog={catalog}
        chrome={chrome}
        derived={derived}
        renderState={renderState}
        wiring={wiring}
        nav={nav}
        env={env}
        placement={placement}
        cam={cam}
        problemItemId={problemCanvas?.itemId}
        isStudyCanvas={!!problemCanvas}
        panMode={panMode}
        connectMode={connectMode}
        multiSet={multiSet}
        lastWeightEditRef={lastWeightEditRef}
        deleteLink={deleteLink}
        insertOnLinkAt={insertOnLinkAt}
        stageRef={ui.stageRef}
      >
        <IdeaBoardOverlays
          active={active}
          board={board}
          viewerBoard={env.viewerBoard}
          boardTitle={wiring.boardTitle()}
          collab={collab}
          nodeEnv={env.nodeEnv}
          nodeBodyProps={env.nodeBodyProps}
          appearance={ui.appearance}
          setAppearance={ui.setAppearance}
          viewport={ui.viewport}
          viewportRef={ui.viewportRef}
          setViewport={ui.setViewport}
          stageRef={ui.stageRef}
          camera={cam.camera}
          fullWindow={cam.fullWindow}
          followingRef={ui.followingRef}
          toolRailShared={toolRailShared}
          debriefBoard={debriefBoard}
          hideInterviewTools={hideInterviewTools}
          hideRoomNames={env.hideRoomNames}
          editAccess={editAccess}
          similarityTab={similarityTab}
          isProblemCanvas={!!problemCanvas}
          featuredPresetIds={currentMode.featuredTemplates}
          notesById={notesById}
          allNotesById={allNotesById}
          shownRects={derived.shownRects}
          selectedId={selection.selectedId}
          setSelectedId={selection.setSelectedId}
          multi={selection.multi}
          multiSections={selection.multiSections}
          selectNote={nav.selectNote}
          selectNotes={nav.selectNotes}
          selectLink={nav.selectLink}
          jumpTo={nav.jumpTo}
          readingOrder={nav.readingOrder}
          selectedNoteIds={nav.selectedNoteIds}
          inlineEditId={ui.inlineEditId}
          setInlineEditId={ui.setInlineEditId}
          editingId={ui.editingId}
          setEditingId={ui.setEditingId}
          editing={renderState.editing}
          setRenamingId={ui.setRenamingId}
          libraryTab={ui.libraryTab}
          setLibraryTab={ui.setLibraryTab}
          openLibrary={ui.openLibrary}
          outlineOpen={ui.outlineOpen}
          setOutlineOpen={ui.setOutlineOpen}
          setBottomInset={chrome.setBottomInset}
          settingsTab={ui.settingsTab}
          setSettingsTab={ui.setSettingsTab}
          openSettings={wiring.openSettings}
          galleryOpen={ui.galleryOpen}
          setGalleryOpen={ui.setGalleryOpen}
          galleryPresets={setup.galleryPresets}
          paletteOpen={ui.paletteOpen}
          setPaletteOpen={ui.setPaletteOpen}
          paletteItems={setup.paletteItems}
          slidesOpen={show.slidesOpen}
          setSlidesOpen={show.setSlidesOpen}
          radial={ui.radial}
          setRadial={ui.setRadial}
          menu={ui.menu}
          setMenu={ui.setMenu}
          pendingSource={ui.pendingSource}
          pendingShare={cam.pendingShare}
          acceptShare={cam.acceptShare}
          dismissShare={cam.dismissShare}
          notice={ui.notice}
          notify={ui.notify}
          hasReferenceCards={renderState.hasReferenceCards}
          importedProblemSetIds={env.importedProblemSetIds}
          onImportProblem={env.importProblem}
          onRemoveProblem={env.removeProblemImport}
          addNote={placement.addNote}
          addCatalogItem={placement.addCatalogItem}
          addAnimationCard={placement.addAnimationCard}
          duplicateNote={placement.duplicateNote}
          moveNoteToSection={placement.moveNoteToSection}
          pasteClip={placement.pasteClip}
          clipboardRef={ui.clipboardRef}
          connect={wiring.connect}
          autoLayout={wiring.actions.autoLayout}
          spreadOverlaps={wiring.actions.spreadOverlaps}
          selectAll={nav.selectAll}
          removeEmptySections={wiring.actions.removeEmptySections}
          clearBoard={wiring.actions.clearBoard}
          revealTarget={wiring.revealTarget}
          run={run}
          deck={show.deck}
          presentation={show.presentation}
          audience={show.audience}
          presentPeek={show.presentPeek}
          exportPeek={show.exportPeek}
          focusPeek={show.focusPeek}
          sharePeek={show.sharePeek}
          zoomTo={cam.zoomTo}
          fit={cam.fit}
          titleOf={env.titleOf}
          pointerWorld={chrome.pointerWorld}
          centerWorld={chrome.centerWorld}
          openSearchHit={wiring.search.open}
          dropToolResults={placement.dropToolResults}
          onOpenTool={onOpenTool}
          onSwitchToTools={onSwitchToTools}
        />
      </IdeaBoardSurfaceStage>
    </div>
  );
}
