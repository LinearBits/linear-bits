import { useCallback, type MutableRefObject } from 'react';
import type * as Y from 'yjs';
import type { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import type { useLiveCatalog } from '@/content/catalogStore';
import type { IdeaMenuTarget } from './IdeaBoardContextMenu';
import type { BoardSettingsTab } from './IdeaBoardSettingsDialog';
import type { IdeaNote } from './ideaBoardDocument';
import type { Point } from './ideaBoardGeometry';
import { noteSize } from './ideaBoardSurfaceModel';
import { useIdeaBoardActions } from './useIdeaBoardActions';
import type { useIdeaBoardBoardSetup } from './useIdeaBoardBoardSetup';
import type { useIdeaBoardCameraSystem } from './useIdeaBoardCameraSystem';
import { useIdeaBoardCardHandlers } from './useIdeaBoardCardHandlers';
import { useIdeaBoardClipboard } from './useIdeaBoardClipboard';
import type { useIdeaBoardDerivedGeometry } from './useIdeaBoardDerivedGeometry';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { useIdeaBoardGestures } from './useIdeaBoardGestures';
import { useIdeaBoardIntake } from './useIdeaBoardIntake';
import type { useIdeaBoardNodeEnv } from './useIdeaBoardNodeEnv';
import type { useIdeaBoardPlacement } from './useIdeaBoardPlacement';
import type { useIdeaBoardRun } from './useIdeaBoardRun';
import { useIdeaBoardSearch } from './useIdeaBoardSearch';
import type { useIdeaBoardNavigation } from './useIdeaBoardSelection';
import { useIdeaBoardShortcuts } from './useIdeaBoardShortcuts';
import type { useIdeaBoardStageChrome } from './useIdeaBoardStageChrome';
import { useIdeaBoardStageDnd } from './useIdeaBoardStageDnd';
import type { useIdeaBoardStageRenderState } from './useIdeaBoardStageRenderState';
import type { useIdeaBoardUiState } from './useIdeaBoardUiState';
import { useProblemCanvasSeed } from './useProblemCanvasSeed';

export function useIdeaBoardInteractionWiring({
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
}: {
  active: boolean;
  seedTemplate: string | undefined;
  hideInterviewTools: boolean;
  debriefBoard: Y.Doc | null;
  problemCanvas: { itemId: string; doc: Y.Doc; key: string; ready: boolean } | undefined;
  isolatedCanvas: { doc: Y.Doc; key: string } | undefined;
  collab: ReturnType<typeof useCanvasCollab>;
  catalog: ReturnType<typeof useLiveCatalog>;
  ui: ReturnType<typeof useIdeaBoardUiState>;
  setup: ReturnType<typeof useIdeaBoardBoardSetup>;
  boardRef: MutableRefObject<IdeaBoardApi>;
  notesById: ReadonlyMap<string, IdeaNote>;
  hitSections: ReturnType<typeof import('./ideaBoardSurfaceModel').hitSectionsOf>;
  chrome: ReturnType<typeof useIdeaBoardStageChrome>;
  derived: ReturnType<typeof useIdeaBoardDerivedGeometry>;
  cam: ReturnType<typeof useIdeaBoardCameraSystem>;
  placement: ReturnType<typeof useIdeaBoardPlacement>;
  nav: ReturnType<typeof useIdeaBoardNavigation>;
  env: ReturnType<typeof useIdeaBoardNodeEnv>;
  renderState: ReturnType<typeof useIdeaBoardStageRenderState>;
  run: ReturnType<typeof useIdeaBoardRun>;
  linkHandlersRef: MutableRefObject<{
    remove: (id: string) => void;
    insert: (id: string, at: Point) => void;
  }>;
  abortGestureRef: MutableRefObject<() => void>;
  runSection: (sectionId: string) => void;
  panMode: boolean;
  connectMode: boolean;
  lassoMode: boolean;
  eraserMode: boolean;
  laserMode: boolean;
}) {
  const { board, viewer, editAccess, catalogFor } = setup;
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
  } = ui.selection;

  useIdeaBoardIntake({
    active,
    board,
    boardRef,
    catalog,
    addNote: placement.addNote,
    centerWorld: chrome.centerWorld,
    occupiedRects: placement.occupiedRects,
    notify: ui.notify,
    placeCards: placement.placeCards,
    nodeEnv: env.nodeEnv,
    stageRef: ui.stageRef,
    setViewport: ui.setViewport,
    pendingToolRef: ui.pendingToolRef,
    hideInterviewTools,
    fitRef: cam.fitRef,
    seedTemplate,
    inRoom: viewer.inRoom,
    hostRoom:
      collab.session.kind === 'interview' &&
      collab.session.boardPurpose !== 'study' &&
      collab.isHost &&
      collab.isCollaborating
        ? collab.room
        : null,
    debriefBoard,
    collaborating: collab.isCollaborating,
    reveal: cam.reveal,
    takesPending: !isolatedCanvas && !(problemCanvas && board.isSolo),
  });
  useProblemCanvasSeed({
    canvas: problemCanvas,
    board,
    enabled: active && board.isSolo && !debriefBoard,
    onSeeded: () => requestAnimationFrame(() => cam.fitOpeningRef.current()),
    notify: ui.notify,
  });

  const revealTarget = (target: IdeaMenuTarget) => {
    if (target.kind === 'note') {
      const note = board.notes.find((item) => item.id === target.note.id) ?? target.note;
      cam.reveal(note, noteSize(note));
    } else if (target.kind === 'section') {
      const section =
        board.sections.find((item) => item.id === target.section.id) ?? target.section;
      cam.reveal(section, { width: section.width, height: section.height });
    }
  };
  const openSettings = (tab?: BoardSettingsTab) => {
    ui.setChromePopover(null);
    ui.setSettingsTab(
      tab ?? (selectedId ? (selectedId.kind === 'note' ? 'card' : 'section') : 'canvas'),
    );
  };
  const boardTitle = () => collab.session.boardTitle || 'Collaborative board';

  const actions = useIdeaBoardActions({
    board,
    boardRef,
    viewerBoard: env.viewerBoard,
    boardTitle,
    stageRef: ui.stageRef,
    worldRef: ui.worldRef,
    viewportRef: ui.viewportRef,
    notesById,
    shownRects: derived.shownRects,
    hitSections,
    selectionRects: derived.selectionRects,
    selectedNoteIds: nav.selectedNoteIds,
    selectedId,
    setSelectedId,
    multi,
    setMulti,
    multiSections,
    setMultiSections,
    selectedLink,
    setSelectedLink,
    clearSelection: nav.clearSelection,
    selectAll: nav.selectAll,
    setRadial: ui.setRadial,
    clipboardRef: ui.clipboardRef,
    pasteClip: placement.pasteClip,
    addCatalogItem: placement.addCatalogItem,
    addConnectedAt: placement.addConnectedAt,
    insertOnLink: placement.insertOnLink,
    catalogFor,
    editAccess,
    presentingRef: ui.presentingRef,
    hasProblemCanvas: !!problemCanvas,
    setMountAll: ui.setMountAll,
    toWorld: chrome.toWorld,
    notify: ui.notify,
  });
  linkHandlersRef.current = {
    remove: (id) => {
      board.checkpoint();
      board.removeLink(id);
      if (selectedLink === id) setSelectedLink(null);
    },
    insert: (id, at) => actions.openInsertRadial(id, at),
  };

  const gestures = useIdeaBoardGestures({
    state: ui.gestureState,
    board,
    boardRef,
    stageRef: ui.stageRef,
    viewportRef: ui.viewportRef,
    setViewport: ui.setViewport,
    toWorld: chrome.toWorld,
    shownList: derived.shownList,
    geomRef: derived.geomRef,
    multiRef,
    multiSectionsRef,
    selectNotes: nav.selectNotes,
    selectedNoteIds: nav.selectedNoteIds,
    setSelectedId,
    setMulti,
    setMultiSections,
    setSelectedLink,
    notify: ui.notify,
    dragSnap: cam.dragSnap,
    density: ui.density,
    hitSections,
    commitMoves: actions.commitMoves,
    openConnectRadial: actions.openConnectRadial,
    linkDefaultsRef: ui.linkDefaultsRef,
    panMode,
    laserMode,
    lassoMode,
    eraserMode,
    connectMode,
    selectionBounds: () => renderState.selectionBounds,
  });
  abortGestureRef.current = gestures.abortGesture;

  const connect = (id: string) => {
    if (!ui.pendingSource) {
      ui.setPendingSource(id);
      return;
    }
    if (ui.pendingSource !== id) board.addLink(ui.pendingSource, id, ui.linkDefaults);
    ui.setPendingSource(null);
  };

  const maskedRoom = useCallback(
    (note: IdeaNote) => env.hideRoomNames && note.kind === 'room',
    [env.hideRoomNames],
  );
  const search = useIdeaBoardSearch({ board, notesById, jumpTo: nav.jumpTo, masked: maskedRoom });
  const stageHandlers = chrome.makeStageHandlers({
    menuTargetAt: actions.menuTargetAt,
    openStageRadial: actions.openStageRadial,
    setMenu: ui.setMenu,
    addNote: placement.addNote,
  });
  const stageDnd = useIdeaBoardStageDnd({
    canEdit: board.canEdit,
    presentingRef: ui.presentingRef,
    stageRef: ui.stageRef,
    toWorld: chrome.toWorld,
    hitSections,
    markDropSection: gestures.markDropSection,
    shownRects: derived.shownRects,
    notesById,
    addLinkedCards: placement.addLinkedCards,
    placeCards: placement.placeCards,
    notify: ui.notify,
    addImageFiles: placement.addImageFiles,
    catalog,
    addNote: placement.addNote,
    addSection: placement.addSection,
    centredAt: placement.centredAt,
  });

  const { handleStageKeyDown } = useIdeaBoardShortcuts({
    active,
    presentingRef: ui.presentingRef,
    board,
    camera: cam.camera,
    run,
    notesById,
    selectedId,
    multi,
    multiSections,
    selectedLink,
    inlineEditId: ui.inlineEditId,
    renamingId: ui.renamingId,
    settingsTab: ui.settingsTab,
    interactionMode: ui.interactionMode,
    spacePan: ui.spacePan,
    menu: ui.menu,
    exportOpen: ui.exportOpen,
    pendingSource: ui.pendingSource,
    connectMode,
    density: ui.density,
    searchRef: search.inputRef,
    setEditingId: ui.setEditingId,
    setExportOpen: ui.setExportOpen,
    setGalleryOpen: ui.setGalleryOpen,
    setInlineEditId: ui.setInlineEditId,
    setInteractionMode: ui.setInteractionMode,
    setMenu: ui.setMenu,
    setPaletteOpen: ui.setPaletteOpen,
    setRenamingId: ui.setRenamingId,
    setSettingsTab: ui.setSettingsTab,
    setSpacePan: ui.setSpacePan,
    abortGesture: gestures.abortGesture,
    addNote: placement.addNote,
    addSection: placement.addSection,
    clearSelection: nav.clearSelection,
    closeDrawers: ui.closeDrawers,
    completeSelected: nav.completeSelected,
    connect,
    deleteSelected: actions.deleteSelected,
    duplicateNote: placement.duplicateNote,
    duplicateSelection: placement.duplicateSelection,
    followLink: nav.followLink,
    groupSelection: actions.groupSelection,
    jumpTo: nav.jumpTo,
    notify: ui.notify,
    nudgeSelected: actions.nudgeSelected,
    openLibrary: ui.openLibrary,
    openSettings,
    quickAdd: placement.quickAdd,
    selectAll: nav.selectAll,
    selectedNoteIds: nav.selectedNoteIds,
    stepInOrder: nav.stepInOrder,
    stepPage: cam.stepPage,
    togglePinSelected: nav.togglePinSelected,
  });
  useIdeaBoardClipboard({
    active,
    board,
    presentingRef: ui.presentingRef,
    clipboardRef: ui.clipboardRef,
    pointerWorld: chrome.pointerWorld,
    centerWorld: chrome.centerWorld,
    selectedNoteIds: nav.selectedNoteIds,
    clearSelection: nav.clearSelection,
    pasteClip: placement.pasteClip,
    addImageFiles: placement.addImageFiles,
    addNote: placement.addNote,
    centredAt: placement.centredAt,
    hideRoomNames: env.hideRoomNames,
    notify: ui.notify,
  });

  const { cardHandlers, sectionHandlers, panInstead } = useIdeaBoardCardHandlers({
    presentingRef: ui.presentingRef,
    cancelShowMotionRef: ui.cancelShowMotionRef,
    viewportRef: ui.viewportRef,
    boardRef,
    notesById,
    collab,
    beginGesture: gestures.beginGesture,
    beginLinkDrag: gestures.beginLinkDrag,
    reveal: cam.reveal,
    notify: ui.notify,
    selectNote: nav.selectNote,
    selectNotes: nav.selectNotes,
    setSelectedId,
    setInlineEditId: ui.setInlineEditId,
    setRenamingId: ui.setRenamingId,
    quickAdd: placement.quickAdd,
    connect,
    duplicateNote: placement.duplicateNote,
    addNote: placement.addNote,
    runSection,
  });

  return {
    revealTarget,
    openSettings,
    boardTitle,
    actions,
    gestures,
    connect,
    search,
    stageHandlers,
    stageDnd,
    handleStageKeyDown,
    cardHandlers,
    sectionHandlers,
    panInstead,
  };
}
