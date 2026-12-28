import { useEffect, useMemo, useRef, useState, type Ref } from 'react';
import {
  EyeIcon,
  FileCode2Icon,
  ListFilterIcon,
  MoreHorizontalIcon,
  SearchIcon,
} from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { Popover } from '@admin/shell/overlays';
import { useGuardedNavigate } from '@admin/shell/navigationGuard';
import {
  audienceLabel,
  categoryLabel,
  kindLabel,
  type TemplateRow,
  type TemplateRowKind,
  type TemplateSort,
} from './templateRows';
import { type TemplatesModel } from './useTemplatesModel';
import { useCanOpenEditor } from './templatesPanelPrimitives';

const KIND_OPTIONS: { value: TemplateRowKind | 'all'; label: string }[] = [
  { value: 'all', label: 'Every kind' },
  { value: 'message', label: 'Email messages' },
  { value: 'template', label: 'Email templates' },
  { value: 'in-app', label: 'In-app templates' },
];

const SORT_OPTIONS: { value: TemplateSort; label: string }[] = [
  { value: 'kind', label: 'Group by kind' },
  { value: 'category', label: 'Group by category' },
  { value: 'name', label: 'Sort by name' },
];

/** How many in-app groups the list is showing — the rows are the one source. */
function inAppCount(model: TemplatesModel): number {
  return model.rows.filter((row) => row.kind === 'in-app').length;
}

const rowKey = (row: TemplateRow) => row.key;

