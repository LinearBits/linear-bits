import { useMemo, useRef, useState } from 'react';
import { BookOpenIcon, CheckIcon, ChevronRightIcon, SearchIcon } from 'lucide-react';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { ApiContentCourse } from '@linearbits/shared/api/types';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import { inputCls } from '@admin/shell/forms/adminFormUi';
import { flattenVisibleCatalogRows } from '../ContentCatalogTree';
import { FixedPolicyNote, FreeSetGate } from './FreeSetGate';
import type { FreeSetModel } from './useFreeSetModel';

const VIRTUALIZE_PICKER_AT = 80;

/**
 * Catalog problem rows matching the query, excluding archived and draft items.
 * Membership here does not prove the linked problem is public; the list panel
 * uses the server's availability count for that.
 */
function practiceCourses(courses: ApiContentCourse[], query: string): ApiContentCourse[] {
  const needle = query.trim().toLowerCase();
  const out: ApiContentCourse[] = [];
  for (const course of courses) {
    if (course.archived) continue;
    const topics: ApiContentCourse['topics'] = [];
    for (const topic of course.topics ?? []) {
      if (topic.archived) continue;
      const items = (topic.items ?? []).filter(
        (item) =>
          item.kind === 'problem' &&
          !item.archived &&
          item.published !== false &&
          (!needle ||
            item.title.toLowerCase().includes(needle) ||
            item.id.toLowerCase().includes(needle)),
      );
      if (items.length) topics.push({ ...topic, items });
    }
    if (topics.length) out.push({ ...course, topics });
  }
  return out;
}

function expandAll(courses: ApiContentCourse[]): Record<string, boolean> {
  const open: Record<string, boolean> = {};
  for (const course of courses) {
    open[course.id] = true;
    for (const topic of course.topics ?? []) open[topic.id] = true;
  }
  return open;
}

export function FreeSetPickerPanel({ model }: { model: FreeSetModel }) {
  return (
    <FreeSetGate model={model}>
      <PickerBody model={model} />
    </FreeSetGate>
  );
}

function PickerBody({ model }: { model: FreeSetModel }) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const courses = useMemo(() => practiceCourses(model.courses, query), [model.courses, query]);
  // Counted from the filtered catalog, not the visible rows: a collapsed course
  // contributes no item rows, so the row count read "0 matching problems" for a
  // catalog that had plenty.
  const matching = useMemo(
    () =>
      courses.reduce(
        (sum, course) =>
          sum + (course.topics ?? []).reduce((n, topic) => n + (topic.items ?? []).length, 0),
        0,
      ),
    [courses],
  );
  // A search that leaves its results collapsed reads as "no matches".
  const openState = useMemo(
    () => (query.trim() ? expandAll(courses) : expanded),
    [query, courses, expanded],
  );
  const rows = useMemo(() => flattenVisibleCatalogRows(courses, openState), [courses, openState]);
  const selected = useMemo(() => new Set(model.itemIds), [model.itemIds]);

  const toggle = (id: string) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  const rowProps = { selected, onToggle: toggle, expanded: openState };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-2">
        <SearchIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
        <input
          className={inputCls}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search problems"
          aria-label="Search catalog problems"
        />
      </div>
      <p className={consoleChrome.metaLabel}>
        {model.itemIds.length} curated · {matching} matching problems
      </p>
      <FixedPolicyNote version={model.policyVersion}>
        Membership is shown here; availability is in the list panel.
      </FixedPolicyNote>
      {!model.catalogLoaded ? (
        <p role="alert" className="text-[11px] text-bad">
          The content catalog could not be loaded.
        </p>
      ) : rows.length === 0 ? (
        <p className="text-[11px] text-ink3">No problems match.</p>
      ) : rows.length >= VIRTUALIZE_PICKER_AT ? (
        <VirtualPickerRows rows={rows} {...rowProps} />
      ) : (
        <div
          role="tree"
          aria-label="Free Practice catalog membership"
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {rows.map((row) => (
            <PickerRow key={row.key} row={row} {...rowProps} />
          ))}
        </div>
      )}
    </div>
  );
}

type CatalogRow = ReturnType<typeof flattenVisibleCatalogRows>[number];

type PickerRowProps = {
  row: CatalogRow;
  expanded: Record<string, boolean>;
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
};

function VirtualPickerRows({
  rows,
  ...rowProps
}: Omit<PickerRowProps, 'row'> & {
  rows: CatalogRow[];
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (index) => (rows[index]?.kind === 'item' ? 34 : 30),
    getItemKey: (index) => rows[index]!.key,
    overscan: 12,
  });

  return (
    <div ref={parentRef} className="min-h-0 flex-1 overflow-y-auto">
      <div
        role="tree"
        aria-label="Free Practice catalog membership"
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
            <PickerRow row={rows[virtualRow.index]!} {...rowProps} />
          </div>
        ))}
      </div>
    </div>
  );
}

function PickerRow({ row, expanded, selected, onToggle }: PickerRowProps) {
  if (row.kind === 'course') {
    const open = expanded[row.course.id] ?? false;
    return (
      <div role="treeitem" aria-level={1} aria-expanded={open} className="flex items-center gap-1">
        <button
          tabIndex={0}
          type="button"
          className="grid h-6 w-6 place-items-center rounded-lg text-ink3 hover:bg-panel2"
          aria-label={`${open ? 'Collapse' : 'Expand'} ${row.course.title}`}
          onClick={() => onToggle(row.course.id)}
        >
          <ChevronRightIcon className={cn('h-3.5 w-3.5 transition', open && 'rotate-90')} />
        </button>
        <BookOpenIcon className="h-3 w-3 shrink-0 text-ink3" aria-hidden />
        <span className="truncate text-xs font-medium">{row.course.title}</span>
      </div>
    );
  }

  if (row.kind === 'topic') {
    const open = expanded[row.topic.id] ?? false;
    return (
      <div
        role="treeitem"
        aria-level={2}
        aria-expanded={open}
        className="flex items-center gap-1 ps-5"
      >
        <button
          tabIndex={0}
          type="button"
          className="grid h-5 w-5 place-items-center rounded-md text-ink3 hover:bg-panel2"
          aria-label={`${open ? 'Collapse' : 'Expand'} ${row.topic.title}`}
          onClick={() => onToggle(row.topic.id)}
        >
          <ChevronRightIcon className={cn('h-3 w-3 transition', open && 'rotate-90')} />
        </button>
        <span className="truncate text-[11px] text-ink2">{row.topic.title}</span>
      </div>
    );
  }

  const { item } = row;
  const added = selected.has(item.id);
  return (
    <div role="treeitem" aria-level={3} className="flex items-center gap-1 ps-9">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px]">{item.title}</span>
        <span className="block truncate font-mono text-[10px] text-ink3">{item.id}</span>
      </span>
      {added ? (
        <span className="flex shrink-0 items-center gap-1 pe-1 text-[10px] font-semibold uppercase tracking-wider text-good">
          <CheckIcon className="h-3 w-3" aria-hidden /> In set
        </span>
      ) : null}
    </div>
  );
}
