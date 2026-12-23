import type {
  MutableRefObject,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  RefObject,
} from 'react';
import type { Catalog } from '@/content/catalog';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { IdeaBoardMinimap } from './IdeaBoardMinimap';
import { IdeaBoardStageWorld } from './IdeaBoardStageWorld';
import { IdeaBoardStarfield } from './IdeaBoardStarfield';
import { NODE_NO_DRAG } from './IdeaNodeCard';
import type { Point } from './ideaBoardGeometry';
import {
  IdeaBoardConnectHint,
  IdeaBoardEmptyState,
  IdeaBoardLoadingState,
} from './ideaBoardSurfaceParts';
import type { useIdeaBoardBoardSetup } from './useIdeaBoardBoardSetup';
import type { useIdeaBoardDerivedGeometry } from './useIdeaBoardDerivedGeometry';
import type { useIdeaBoardInteractionWiring } from './useIdeaBoardInteractionWiring';
import type { useIdeaBoardNavigation } from './useIdeaBoardSelection';
import type { useIdeaBoardNodeEnv } from './useIdeaBoardNodeEnv';
import type { useIdeaBoardPlacement } from './useIdeaBoardPlacement';
import type { useIdeaBoardStageChrome } from './useIdeaBoardStageChrome';
import type { useIdeaBoardStageRenderState } from './useIdeaBoardStageRenderState';
import type { useIdeaBoardUiState } from './useIdeaBoardUiState';
import type { useIdeaBoardCameraSystem } from './useIdeaBoardCameraSystem';

type Setup = ReturnType<typeof useIdeaBoardBoardSetup>;
type Ui = ReturnType<typeof useIdeaBoardUiState>;
type Chrome = ReturnType<typeof useIdeaBoardStageChrome>;
type Derived = ReturnType<typeof useIdeaBoardDerivedGeometry>;
type RenderState = ReturnType<typeof useIdeaBoardStageRenderState>;
type Wiring = ReturnType<typeof useIdeaBoardInteractionWiring>;
type Nav = ReturnType<typeof useIdeaBoardNavigation>;
type Env = ReturnType<typeof useIdeaBoardNodeEnv>;
type Placement = ReturnType<typeof useIdeaBoardPlacement>;
type Cam = ReturnType<typeof useIdeaBoardCameraSystem>;

