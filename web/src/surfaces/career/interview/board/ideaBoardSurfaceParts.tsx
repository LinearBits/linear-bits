import { useMemo } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { BookOpenTextIcon, LayoutTemplateIcon, Link2Icon, StickyNoteIcon } from 'lucide-react';
import type { Catalog } from '@/content/catalog';
import { isLiveCatalogReady } from '@/content/catalogStore';
import { collabLiveStatus } from '@/surfaces/collaboration/collab/collabLiveStatus';
import { isYjsTransportEnabled } from '@/surfaces/collaboration/collab/yjs/yjsConfig';
import type { BoardModeId } from './boardModeRegistry';
import { MarkdownPeek, SlidesPeek } from './boardPeeks';
import { boardLiveStatus, LIVE_STATUS_LABEL, type BoardSyncStatus } from './boardSyncStatus';
import { formatKeys } from './IdeaBoardInfoPopover';
import type { IdeaLibraryTab } from './IdeaBoardLibrary';
import { IdeaBoardStarterCards } from './IdeaBoardStarterCards';
import { sequenceFor, type Deck } from './ideaBoardDeck';
import type { IdeaNote, IdeaSection } from './ideaBoardDocument';
import { boardMarkdown } from './ideaBoardShare';
import { kindLabel, noteSize, type Viewport } from './ideaBoardSurfaceModel';
import { catalogItem, type IdeaCatalogItem } from './ideaNodeCatalog';
import { cardSummary } from './ideaNodeKinds';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

export const EMPTY_BOARD_COPY: Record<
  BoardModeId,
  { title: string; description: string; action: 'problem' | 'layout' | 'note' | 'video' }
> = {
  interview: {
    title: 'Set up an interview',
    description: 'Import a complete problem, or add a card on the canvas.',
    action: 'problem',
  },
  retro: {
    title: 'Start a retrospective',
    description: 'Choose a layout, or add a card on the canvas.',
    action: 'layout',
  },
  study: {
    title: 'Study together',
    description: 'Import a complete problem, or add a card on the canvas.',
    action: 'problem',
  },
  workshop: {
    title: 'Shape ideas together',
    description: 'Choose a layout, or add a card on the canvas.',
    action: 'layout',
  },
  freeform: {
    title: 'Make this space yours',
    description: 'Add a note, or pick another card from the canvas tools.',
    action: 'note',
  },
};

/** Undo in this platform's keys, for notices that say how to take something back. */
export const UNDO_KEYS = formatKeys('⌘Z');
export const INITIAL_BOARD_VIEWPORT: Viewport = { x: 70, y: 90, zoom: 1 };
export const STUDY_OPENING_ZOOM = 0.8;
export const STUDY_OPENING_SECTION_IDS = [
  'study-section:read',
  'study-section:watch',
  'study-section:write',
] as const;

export function isUnframedView(view: Viewport): boolean {
  return (
    view.x === INITIAL_BOARD_VIEWPORT.x &&
    view.y === INITIAL_BOARD_VIEWPORT.y &&
    view.zoom === INITIAL_BOARD_VIEWPORT.zoom
  );
}

/** Side insets cleared for floating non-minimized creative windows around the stage. */
export function computeHudSafeInsets(rect: DOMRect) {
  let extraLeft = 0;
  let extraRight = 0;
  if (typeof document !== 'undefined') {
    const windows = document.querySelectorAll<HTMLElement>(
      '.creative-pinned-window:not(.is-minimized)',
    );
    windows.forEach((win) => {
      const wRect = win.getBoundingClientRect();
      if (wRect.width <= 0 || wRect.height <= 0) return;
      const centerX = wRect.left + wRect.width / 2;
      if (centerX < rect.left + rect.width * 0.45) {
        extraLeft = Math.max(extraLeft, Math.max(0, wRect.right - rect.left + 16));
      } else if (centerX > rect.left + rect.width * 0.55) {
        extraRight = Math.max(extraRight, Math.max(0, rect.right - wRect.left + 16));
      }
    });
  }
  return { extraLeft, extraRight };
}

