import { lazy, Suspense } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { BoardShareStatus } from './BoardShareStatus';
import { IdeaAppEntityPeekHost } from './IdeaAppEntityPeek';
import { IdeaBoardAudience } from './IdeaBoardAudience';
import { IdeaBoardCollabOverlay } from './IdeaBoardCollab';
import { IdeaBoardOverlayContextMenu } from './IdeaBoardOverlayContextMenu';
import { IdeaBoardLibrary } from './IdeaBoardLibrary';
import { IdeaBoardNavControls } from './IdeaBoardNavControls';
import { IdeaBoardOutlinePanel } from './IdeaBoardOutlinePanel';
import { IdeaBoardPageTabs } from './IdeaBoardPageTabs';
import { IdeaBoardPalette } from './IdeaBoardPalette';
import { IdeaBoardPinTray } from './IdeaBoardPinTray';
import { IdeaBoardFollowBridge } from './IdeaBoardPresence';
import { IdeaBoardPresenter } from './IdeaBoardPresenter';
import { IdeaBoardRunBar } from './IdeaBoardRunBar';
import { IdeaBoardSettingsDialog } from './IdeaBoardSettingsDialog';
import { IdeaBoardSlideSorter } from './IdeaBoardSlideSorter';
import { buildIdeaBoardDockExtras } from './IdeaBoardDockTabs';
import { IdeaBoardToolRail } from './IdeaBoardToolRail';
import { IdeaRadialMenu } from './IdeaRadialMenu';
import { RichNoteDialog } from './RichNoteDialog';
import type { BoardToolkitTool } from './boardToolkitBridge';
import { visibleRect } from './ideaBoardCamera';
import type { IdeaSection } from './ideaBoardDocument';
import { boundsOf } from './ideaBoardGeometry';
import { PIN_META_KEY, nextOpen } from './ideaBoardNavigation';
import { applyBoardBlueprint, blueprintBounds, hasBoardEditAccess } from './ideaBoardPresets';
import { MAX_ZOOM, MIN_ZOOM, kindLabel, noteSize } from './ideaBoardSurfaceModel';
import type { IdeaBoardOverlaysProps } from './ideaBoardOverlaysTypes';
import { useStableCallbacks } from './useStableCallbacks';

const IdeaBoardTemplateGallery = lazy(() =>
  import('./IdeaBoardTemplateGallery').then((module) => ({
    default: module.IdeaBoardTemplateGallery,
  })),
);
const SimilarityTreeControls = lazy(() => import('./SimilarityTreeControls'));
// Only boards holding a reference solution load the access probe.
const IdeaReferenceAccessProbe = lazy(() => import('./IdeaReferenceAccessProbe'));

