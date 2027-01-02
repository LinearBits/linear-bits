import { chordHint, isImeComposing } from '@/lib/utils/keyboard';
import { countLabel } from '@/lib/utils/plural';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@linearbits/shared/ui/toast';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { SearchIcon, SparklesIcon } from 'lucide-react';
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
import {
  SCRATCH_VIEW_KEYS,
  scratchViewId,
  type ScratchViewKey,
} from '@/store/persistence/scratchViews';
import { useWrittenNoteCount } from '@/store/persistence/notes';
import { useStarStories } from '@/store/persistence/starStories';
import { useScratchRoomRows } from '../ScratchRoomsPanel';
import { SCRATCH_VIEW_META } from '../views/scratchViewMeta';
import { ScratchNewMenu } from './ScratchNewMenu';
import { ScratchTabContextMenu, type TabContextMenuPosition } from './ScratchTabContextMenu';
import {
  useScratchActions,
  useScratchFocusedPane,
  useScratchMarksState,
} from './scratchWorkspaceContext';
import { NavRow, TYPE_FILTERS, TYPE_ORDER, matchesQuery, type TypeFilter } from './ScratchNavRow';
import { ScratchNavPadGroups } from './ScratchNavPadGroups';

const SaveScratchPad = lazy(() =>
  import('../templates/SaveScratchTemplate').then((module) => ({ default: module.SaveScratchPad })),
);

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
  const toast = useToast();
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
  const storyCount = useStarStories().length;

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
  const [templatePad, setTemplatePad] = useState<ScratchItem | null>(null);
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
    stories: storyCount,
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
  const ordered = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const siblingsOf = (scratch: ScratchItem) =>
    groups.find((group) => group.items.some((item) => item.id === scratch.id))?.items ?? [];

  const visibleTabIds = [...views.map(scratchViewId), ...ordered.map((scratch) => scratch.id)];
  const selectedDomId = `${id}-tab-${selectedId}`;
  useEffect(() => {
    document.getElementById(selectedDomId)?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedDomId]);
  const rovingId = visibleTabIds.includes(selectedId) ? selectedId : visibleTabIds[0];
  const tabIndexFor = (tabId: string) => (tabId === rovingId ? 0 : -1);

  const tabDomId = (tabId: string) => `${id}-tab-${tabId}`;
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
    const openMenu = contextMenu;
    setContextMenu(null);
    if (!refocus || !openMenu) return;
    const stillListed = getMultiScratches().some((item) => item.id === openMenu.scratch.id);
    if (stillListed) focusTabSoon(openMenu.scratch.id);
    else {
      const at = ordered.findIndex((item) => item.id === openMenu.scratch.id);
      focusTabSoon((ordered[at + 1] ?? ordered[at - 1])?.id);
    }
  };

  const saveAsTemplate = async (pad: ScratchItem) => {
    try {
      const { scratchTemplateProblem } = await import('../templates/scratchTemplateModel');
      const problem = scratchTemplateProblem(pad);
      if (problem) {
        toast.push(problem, 'bad');
        return;
      }
      // The closing menu gives focus back to the row on this frame; the dialog returns it there.
      window.requestAnimationFrame(() => setTemplatePad(pad));
    } catch {
      toast.push('Could not open the template dialog. Check your connection and try again.', 'bad');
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
    if (result.importedCount > 0)
      showToast(`Recovered ${countLabel(result.importedCount, 'previous tab')}`);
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
            title="Search by title, language, tag or topic. Enter opens the first match. Shift+Enter opens it beside this pane."
            data-scratch-search="nav"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (isImeComposing(event)) return;
              if (event.key === 'Enter' && needle && ordered[0]) {
                event.preventDefault();
                event.stopPropagation();
                if (event.shiftKey) openToSide(ordered[0].id);
                else open(ordered[0].id);
              }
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
              title={`Import code from a coding site, GitHub, or the clipboard (${chordHint('⌘I')})`}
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
            <ScratchNavPadGroups
              id={id}
              compact={compact}
              typeFilter={typeFilter}
              groups={groups}
              totalScratches={scratches.length}
              workingCount={workingCount}
              columnIds={columnIds}
              selectedId={selectedId}
              multiPane={multiPane}
              editingId={editingId}
              renameSettledRef={renameSettledRef}
              contextMenuScratchId={contextMenu?.scratch.id}
              tabDomId={tabDomId}
              tabIndexFor={tabIndexFor}
              onOpen={open}
              onOpenToSide={openToSide}
              onStartRename={startRename}
              onEndRename={endRename}
              onCommitRename={commitRename}
              onMovePad={movePad}
              onOpenOptions={openOptions}
              onCloseOptions={closeOptions}
              onToggleArchived={toggleArchived}
              onRemovePad={(scratch) => void removePad(scratch)}
            />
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
          onSaveTemplate={(pad) => void saveAsTemplate(pad)}
        />
      ) : null}
      {templatePad ? (
        <Suspense fallback={null}>
          <SaveScratchPad
            pad={templatePad}
            onSaved={(title) => showToast(`Saved “${title}” to your templates`)}
            onClose={() => setTemplatePad(null)}
          />
        </Suspense>
      ) : null}
    </nav>
  );
}
