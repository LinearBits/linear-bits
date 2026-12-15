import type { Dispatch, RefObject, SetStateAction } from 'react';
import { Check, Link2, MoreHorizontal, Presentation, Settings2, Share2, Star } from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import type { CanvasCollabApi } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { BoardCaret } from './BoardCaret';
import { BoardModeControl } from './BoardModeControl';
import type { BoardModeDefinition, BoardModeId } from './boardModeRegistry';
import { IdeaBoardExportMenu } from './IdeaBoardExportMenu';
import { formatKeys } from './IdeaBoardInfoPopover';
import { IdeaBoardSearch } from './IdeaBoardSearch';
import type { BoardSettingsTab } from './IdeaBoardSettingsDialog';
import { IdeaBoardSharePopover } from './IdeaBoardSharePopover';
import { IdeaBoardViewsMenu } from './IdeaBoardViewsMenu';
import type { IdeaKind, IdeaStatus } from './ideaBoardDocument';
import type { Point } from './ideaBoardGeometry';
import type { HoverPeekHandle } from './useHoverPeek';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { BoardPresentation } from './useIdeaBoardPresentation';
import type { useIdeaBoardSearch } from './useIdeaBoardSearch';

type BoardSearchState = ReturnType<typeof useIdeaBoardSearch>;

