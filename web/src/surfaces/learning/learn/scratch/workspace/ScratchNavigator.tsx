import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  Columns2Icon,
  MoreHorizontalIcon,
  PinIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import {
  archiveScratch,
  deleteScratch,
  getMultiScratches,
  getRecoverableLegacyScratchCount,
  getVisitScratchNote,
  recoverLegacyScratches,
  reorderScratch,
  updateScratch,
  useColumnCount,
  useMultiScratchColumnIds,
  useMultiScratches,
  type ScratchItem,
} from '@/store/persistence/multiScratchStore';
import type { ScratchType } from '@/store/persistence/scratchTemplates';
import {
  SCRATCH_VIEW_KEYS,
  scratchViewId,
  type ScratchViewKey,
} from '@/store/persistence/scratchViews';
import { useWrittenNoteCount } from '@/store/persistence/notes';
import { DEFAULT_SCRATCH_NOTE_ID } from '../scratchNote';
import { useScratchRoomRows } from '../ScratchRoomsPanel';
import { SCRATCH_VIEW_META } from '../views/scratchViewMeta';
import { ScratchNewMenu } from './ScratchNewMenu';
import { ScratchTabContextMenu, type TabContextMenuPosition } from './ScratchTabContextMenu';
import { SCRATCH_TYPE_LABEL, ScratchTypeIcon } from './scratchTabs';
import {
  useScratchActions,
  useScratchFocusedPane,
  useScratchMarksState,
} from './scratchWorkspaceContext';

/** Archived pads leave every other filter and stay readable under Archived. */
type TypeFilter = 'all' | 'archived' | ScratchType;

const TYPE_ORDER: readonly ScratchType[] = ['markdown', 'code', 'whiteboard'];
const TYPE_FILTERS: readonly { key: TypeFilter; label: string; none: string }[] = [
  { key: 'all', label: 'All', none: 'No pads yet.' },
  { key: 'code', label: 'Code', none: 'No code pads yet.' },
  { key: 'whiteboard', label: 'Boards', none: 'No whiteboards yet.' },
  { key: 'markdown', label: 'Notes', none: 'No note pads yet.' },
];

function matchesQuery(scratch: ScratchItem, needle: string): boolean {
  if (!needle) return true;
  return (
    scratch.title.toLowerCase().includes(needle) ||
    scratch.type.includes(needle) ||
    scratch.tags.some((tag) => tag.toLowerCase().includes(needle)) ||
    Boolean(scratch.problemTitle?.toLowerCase().includes(needle)) ||
    Boolean(scratch.lesson?.lessonTitle?.toLowerCase().includes(needle))
  );
}

/** Roving focus across every row in the navigator, library and pads alike. */
function focusSiblingItem(from: HTMLElement, key: string): boolean {
  const root = from.closest('[data-scratch-nav]');
  if (!root) return false;
  const tabs = Array.from(root.querySelectorAll<HTMLElement>('[data-nav-item]'));
  const index = tabs.indexOf(from);
  if (index === -1 || tabs.length === 0) return false;
  const last = tabs.length - 1;
  const next =
    key === 'ArrowDown'
      ? index === last
        ? 0
        : index + 1
      : key === 'ArrowUp'
        ? index === 0
          ? last
          : index - 1
        : key === 'Home'
          ? 0
          : key === 'End'
            ? last
            : -1;
  if (next === -1) return false;
  tabs[next]?.focus();
  return true;
}

function PaneBadge({ pane }: { pane: number }) {
  return (
    <>
      <span
        className={`scratch-nav__pane scratch-nav__pane--${pane + 1}`}
        title={`In pane ${pane + 1}`}
        aria-hidden="true"
      >
        {pane + 1}
      </span>
      <span className="sr-only">, in pane {pane + 1}</span>
    </>
  );
}

