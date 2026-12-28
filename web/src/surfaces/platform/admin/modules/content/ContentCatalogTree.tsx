import {
  ArchiveIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  BookOpenIcon,
  ChevronRightIcon,
  HelpCircleIcon,
  PlusIcon,
} from 'lucide-react';
import { memo, useMemo, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type {
  ApiContentCourse,
  ApiContentItem,
  ApiContentTopic,
} from '@linearbits/shared/api/types';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import type { ContentSelection } from './contentSelection';

const VIRTUALIZE_CATALOG_AT = 80;

type ContentCatalogTreeProps = {
  loading: boolean;
  /** Set when the catalog pull failed — an empty tree then means "unknown", not "none". */
  error: string | null;
  courses: ApiContentCourse[];
  query: string;
  onClearQuery: () => void;
  expanded: Record<string, boolean>;
  onToggleExpanded: (id: string) => void;
  selection: ContentSelection;
  saving: boolean;
  canCreate: boolean;
  canEdit: boolean;
  onSelectCourse: (course: ApiContentCourse) => void;
  onSelectTopic: (course: ApiContentCourse, topic: ApiContentTopic) => void;
  onSelectItem: (
    course: ApiContentCourse,
    topic: ApiContentTopic | null,
    item: ApiContentItem,
  ) => void;
  onAddTopic: (course: ApiContentCourse) => void;
  onAddItem: (course: ApiContentCourse, topic: ApiContentTopic) => void;
  onMoveItem: (
    course: ApiContentCourse,
    topic: ApiContentTopic,
    item: ApiContentItem,
    delta: -1 | 1,
  ) => void;
};

type CatalogRow =
  | { key: string; kind: 'course'; course: ApiContentCourse }
  | { key: string; kind: 'topic'; course: ApiContentCourse; topic: ApiContentTopic }
  | {
      key: string;
      kind: 'item';
      course: ApiContentCourse;
      topic: ApiContentTopic | null;
      item: ApiContentItem;
      itemIndex: number;
      itemCount: number;
    };

/**
 * Rows the tree should render. A non-empty `query` replaces manual expansion:
 * every branch that matches — or holds a match — is emitted regardless of the
 * persisted `expanded` map, so a hit is never hidden behind a collapsed row.
 * Clearing the query restores manual expansion untouched.
 */
export function flattenVisibleCatalogRows(
  courses: ApiContentCourse[],
  expanded: Record<string, boolean>,
  query = '',
): CatalogRow[] {
  const needle = query.trim().toLowerCase();
  const hit = (...values: Array<string | undefined>) =>
    values.some((value) => (value ?? '').toLowerCase().includes(needle));
  const rows: CatalogRow[] = [];
  for (const course of courses) {
    const courseHit = hit(course.title, course.id);
    const branches = (course.topics ?? [])
      .map((topic) => {
        const items = topic.items ?? [];
        const topicHit = courseHit || hit(topic.title, topic.id);
        return {
          topic,
          items,
          visible: topicHit ? items : items.filter((item) => hit(item.title, item.id)),
          topicHit,
        };
      })
      .filter((branch) => branch.topicHit || branch.visible.length > 0);
    const unplaced = (course.unplacedItems ?? []).filter(
      (item) => courseHit || hit(item.title, item.id),
    );
    if (needle && !courseHit && branches.length === 0 && unplaced.length === 0) continue;
    rows.push({ key: `course:${course.id}`, kind: 'course', course });
    if (!needle && !expanded[course.id]) continue;
    for (const branch of branches) {
      rows.push({ key: `topic:${branch.topic.id}`, kind: 'topic', course, topic: branch.topic });
      if (!needle && !expanded[branch.topic.id]) continue;
      // Indexed against the whole topic so the move controls stay correct
      // while a search is narrowing what is on screen.
      const visibleSet = branch.topicHit ? null : new Set(branch.visible);
      branch.items.forEach((item, itemIndex) => {
        if (visibleSet && !visibleSet.has(item)) return;
        rows.push({
          key: `item:${item.id}`,
          kind: 'item',
          course,
          topic: branch.topic,
          item,
          itemIndex,
          itemCount: branch.items.length,
        });
      });
    }
    for (const item of unplaced) {
      rows.push({
        key: `item:${item.id}`,
        kind: 'item',
        course,
        topic: null,
        item,
        itemIndex: 0,
        itemCount: 1,
      });
    }
  }
  return rows;
}

/**
 * Course → topic → item navigator for the content workbench. Purely
 * presentational: every mutation is handed back to ContentModule, which owns
 * the catalog state and the unsaved-changes guard.
 */
function ContentCatalogTreeView({
  loading,
  error,
  courses,
  query,
  onClearQuery,
  expanded,
  onToggleExpanded,
  selection,
  saving,
  canCreate,
  canEdit,
  onSelectCourse,
  onSelectTopic,
  onSelectItem,
  onAddTopic,
  onAddItem,
  onMoveItem,
}: ContentCatalogTreeProps) {
  const rows = useMemo(
    () => flattenVisibleCatalogRows(courses, expanded, query),
    [courses, expanded, query],
  );
  const rowViewProps = {
    expanded,
    onToggleExpanded,
    selection,
    saving,
    canCreate,
    canEdit,
    onSelectCourse,
    onSelectTopic,
    onSelectItem,
    onAddTopic,
    onAddItem,
    onMoveItem,
  };

  // Only the first pull blanks the column. A reload after a save or move keeps
  // the tree (and its scroll position) on screen and still clickable.
  if (loading && courses.length === 0) {
    return (
      <aside className="min-h-0 overflow-y-auto border-e border-edge bg-[color:color-mix(in_srgb,var(--surface)_40%,transparent)] p-2">
        <div className="p-2">
          <LoadingLine>Loading catalog…</LoadingLine>
        </div>
      </aside>
    );
  }

  if (rows.length >= VIRTUALIZE_CATALOG_AT) {
    return (
      <VirtualizedCatalogTree
        rows={rows}
        loading={loading}
        error={error}
        courses={courses}
        query={query}
        onClearQuery={onClearQuery}
        {...rowViewProps}
      />
    );
  }

  return (
    <aside className="min-h-0 overflow-y-auto border-e border-edge bg-[color:color-mix(in_srgb,var(--surface)_40%,transparent)] p-2">
      {loading ? <CatalogRefreshing /> : null}
      {rows.length === 0 ? (
        <CatalogEmptyState {...{ error, query, onClearQuery, canCreate }} />
      ) : null}
      <div role="tree" aria-label="Content catalog" className="space-y-0.5">
        {rows.map((row) => (
          <CatalogRowView key={row.key} row={row} {...rowViewProps} />
        ))}
      </div>
    </aside>
  );
}

// Editor keystrokes re-render ContentModule; every prop here is stable across them.
export const ContentCatalogTree = memo(ContentCatalogTreeView);

type CatalogRowViewProps = Omit<
  ContentCatalogTreeProps,
  'loading' | 'error' | 'courses' | 'query' | 'onClearQuery'
> & {
  row: CatalogRow;
};

/**
 * Why the tree has nothing in it. A failed pull also leaves `courses` empty, and
 * inviting the operator to "start a course" during an outage is how a duplicate
 * of an existing course gets authored.
 */
function CatalogEmptyState({
  error,
  query,
  onClearQuery,
  canCreate,
}: Pick<ContentCatalogTreeProps, 'error' | 'query' | 'onClearQuery' | 'canCreate'>) {
  if (error) {
    return (
      <p className="p-2 text-xs text-ink3">
        Catalog unavailable — nothing was loaded, so this is not an empty catalog. Use Refresh above
        once the connection is back.
      </p>
    );
  }
  if (query.trim()) {
    return (
      <div className="space-y-2 p-2">
        <p className="text-xs text-ink3">No catalog rows match “{query.trim()}”.</p>
        <button tabIndex={0} type="button" className={btnCls} onClick={onClearQuery}>
          Clear search
        </button>
      </div>
    );
  }
  return (
    <p className="p-2 text-xs text-ink3">
      {canCreate
        ? 'No courses yet. Use “Course” in the header above to start one.'
        : 'No courses yet.'}
    </p>
  );
}

// Zero-height so showing it never shifts the rows (or the virtualizer's offsets).
function CatalogRefreshing() {
  return (
    <div className="pointer-events-none sticky top-0 z-10 h-0">
      <div className="absolute end-0 top-0 rounded-md border border-edge bg-panel px-2 py-1 shadow-sm">
        <LoadingLine>Refreshing…</LoadingLine>
      </div>
    </div>
  );
}

function VirtualizedCatalogTree({
  rows,
  loading,
  expanded,
  onToggleExpanded,
  selection,
  saving,
  canCreate,
  canEdit,
  onSelectCourse,
  onSelectTopic,
  onSelectItem,
  onAddTopic,
  onAddItem,
  onMoveItem,
}: ContentCatalogTreeProps & { rows: CatalogRow[] }) {
  const parentRef = useRef<HTMLElement>(null);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (index) =>
      rows[index]?.kind === 'course' ? 36 : rows[index]?.kind === 'topic' ? 30 : 26,
    getItemKey: (index) => rows[index]!.key,
    overscan: 12,
  });

  return (
    <aside
      ref={parentRef}
      className="min-h-0 overflow-y-auto border-e border-edge bg-[color:color-mix(in_srgb,var(--surface)_40%,transparent)] p-2"
    >
      {loading ? <CatalogRefreshing /> : null}
      <div
        role="tree"
        aria-label="Content catalog"
        className="relative w-full"
        style={{ height: `${virtualizer.getTotalSize()}px` }}
      >
        {virtualizer.getVirtualItems().map((virtualRow) => (
          <div
            key={virtualRow.key}
            ref={virtualizer.measureElement}
            data-index={virtualRow.index}
            role="presentation"
            className="absolute left-0 top-0 w-full"
            style={{ transform: `translateY(${virtualRow.start}px)` }}
          >
            <CatalogRowView
              row={rows[virtualRow.index]!}
              expanded={expanded}
              onToggleExpanded={onToggleExpanded}
              selection={selection}
              saving={saving}
              canCreate={canCreate}
              canEdit={canEdit}
              onSelectCourse={onSelectCourse}
              onSelectTopic={onSelectTopic}
              onSelectItem={onSelectItem}
              onAddTopic={onAddTopic}
              onAddItem={onAddItem}
              onMoveItem={onMoveItem}
            />
          </div>
        ))}
      </div>
    </aside>
  );
}

