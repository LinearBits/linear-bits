import type { BoardModeId } from './boardModeRegistry';
import { IdeaBoardFloatingBar } from './IdeaBoardFloatingBar';
import { IdeaBoardFloatingToolbar } from './IdeaBoardFloatingToolbar';
import type { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import type { useIdeaBoardBoardSetup } from './useIdeaBoardBoardSetup';
import type { useIdeaBoardCameraSystem } from './useIdeaBoardCameraSystem';
import type { useIdeaBoardInteractionWiring } from './useIdeaBoardInteractionWiring';
import type { useIdeaBoardNodeEnv } from './useIdeaBoardNodeEnv';
import type { useIdeaBoardPresentationFlow } from './useIdeaBoardPresentationFlow';
import type { useIdeaBoardStageChrome } from './useIdeaBoardStageChrome';
import type { useIdeaBoardUiState } from './useIdeaBoardUiState';

export interface IdeaBoardFloatingChromeProps {
  readonly ui: ReturnType<typeof useIdeaBoardUiState>;
  readonly setup: ReturnType<typeof useIdeaBoardBoardSetup>;
  readonly collab: ReturnType<typeof useCanvasCollab>;
  readonly chrome: ReturnType<typeof useIdeaBoardStageChrome>;
  readonly cam: ReturnType<typeof useIdeaBoardCameraSystem>;
  readonly env: ReturnType<typeof useIdeaBoardNodeEnv>;
  readonly wiring: ReturnType<typeof useIdeaBoardInteractionWiring>;
  readonly show: ReturnType<typeof useIdeaBoardPresentationFlow>;
  readonly onSelectMode?: ((nextMode: BoardModeId) => void) | undefined;
  readonly isolatedCanvas: boolean;
  readonly problemCanvas: boolean;
  readonly compactChrome: boolean;
}

export function IdeaBoardFloatingChrome({
  ui,
  setup,
  collab,
  chrome,
  cam,
  env,
  wiring,
  show,
  onAddCatalogItem,
  onSelectMode,
  isolatedCanvas,
  problemCanvas,
  compactChrome,
}: IdeaBoardFloatingChromeProps & {
  onAddCatalogItem?: ((item: import('./ideaNodeCatalog').IdeaCatalogItem) => void) | undefined;
}) {
  const { board, currentMode, editAccess } = setup;
  const filledSections = new Set(board.notes.map((note) => note.sectionId));
  const hasEmptySections = board.sections.some((section) => !filledSections.has(section.id));
  return (
    <>
      <IdeaBoardFloatingToolbar
        canEdit={editAccess}
        canBrowse={editAccess || board.awaitingRoom}
        interactionMode={ui.spacePan ? 'pan' : ui.interactionMode}
        onInteractionModeChange={ui.setInteractionMode}
        pendingSource={ui.pendingSource}
        onCancelConnect={() => ui.setPendingSource(null)}
        onImportProblem={() => ui.openLibrary('problem')}
        onToggleComponents={() => ui.setPaletteOpen((open) => !open)}
        componentsOpen={ui.paletteOpen}
        onAddCatalogItem={onAddCatalogItem}
        catalogItems={setup.paletteItems}
        onOrganize={() => {
          board.arrange();
          requestAnimationFrame(cam.fit);
        }}
        onAutoLayout={(direction) => void wiring.actions.autoLayout(direction)}
        onSpread={wiring.actions.spreadOverlaps}
        onSelectAll={() => ui.selection.setMulti(board.notes.map((note) => note.id))}
        onRemoveEmptySections={wiring.actions.removeEmptySections}
        hasEmptySections={hasEmptySections}
        onClearBoard={problemCanvas ? undefined : wiring.actions.clearBoard}
        canUndo={board.canUndo}
        canRedo={board.canRedo}
        onUndo={board.undo}
        onRedo={board.redo}
        hasContent={board.notes.length > 0 || board.sections.length > 0}
      />

      <IdeaBoardFloatingBar
        board={board}
        viewerBoard={env.viewerBoard}
        boardTitle={wiring.boardTitle()}
        collab={collab}
        currentMode={currentMode}
        onSelectMode={onSelectMode}
        isolatedCanvas={isolatedCanvas}
        problemCanvas={problemCanvas}
        editAccess={editAccess}
        mayPresent={show.mayPresent}
        hideRoomNames={env.hideRoomNames}
        search={wiring.search}
        filtersOpen={ui.filtersOpen}
        setFiltersOpen={ui.setFiltersOpen}
        outlineOpen={ui.outlineOpen}
        setOutlineOpen={ui.setOutlineOpen}
        slidesOpen={show.slidesOpen}
        setSlidesOpen={show.setSlidesOpen}
        chromePopover={ui.chromePopover}
        setChromePopover={ui.setChromePopover}
        settingsTab={ui.settingsTab}
        openSettings={wiring.openSettings}
        setGalleryOpen={ui.setGalleryOpen}
        exportOpen={ui.exportOpen}
        setExportOpen={ui.setExportOpen}
        actionsExpanded={ui.actionsExpanded}
        setActionsExpanded={ui.setActionsExpanded}
        shareButtonRef={ui.shareButtonRef}
        centerWorld={chrome.centerWorld}
        fit={cam.fit}
        notify={ui.notify}
        presentation={show.presentation}
        presentPeek={show.presentPeek}
        exportPeek={show.exportPeek}
        focusPeek={show.focusPeek}
        sharePeek={show.sharePeek}
        onExportMarkdown={() => void wiring.actions.exportBoard()}
        onExportImage={() => void wiring.actions.exportImage()}
        onExportJson={wiring.actions.handleSaveBoardJson}
        compactChrome={compactChrome}
        compact={ui.compact}
        offlineRetry={setup.offlineRetry}
        unshared={setup.unshared}
        saveState={setup.saveState}
      />
    </>
  );
}