export function RegistryPanel({ model }: { model: TemplatesModel }) {
  const searchRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const activeFilterCount =
    Number(model.filter.kind !== 'all') +
    Number(model.filter.category !== 'all') +
    Number(model.filter.audience !== 'all');

  const canOpenEditor = useCanOpenEditor();
  const selectedKey = model.selectedKey;
  const setSelectedKey = model.setSelectedKey;
  const columns = useMemo<AdminColumn<TemplateRow>[]>(
    () => [
      {
        id: 'template',
        header: 'Template',
        className: 'max-w-[22rem]',
        cell: (row) => (
          <RowSelectButton
            row={row}
            selected={row.key === selectedKey}
            {...(row.key === selectedKey ? { rowRef: selectedRef } : {})}
            onSelect={() => {
              setOpenRowMenuId(null);
              setSelectedKey(row.key);
            }}
          />
        ),
      },
      {
        id: 'kind',
        header: 'Kind',
        className: 'whitespace-nowrap text-[11px] font-semibold',
        cell: (row) => kindLabel(row.kind),
      },
      {
        id: 'category',
        header: 'Category',
        cell: (row) => <span className={consoleChrome.badge}>{categoryLabel(row.category)}</span>,
      },
      {
        id: 'audience',
        header: 'Audience',
        className: 'whitespace-nowrap text-[11px] text-ink3',
        cell: (row) => audienceLabel(row.audience),
      },
      {
        id: 'actions',
        header: <span className="sr-only">Actions</span>,
        align: 'right',
        className: 'w-10 py-1',
        cell: (row) =>
          canOpenEditor && row.editorPath ? (
            // The menu (and its portalled items) must not also select the row.
            <span onClick={(event) => event.stopPropagation()}>
              <TemplateRowMenu
                row={row}
                editorPath={row.editorPath}
                open={openRowMenuId === row.key}
                onOpenChange={(open) => setOpenRowMenuId(open ? row.key : null)}
                onSelect={() => {
                  setOpenRowMenuId(null);
                  setSelectedKey(row.key);
                }}
              />
            </span>
          ) : (
            <span aria-hidden="true" className="text-ink3">
              —
            </span>
          ),
      },
    ],
    [canOpenEditor, openRowMenuId, selectedKey, setSelectedKey],
  );

  // The details and preview panels can move the selection — "Open the X
  // template", or a message chip. Without this the registry list stays where it
  // was and the newly selected row is off-screen, so the console silently
  // disagrees with itself about what is selected.
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [model.selectedKey]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-col gap-2 border-b border-edge p-3">
        <div className="flex min-w-0 gap-1.5">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search templates</span>
            <SearchIcon
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              type="search"
              value={model.filter.query}
              onChange={(event) => model.patchFilter({ query: event.target.value })}
              placeholder="Search name, subject, trigger, variable…"
              className={cn(inputCls, 'w-full pl-8')}
            />
          </label>
          <button
            tabIndex={0}
            ref={filterButtonRef}
            type="button"
            className={cn(btnCls, 'shrink-0 justify-center')}
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <ListFilterIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Filters
            {activeFilterCount > 0 ? (
              <span className="rounded-full bg-accent px-1.5 text-[10px] text-accent-contrast">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
        </div>

        <Popover
          open={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          anchorRef={filterButtonRef}
          label="Template filters"
          className="w-[min(24rem,calc(100vw-1rem))] p-3"
        >
          <p className="mb-2 text-sm font-semibold text-ink">Refine the registry</p>
          <div className="space-y-2.5">
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-ink2">Template kind</p>
              <div role="group" aria-label="Filter by kind" className="flex flex-wrap gap-1.5">
                {KIND_OPTIONS.map((option, index) => (
                  <button
                    key={option.value}
                    type="button"
                    tabIndex={0}
                    {...(index === 0 ? { 'data-popover-autofocus': true } : {})}
                    aria-pressed={model.filter.kind === option.value}
                    onClick={() => model.patchFilter({ kind: option.value })}
                    className={cn(
                      consoleChrome.ctrlTiny,
                      'border',
                      model.filter.kind === option.value
                        ? 'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent'
                        : 'border-edge bg-panel text-ink3 hover:text-ink',
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="block text-[11px] font-semibold text-ink2">
              Category
              <select
                aria-label="Filter by category"
                value={model.filter.category}
                onChange={(event) => model.patchFilter({ category: event.target.value })}
                className={cn(inputCls, 'mt-1 w-full text-xs')}
              >
                <option value="all">Every category</option>
                {model.categories.map((category) => (
                  <option key={category} value={category}>
                    {categoryLabel(category)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Audience
              <select
                aria-label="Filter by audience"
                value={model.filter.audience}
                onChange={(event) => model.patchFilter({ audience: event.target.value })}
                className={cn(inputCls, 'mt-1 w-full text-xs')}
              >
                <option value="all">Every audience</option>
                {model.audiences.map((audience) => (
                  <option key={audience} value={audience}>
                    {audienceLabel(audience)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[11px] font-semibold text-ink2">
              Grouping
              <select
                aria-label="Sort templates"
                value={model.sort}
                onChange={(event) => model.setSort(event.target.value as TemplateSort)}
                className={cn(inputCls, 'mt-1 w-full text-xs')}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex justify-end gap-1.5 border-t border-edge pt-2.5">
              <button tabIndex={0} type="button" className={btnCls} onClick={model.clearFilters}>
                Clear
              </button>
              <button
                tabIndex={0}
                type="button"
                className={primaryBtnCls}
                onClick={() => setFiltersOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </Popover>

        {model.loadError ? (
          // Two different failures, and conflating them misleads. With no
          // snapshot the list really is only the in-app half, which without this
          // reads as "this system sends no email". With a snapshot kept from an
          // earlier load the email rows are all still here — they are simply not
          // known to be current, and saying they are missing would be false.
          <p className="rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] px-2.5 py-1.5 text-[11px] text-ink2">
            {model.mailRegistryLoaded
              ? 'This list did not refresh, so the email entries are as they were at the last successful load. Retry from the Delivery panel.'
              : `Email templates could not be loaded, so only the ${inAppCount(model)} in-app groups are listed. Retry from the Delivery panel.`}
          </p>
        ) : null}

        {model.filterActive ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink3">
            <span>
              Showing {model.visible.length} of {model.rows.length}
            </span>
            <button
              tabIndex={0}
              type="button"
              className={cn(
                consoleChrome.ctrlTiny,
                'border border-edge bg-panel hover:text-accent',
              )}
              onClick={model.clearFilters}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <p className="text-[11px] text-ink3">
            {model.rows.length} templates{' '}
            {model.mailRegistryLoaded ? 'across email and the app.' : 'in this build.'}
          </p>
        )}
      </div>

      <div
        role="region"
        aria-label="Templates table"
        tabIndex={0}
        className="min-h-0 flex-1 overflow-auto overscroll-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
      >
        {model.visible.length === 0 ? (
          <div className={cn(consoleChrome.empty, 'm-3 min-h-64')}>
            <span>
              {model.filterActive
                ? 'No template matches this search or filter.'
                : 'The registry is empty.'}
            </span>
            {model.filterActive ? (
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                // This button unmounts the moment it works, so focus would land
                // on <body> and a keyboard user would restart from the top of
                // the console. Hand it to the search box, which is where they
                // were and where they are most likely to go next.
                onClick={() => {
                  model.clearFilters();
                  searchRef.current?.focus();
                }}
              >
                Clear search and filters
              </button>
            ) : null}
          </div>
        ) : (
          <div aria-label="Template registry" role="group">
            {model.groups.map((group) => (
              <div key={group.label}>
                <h3 className="border-b border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] bg-[color:color-mix(in_srgb,var(--surface-2)_55%,transparent)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-ink3">
                  {group.label} · {group.rows.length}
                </h3>
                <AdminTable
                  label={group.label}
                  rows={group.rows}
                  columns={columns}
                  rowKey={rowKey}
                  activeKey={model.selectedKey}
                  onRowClick={(row) => {
                    setOpenRowMenuId(null);
                    model.setSelectedKey(row.key);
                  }}
                  minWidth="42rem"
                  className="flex-none overflow-visible"
                  // The outer "Templates table" region is the one scroll stop.
                  focusable={false}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function RowSelectButton({
  row,
  selected,
  onSelect,
  rowRef,
}: {
  row: TemplateRow;
  selected: boolean;
  onSelect: () => void;
  // Not named `ref`: this project is on React 18, where React intercepts a
  // `ref` prop on a function component, never forwards it, and warns. The
  // scroll-into-view that depends on it was silently dead until this was
  // renamed.
  rowRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={rowRef}
      type="button"
      aria-label={`Preview ${row.name}`}
      onClick={onSelect}
      tabIndex={0}
      {...(selected ? { 'aria-current': 'page' as const } : {})}
      className="group block w-full min-w-0 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
    >
      <span className="block truncate font-semibold text-ink group-hover:text-accent">
        {row.name}
      </span>
      <span className="line-clamp-1 text-[11px] text-ink3">
        {row.subject || row.description || row.trigger}
      </span>
    </button>
  );
}

function TemplateRowMenu({
  row,
  editorPath,
  open,
  onOpenChange,
  onSelect,
}: {
  row: TemplateRow;
  editorPath: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: () => void;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const guardedNavigate = useGuardedNavigate();
  const itemClass =
    'flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-xs font-semibold text-ink2 outline-none transition hover:bg-panel2 hover:text-ink focus:bg-panel2 focus:text-ink';
  const run = (action: () => void) => {
    onOpenChange(false);
    action();
  };

  return (
    <>
      <button
        tabIndex={0}
        ref={triggerRef}
        type="button"
        className="inline-grid size-8 place-items-center rounded-lg border border-transparent text-ink3 outline-none transition hover:border-edge hover:bg-panel2 hover:text-ink focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
        aria-label={`Actions for ${row.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
      >
        <MoreHorizontalIcon className="h-4 w-4" aria-hidden="true" />
      </button>
      <Popover
        open={open}
        onClose={() => onOpenChange(false)}
        anchorRef={triggerRef}
        role="menu"
        label={`Actions for ${row.name}`}
        className="w-48"
      >
        <button
          tabIndex={0}
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => run(onSelect)}
        >
          <EyeIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          View template
        </button>
        <button
          tabIndex={0}
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => run(() => guardedNavigate(editorPath))}
        >
          <FileCode2Icon className="h-3.5 w-3.5 text-warn" aria-hidden="true" />
          Open editor
        </button>
      </Popover>
    </>
  );
}