interface IdeaBoardSurfaceStageProps {
  active: boolean;
  ui: Ui;
  setup: Setup;
  collab: ReturnType<typeof useCanvasCollab>;
  catalog: Catalog;
  chrome: Chrome;
  derived: Derived;
  renderState: RenderState;
  wiring: Wiring;
  nav: Nav;
  env: Env;
  placement: Placement;
  cam: Cam;
  problemItemId?: string | undefined;
  isStudyCanvas: boolean;
  panMode: boolean;
  connectMode: boolean;
  multiSet: ReadonlySet<string>;
  lastWeightEditRef: MutableRefObject<number>;
  deleteLink: (id: string) => void;
  insertOnLinkAt: (id: string, at: Point) => void;
  stageRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

export function IdeaBoardSurfaceStage({
  active,
  ui,
  setup,
  collab,
  catalog,
  chrome,
  derived,
  renderState,
  wiring,
  nav,
  env,
  placement,
  cam,
  problemItemId,
  isStudyCanvas,
  panMode,
  connectMode,
  multiSet,
  lastWeightEditRef,
  deleteLink,
  insertOnLinkAt,
  stageRef,
  children,
}: IdeaBoardSurfaceStageProps) {
  const { board, currentMode, editAccess } = setup;
  const { selection, gestureState } = ui;

  return (
    <div
      ref={stageRef}
      className="idea-board__stage"
      tabIndex={-1}
      role="group"
      aria-label="Board canvas"
      onDoubleClick={wiring.stageHandlers.handleStageDoubleClick}
      onContextMenu={wiring.stageHandlers.handleStageContextMenu}
      onDragOver={wiring.stageDnd.handleStageDragOver}
      onDragLeave={wiring.stageDnd.handleStageDragLeave}
      onDrop={wiring.stageDnd.handleStageDrop}
      onKeyDown={wiring.handleStageKeyDown}
      onClickCapture={(event) => {
        if (gestureState.suppressClickRef.current) {
          event.stopPropagation();
          event.preventDefault();
        }
      }}
      onPointerDown={(event: ReactPointerEvent<HTMLDivElement>) => {
        ui.setExportOpen(false);
        ui.setActionsExpanded(false);
        if (ui.presentingRef.current) {
          if (chrome.isStageTarget(event.target)) wiring.panInstead(event);
          return;
        }
        if (chrome.isStageTarget(event.target)) {
          if (!event.shiftKey) nav.clearSelection();
          ui.setMenu(null);
          wiring.gestures.beginStageGesture(event);
        } else if (panMode && !(event.target as HTMLElement).closest(NODE_NO_DRAG)) {
          wiring.gestures.beginGesture(
            event,
            'pan',
            undefined,
            ui.viewportRef.current.x,
            ui.viewportRef.current.y,
          );
        }
      }}
      onPointerMove={chrome.handlePointerMoveWithPresence}
      onPointerLeave={() => {
        chrome.pointerClientRef.current = null;
      }}
      style={{
        ['--grid-x' as string]: `${ui.viewport.x}px`,
        ['--grid-y' as string]: `${ui.viewport.y}px`,
        ['--grid-size' as string]: `${24 * ui.viewport.zoom}px`,
        ['--view-zoom' as string]: ui.viewport.zoom,
      }}
    >
      {ui.appearance.background === 'space' ? (
        <IdeaBoardStarfield camX={ui.viewport.x} camY={ui.viewport.y} active={active} />
      ) : (
        <div className="idea-board__grid" aria-hidden />
      )}
      {board.ready ? (
        <IdeaBoardStageWorld
          worldRef={ui.worldRef}
          viewport={ui.viewport}
          board={board}
          cardBoard={renderState.cardBoard}
          isCollaborating={collab.isCollaborating}
          localLaserTrail={chrome.localLaserTrail}
          shownRects={derived.shownRects}
          visibleNotesById={derived.visibleNotesById}
          sectionStacks={derived.sectionStacks}
          membersBySection={renderState.membersBySection}
          draft={gestureState.draft}
          groupDraft={gestureState.groupDraft}
          selectedId={selection.selectedId}
          multi={selection.multi}
          multiSet={multiSet}
          multiSections={selection.multiSections}
          dragging={gestureState.dragging}
          sectionHandlers={wiring.sectionHandlers}
          cardHandlers={wiring.cardHandlers}
          nodeEnv={env.nodeEnv}
          dropGhost={wiring.stageDnd.dropGhost}
          renderedLinks={derived.renderedLinks}
          selectedLink={selection.selectedLink}
          edgeLabels={ui.appearance.edgeLabels}
          erasing={gestureState.erasing}
          connectionPreview={renderState.connectionPreview}
          dragSnap={cam.dragSnap}
          marquee={gestureState.marquee}
          eraserTrail={gestureState.eraserTrail}
          reducedMotion={ui.reducedMotion}
          selectLink={nav.selectLink}
          focusIds={renderState.focusIds}
          activeLinkIds={renderState.activeLinkIds}
          titleOf={env.titleOf}
          editAccess={editAccess}
          deleteLink={deleteLink}
          insertOnLinkAt={insertOnLinkAt}
          selectedRendered={renderState.selectedRendered}
          lastWeightEditRef={lastWeightEditRef}
          linkDefaultsRef={ui.linkDefaultsRef}
          setAppearance={ui.setAppearance}
          setSelectedLink={selection.setSelectedLink}
          beginReconnect={wiring.gestures.beginReconnect}
          selectionBounds={renderState.selectionBounds}
          density={ui.density}
          beginSelectionResize={wiring.gestures.beginSelectionResize}
          groupSelection={wiring.actions.groupSelection}
          autoLayout={wiring.actions.autoLayout}
          spreadOverlaps={wiring.actions.spreadOverlaps}
          duplicateSelection={placement.duplicateSelection}
          deleteSelected={wiring.actions.deleteSelected}
          selectionRects={derived.selectionRects}
          commitMoves={wiring.actions.commitMoves}
          mountedIds={derived.mountedIds}
          inlineEditId={ui.inlineEditId}
          renamingId={ui.renamingId}
          jumpedId={chrome.jumpedId}
          erasingNotes={derived.erasingNotes}
          connectionTargetId={gestureState.connection?.targetId}
          intersectingNotes={derived.intersectingNotes}
          pendingSource={ui.pendingSource}
          connectMode={connectMode}
          runViews={renderState.runViews}
          visibleWorld={derived.visibleWorld}
          linkCounts={renderState.linkCounts}
          peersByCard={derived.peersByCard}
          matchingIds={wiring.search.matchingIds}
          revision={renderState.revision}
          selfRevision={renderState.selfRevision}
        />
      ) : (
        <IdeaBoardLoadingState
          isStudyCanvas={isStudyCanvas}
          awaitingRoom={board.awaitingRoom}
          title={setup.live.title}
          body={setup.live.body}
          retry={setup.live.retry}
          onRetry={board.retry}
        />
      )}
      {board.ready && (board.notes.length > 0 || board.sections.length > 0) ? (
        <IdeaBoardMinimap
          notes={derived.minimapNotes}
          sections={derived.minimapSections}
          view={derived.visibleWorld}
          page={board.activePage}
          open={ui.minimapOpen}
          onToggle={chrome.toggleMinimap}
          onCenter={chrome.centerOn}
        />
      ) : null}
      {board.ready && !board.notes.length && !board.sections.length ? (
        <IdeaBoardEmptyState
          canEdit={board.canEdit}
          isSolo={board.isSolo}
          problemItemId={problemItemId}
          catalog={catalog}
          mode={currentMode.id}
          emptyBoardCopy={setup.emptyBoardCopy}
          catalogFor={setup.catalogFor}
          onAddCatalogItem={(item) => placement.addCatalogItem(item)}
          onOpenLibrary={ui.openLibrary}
          onAddNote={() => placement.addNote()}
          onOpenGallery={() => ui.setGalleryOpen(true)}
        />
      ) : null}
      <IdeaBoardConnectHint
        pendingSource={ui.pendingSource}
        connectMode={connectMode}
        onClearPending={() => ui.setPendingSource(null)}
        onDoneConnect={() => ui.setInteractionMode('select')}
      />
      {children}
    </div>
  );
}