/** Drawers, dialogs, chrome bars, presenter/audience surfaces, radial & context menus. */
export function IdeaBoardOverlays({
  active,
  board,
  viewerBoard,
  boardTitle,
  collab,
  nodeEnv,
  nodeBodyProps,
  appearance,
  setAppearance,
  viewport,
  viewportRef,
  setViewport,
  stageRef,
  camera,
  fullWindow,
  followingRef,
  toolRailShared,
  debriefBoard,
  hideInterviewTools,
  hideRoomNames,
  editAccess,
  similarityTab,
  isProblemCanvas,
  featuredPresetIds,
  notesById,
  allNotesById,
  shownRects,
  selectedId,
  setSelectedId,
  multi,
  multiSections,
  selectNote,
  selectNotes,
  selectLink,
  jumpTo,
  readingOrder,
  selectedNoteIds,
  inlineEditId,
  setInlineEditId,
  editingId,
  setEditingId,
  editing,
  setRenamingId,
  libraryTab,
  setLibraryTab,
  openLibrary,
  outlineOpen,
  setOutlineOpen,
  setBottomInset,
  settingsTab,
  setSettingsTab,
  openSettings,
  galleryOpen,
  setGalleryOpen,
  galleryPresets,
  paletteOpen,
  setPaletteOpen,
  paletteItems,
  slidesOpen,
  setSlidesOpen,
  radial,
  setRadial,
  menu,
  setMenu,
  pendingSource,
  pendingShare,
  acceptShare,
  dismissShare,
  notice,
  notify,
  hasReferenceCards,
  importedProblemSetIds,
  onImportProblem,
  onRemoveProblem,
  addNote,
  addCatalogItem,
  addAnimationCard,
  duplicateNote,
  moveNoteToSection,
  pasteClip,
  clipboardRef,
  connect,
  autoLayout,
  spreadOverlaps,
  selectAll,
  removeEmptySections,
  clearBoard,
  revealTarget,
  run,
  deck,
  presentation,
  audience,
  presentPeek,
  exportPeek,
  focusPeek,
  sharePeek,
  zoomTo,
  fit,
  titleOf,
  pointerWorld,
  centerWorld,
  openSearchHit,
  dropToolResults,
  onOpenTool,
  onSwitchToTools,
}: IdeaBoardOverlaysProps) {
  // The page tabs, collab overlay and tool rail stay put while the camera moves.
  const chrome = useStableCallbacks({
    getDockExtras: () =>
      buildIdeaBoardDockExtras({
        board,
        collab,
        selectedNoteId: selectedId?.kind === 'note' ? selectedId.id : null,
        zoom: viewport.zoom,
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        onZoom: zoomTo,
        camera,
        appearance,
        setAppearance,
        onRevealCard: (id: string) => {
          selectNote(id);
          nodeEnv.reveal(id);
        },
        onOpenSettings: openSettings,
        onFit: fit,
        centerWorld,
        onNotify: notify,
      }),
    notify,
    addPage: () => {
      board.checkpoint();
      if (!board.addPage()) notify('This board has as many pages as it can hold');
    },
    renamePage: (id: string, title: string) => {
      board.checkpoint();
      board.renamePage(id, title);
    },
    movePage: (id: string, by: -1 | 1) => {
      board.checkpoint();
      board.movePage(id, by);
    },
    duplicatePage: (id: string) => {
      board.checkpoint();
      if (!board.duplicatePage(id)) notify('Not enough room on this board to copy the page');
    },
    removePage: (id: string) => {
      board.checkpoint();
      if (board.removePage(id)) notify('Page deleted · undo brings it back');
      else if (board.pages.length > 1) notify('Unlock the locked cards on this page to delete it');
    },
    pointerWorld,
    centerWorld,
    leaveEditors: () => {
      setInlineEditId(null);
      setEditingId(null);
    },
    revealCard: (id: string) => {
      const note = allNotesById.get(id);
      if (note && board.pageOf(note) !== board.activePage) openSearchHit(note);
      else nodeEnv.reveal(id);
    },
    openFullTool: (tool: BoardToolkitTool) =>
      onOpenTool ? onOpenTool(tool, { fullView: true }) : onSwitchToTools?.(),
    dropToolResults,
  });

  return (
    <>
      <IdeaAppEntityPeekHost />
      {hasReferenceCards ? (
        <Suspense fallback={null}>
          <IdeaReferenceAccessProbe notes={board.allNotes} env={nodeEnv} />
        </Suspense>
      ) : null}
      {libraryTab ? (
        <IdeaBoardLibrary
          key={libraryTab}
          initialTab={libraryTab}
          canEdit={hasBoardEditAccess(board)}
          importedProblemIds={importedProblemSetIds}
          onImportProblem={onImportProblem}
          onRemoveProblem={onRemoveProblem}
          onChoose={(preset) => {
            if (addNote(undefined, preset)) setLibraryTab(null);
            else if (board.noteRoom() > 0) notify('Could not add that card');
          }}
          onClose={() => setLibraryTab(null)}
        />
      ) : null}
      {editing ? (
        <RichNoteDialog
          key={editing.id}
          open
          onClose={() => setEditingId(null)}
          title={editing.title || 'Untitled note'}
          description={
            board.canEdit
              ? editing.kind === 'doc'
                ? 'Shared blocks save for everyone in this room'
                : 'Rich text saves for everyone in this room'
              : 'Shared note · view only'
          }
          note={editing}
          board={board}
          readOnly={!board.canEdit}
        />
      ) : null}
      <IdeaBoardNavControls
        zoom={viewport.zoom}
        min={MIN_ZOOM}
        max={MAX_ZOOM}
        onZoom={zoomTo}
        camera={camera}
        fullWindow={fullWindow}
        snap={appearance.snap}
        onToggleSnap={() => setAppearance({ snap: !appearance.snap })}
        hasSelection={!!selectedId || multi.length > 0 || multiSections.length > 0}
      />
      {board.ready ? (
        <IdeaBoardPageTabs
          pages={board.pages}
          activePage={board.activePage}
          counts={board.pageCounts}
          studyCanvas={isProblemCanvas}
          trailing={
            similarityTab ? (
              <Suspense fallback={null}>
                <SimilarityTreeControls board={board} />
              </Suspense>
            ) : null
          }
          canEdit={editAccess}
          canDelete={board.canDeletePages}
          onSelect={board.setActivePage}
          onAdd={chrome.addPage}
          onRename={chrome.renamePage}
          onMove={chrome.movePage}
          onDuplicate={chrome.duplicatePage}
          onRemove={chrome.removePage}
        />
      ) : null}
      <IdeaBoardOutlinePanel
        open={outlineOpen}
        onClose={() => setOutlineOpen(false)}
        board={viewerBoard}
        onReveal={(id) => {
          selectNote(id);
          nodeEnv.reveal(id);
        }}
        selectedId={selectedId?.kind === 'note' ? selectedId.id : null}
        title={boardTitle}
        onHeightChange={setBottomInset}
      />
      {board.ready ? (
        <IdeaBoardPinTray
          notes={board.notes}
          hideRoomNames={hideRoomNames}
          selectedId={selectedId?.kind === 'note' ? selectedId.id : null}
          canEdit={board.canEdit}
          onJump={jumpTo}
          onUnpin={(id) => board.setNoteMeta(id, { [PIN_META_KEY]: null })}
          nextOpenId={() =>
            nextOpen(
              readingOrder(),
              (id) => notesById.get(id)?.status,
              selectedNoteIds()[0] ?? null,
            )
          }
          onAllDone={() => notify('Every card is done')}
        />
      ) : null}
      <IdeaBoardFollowBridge
        active={active}
        viewport={viewport}
        stageRef={stageRef}
        setViewport={setViewport}
        presenting={presentation.presenting || audience.mode === 'follow'}
        page={board.activePage}
        onFollowPage={board.setActivePage}
        onFollowingChange={(following) => {
          followingRef.current = following;
        }}
      />
      <IdeaBoardCollabOverlay
        active={active}
        presenting={presentation.presenting}
        doc={board.doc}
        localDoc={board.localDoc}
        cardIds={allNotesById}
        canComment={board.canEdit || (board.ready && board.guestAccess === 'comment')}
        pointerWorld={chrome.pointerWorld}
        centerWorld={chrome.centerWorld}
        editingCard={inlineEditId ?? editingId}
        onLockedOut={chrome.leaveEditors}
        notify={chrome.notify}
        titleOf={titleOf}
        revealCard={chrome.revealCard}
      />
      <IdeaBoardToolRail
        doc={board.doc}
        shared={toolRailShared && !board.isSolo}
        facilitator={board.isSolo || collab.isHost}
        canEdit={board.canEdit}
        selfId={collab.self?.id ?? ''}
        selfName={collab.self?.name ?? ''}
        hidden={!active || hideInterviewTools || presentation.presenting || !!debriefBoard}
        unavailable={hideInterviewTools}
        notify={chrome.notify}
        onOpenFull={chrome.openFullTool}
        onDropResults={chrome.dropToolResults}
        getDockExtras={chrome.getDockExtras}
      />
      <IdeaBoardSettingsDialog
        open={settingsTab !== null}
        initialTab={settingsTab ?? undefined}
        onClose={() => setSettingsTab(null)}
        board={board}
        cardProps={
          selectedId?.kind === 'note' && notesById.get(selectedId.id)
            ? nodeBodyProps(notesById.get(selectedId.id)!)
            : null
        }
        section={
          selectedId?.kind === 'section'
            ? (board.sections.find((section: IdeaSection) => section.id === selectedId.id) ?? null)
            : null
        }
        onSelectCards={(ids) => {
          selectNotes(ids);
          setSettingsTab(null);
        }}
        onMoveToSection={moveNoteToSection}
        tools={!hideInterviewTools}
      />
      {galleryOpen ? (
        <Suspense fallback={null}>
          <IdeaBoardTemplateGallery
            open
            presets={galleryPresets}
            featuredPresetIds={featuredPresetIds}
            interviewTools={!hideInterviewTools}
            source={{
              content: viewerBoard,
              title: boardTitle,
              selection:
                multi.length || multiSections.length || selectedId?.kind === 'section'
                  ? {
                      noteIds: multi,
                      sectionIds:
                        selectedId?.kind === 'section'
                          ? [...multiSections, selectedId.id]
                          : multiSections,
                    }
                  : undefined,
            }}
            onClose={() => setGalleryOpen(false)}
            canEdit={board.canEdit}
            guestAccess={board.guestAccess}
            onApply={(template) => {
              const content = boundsOf([...shownRects.values(), ...board.sections]);
              const size = blueprintBounds(template);
              const anchor =
                content && size
                  ? {
                      x: content.x + content.width + 160 + size.width / 2,
                      y: content.y + size.height / 2,
                    }
                  : centerWorld();
              const applied = applyBoardBlueprint(board, template, anchor);
              if (applied.refused) return applied.refused;
              notify(
                `Added “${template.title}”: ${countLabel(applied.noteIds.length, 'card')}${applied.shortfall ? ` (${applied.shortfall})` : ''}`,
              );
              requestAnimationFrame(fit);
              return undefined;
            }}
          />
        </Suspense>
      ) : null}
      <IdeaBoardPalette
        open={paletteOpen && board.canEdit}
        onClose={() => setPaletteOpen(false)}
        canEdit={board.canEdit}
        onAdd={(item) => addCatalogItem(item)}
        items={paletteItems}
      />
      {board.ready && !isProblemCanvas ? (
        <IdeaBoardRunBar
          run={run}
          titleOf={titleOf}
          canEdit={editAccess}
          onReveal={(id) => nodeEnv.reveal(id)}
          selectedId={selectedId?.kind === 'note' ? selectedId.id : null}
        />
      ) : null}
      {presentPeek.node}
      {exportPeek.node}
      {focusPeek.node}
      {sharePeek.node}
      {presentation.presenting ? (
        <IdeaBoardPresenter
          slides={presentation.slides}
          index={presentation.index}
          onIndex={presentation.go}
          onExit={presentation.exit}
          viewport={viewport}
          stageRef={stageRef}
          scene={{ notes: board.notes, sections: board.sections, sizeOf: noteSize }}
          spot={presentation.spot}
          zoomed={presentation.zoomed}
          onZoom={presentation.zoomInto}
          blank={presentation.blank}
          onBlank={presentation.setBlank}
          startedAt={presentation.startedAt}
          onSafeRight={presentation.setSafeRight}
        />
      ) : (
        <IdeaBoardAudience audience={audience} viewport={viewport} />
      )}
      <IdeaBoardSlideSorter
        open={slidesOpen && !presentation.presenting}
        onClose={() => setSlidesOpen(false)}
        notes={viewerBoard.notes}
        sections={board.sections}
        sizeOf={noteSize}
        kindLabel={kindLabel}
        deck={deck}
        page={board.activePage}
        currentView={() => {
          const rect = stageRef.current?.getBoundingClientRect();
          return rect ? visibleRect(viewportRef.current, rect) : null;
        }}
        onPresentFrom={(id) => {
          setSlidesOpen(false);
          presentation.start(id);
        }}
      />
      {radial ? (
        <IdeaRadialMenu
          x={radial.x}
          y={radial.y}
          title={radial.title}
          categories={radial.categories}
          onClose={() => setRadial(null)}
        />
      ) : null}
      {pendingShare ? (
        <div className="idea-board__share-offer" role="alertdialog" aria-label="Shared board">
          <span>
            Add the shared board{pendingShare.title ? ` “${pendingShare.title}”` : ''} (
            {countLabel(pendingShare.notes.length, 'card')},{' '}
            {countLabel(pendingShare.links.length, 'link')}) here?
          </span>
          <button
            tabIndex={0}
            type="button"
            className="idea-board__pill-btn idea-board__pill-btn--accent"
            onClick={acceptShare}
          >
            Add it
          </button>
          <button
            tabIndex={0}
            type="button"
            className="idea-board__pill-btn"
            onClick={dismissShare}
          >
            Dismiss
          </button>
        </div>
      ) : null}
      <BoardShareStatus />
      <div
        className="idea-board__notice"
        role="status"
        aria-live="polite"
        data-show={!!notice || undefined}
      >
        {notice}
      </div>
      {menu && (
        <IdeaBoardOverlayContextMenu
          menu={menu}
          board={board}
          pendingSource={pendingSource}
          isProblemCanvas={isProblemCanvas}
          clipboardRef={clipboardRef}
          setMenu={setMenu}
          setSelectedId={setSelectedId}
          setRenamingId={setRenamingId}
          selectNotes={selectNotes}
          selectLink={selectLink}
          openLibrary={openLibrary}
          openSettings={openSettings}
          connect={connect}
          revealTarget={revealTarget}
          addNote={addNote}
          addCatalogItem={addCatalogItem}
          addAnimationCard={addAnimationCard}
          duplicateNote={duplicateNote}
          pasteClip={pasteClip}
          nodeBodyProps={nodeBodyProps}
          autoLayout={autoLayout}
          spreadOverlaps={spreadOverlaps}
          selectAll={selectAll}
          removeEmptySections={removeEmptySections}
          clearBoard={clearBoard}
          notify={notify}
        />
      )}
    </>
  );
}
