import { useRef, type RefObject } from 'react';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  FolderOpenIcon,
  Loader2Icon,
  SaveIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { EmptyState } from '@linearbits/design/ui/feedback';
import { ProLockGlyph, PRO_LOCK_SR_SUFFIX } from '@linearbits/design/components/ProLockBadge';
import { cn } from '@/lib/utils/cn';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { chromeText } from '@/shell/chromeUi';
import type { SavedCanvasSummary } from './sync/canvasStore';

/** The server keeps 200 characters of a title (canvas maxCanvasTitleRunes). */
const MAX_CANVAS_TITLE_CHARS = 200;

// Arm and confirm are the same button in the same spot, so a plain double click
// on the trash icon would otherwise delete the row in a single gesture. Ignore
// confirms that land inside the browser's double-click window.
const ARM_DEAD_TIME_MS = 350;
const ROW_ACTION =
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg border px-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50';

export interface SavedCanvasOpenTarget {
  id: string;
  title: string;
  /** `updatedAt` as the server last sent it; '' when unknown (no version check). */
  updatedAt: string;
  /** The board it was opened or saved from. */
  boardKey: string | undefined;
}

export function SavedCanvasSaveSection({
  title,
  onTitleChange,
  onSave,
  disabled,
  busy,
  saveLocked,
  openCanvas,
  onResetTarget,
}: {
  title: string;
  onTitleChange: (title: string) => void;
  onSave: () => void;
  disabled: boolean;
  busy: boolean;
  saveLocked: boolean;
  openCanvas: SavedCanvasOpenTarget | null;
  onResetTarget: () => void;
}) {
  return (
    <div className="saved-canvases__create flex flex-col gap-2">
      <span className={cn('saved-canvases__label text-ink3', chromeText.xs)}>
        Save current canvas
      </span>
      <div className="saved-canvases__create-row flex items-center gap-2">
        <input
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing || disabled) return;
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) onSave();
          }}
          maxLength={MAX_CANVAS_TITLE_CHARS}
          aria-label="Canvas title"
          placeholder="Untitled canvas"
          disabled={disabled}
          className={cn(
            'min-h-9 min-w-0 flex-1 rounded-md border border-edge bg-panel px-2 py-1.5 text-ink focus-visible:outline-accent pointer-coarse:min-h-11 pointer-coarse:text-base',
            'saved-canvases__input',
            chromeText.sm,
          )}
        />
        <Tooltip label="Save current canvas">
          <button
            tabIndex={disabled ? -1 : 0}
            type="button"
            onClick={onSave}
            disabled={disabled}
            aria-label={`Save current canvas${saveLocked ? PRO_LOCK_SR_SUFFIX : ''}`}
            aria-keyshortcuts="Enter"
            className="saved-canvases__save flex min-h-9 items-center gap-1 rounded-md bg-accent px-2 py-1.5 text-[var(--accent-contrast)] disabled:opacity-50 pointer-coarse:min-h-11"
          >
            {busy ? (
              <Loader2Icon className="h-3 w-3 animate-spin" />
            ) : (
              <ProLockGlyph locked={saveLocked}>
                <SaveIcon className="h-3 w-3" />
              </ProLockGlyph>
            )}
            <span className={chromeText.sm}>Save</span>
          </button>
        </Tooltip>
      </div>
      {openCanvas ? (
        <div
          className={cn('saved-canvases__target flex items-center gap-2 text-ink3', chromeText.xs)}
        >
          <span className="min-w-0 flex-1 truncate">{`Save updates “${openCanvas.title}”`}</span>
          <button
            tabIndex={busy ? -1 : 0}
            type="button"
            disabled={busy}
            onClick={onResetTarget}
            className="shrink-0 rounded border border-edge px-1.5 py-0.5 text-ink2 hover:bg-panel disabled:opacity-50"
          >
            Save as new
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function SavedCanvasSort({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <select
      aria-label="Sort loaded canvases"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        'min-h-8 rounded-md border border-edge bg-panel px-2 text-ink2 focus-visible:outline-accent pointer-coarse:min-h-11',
        chromeText.xs,
      )}
    >
      <option value="recent">Newest first</option>
      <option value="oldest">Oldest first</option>
      <option value="title">Title A–Z</option>
    </select>
  );
}