/** Top-right floating actions island: search, filters, mode switch, views, share, export & save pill. */
export function IdeaBoardFloatingBar({
  board,
  viewerBoard,
  boardTitle,
  collab,
  currentMode,
  onSelectMode,
  isolatedCanvas,
  problemCanvas,
  editAccess,
  mayPresent,
  hideRoomNames,
  search,
  filtersOpen,
  setFiltersOpen,
  outlineOpen,
  setOutlineOpen,
  slidesOpen,
  setSlidesOpen,
  chromePopover,
  setChromePopover,
  settingsTab,
  openSettings,
  setGalleryOpen,
  exportOpen,
  setExportOpen,
  actionsExpanded,
  setActionsExpanded,
  shareButtonRef,
  centerWorld,
  fit,
  notify,
  presentation,
  presentPeek,
  exportPeek,
  focusPeek,
  sharePeek,
  onExportMarkdown,
  onExportImage,
  onExportJson,
  inviteUrl,
  copied,
  onShareInvite,
  compactChrome,
  compact,
  offlineRetry,
  unshared,
  saveState,
}: {
  board: IdeaBoardApi;
  viewerBoard: IdeaBoardApi;
  boardTitle: string;
  collab: CanvasCollabApi;
  currentMode: BoardModeDefinition;
  onSelectMode?: ((nextMode: BoardModeId) => void) | undefined;
  isolatedCanvas: boolean;
  problemCanvas: boolean;
  editAccess: boolean;
  mayPresent: boolean;
  hideRoomNames: boolean;
  search: BoardSearchState;
  filtersOpen: boolean;
  setFiltersOpen: Dispatch<SetStateAction<boolean>>;
  outlineOpen: boolean;
  setOutlineOpen: Dispatch<SetStateAction<boolean>>;
  slidesOpen: boolean;
  setSlidesOpen: Dispatch<SetStateAction<boolean>>;
  chromePopover: 'share' | null;
  setChromePopover: Dispatch<SetStateAction<'share' | null>>;
  settingsTab: BoardSettingsTab | null;
  openSettings: (tab?: BoardSettingsTab) => void;
  setGalleryOpen: Dispatch<SetStateAction<boolean>>;
  exportOpen: boolean;
  setExportOpen: Dispatch<SetStateAction<boolean>>;
  actionsExpanded: boolean;
  setActionsExpanded: Dispatch<SetStateAction<boolean>>;
  shareButtonRef: RefObject<HTMLButtonElement | null>;
  centerWorld: () => Point;
  fit: () => void;
  notify: (message: string) => void;
  presentation: BoardPresentation;
  presentPeek: HoverPeekHandle;
  exportPeek: HoverPeekHandle;
  focusPeek: HoverPeekHandle;
  sharePeek: HoverPeekHandle;
  onExportMarkdown: () => void;
  onExportImage: () => void;
  onExportJson: () => void;
  inviteUrl: string | null | undefined;
  copied: boolean;
  onShareInvite: () => void;
  compactChrome: boolean;
  compact: boolean;
  offlineRetry: boolean;
  unshared: boolean;
  saveState: { label: string; short: string; title: string };
}) {
  const {
    query,
    setQuery,
    kindFilter,
    setKindFilter,
    statusFilter,
    setStatusFilter,
    focusOnly,
    setFocusOnly,
    inputRef: searchRef,
    filterKinds,
    matchingIds,
    hits: searchHits,
    pick: pickSearchHit,
    filtering,
  } = search;

  return (
    <div
      className="idea-board__floating-actions nodrag"
      role="region"
      aria-label="Board controls"
      data-open={
        actionsExpanded ||
        exportOpen ||
        chromePopover !== null ||
        presentPeek.open ||
        exportPeek.open ||
        sharePeek.open ||
        undefined
      }
    >
      <IdeaBoardSearch
        query={query}
        onQueryChange={setQuery}
        hits={searchHits}
        onPick={pickSearchHit}
        hideRoomNames={hideRoomNames}
        pageTitleOf={(note) =>
          board.pageOf(note) === board.activePage
            ? null
            : (board.pages.find((page) => page.id === board.pageOf(note))?.title ?? 'Another page')
        }
        inputRef={searchRef}
      />

      <span className="idea-board__filter-cluster" data-keep="">
        <button
          type="button"
          className="idea-board__pill-btn"
          aria-expanded={filtersOpen || kindFilter !== 'all' || statusFilter !== 'all' || focusOnly}
          aria-label="Filter cards"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          Filter
          <BoardCaret
            open={filtersOpen || kindFilter !== 'all' || statusFilter !== 'all' || focusOnly}
          />
        </button>
        {filtersOpen || kindFilter !== 'all' || statusFilter !== 'all' || focusOnly ? (
          <>
            <select
              value={kindFilter}
              onChange={(event) => setKindFilter(event.target.value as IdeaKind | 'all')}
              aria-label="Filter cards by type"
              className="idea-board__filter"
            >
              <option value="all">All types</option>
              {filterKinds.map((module) => (
                <option key={module.kind} value={module.kind}>
                  {module.label}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as IdeaStatus | 'all')}
              aria-label="Filter cards by status"
              className="idea-board__filter"
            >
              <option value="all">All status</option>
              <option value="open">Open</option>
              <option value="working">Working</option>
              <option value="done">Done</option>
            </select>
            <button
              type="button"
              {...focusPeek.anchorProps}
              className="idea-board__focus-filter"
              aria-pressed={focusOnly}
              onClick={() => setFocusOnly((value) => !value)}
            >
              <Star size={13} /> Focus
            </button>
          </>
        ) : null}
      </span>

      {filtering ? (
        <span className="idea-board__matches">{matchingIds.size} matching</span>
      ) : (
        <span className="idea-board__count">
          {countLabel(board.notes.length, 'card')} · {countLabel(board.sections.length, 'section')}{' '}
          · {countLabel(board.links.length, 'link')}
        </span>
      )}

      <span className="idea-board__island-divider" aria-hidden />

      {problemCanvas || isolatedCanvas ? null : (
        <BoardModeControl
          mode={currentMode}
          onSelectMode={onSelectMode}
          locked={
            (collab.isCollaborating && !collab.isHost) || (!editAccess && !board.awaitingRoom)
          }
          persistent={!currentMode.hasDock}
        />
      )}

      <IdeaBoardViewsMenu
        canEdit={board.canEdit}
        outlineOpen={outlineOpen}
        slidesOpen={slidesOpen}
        onTemplates={() => setGalleryOpen(true)}
        onOutline={() => setOutlineOpen((open) => !open)}
        onSlides={() => setSlidesOpen((open) => !open)}
      />
      <span className="idea-board__chrome-anchor">
        <button
          ref={shareButtonRef}
          type="button"
          {...sharePeek.anchorProps}
          onClick={() => setChromePopover((open) => (open === 'share' ? null : 'share'))}
          aria-expanded={chromePopover === 'share'}
          aria-label="Share or import board"
          className="idea-board__pill-btn idea-board__pill-btn--icon"
        >
          <Share2 size={14} />
        </button>
        <IdeaBoardSharePopover
          open={chromePopover === 'share'}
          onClose={() => setChromePopover(null)}
          board={viewerBoard}
          title={boardTitle}
          getAnchor={centerWorld}
          anchorRef={shareButtonRef}
          placement="below-end"
          onImported={(applied) => {
            notify(`Imported ${countLabel(applied.noteIds.length, 'card')}`);
            requestAnimationFrame(fit);
          }}
        />
      </span>
      <button
        type="button"
        onClick={() => openSettings()}
        aria-label="Board settings"
        aria-haspopup="dialog"
        aria-expanded={settingsTab !== null}
        title={`Settings: canvas, connections, cards, tools, shortcuts (${formatKeys('⌘,')})`}
        className="idea-board__pill-btn idea-board__pill-btn--icon"
      >
        <Settings2 size={14} />
      </button>

      <button
        type="button"
        {...presentPeek.anchorProps}
        onClick={() => {
          if (board.ready) presentation.start();
        }}
        aria-disabled={!board.ready || (!board.notes.length && !board.sections.length)}
        aria-label="Present board"
        data-keep=""
        title={
          mayPresent || board.isSolo
            ? undefined
            : 'Preview the slides (only you see it): presenting to the room takes edit access'
        }
        className="idea-board__pill-btn idea-board__pill-btn--present"
      >
        <Presentation size={14} /> Present
      </button>

      <IdeaBoardExportMenu
        open={exportOpen}
        onOpenChange={setExportOpen}
        disabled={!board.ready}
        canExportImage={
          board.notes.some((note) => !note.visibility) ||
          board.sections.some((section) => !section.visibility)
        }
        onMarkdown={onExportMarkdown}
        onImage={onExportImage}
        onJson={onExportJson}
        anchorProps={exportPeek.anchorProps}
      />

      {collab.isHost && inviteUrl ? (
        <button
          type="button"
          onClick={onShareInvite}
          aria-label="Copy board invite link"
          title="Copy the link people use to join this board live"
          className="idea-board__pill-btn idea-board__pill-btn--accent"
        >
          {copied ? <Check size={14} /> : <Link2 size={14} />}
          {copied ? 'Copied' : 'Copy invite'}
        </button>
      ) : null}

      {compactChrome ? (
        <button
          type="button"
          className="idea-board__actions-hint"
          aria-label="More board actions"
          aria-expanded={actionsExpanded}
          onClick={() => setActionsExpanded((open) => !open)}
        >
          <MoreHorizontal size={14} />
        </button>
      ) : null}
      {problemCanvas && board.isSolo && !board.persistenceError ? null : offlineRetry ? (
        <button
          type="button"
          className="idea-board__save idea-board__save--retry"
          data-keep=""
          data-error="true"
          aria-label={`${saveState.label}: reconnect`}
          title="Offline: changes save here. Click to reconnect"
          onClick={board.retry}
        >
          <span className="idea-board__save-dot" aria-hidden />
          {compact ? saveState.short : saveState.label}
        </button>
      ) : (
        <span
          className="idea-board__save"
          data-keep=""
          data-error={!!board.persistenceError || unshared || undefined}
          data-live={board.ready && board.status === 'connected' && !board.isSolo ? '' : undefined}
          role="status"
          title={saveState.title}
        >
          <span className="idea-board__save-dot" aria-hidden />
          {compact ? saveState.short : saveState.label}
        </span>
      )}
    </div>
  );
}
