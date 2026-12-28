import { type KeyboardEvent, type RefObject } from 'react';
import {
  DownloadIcon,
  FileTextIcon,
  Loader2Icon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react';
import { type PageRecord } from '@linearbits/shared/api/usersApi';
import { consoleChrome } from '@admin/shell/console';
import { InfoButton } from '@admin/shell/InfoPopover';
import { btnCls, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { isImeComposing } from '@/lib/utils/keyboard';
import { PageTemplatePicker } from './PageTemplatePicker';
import type { PageTemplateChoice } from './pageTemplates';

interface PageLibrarySidebarProps {
  pages: PageRecord[];
  filteredPages: PageRecord[];
  liveCount: number;
  selectedId: string | null;
  openingId: string | null;
  loading: boolean;
  exporting: boolean;
  creating: boolean;
  interactionBusy: boolean;
  canCreatePage: boolean;
  showCreate: boolean;
  createOpen: boolean;
  createTitleRef: RefObject<HTMLInputElement | null>;
  newTitle: string;
  newSlug: string;
  newTemplate: PageTemplateChoice | null;
  onNewTemplateChange: (template: PageTemplateChoice | null) => void;
  derivedSlug: string;
  createSlug: string;
  createSlugValid: boolean;
  createError: string;
  query: string;
  listFilter: 'all' | 'live' | 'draft';
  listError: string;
  iconBtnCls: string;
  onRefresh: () => void;
  onExport: () => void;
  onOpenCreate: () => void;
  onCloseCreate: () => void;
  onNewTitleChange: (value: string) => void;
  onNewSlugChange: (value: string) => void;
  onCreate: () => void;
  onQueryChange: (value: string) => void;
  onListFilterChange: (filter: 'all' | 'live' | 'draft') => void;
  onOpenPage: (id: string) => void;
}

export function PageLibrarySidebar({
  pages,
  filteredPages,
  liveCount,
  selectedId,
  openingId,
  loading,
  exporting,
  creating,
  interactionBusy,
  canCreatePage,
  showCreate,
  createOpen,
  createTitleRef,
  newTitle,
  newSlug,
  newTemplate,
  onNewTemplateChange,
  derivedSlug,
  createSlug,
  createSlugValid,
  createError,
  query,
  listFilter,
  listError,
  iconBtnCls,
  onRefresh,
  onExport,
  onOpenCreate,
  onCloseCreate,
  onNewTitleChange,
  onNewSlugChange,
  onCreate,
  onQueryChange,
  onListFilterChange,
  onOpenPage,
}: PageLibrarySidebarProps) {
  const libraryFilters = [
    { id: 'all', count: pages.length },
    { id: 'live', count: liveCount },
    { id: 'draft', count: pages.length - liveCount },
  ] as const;

  const createKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !isImeComposing(e)) {
      e.preventDefault();
      onCreate();
    } else if (e.key === 'Escape' && !creating) {
      e.preventDefault();
      e.stopPropagation();
      onCloseCreate();
    }
  };

  return (
    <aside
      className="flex max-h-[70dvh] min-h-0 shrink-0 flex-col border-b border-edge bg-[color:color-mix(in_srgb,var(--surface)_55%,transparent)] md:max-h-none md:border-b-0 md:border-e"
      aria-label="Page library"
    >
      <div className="shrink-0 space-y-2 border-b border-edge p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-0.5">
            <p className="whitespace-nowrap text-sm font-semibold text-ink">
              Pages{' '}
              <span className="tabular-nums text-[color:color-mix(in_srgb,var(--text-3)_65%,transparent)]">
                {filteredPages.length === pages.length
                  ? pages.length
                  : `${filteredPages.length}/${pages.length}`}
              </span>
            </p>
            <InfoButton
              label="About the page library"
              icon={FileTextIcon}
              info={{
                title: 'Page library',
                summary:
                  'Every block page the site serves under /pages/<slug>, live or draft. Open one to edit it beside the library.',
                points: [
                  'New page asks for a title, an optional slug and what to start from; the page starts as a draft.',
                  'Filter by live or draft and search by title or slug.',
                  'A live page is locked; unpublish it to edit, then republish.',
                  'Export CSV writes the listed rows after an audit entry is recorded.',
                ],
                note: 'Creating, editing and deleting each need their own Pages & Docs grant. Deleting the page the landing hero points at blanks the homepage hero band.',
              }}
            />
          </div>
          <div className="flex items-center gap-1">
            <button
              tabIndex={interactionBusy ? -1 : 0}
              type="button"
              className={iconBtnCls}
              onClick={onRefresh}
              disabled={interactionBusy}
              aria-label="Refresh pages"
              title="Refresh pages"
            >
              <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            </button>
            <button
              tabIndex={0}
              type="button"
              className={iconBtnCls}
              onClick={onExport}
              disabled={exporting || loading || filteredPages.length === 0}
              aria-label="Export pages CSV"
              title="Export the listed pages as CSV"
            >
              <DownloadIcon className="h-3.5 w-3.5" />
            </button>
            {canCreatePage ? (
              <button
                tabIndex={interactionBusy ? -1 : 0}
                type="button"
                className={cn(primaryBtnCls, 'min-h-11 px-2.5 sm:min-h-8')}
                disabled={interactionBusy}
                onClick={onOpenCreate}
                aria-label="Start a new page"
                aria-expanded={showCreate}
                title="New page"
              >
                <PlusIcon className="h-3.5 w-3.5" /> New
              </button>
            ) : null}
          </div>
        </div>
        {showCreate ? (
          <div
            role="group"
            aria-label="New page"
            className="space-y-1.5 rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_35%,var(--border))] bg-panel p-2"
          >
            <div className="flex items-center justify-between gap-2">
              <p className={consoleChrome.metaLabel}>New page</p>
              {createOpen ? (
                <button
                  tabIndex={creating ? -1 : 0}
                  type="button"
                  className="grid size-7 shrink-0 place-items-center rounded-md text-ink3 transition hover:bg-panel2 hover:text-ink"
                  aria-label="Cancel new page"
                  title="Cancel (Esc)"
                  disabled={creating}
                  onClick={onCloseCreate}
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
            <input
              ref={createTitleRef}
              className={inputCls}
              aria-label="New page title"
              value={newTitle}
              disabled={interactionBusy}
              onChange={(e) => onNewTitleChange(e.target.value)}
              placeholder="How to share a study plan"
              onKeyDown={createKeyDown}
            />
            <PageTemplatePicker
              value={newTemplate}
              disabled={interactionBusy}
              onChange={onNewTemplateChange}
            />
            <input
              className={cn(inputCls, 'font-mono text-[11px]')}
              aria-label="New page slug"
              value={newSlug}
              disabled={interactionBusy}
              aria-invalid={!createSlugValid}
              placeholder={derivedSlug || 'url-slug (optional)'}
              onChange={(e) => onNewSlugChange(e.target.value)}
              onKeyDown={createKeyDown}
            />
            <p
              className={cn(
                'break-all text-[10px] leading-4',
                createError || !createSlugValid ? 'text-bad' : 'text-ink3',
              )}
              {...(createError ? { role: 'alert' as const } : {})}
            >
              {createError ||
                (createSlugValid
                  ? `Creates /pages/${createSlug || 'page-…'}`
                  : 'Use lowercase letters, numbers, and single hyphens.')}
            </p>
            <button
              tabIndex={0}
              type="button"
              className={cn(primaryBtnCls, 'min-h-11 w-full justify-center sm:min-h-8')}
              disabled={interactionBusy || !newTitle.trim() || !createSlugValid}
              onClick={onCreate}
            >
              {creating ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PlusIcon className="h-3.5 w-3.5" />
              )}
              Create page
            </button>
          </div>
        ) : null}
        {/* Not gated on `interactionBusy` like its neighbours: filtering is a
            pure client-side read, and the rows it reveals are disabled anyway. */}
        <label className="relative block">
          <span className="sr-only">Search pages</span>
          <SearchIcon
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
            aria-hidden="true"
          />
          <input
            type="search"
            className={cn(inputCls, 'pl-8')}
            aria-label="Search pages"
            placeholder="Search title or slug"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
          />
        </label>
        <div
          role="group"
          aria-label="Filter pages by status"
          className="grid grid-cols-3 gap-0.5 rounded-lg border border-edge bg-panel2 p-0.5"
        >
          {libraryFilters.map((f) => (
            <button
              tabIndex={interactionBusy ? -1 : 0}
              key={f.id}
              type="button"
              className={cn(
                'inline-flex min-h-11 items-center justify-center gap-1 rounded-md px-2 text-[11px] font-semibold capitalize transition sm:min-h-7',
                listFilter === f.id
                  ? 'bg-panel text-ink shadow-theme-sm'
                  : 'text-ink3 hover:text-ink',
              )}
              aria-pressed={listFilter === f.id}
              disabled={interactionBusy}
              onClick={() => onListFilterChange(f.id)}
            >
              {f.id}
              <span aria-hidden="true" className="tabular-nums text-ink3">
                {f.count}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {listError ? (
          <div
            className="mb-2 rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] p-2 text-xs text-bad"
            role="alert"
          >
            <p>{listError}</p>
            <button
              tabIndex={interactionBusy ? -1 : 0}
              type="button"
              className={`${btnCls} mt-2`}
              disabled={interactionBusy}
              onClick={onRefresh}
            >
              <RefreshCwIcon className="h-3 w-3" /> Retry
            </button>
          </div>
        ) : null}
        {(() => {
          if (listError && filteredPages.length === 0) return null;
          if (!filteredPages.length) {
            const scope = listFilter === 'all' ? 'pages' : `${listFilter} pages`;
            return (
              <div className={consoleChrome.empty}>
                <p className="font-semibold text-ink2">
                  {pages.length === 0
                    ? 'No pages yet.'
                    : query.trim()
                      ? `No ${scope} match “${query.trim()}”.`
                      : `No ${scope}.`}
                </p>
                <p className="text-[11px] text-ink3">
                  {pages.length === 0
                    ? canCreatePage
                      ? 'Give the first page a title above to create it.'
                      : 'Pages appear here once someone with create access adds one.'
                    : 'Change the search or status filter to see more pages.'}
                </p>
              </div>
            );
          }
          return (
            <ul className="space-y-0.5">
              {filteredPages.map((p) => {
                const selected = selectedId === p.id;
                return (
                  <li key={p.id}>
                    <button
                      tabIndex={interactionBusy ? -1 : 0}
                      type="button"
                      className={cn(
                        'flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition sm:min-h-9',
                        selected
                          ? 'bg-[color:color-mix(in_srgb,var(--accent)_14%,transparent)] text-ink'
                          : 'text-ink2 hover:bg-panel2',
                      )}
                      onClick={() => onOpenPage(p.id)}
                      aria-busy={openingId === p.id}
                      aria-current={selected ? 'page' : undefined}
                      disabled={interactionBusy}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'size-1.5 shrink-0 rounded-full',
                          p.published
                            ? 'bg-good'
                            : 'bg-[color:color-mix(in_srgb,var(--text-3)_55%,transparent)]',
                        )}
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            'block truncate text-xs',
                            selected ? 'font-semibold' : 'font-medium',
                          )}
                        >
                          {p.title}
                        </span>
                        <span className="block truncate font-mono text-[10px] text-ink3">
                          /{p.slug}
                        </span>
                      </span>
                      <span
                        className={cn(
                          'shrink-0 text-[10px] font-bold uppercase tracking-wide',
                          p.published ? 'text-good' : 'text-ink3',
                        )}
                      >
                        {openingId === p.id ? 'loading' : p.published ? 'live' : 'draft'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          );
        })()}
      </div>
    </aside>
  );
}