function CatalogRowView({
  row,
  expanded,
  onToggleExpanded,
  selection,
  saving,
  canCreate,
  canEdit,
  onSelectCourse,
  onSelectTopic,
  onSelectItem,
  onAddTopic,
  onAddItem,
  onMoveItem,
}: CatalogRowViewProps) {
  if (row.kind === 'course') {
    const { course } = row;
    const open = expanded[course.id] ?? false;
    return (
      <div
        role="treeitem"
        aria-level={1}
        aria-expanded={open}
        className="flex items-center gap-1 py-0.5"
      >
        <button
          tabIndex={0}
          type="button"
          className="grid h-7 w-7 place-items-center rounded-lg text-ink3 hover:bg-panel2"
          aria-label={`${open ? 'Collapse' : 'Expand'} ${course.title}`}
          onClick={() => onToggleExpanded(course.id)}
        >
          <ChevronRightIcon className={cn('h-3.5 w-3.5 transition', open && 'rotate-90')} />
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => onSelectCourse(course)}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1 text-left text-sm transition hover:bg-panel2',
            selection?.kind === 'course' &&
              selection.course.id === course.id &&
              'bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent',
            course.archived && 'opacity-50',
          )}
        >
          <BookOpenIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate font-medium">{course.title}</span>
          {course.archived ? <ArchiveIcon className="ms-auto h-3 w-3 shrink-0 text-ink3" /> : null}
        </button>
        {canCreate ? (
          <button
            tabIndex={0}
            type="button"
            className="grid h-7 w-7 place-items-center rounded-lg text-ink3 hover:text-accent"
            title="Add topic"
            aria-label={`Add topic to ${course.title}`}
            onClick={() => onAddTopic(course)}
          >
            <PlusIcon className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
    );
  }

  if (row.kind === 'topic') {
    const { course, topic } = row;
    const open = expanded[topic.id] ?? false;
    return (
      <div
        role="treeitem"
        aria-level={2}
        aria-expanded={open}
        className="flex items-center gap-1 py-0.5 ps-6"
      >
        <button
          tabIndex={0}
          type="button"
          className="grid h-6 w-6 place-items-center rounded-md text-ink3 hover:bg-panel2"
          aria-label={`${open ? 'Collapse' : 'Expand'} ${topic.title}`}
          onClick={() => onToggleExpanded(topic.id)}
        >
          <ChevronRightIcon className={cn('h-3 w-3 transition', open && 'rotate-90')} />
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => onSelectTopic(course, topic)}
          className={cn(
            'flex min-w-0 flex-1 truncate rounded-lg px-2 py-1 text-left text-xs transition hover:bg-panel2',
            selection?.kind === 'topic' &&
              selection.topic.id === topic.id &&
              'bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent',
            topic.archived && 'opacity-50',
          )}
        >
          {topic.title}
        </button>
        {canCreate ? (
          <button
            tabIndex={0}
            type="button"
            className="grid h-6 w-6 place-items-center rounded-md text-ink3 hover:text-accent"
            title="Add item"
            aria-label={`Add item to ${topic.title}`}
            onClick={() => onAddItem(course, topic)}
          >
            <PlusIcon className="h-3 w-3" />
          </button>
        ) : null}
      </div>
    );
  }

  const { course, topic, item, itemIndex, itemCount } = row;
  return (
    <div
      role="treeitem"
      aria-level={topic ? 3 : 2}
      className={cn('flex items-center gap-0.5 py-0.5', topic ? 'ps-10' : 'ps-6')}
    >
      <button
        tabIndex={0}
        type="button"
        onClick={() => onSelectItem(course, topic, item)}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-1.5 truncate rounded-lg px-2 py-1 text-left text-[11px] transition hover:bg-panel2',
          selection?.kind === 'item' &&
            selection.item.id === item.id &&
            'bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent',
          item.archived && 'opacity-50',
        )}
      >
        {item.kind === 'reading' ? (
          <BookOpenIcon className="h-3 w-3 shrink-0" />
        ) : item.kind === 'quiz' ? (
          <HelpCircleIcon className="h-3 w-3 shrink-0" />
        ) : (
          <span className="grid h-3 w-3 shrink-0 place-items-center rounded-sm bg-[color:color-mix(in_srgb,var(--accent)_20%,transparent)] text-[8px] font-bold text-accent">
            P
          </span>
        )}
        <span className="truncate">{item.title}</span>
        {!topic ? (
          <span className="ms-auto shrink-0 rounded-full border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wider text-warn">
            {item.topicId ? 'Invalid topic' : 'No topic'}
          </span>
        ) : null}
        {item.published === false ? (
          <span className="ms-auto rounded-full border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wider text-warn">
            Draft
          </span>
        ) : null}
      </button>
      {canEdit && topic ? (
        <button
          tabIndex={0}
          type="button"
          className="grid h-5 w-5 place-items-center rounded text-ink3 hover:text-accent disabled:opacity-30"
          disabled={itemIndex === 0 || saving}
          title="Move up"
          aria-label={`Move ${item.title} up`}
          onClick={() => onMoveItem(course, topic, item, -1)}
        >
          <ArrowUpIcon className="h-3 w-3" />
        </button>
      ) : null}
      {canEdit && topic ? (
        <button
          tabIndex={0}
          type="button"
          className="grid h-5 w-5 place-items-center rounded text-ink3 hover:text-accent disabled:opacity-30"
          disabled={itemIndex === itemCount - 1 || saving}
          title="Move down"
          aria-label={`Move ${item.title} down`}
          onClick={() => onMoveItem(course, topic, item, 1)}
        >
          <ArrowDownIcon className="h-3 w-3" />
        </button>
      ) : null}
    </div>
  );
}