function NavRow({
  domId,
  name,
  label,
  editor,
  icon,
  meta,
  pane,
  selected,
  multiPane,
  tabIndex,
  onOpen,
  onOpenToSide,
  onKeyDown,
  onContextMenu,
  onDoubleClick,
  actions,
  title,
}: {
  /** Unique per navigator: the page and the drawer can both be mounted. */
  domId: string;
  /** The plain name, for the row's action labels. */
  name: string;
  label: ReactNode;
  /** Replaces the tab while the learner renames it. */
  editor?: ReactNode | undefined;
  icon: ReactNode;
  meta?: ReactNode;
  pane: number;
  selected: boolean;
  multiPane: boolean;
  tabIndex: number;
  onOpen: () => void;
  onOpenToSide: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onContextMenu?: (event: React.MouseEvent) => void;
  onDoubleClick?: (() => void) | undefined;
  actions?: ReactNode;
  title?: string;
}) {
  return (
    <li
      className="scratch-nav__row"
      data-selected={selected ? 'true' : undefined}
      data-open={pane !== -1 ? 'true' : undefined}
      onContextMenu={onContextMenu}
    >
      {editor ? (
        <span className="scratch-nav__tab scratch-nav__tab--editing">
          {icon}
          {editor}
        </span>
      ) : (
        <button
          type="button"
          id={domId}
          data-nav-item
          aria-current={selected ? 'true' : undefined}
          tabIndex={tabIndex}
          className="scratch-nav__tab"
          title={title}
          onClick={onOpen}
          onDoubleClick={onDoubleClick}
          onKeyDown={(event) => {
            if (
              !event.altKey &&
              ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) &&
              focusSiblingItem(event.currentTarget, event.key)
            ) {
              event.preventDefault();
              return;
            }
            onKeyDown?.(event);
          }}
        >
          {icon}
          <span className="scratch-nav__label">{label}</span>
          {meta}
          {multiPane && pane !== -1 ? <PaneBadge pane={pane} /> : null}
        </button>
      )}
      {/* The row's own actions follow it in Tab order only while it is the
          roving row; elsewhere they stay one click away. */}
      <span className="scratch-nav__actions">
        <button
          type="button"
          className="scratch-nav__action"
          aria-label={`Open ${name} to the side`}
          title="Open to the side"
          tabIndex={tabIndex}
          onClick={onOpenToSide}
        >
          <Columns2Icon aria-hidden="true" />
        </button>
        {actions}
      </span>
    </li>
  );
}

/**
 * The workspace's switcher: every library view (bookmarks, tags, problem
 * notes, memory rooms, comments) and every pad (notes, code, whiteboards) in
 * one list. A click shows the tab in the pane the learner is working in; "open
 * to the side" puts it in a pane beside it.
 */