export function SavedCanvasSearch({
  inputRef,
  query,
  onChange,
  onClear,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  onChange: (query: string) => void;
  onClear: () => void;
}) {
  return (
    <div className="flex min-h-9 min-w-0 items-center gap-1.5 rounded-md border border-edge bg-panel px-2 text-ink2 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 pointer-coarse:min-h-11">
      <SearchIcon aria-hidden className="size-3.5 shrink-0" />
      <input
        ref={inputRef}
        value={query}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !query || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.stopPropagation();
          onClear();
        }}
        type="search"
        placeholder="Search by title"
        aria-label="Search loaded canvases"
        className="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none pointer-coarse:text-base [&::-webkit-search-cancel-button]:hidden"
      />
      {query ? (
        <button
          tabIndex={0}
          type="button"
          aria-label="Clear canvas search"
          className="grid size-8 place-items-center rounded-md hover:bg-panel2 focus-visible:outline-accent pointer-coarse:size-11"
          onClick={onClear}
        >
          <XIcon aria-hidden className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

export function SavedCanvasEmpty({
  searching,
  hasMore,
  archived,
  loaded,
  onClear,
}: {
  searching: boolean;
  hasMore: boolean;
  archived: boolean;
  loaded: number;
  onClear: () => void;
}) {
  let title: string;
  if (searching) {
    title = hasMore
      ? 'No matching titles on the pages loaded so far.'
      : archived
        ? 'No matching archived titles.'
        : 'No matching canvas titles.';
  } else if (hasMore) {
    title = archived
      ? 'No archived canvases on the pages loaded so far.'
      : 'Every canvas loaded so far is archived.';
  } else if (archived) {
    title = 'No archived canvases.';
  } else {
    title =
      loaded > 0
        ? 'Every saved canvas is archived.'
        : 'No saved canvases yet. Save your current canvas to reopen it here.';
  }
  return (
    <div className="saved-canvases__empty rounded-lg border border-dashed border-edge/70 bg-panel2/30">
      <EmptyState illustration="empty-board" layout="inline" title={title} />
      {searching ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onClear}
          className="min-h-11 w-full px-2 text-xs font-medium text-ink2 hover:text-ink hover:underline"
        >
          Show all titles
        </button>
      ) : null}
    </div>
  );
}

export function SavedCanvasRow({
  canvas,
  current,
  canOpen,
  pending,
  confirmArmed,
  onArmConfirm,
  onDisarmConfirm,
  onOpen,
  onToggleArchive,
  onDelete,
}: {
  canvas: SavedCanvasSummary;
  current: boolean;
  canOpen: boolean;
  pending: boolean;
  confirmArmed: boolean;
  onArmConfirm: () => void;
  onDisarmConfirm: () => void;
  onOpen: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
}) {
  const armedAtRef = useRef(0);

  return (
    <div
      role="group"
      aria-label={canvas.title}
      aria-current={current ? 'true' : undefined}
      className="saved-canvases__item flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-edge bg-panel px-2 py-1.5 focus-within:border-accent/60 aria-current:border-accent"
    >
      <div className="min-w-0 flex-1 basis-24">
        <div
          className={cn(
            'saved-canvases__item-title line-clamp-2 break-words text-ink',
            chromeText.sm,
          )}
          title={canvas.title}
        >
          {canvas.title}
        </div>
        {current ? (
          <span className={cn('me-2 font-semibold text-accent', chromeText.xs)}>Open now</span>
        ) : null}
        {canvas.updatedAt ? (
          <time
            dateTime={canvas.updatedAt}
            title={new Date(canvas.updatedAt).toLocaleString()}
            className={cn('saved-canvases__item-time tabular-nums text-ink3', chromeText.xs)}
          >
            {relativeTime(canvas.updatedAt)}
          </time>
        ) : null}
      </div>
      <div className="ms-auto flex max-w-full flex-wrap justify-end gap-1">
        <button
          tabIndex={!canOpen || pending ? -1 : 0}
          type="button"
          onClick={onOpen}
          disabled={!canOpen || pending}
          className={cn('saved-canvases__open border-edge text-ink2 hover:bg-panel2', ROW_ACTION)}
        >
          <FolderOpenIcon className="size-5" aria-hidden="true" />
          <span className={chromeText.xs}>Open</span>
        </button>
        <Tooltip label={canvas.archivedAt ? 'Restore from the archive' : 'Archive for reference'}>
          <button
            tabIndex={pending ? -1 : 0}
            type="button"
            onClick={onToggleArchive}
            disabled={pending}
            aria-label={`${canvas.archivedAt ? 'Restore' : 'Archive'} ${canvas.title}`}
            data-testid={`saved-canvases-archive-${canvas.id}`}
            className={cn(
              'saved-canvases__archive border-edge text-ink2 hover:bg-panel2',
              ROW_ACTION,
            )}
          >
            {canvas.archivedAt ? (
              <ArchiveRestoreIcon className="size-5" aria-hidden="true" />
            ) : (
              <ArchiveIcon className="size-5" aria-hidden="true" />
            )}
          </button>
        </Tooltip>
        <Tooltip
          // Past tense read as though the canvas was already gone.
          label={confirmArmed ? 'Click again to delete for good' : 'Delete canvas'}
        >
          <button
            tabIndex={pending ? -1 : 0}
            type="button"
            onClick={(event) => {
              if (!confirmArmed) {
                armedAtRef.current = Date.now();
                onArmConfirm();
                return;
              }
              if (event.detail > 1 || Date.now() - armedAtRef.current < ARM_DEAD_TIME_MS) return;
              onDelete();
            }}
            onBlur={onDisarmConfirm}
            disabled={pending}
            aria-label={confirmArmed ? `Confirm delete ${canvas.title}` : 'Delete canvas'}
            className={cn(
              'saved-canvases__delete',
              ROW_ACTION,
              confirmArmed
                ? 'saved-canvases__delete--armed border-bad/40 text-bad hover:bg-bad/10'
                : 'border-edge text-ink2 hover:bg-panel2',
            )}
          >
            <Trash2Icon className="size-5" aria-hidden="true" />
            {confirmArmed ? <span className={chromeText.xs}>Confirm</span> : null}
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