/** One shared status descriptor for the save pill and the pre-ready empty state. */
export function computeBoardSaveState({
  status,
  awaitingRoom,
  isSolo,
  ready,
  persistenceError,
  unshared,
}: {
  status: BoardSyncStatus;
  awaitingRoom: boolean;
  isSolo: boolean;
  ready: boolean;
  persistenceError: string | null | undefined;
  unshared: boolean;
}) {
  const liveStatus = boardLiveStatus(status);
  const live = collabLiveStatus({
    mode: awaitingRoom ? 'transport' : isSolo ? 'off' : 'transport',
    synced: !!(ready && !isSolo && !awaitingRoom),
    status: status === 'local' ? 'idle' : status,
    transportEnabled: isYjsTransportEnabled(),
    persistenceError,
  });
  const saveState = unshared
    ? {
        label: 'Not shared',
        short: 'Not shared',
        title: 'Live board sync is not available here — this board is only on your screen',
      }
    : live.phase === 'save-issue'
      ? { label: live.pill, short: live.pill, title: live.body || 'Changes are not saving' }
      : live.phase === 'connecting' || !ready
        ? { label: live.pill, short: live.pill, title: live.footer }
        : isSolo || live.phase === 'local'
          ? {
              label: 'Saved on this device',
              short: 'Saved',
              title: 'This board saves on this device until you go live',
            }
          : liveStatus === 'live'
            ? { label: 'Live sync on', short: 'Live', title: 'Live sync on' }
            : liveStatus === 'offline'
              ? {
                  label: LIVE_STATUS_LABEL.offline,
                  short: LIVE_STATUS_LABEL.offline,
                  title: 'Offline: changes save here and sync when the room is back',
                }
              : {
                  label: LIVE_STATUS_LABEL.reconnecting,
                  short: LIVE_STATUS_LABEL.reconnecting,
                  title: 'Saving when reconnected',
                };
  const offlineRetry =
    !unshared && !persistenceError && ready && !isSolo && liveStatus === 'offline';
  return { live, saveState, offlineRetry };
}

/** The Present preview: built once per board change, not on every presence tick. */
export function BoardSlidesPeek({
  notes,
  sections,
  deck,
  page,
}: {
  notes: readonly IdeaNote[];
  sections: readonly IdeaSection[];
  deck: Deck;
  page: string;
}) {
  const slides = useMemo(
    () => sequenceFor({ notes, sections }, deck, noteSize, kindLabel, page).slides,
    [notes, sections, deck, page],
  );
  return <SlidesPeek slides={slides} />;
}

/** The Export preview, likewise memoised on the board's content. */
export function BoardMarkdownPeek({ title, board }: { title: string; board: IdeaBoardApi }) {
  const runtime = useAppRuntime();
  const markdown = useMemo(
    () =>
      boardMarkdown(board.exportable, {
        title,
        summarize: (note) => cardSummary(note, runtime),
        pages: board.pages,
      }),
    [title, board.exportable, board.pages, runtime],
  );
  return <MarkdownPeek markdown={markdown} />;
}

/** Loading status shown on the stage before the board document becomes ready. */
export function IdeaBoardLoadingState({
  isStudyCanvas,
  awaitingRoom,
  title,
  body,
  retry,
  onRetry,
}: {
  isStudyCanvas: boolean;
  awaitingRoom: boolean;
  title: string;
  body: string;
  retry: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="idea-board__empty" role="status">
      <StickyNoteIcon size={27} />
      {isStudyCanvas && !awaitingRoom ? (
        <h2>Opening your study canvas…</h2>
      ) : (
        <>
          <h2>{title}</h2>
          <p>{body}</p>
        </>
      )}
      {retry ? (
        <button tabIndex={0} type="button" onClick={onRetry}>
          Retry connection
        </button>
      ) : null}
    </div>
  );
}

