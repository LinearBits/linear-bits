import {
  ArrowDownIcon,
  ArrowUpIcon,
  DownloadIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
} from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { type AdminPlanTemplate } from './planTemplatesApi';
import { StatusBadge } from './PlanTemplateItemsEditor';

export function PlanTemplatesSidebar({
  canEdit,
  saving,
  loading,
  exporting,
  reordering,
  dirty,
  query,
  status,
  templatesCount,
  filteredTemplates,
  selectedId,
  creating,
  onStartNew,
  onQueryChange,
  onStatusChange,
  onExport,
  onRefresh,
  onOpenTemplate,
  onMoveTemplate,
}: {
  canEdit: boolean;
  saving: boolean;
  loading: boolean;
  exporting: boolean;
  reordering: boolean;
  dirty: boolean;
  query: string;
  status: string;
  templatesCount: number;
  filteredTemplates: AdminPlanTemplate[];
  selectedId: string | null;
  creating: boolean;
  onStartNew: () => void;
  onQueryChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onExport: () => void;
  onRefresh: () => void;
  onOpenTemplate: (id: string) => void;
  onMoveTemplate: (id: string, delta: number) => void;
}) {
  return (
    <aside className="flex min-h-0 flex-col gap-2 overflow-y-auto rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_25%,transparent)] p-2">
      {canEdit ? (
        <button
          tabIndex={saving || reordering ? -1 : 0}
          type="button"
          className={btnCls}
          disabled={saving || reordering}
          onClick={onStartNew}
        >
          <PlusIcon className="h-3.5 w-3.5" /> New template
        </button>
      ) : null}
      <label className="relative block">
        <span className="sr-only">Search plan templates</span>
        <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3" />
        <input
          className={cn(inputCls, 'pl-8')}
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Title or id"
        />
      </label>
      <select
        className={inputCls}
        aria-label="Filter plan template status"
        value={status}
        onChange={(event) => onStatusChange(event.target.value)}
      >
        <option value="active">Draft + published</option>
        <option value="published">Published</option>
        <option value="draft">Draft</option>
        <option value="archived">Archived</option>
        <option value="all">All</option>
      </select>
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-ink3">
        <span>{filteredTemplates.length} templates</span>
        <span className="inline-flex gap-1.5">
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            disabled={exporting || loading || filteredTemplates.length === 0}
            onClick={onExport}
            aria-label="Export plan templates CSV"
            title="Export the listed templates as CSV"
          >
            <DownloadIcon className="h-3 w-3" aria-hidden="true" /> CSV
          </button>
          <button
            tabIndex={loading || saving || reordering ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={loading || saving || reordering}
            onClick={onRefresh}
          >
            <RefreshCwIcon className={cn('h-3 w-3', loading && 'animate-spin')} /> Refresh
          </button>
        </span>
      </div>
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto" aria-label="Plan templates">
        {filteredTemplates.length === 0 ? (
          <li className={consoleChrome.empty}>
            {templatesCount === 0
              ? canEdit
                ? 'No plan templates yet. Create the first draft to get started.'
                : 'No plan templates yet.'
              : 'No templates match this search and status filter.'}
          </li>
        ) : null}
        {filteredTemplates.map((template, index) => (
          <li key={template.id} className="flex items-stretch gap-1">
            <button
              tabIndex={saving || reordering ? -1 : 0}
              type="button"
              disabled={saving || reordering}
              className={cn(
                'min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-left transition disabled:opacity-50',
                selectedId === template.id && !creating
                  ? 'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]'
                  : 'border-edge bg-panel hover:border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)]',
              )}
              onClick={() => onOpenTemplate(template.id)}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-ink" title={template.title}>
                  {template.title}
                </span>
                <StatusBadge status={template.status} />
              </span>
              <span className="mt-0.5 block truncate font-mono text-[9px] text-ink3">
                {template.id} · {template.stats.resolvedCount}/{template.stats.itemCount}
              </span>
            </button>
            {canEdit ? (
              <span className="grid shrink-0 grid-rows-2 gap-0.5">
                <button
                  tabIndex={0}
                  type="button"
                  className="rounded border border-edge px-1 text-ink3 hover:text-accent disabled:opacity-30"
                  aria-label={`Move ${template.title} up`}
                  disabled={reordering || dirty || index <= 0}
                  onClick={() => onMoveTemplate(template.id, -1)}
                >
                  <ArrowUpIcon className="h-3 w-3" />
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  className="rounded border border-edge px-1 text-ink3 hover:text-accent disabled:opacity-30"
                  aria-label={`Move ${template.title} down`}
                  disabled={reordering || dirty || index >= filteredTemplates.length - 1}
                  onClick={() => onMoveTemplate(template.id, 1)}
                >
                  <ArrowDownIcon className="h-3 w-3" />
                </button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </aside>
  );
}
