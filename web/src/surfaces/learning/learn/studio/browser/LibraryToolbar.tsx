import { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowDownNarrowWide,
  ArrowUpNarrowWide,
  ArrowUpDown,
  Eye,
  EyeOff,
  Keyboard,
  ListTree,
  Rows2,
  Rows3,
  Shuffle,
  Sparkles,
  Table2,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { canOpenAdminConsole } from '@/lib/adminAccess';
import { getAdminUrl } from '@/lib/adminUrl';
import { useAuthOptional } from '@/platform/session/authContext';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import type {
  GalleryDensity,
  GalleryViewMode,
  LibrarySort,
} from '@/store/study/studioGalleryPrefs';
import { LIBRARY_SORT_KEYS, type LibrarySortKey } from '@/store/study/studioLibraryRows';
import { LIBRARY_SHORTCUTS } from '@/hooks/useLibraryKeyboard';

function ShortcutLegend() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      // Escape that something else already handled (the search box clearing
      // itself) is not ours, and focus only comes back if it was in here.
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const hadFocus = rootRef.current?.contains(document.activeElement) ?? false;
      setOpen(false);
      if (hadFocus) rootRef.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="studio-library-keys" ref={rootRef}>
      <button
        type="button"
        className="studio-library-tools__btn studio-library-tools__btn--icon"
        aria-label="Keyboard shortcuts"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <Keyboard className="h-3.5 w-3.5" aria-hidden />
      </button>
      {open ? (
        <div id={panelId} className="studio-library-keys__panel" data-testid="library-shortcuts">
          <p className="studio-library-keys__title">Keyboard</p>
          <dl className="studio-library-keys__list">
            {LIBRARY_SHORTCUTS.map((shortcut) => (
              <div key={shortcut.label} className="studio-library-keys__row">
                <dt>
                  {shortcut.keys.map((key) => (
                    <kbd key={key}>{key}</kbd>
                  ))}
                </dt>
                <dd>{shortcut.label}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </div>
  );
}

/** Menu names for every library order; the table's column headers sort too. */
const LIBRARY_SORT_LABEL: Readonly<Record<LibrarySortKey, string>> = {
  default: 'Recommended',
  path: 'Course path',
  free: 'Open first',
  asked: 'Most asked',
  title: 'Title',
  difficulty: 'Difficulty',
  status: 'Status',
  topic: 'Topic',
  game: 'Game progress',
};

function LibrarySortMenu({
  sort,
  onSortChange,
  showGames,
  compact,
}: {
  sort: LibrarySort;
  onSortChange: (sort: LibrarySort) => void;
  showGames: boolean;
  compact: boolean;
}) {
  const keys = LIBRARY_SORT_KEYS.filter((key) => key !== 'game' || showGames);
  const descending = sort.dir === 'desc';
  const DirIcon = descending ? ArrowDownNarrowWide : ArrowUpNarrowWide;
  return (
    <div className="studio-library-sort">
      <label className="studio-library-tools__btn studio-library-sort__field">
        <ArrowUpDown className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {compact ? null : <span className="studio-library-sort__label">Sort</span>}
        <select
          className="studio-library-sort__select"
          aria-label="Sort library"
          value={sort.key}
          onChange={(event) =>
            onSortChange({ key: event.target.value as LibrarySortKey, dir: 'asc' })
          }
        >
          {keys.map((key) => (
            <option key={key} value={key}>
              {LIBRARY_SORT_LABEL[key]}
            </option>
          ))}
        </select>
      </label>
      <Tooltip
        label={descending ? 'Reversed — click for normal order' : 'Reverse this order'}
        side="left"
      >
        <button
          type="button"
          className="studio-library-tools__btn studio-library-tools__btn--icon"
          aria-label="Reverse sort order"
          aria-pressed={descending}
          onClick={() => onSortChange({ key: sort.key, dir: descending ? 'asc' : 'desc' })}
        >
          <DirIcon className="h-3.5 w-3.5" aria-hidden />
        </button>
      </Tooltip>
    </div>
  );
}

/** Actions beside the result count: sort, a random pick, row density, and the key map. */
export function LibraryToolbar({
  canPick,
  onPick,
  pickNoun,
  density,
  onDensityChange,
  viewMode = 'flat',
  onViewModeChange,
  blindMode = false,
  onBlindModeChange,
  compact,
  activeCategoryId,
  sort,
  onSortChange,
  showGames = false,
}: {
  canPick: boolean;
  onPick: () => void;
  /** What a pick opens, singular: "problem", "lesson"… */
  pickNoun: string;
  density: GalleryDensity;
  onDensityChange: (density: GalleryDensity) => void;
  viewMode?: GalleryViewMode;
  onViewModeChange?: (mode: GalleryViewMode) => void;
  blindMode?: boolean;
  onBlindModeChange?: (blind: boolean) => void;
  /** Phone layout: icon-only, no key map. */
  compact: boolean;
  activeCategoryId?: string | null | undefined;
  sort?: LibrarySort;
  onSortChange?: (sort: LibrarySort) => void;
  showGames?: boolean;
}) {
  const comfortable = density === 'comfortable';
  const DensityIcon = comfortable ? Rows2 : Rows3;
  const grouped = viewMode === 'grouped';
  const auth = useAuthOptional();
  const isAdmin = canOpenAdminConsole(auth?.profile ?? null);

  return (
    <div
      className="studio-library-tools"
      role="group"
      aria-label="Library controls"
      {...tourAnchor(TOUR_ANCHORS.libraryTools)}
    >
      {sort && onSortChange ? (
        <LibrarySortMenu
          sort={sort}
          onSortChange={onSortChange}
          showGames={showGames}
          compact={compact}
        />
      ) : null}
      <Tooltip label={`Open a random unsolved ${pickNoun} from these results (r)`} side="left">
        <button
          type="button"
          className={cn('studio-library-tools__btn', compact && 'studio-library-tools__btn--icon')}
          onClick={onPick}
          disabled={!canPick}
          aria-label={compact ? `Pick a random ${pickNoun}` : undefined}
        >
          <Shuffle className="h-3.5 w-3.5" aria-hidden />
          {compact ? null : <span>Pick one</span>}
        </button>
      </Tooltip>
      {isAdmin ? (
        <Tooltip label="Glimpse memory rooms grid for this category (Admin)" side="left">
          <a
            href={getAdminUrl(
              `memory-rooms/grid/${encodeURIComponent(activeCategoryId || 'arrays')}`,
            )}
            className={cn(
              'studio-library-tools__btn',
              compact && 'studio-library-tools__btn--icon',
            )}
            aria-label={compact ? 'Memory rooms grid' : undefined}
            data-testid="admin-memory-rooms-grid-btn"
          >
            <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden />
            {compact ? null : <span>Memory Rooms</span>}
          </a>
        </Tooltip>
      ) : null}
      {onViewModeChange ? (
        <Tooltip
          label={grouped ? 'Switch to flat table view' : 'Group by topic with progress bars'}
          side="left"
        >
          <button
            type="button"
            className={cn(
              'studio-library-tools__btn',
              compact && 'studio-library-tools__btn--icon',
              grouped && 'border-accent/50 bg-accent/10 text-ink',
            )}
            aria-label={grouped ? 'Switch to flat table view' : 'Group problems by topic'}
            aria-pressed={grouped}
            data-testid="library-view-mode-toggle"
            onClick={() => onViewModeChange(grouped ? 'flat' : 'grouped')}
          >
            {grouped ? (
              <Table2 className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <ListTree className="h-3.5 w-3.5" aria-hidden />
            )}
            {compact ? null : <span>{grouped ? 'Table' : 'By topic'}</span>}
          </button>
        </Tooltip>
      ) : null}
      {onBlindModeChange ? (
        <Tooltip
          label={
            blindMode
              ? 'Blind mode on — click to reveal difficulty and topic tags'
              : 'Blind mode — hide difficulty and topic tags for realistic interview prep'
          }
          side="left"
        >
          <button
            type="button"
            className={cn(
              'studio-library-tools__btn',
              compact && 'studio-library-tools__btn--icon',
              blindMode && 'border-amber-500/50 bg-amber-500/12 text-amber-600 dark:text-amber-400',
            )}
            aria-label="Hide difficulty and tags (Blind mode)"
            aria-pressed={blindMode}
            data-testid="library-blind-mode-toggle"
            onClick={() => onBlindModeChange(!blindMode)}
          >
            {blindMode ? (
              <EyeOff className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden />
            )}
            {compact ? null : <span>{blindMode ? 'Blind on' : 'Blind'}</span>}
          </button>
        </Tooltip>
      ) : null}
      <Tooltip label={comfortable ? 'Hide summaries' : 'Show summaries under titles'} side="left">
        <button
          type="button"
          className="studio-library-tools__btn studio-library-tools__btn--icon"
          aria-label="Show summaries under titles"
          aria-pressed={comfortable}
          onClick={() => onDensityChange(comfortable ? 'compact' : 'comfortable')}
        >
          <DensityIcon className="h-3.5 w-3.5" aria-hidden />
        </button>
      </Tooltip>
      {compact ? null : <ShortcutLegend />}
    </div>
  );
}