/** Empty-board onboarding state and quick-start cards when the board is ready with zero items. */
export function IdeaBoardEmptyState({
  canEdit,
  isSolo,
  problemItemId,
  catalog,
  mode,
  emptyBoardCopy,
  catalogFor,
  onAddCatalogItem,
  onOpenLibrary,
  onAddNote,
  onOpenGallery,
}: {
  canEdit: boolean;
  isSolo: boolean;
  problemItemId?: string | undefined;
  catalog: Catalog;
  mode: BoardModeId;
  emptyBoardCopy: {
    title: string;
    description: string;
    action: 'problem' | 'layout' | 'note' | 'video';
  };
  catalogFor: (item: IdeaCatalogItem) => boolean;
  onAddCatalogItem: (item: IdeaCatalogItem) => void;
  onOpenLibrary: (tab: IdeaLibraryTab) => void;
  onAddNote: () => void;
  onOpenGallery: () => void;
}) {
  const runtime = useAppRuntime();
  return (
    <>
      {canEdit && !problemItemId ? (
        <IdeaBoardStarterCards mode={mode} allow={catalogFor} onAdd={onAddCatalogItem} />
      ) : null}
      <div className="idea-board__empty">
        <BookOpenTextIcon size={27} />
        {problemItemId && isSolo ? (
          isLiveCatalogReady(runtime) && !catalog.getItem(problemItemId) ? (
            <>
              <h2>No such problem</h2>
              <p>This link names a problem that is not in the catalog.</p>
            </>
          ) : (
            // Laid out as soon as the account copy has been read (useProblemCanvasSeed).
            <h2 role="status">Laying out the problem…</h2>
          )
        ) : canEdit ? (
          <>
            <h2>{emptyBoardCopy.title}</h2>
            <p>{emptyBoardCopy.description}</p>
            <button
              tabIndex={0}
              type="button"
              onClick={() =>
                emptyBoardCopy.action === 'problem'
                  ? onOpenLibrary('problem')
                  : emptyBoardCopy.action === 'video'
                    ? onAddCatalogItem(catalogItem('video-idea')!)
                    : emptyBoardCopy.action === 'note'
                      ? onAddNote()
                      : onOpenGallery()
              }
            >
              {emptyBoardCopy.action === 'problem' ? (
                <BookOpenTextIcon size={16} />
              ) : emptyBoardCopy.action === 'video' || emptyBoardCopy.action === 'note' ? (
                <StickyNoteIcon size={16} />
              ) : (
                <LayoutTemplateIcon size={16} />
              )}{' '}
              {emptyBoardCopy.action === 'problem'
                ? 'Import a problem'
                : emptyBoardCopy.action === 'video'
                  ? 'Add a video idea'
                  : emptyBoardCopy.action === 'note'
                    ? 'Add a note'
                    : 'Choose a layout'}
            </button>
          </>
        ) : (
          <>
            <h2>Nothing on this board yet</h2>
            <p>Cards appear here as soon as someone who can edit adds them.</p>
          </>
        )}
      </div>
    </>
  );
}

/** Floating prompt while choosing or chaining link targets on the stage. */
export function IdeaBoardConnectHint({
  pendingSource,
  connectMode,
  onClearPending,
  onDoneConnect,
}: {
  pendingSource: string | null;
  connectMode: boolean;
  onClearPending: () => void;
  onDoneConnect: () => void;
}) {
  if (pendingSource) {
    return (
      <div className="idea-board__connect-hint" role="status">
        <Link2Icon size={15} /> Choose another card to connect.{' '}
        <button tabIndex={0} type="button" onClick={onClearPending}>
          Cancel
        </button>
      </div>
    );
  }
  if (connectMode) {
    return (
      <div className="idea-board__connect-hint" role="status">
        <Link2Icon size={15} /> Connect mode — click a card to start a link.{' '}
        <button tabIndex={0} type="button" onClick={onDoneConnect}>
          Done
        </button>
      </div>
    );
  }
  return null;
}