export function ScratchNavigator({
  id,
  syncHint,
  compact = false,
  onNavigate,
}: {
  id: string;
  /** Where the learner's work is kept, for the footer. */
  syncHint: string;
  /** The navigator slides over the panes and closes on every pick. */
  compact?: boolean;
  /** After a tab opens — the compact layout closes its overlay here. */
  onNavigate?: () => void;
}) {
  const { openTab, openTabToSide, showToast, openImport, setFocusedPane } = useScratchActions();
  const marks = useScratchMarksState();
  const focusedPane = useScratchFocusedPane();
  const scratches = useMultiScratches();
  const columnIds = useMultiScratchColumnIds();
  const columnCount = useColumnCount();
  const multiPane = columnCount > 1;
  const activePane = Math.min(focusedPane, columnIds.length - 1);
  const selectedId = columnIds[activePane] ?? columnIds[0] ?? '';

  // Gated rows wait for the config to settle instead of flashing in and out.
  const gate = useFeatureGate();
  const roomsEnabled = gate(['memory_rooms']);
  const commentsEnabled = gate(['orbit']);
  const roomCount = useScratchRoomRows().length;
  const noteCount = useWrittenNoteCount();

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    scratch: ScratchItem;
    position: TabContextMenuPosition;
    anchor: HTMLElement | null;
  } | null>(null);
  const [recoverableLegacyCount, setRecoverableLegacyCount] = useState(
    getRecoverableLegacyScratchCount,
  );
  const renameSettledRef = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const open = useCallback(
    (tabId: string) => {
      openTab(tabId);
      onNavigate?.();
    },
    [openTab, onNavigate],
  );
  const openToSide = useCallback(
    (tabId: string) => {
      openTabToSide(tabId);
      onNavigate?.();
    },
    [openTabToSide, onNavigate],
  );

  const views = SCRATCH_VIEW_KEYS.filter(
    (view) => (view !== 'rooms' || roomsEnabled) && (view !== 'comments' || commentsEnabled),
  );
  const viewCount: Record<ScratchViewKey, number | null> = {
    bookmarks: marks.savedTotal,
    tags: marks.tagTotal,
    notes: noteCount,
    rooms: roomCount,
    comments: null,
  };

  const needle = query.trim().toLowerCase();
  const typeCounts = useMemo(() => {
    const counts: Record<TypeFilter, number> = {
      all: 0,
      archived: 0,
      code: 0,
      whiteboard: 0,
      markdown: 0,
    };
    for (const scratch of scratches) {
      if (!matchesQuery(scratch, needle)) continue;
      if (scratch.archived) {
        counts.archived += 1;
        continue;
      }
      counts.all += 1;
      counts[scratch.type] += 1;
    }
    return counts;
  }, [scratches, needle]);
  // Pads borrow problem and lesson titles, so a misspelled title is the
  // likelier miss. Counted across every type: the type chips are a view, not
  // what the box found.
  const visible = useMemo(
    () =>
      scratches.filter(
        (scratch) =>
          Boolean(scratch.archived) === (typeFilter === 'archived') &&
          (typeFilter === 'all' || typeFilter === 'archived' || scratch.type === typeFilter) &&
          matchesQuery(scratch, needle),
      ),
    [scratches, typeFilter, needle],
  );
  // "All" groups by type so a kind of pad is one glance away; the groups keep
  // the learner's own order inside them.
  const groups = useMemo(
    () =>
      typeFilter === 'all'
        ? TYPE_ORDER.map((type) => ({
            type,
            items: visible.filter((scratch) => scratch.type === type),
          })).filter((group) => group.items.length > 0)
        : [{ type: typeFilter, items: visible }],
    [visible, typeFilter],
  );
  // Visible order, for roving focus and for the neighbour after a delete.
  const ordered = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  /** The pads a pad moves among: its own group, as listed. */
  const siblingsOf = (scratch: ScratchItem) =>
    groups.find((group) => group.items.some((item) => item.id === scratch.id))?.items ?? [];

  // One tab in the navigator takes Tab focus: the focused pane's, or the first
  // one listed while a filter hides it.
  const visibleTabIds = [...views.map(scratchViewId), ...ordered.map((scratch) => scratch.id)];
  const selectedDomId = `${id}-tab-${selectedId}`;
  // A pad opened from elsewhere (a problem page, a lesson) may sit below the fold.
  useEffect(() => {
    document.getElementById(selectedDomId)?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedDomId]);
  const rovingId = visibleTabIds.includes(selectedId) ? selectedId : visibleTabIds[0];
  const tabIndexFor = (tabId: string) => (tabId === rovingId ? 0 : -1);

  const tabDomId = (tabId: string) => `${id}-tab-${tabId}`;
  // After a rename or a delete the focused element is gone; keep the keyboard
  // in the list instead of dropping it on the page.
  const focusTabSoon = (tabId: string | undefined) => {
    if (!tabId) return;
    window.requestAnimationFrame(() => document.getElementById(tabDomId(tabId))?.focus());
  };

  const startRename = (scratchId: string) => {
    renameSettledRef.current = false;
    setEditingId(scratchId);
  };

  const endRename = (scratchId: string, refocus: boolean) => {
    setEditingId(null);
    if (refocus) focusTabSoon(scratchId);
  };

  const commitRename = (scratch: ScratchItem, value: string, refocus: boolean) => {
    if (renameSettledRef.current) return;
    renameSettledRef.current = true;
    const next = value.trim();
    if (next && next !== scratch.title) updateScratch(scratch.id, { title: next });
    endRename(scratch.id, refocus);
  };

  const movePad = (scratch: ScratchItem, direction: 'up' | 'down') => {
    const siblings = siblingsOf(scratch);
    const at = siblings.findIndex((item) => item.id === scratch.id);
    const neighbour = siblings[direction === 'up' ? at - 1 : at + 1];
    if (at === -1 || !neighbour) return false;
    const target = getMultiScratches().findIndex((item) => item.id === neighbour.id);
    // React moves the row's node, and a moved focused node drops focus.
    const moved = target !== -1 && reorderScratch(scratch.id, target);
    if (moved) focusTabSoon(scratch.id);
    return moved;
  };

  const toggleArchived = (scratch: ScratchItem) => {
    const at = ordered.findIndex((item) => item.id === scratch.id);
    const neighbour = ordered[at + 1] ?? ordered[at - 1];
    if (archiveScratch(scratch.id, !scratch.archived)) {
      showToast(scratch.archived ? `Restored “${scratch.title}”` : `Archived “${scratch.title}”`);
      focusTabSoon(neighbour?.id);
    }
  };
  const workingCount = scratches.filter((scratch) => !scratch.archived).length;

  const removePad = async (scratch: ScratchItem) => {
    if (
      (scratch.content.trim() || getVisitScratchNote(scratch.id).trim()) &&
      !(await requestConfirm({
        title: 'Delete scratch pad?',
        body: `Delete “${scratch.title}”? This cannot be undone.`,
        confirmLabel: 'Delete',
      }))
    ) {
      return;
    }
    const at = ordered.findIndex((item) => item.id === scratch.id);
    const neighbour = ordered[at + 1] ?? ordered[at - 1];
    if (deleteScratch(scratch.id)) focusTabSoon(neighbour?.id);
  };

  const openOptions = (
    scratch: ScratchItem,
    anchor: HTMLElement,
    at?: { x: number; y: number },
  ) => {
    const rect = anchor.getBoundingClientRect();
    setContextMenu({
      scratch,
      anchor,
      position: at ?? { x: rect.left, y: rect.bottom + 4 },
    });
  };

  const closeOptions = (refocus = false) => {
    const open = contextMenu;
    setContextMenu(null);
    if (!refocus || !open) return;
    // The row may be gone (deleted) — then its neighbour takes the focus.
    const stillListed = getMultiScratches().some((item) => item.id === open.scratch.id);
    if (stillListed) focusTabSoon(open.scratch.id);
    else {
      const at = ordered.findIndex((item) => item.id === open.scratch.id);
      focusTabSoon((ordered[at + 1] ?? ordered[at - 1])?.id);
    }
  };

  const handleRecoverLegacy = async () => {
    if (
      !(await requestConfirm({
        title: 'Recover older browser tabs?',
        body: 'These older tabs were saved for this browser without an account owner. Recover them into this account only if they are yours. The original browser copy will be kept.',
        confirmLabel: 'Recover tabs',
        tone: 'primary',
      }))
    )
      return;
    const result = recoverLegacyScratches();
    setRecoverableLegacyCount(getRecoverableLegacyScratchCount());
    if (result.importedCount > 0) showToast(`Recovered ${result.importedCount} previous tabs`);
    else showToast(result.errors[0] ?? 'No previous tabs were recovered');
  };

  return (
    <nav id={id} className="scratch-nav" aria-label="Scratch navigator" data-scratch-nav>
      <div className="scratch-nav__top">
        <label className="scratch-nav__search">
          <SearchIcon aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            aria-label="Filter scratches"
            placeholder="Filter pads"
            data-scratch-search="nav"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && query) {
                event.stopPropagation();
                setQuery('');
              }
            }}
          />
        </label>
        <ScratchNewMenu
          compact
          pane={focusedPane}
          onImport={openImport}
          onToast={showToast}
          onCreated={(createdId) => {
            setFocusedPane(focusedPane);
            setTypeFilter('all');
            setQuery('');
            if (onNavigate) onNavigate();
            else focusTabSoon(createdId);
          }}
        />
      </div>

      <div className="scratch-nav__scroll">
        <section className="scratch-nav__section" aria-labelledby={`${id}-library`}>
          <p className="scratch-nav__heading" id={`${id}-library`}>
            Library
          </p>
          <ul className="scratch-nav__list" aria-labelledby={`${id}-library`}>
            {views.map((view) => {
              const tabId = scratchViewId(view);
              const meta = SCRATCH_VIEW_META[view];
              const Icon = meta.icon;
              const count = viewCount[view];
              return (
                <NavRow
                  key={view}
                  domId={tabDomId(tabId)}
                  name={meta.label}
                  label={meta.label}
                  title={meta.hint}
                  icon={<Icon className="scratch-nav__icon scratch-ws__view-icon" aria-hidden />}
                  meta={
                    count !== null && count > 0 ? (
                      <span className="scratch-nav__count">{count}</span>
                    ) : null
                  }
                  pane={columnIds.indexOf(tabId)}
                  selected={tabId === selectedId}
                  multiPane={multiPane}
                  tabIndex={tabIndexFor(tabId)}
                  onOpen={() => open(tabId)}
                  onOpenToSide={() => openToSide(tabId)}
                />
              );
            })}
          </ul>
        </section>

        <section className="scratch-nav__section" aria-labelledby={`${id}-pads`}>
          <div className="scratch-nav__heading-row">
            <p className="scratch-nav__heading" id={`${id}-pads`}>
              Pads
            </p>
            <button
              tabIndex={0}
              type="button"
              className="scratch-nav__import"
              onClick={openImport}
              title="Import code from a coding site, GitHub, or the clipboard (⌘I)"
            >
              <SparklesIcon aria-hidden="true" />
              Import Code
            </button>
          </div>
          <div className="scratch-nav__types" role="group" aria-label="Show scratch types">
            {TYPE_FILTERS.map(({ key, label }) => (
              <button
                tabIndex={0}
                key={key}
                type="button"
                className="scratch-nav__type"
                aria-pressed={typeFilter === key}
                onClick={() => setTypeFilter(key)}
              >
                {label}
                <small>{typeCounts[key]}</small>
              </button>
            ))}
            {typeCounts.archived > 0 || typeFilter === 'archived' ? (
              <button
                tabIndex={0}
                type="button"
                className="scratch-nav__type"
                aria-pressed={typeFilter === 'archived'}
                onClick={() => setTypeFilter(typeFilter === 'archived' ? 'all' : 'archived')}
                data-testid="scratch-filter-archived"
              >
                Archived
                <small>{typeCounts.archived}</small>
              </button>
            ) : null}
          </div>

          {visible.length === 0 ? (
            <p className="scratch-nav__empty">
              {needle
                ? 'No pads match.'
                : typeFilter === 'archived'
                  ? 'No archived pads.'
                  : (TYPE_FILTERS.find((f) => f.key === typeFilter)?.none ?? 'No pads yet.')}
              {needle || typeFilter !== 'all' ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setTypeFilter('all');
                  }}
                >
                  Show all
                </button>
              ) : null}
            </p>
          ) : (
            groups.map((group) => {
              const groupId = `${id}-group-${group.type}`;
              return (
                <div key={group.type} className="scratch-nav__group">
                  {typeFilter === 'all' ? (
                    <p className="scratch-nav__subheading" id={groupId}>
                      {SCRATCH_TYPE_LABEL[group.type as ScratchType]}
                    </p>
                  ) : null}
                  <ul
                    className="scratch-nav__list"
                    {...(typeFilter === 'all'
                      ? { 'aria-labelledby': groupId }
                      : { 'aria-label': 'Scratches' })}
                  >
                    {group.items.map((scratch) => {
                      const pane = columnIds.indexOf(scratch.id);
                      const deletable =
                        scratches.length > 1 && scratch.id !== DEFAULT_SCRATCH_NOTE_ID;
                      // My Notes is the synced pad note; the last working pad stays.
                      const archivable =
                        scratch.id !== DEFAULT_SCRATCH_NOTE_ID &&
                        (scratch.archived || workingCount > 1);
                      const subtitle = scratch.lesson?.lessonTitle ?? scratch.problemTitle;
                      return (
                        <NavRow
                          key={scratch.id}
                          domId={tabDomId(scratch.id)}
                          title={
                            compact
                              ? scratch.title
                              : `${scratch.title} — double-click or F2 to rename, right-click for more`
                          }
                          icon={
                            <ScratchTypeIcon type={scratch.type} className="scratch-nav__icon" />
                          }
                          name={scratch.title}
                          editor={
                            editingId === scratch.id ? (
                              <input
                                type="text"
                                autoFocus
                                aria-label={`Rename ${scratch.title}`}
                                defaultValue={scratch.title}
                                className="scratch-nav__rename"
                                onKeyDown={(event) => {
                                  event.stopPropagation();
                                  if (event.key === 'Enter') {
                                    commitRename(scratch, event.currentTarget.value, true);
                                  } else if (event.key === 'Escape') {
                                    renameSettledRef.current = true;
                                    endRename(scratch.id, true);
                                  }
                                }}
                                onBlur={(event) =>
                                  commitRename(scratch, event.currentTarget.value, false)
                                }
                              />
                            ) : undefined
                          }
                          label={
                            <>
                              <span className="scratch-nav__name">{scratch.title}</span>
                              {subtitle && subtitle !== scratch.title ? (
                                <span className="scratch-nav__sub">{subtitle}</span>
                              ) : null}
                            </>
                          }
                          meta={
                            scratch.pinned ? (
                              <PinIcon className="scratch-nav__pin" aria-label="Pinned" />
                            ) : null
                          }
                          pane={pane}
                          selected={scratch.id === selectedId}
                          multiPane={multiPane}
                          tabIndex={tabIndexFor(scratch.id)}
                          onOpen={() => open(scratch.id)}
                          onOpenToSide={() => openToSide(scratch.id)}
                          // In the overlay the first click already closes the
                          // navigator; a second would land on the pane below.
                          onDoubleClick={compact ? undefined : () => startRename(scratch.id)}
                          onContextMenu={(event) => {
                            event.preventDefault();
                            openOptions(scratch, event.currentTarget as HTMLElement, {
                              x: event.clientX,
                              y: event.clientY,
                            });
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'F2') {
                              event.preventDefault();
                              startRename(scratch.id);
                            } else if (
                              event.key === 'ContextMenu' ||
                              (event.shiftKey && event.key === 'F10')
                            ) {
                              event.preventDefault();
                              openOptions(scratch, event.currentTarget);
                            } else if (
                              event.altKey &&
                              (event.key === 'ArrowUp' || event.key === 'ArrowDown')
                            ) {
                              event.preventDefault();
                              movePad(scratch, event.key === 'ArrowUp' ? 'up' : 'down');
                            }
                          }}
                          actions={
                            <>
                              <button
                                type="button"
                                className="scratch-nav__action"
                                aria-label={`Options for ${scratch.title}`}
                                aria-haspopup="menu"
                                aria-expanded={contextMenu?.scratch.id === scratch.id}
                                title="More"
                                tabIndex={tabIndexFor(scratch.id)}
                                onClick={(event) => {
                                  if (contextMenu?.scratch.id === scratch.id) closeOptions(false);
                                  else openOptions(scratch, event.currentTarget);
                                }}
                              >
                                <MoreHorizontalIcon aria-hidden="true" />
                              </button>
                              {archivable ? (
                                <button
                                  type="button"
                                  className="scratch-nav__action"
                                  aria-label={`${scratch.archived ? 'Restore' : 'Archive'} ${scratch.title}`}
                                  title={
                                    scratch.archived
                                      ? 'Restore from the archive'
                                      : 'Archive for reference'
                                  }
                                  tabIndex={tabIndexFor(scratch.id)}
                                  onClick={() => toggleArchived(scratch)}
                                  data-testid={`archive-scratch-${scratch.id}`}
                                >
                                  {scratch.archived ? (
                                    <ArchiveRestoreIcon aria-hidden="true" />
                                  ) : (
                                    <ArchiveIcon aria-hidden="true" />
                                  )}
                                </button>
                              ) : null}
                              {deletable ? (
                                <button
                                  type="button"
                                  className="scratch-nav__action scratch-nav__action--danger"
                                  aria-label={`Delete ${scratch.title}`}
                                  title="Delete scratch"
                                  tabIndex={tabIndexFor(scratch.id)}
                                  onClick={() => void removePad(scratch)}
                                >
                                  <XIcon aria-hidden="true" />
                                </button>
                              ) : null}
                            </>
                          }
                        />
                      );
                    })}
                  </ul>
                </div>
              );
            })
          )}
        </section>
      </div>

      <footer className="scratch-nav__foot">
        {recoverableLegacyCount > 0 ? (
          <button
            tabIndex={0}
            type="button"
            className="scratch-nav__recover"
            onClick={() => void handleRecoverLegacy()}
          >
            Recover {recoverableLegacyCount} previous tab{recoverableLegacyCount === 1 ? '' : 's'}
          </button>
        ) : null}
        <p className="scratch-nav__sync">
          <span className="scratch-nav__sync-dot" aria-hidden="true" />
          {syncHint}
        </p>
      </footer>

      {contextMenu ? (
        <ScratchTabContextMenu
          scratch={contextMenu.scratch}
          position={contextMenu.position}
          anchor={contextMenu.anchor}
          totalTabs={scratches.length}
          isFirst={siblingsOf(contextMenu.scratch)[0]?.id === contextMenu.scratch.id}
          isLast={siblingsOf(contextMenu.scratch).slice(-1)[0]?.id === contextMenu.scratch.id}
          targetPane={focusedPane}
          onMove={(direction) => movePad(contextMenu.scratch, direction)}
          onOpenedInPane={setFocusedPane}
          onClose={closeOptions}
          onStartRename={startRename}
          onShowToast={showToast}
          onToggleArchived={() => toggleArchived(contextMenu.scratch)}
        />
      ) : null}
    </nav>
  );
}
