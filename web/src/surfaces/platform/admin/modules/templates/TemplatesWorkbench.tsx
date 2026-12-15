import { useEffect, useMemo, useRef, useState, type Ref } from 'react';
import {
  AlertTriangle,
  AppWindow,
  Eye,
  FileCode2,
  Info,
  Layers,
  ListFilter,
  Loader2,
  Mail,
  MoreHorizontal,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@admin/lib/cn';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { AdminDisclosure, InfoButton, type AdminInfo } from '@admin/shell/InfoPopover';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { useDetailRows } from '@admin/shell/detail/useDetailRows';
import { useAuth } from '@admin/shell/adminAuth';
import { consoleChrome } from '@admin/shell/console';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import { btnCls, inputCls, LoadingLine, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog, Popover } from '@admin/shell/overlays';
import { countLabel } from '@/lib/utils/plural';
import { GuardedLink, useGuardedNavigate } from '@admin/shell/navigationGuard';
import { TemplatePreview } from './TemplatePreview';
import { sendMailTest } from './templatesApi';
import {
  audienceLabel,
  categoryLabel,
  kindLabel,
  type TemplateRow,
  type TemplateRowKind,
  type TemplateSort,
  type TemplateWarning,
} from './templateRows';
import { useTemplatesModel, type TemplatesModel } from './useTemplatesModel';

/**
 * Every template the system uses, in one place.
 *
 * The registry is read-only on purpose. Email copy is compiled into the Go
 * binary and reviewed like code; an edit box here would either become a second
 * source of truth or let an admin session put arbitrary markup in a customer's
 * inbox. What the console adds instead is the thing that was genuinely missing:
 * seeing the mail — rendered, with sample data, by the mailer itself — without
 * reading Go.
 */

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

/**
 * Every editor link lands in Content Studio, which the route guard turns a
 * viewer without that module away from — so the link is not offered at all.
 */
function useCanOpenEditor(): boolean {
  // Same question the registry's `canOpenAdminModule` asks for a granted
  // module; asked through the permission hook so this chunk never imports the
  // registry that lazy-loads it.
  return useAdminModulePermission('content', 'view');
}

const TEMPLATES_SUBTITLE = 'Every email and in-app template, rendered by the system that ships it.';

export function TemplatesWorkbench() {
  const model = useTemplatesModel();
  const selected = model.selected;
  // Only the first load blanks the page. A Refresh used to swap the whole
  // workspace for a spinner — the list, its scroll position and the open
  // preview all vanished for the length of the request.
  const firstLoad = model.loading && !model.mailRegistryLoaded;

  return (
    <div className="admin-templates-page admin-workbench-shell bg-bg">
      <ModuleHeader
        icon={Layers}
        title="Templates"
        subtitle={TEMPLATES_SUBTITLE}
        meta={
          firstLoad ? null : (
            <span className={consoleChrome.badge}>{countLabel(model.rows.length, 'template')}</span>
          )
        }
        actions={
          <button
            type="button"
            className={btnCls}
            onClick={() => void model.reload()}
            title="Re-read the registry from the API"
          >
            {model.loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Refresh
          </button>
        }
      />
      <div className="admin-workbench-shell__body mx-auto flex w-full max-w-[100rem] flex-col gap-3 p-3">
        {firstLoad ? (
          <div className="grid min-h-60 place-items-center rounded-xl border border-edge bg-panel p-3">
            <LoadingLine>Loading the template registry…</LoadingLine>
          </div>
        ) : (
          <>
            <RegistrySummary model={model} />
            <div className="admin-split-scroll grid min-h-0 flex-1 items-start gap-3 lg:grid-cols-[minmax(0,1.05fr)_minmax(22rem,0.95fr)]">
              <section
                role="region"
                aria-label="Registry"
                className="flex min-h-[36rem] min-w-0 flex-col overflow-y-auto rounded-xl border border-edge bg-panel"
              >
                <RegistryPanel model={model} />
              </section>

              <section
                aria-labelledby="template-workspace-title"
                className="flex min-h-[36rem] min-w-0 flex-col overflow-y-auto rounded-xl border border-edge bg-panel"
              >
                <div className="flex items-start justify-between gap-2 border-b border-edge px-3 py-2">
                  <div className="min-w-0">
                    <p className={consoleChrome.metaLabel}>Selected template</p>
                    <h2
                      id="template-workspace-title"
                      className="truncate text-sm font-semibold text-ink"
                    >
                      {selected?.name ?? 'Template workspace'}
                    </h2>
                  </div>
                  <InfoButton
                    label="About the template workspace"
                    align="end"
                    info={WORKSPACE_INFO}
                  />
                </div>
                <div className="grid min-h-0 flex-1 grid-rows-[minmax(22rem,1fr)_minmax(14rem,auto)]">
                  <section
                    role="region"
                    aria-label="Preview"
                    className="min-h-0 overflow-y-auto border-b border-edge p-3"
                  >
                    {/* The failure only replaces a preview that needs the mail API.
                        An in-app row, or a row from a snapshot kept through a failed
                        refresh, still has something true to show. */}
                    {model.loadError &&
                    (!selected || (selected.previewable && !model.mailRegistryLoaded)) ? (
                      <LoadFailure model={model} announce={false} />
                    ) : (
                      <PreviewPanel model={model} />
                    )}
                  </section>
                  <section
                    role="region"
                    aria-label="Details"
                    className="min-h-0 overflow-y-auto p-3"
                  >
                    <DetailsPanel model={model} />
                  </section>
                </div>
              </section>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <section
                role="region"
                aria-label="Delivery"
                className="min-w-0 rounded-xl border border-edge bg-panel p-3"
              >
                <PanelHeading icon={Send} tone="accent" title="Delivery" info={DELIVERY_INFO} />
                {model.loadError ? (
                  <LoadFailure model={model} announce />
                ) : (
                  <DeliveryPanel model={model} />
                )}
              </section>
              <section
                role="region"
                aria-label="Registry health"
                className="min-w-0 rounded-xl border border-edge bg-panel p-3"
              >
                <PanelHeading
                  icon={ShieldCheck}
                  tone="good"
                  title="Registry health"
                  info={HEALTH_INFO}
                />
                {model.loadError ? (
                  <LoadFailure model={model} announce={false} />
                ) : (
                  <HealthPanel model={model} />
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const WORKSPACE_INFO: AdminInfo = {
  title: 'Template workspace',
  summary:
    'The selected template rendered by the mailer itself with sample data, and how it is built: subject, trigger, audience, source file and variables.',
  points: [
    'Switch the preview width to check the mobile layout.',
    'Send test to me mails the rendered sample, marked [Test], to your own inbox only.',
    'Jump between a message and the template it renders through.',
  ],
  note: 'Sending a test needs Templates manage and live outbound mail; one per 15 seconds, audited.',
};

const DELIVERY_INFO: AdminInfo = {
  title: 'Delivery',
  summary: 'How outbound mail is configured on the deploy that answered this request.',
  points: [
    'From is the sender address, Ops inbox receives contact-form and feedback mail.',
    'App URL builds every link in a mail; without it password resets are not sent.',
  ],
  note: 'Read from the API on each load; set RESEND_API_KEY or SMTP_HOST alongside SMTP_FROM to enable delivery.',
};

const HEALTH_INFO: AdminInfo = {
  title: 'Registry health',
  summary:
    'Facts about this registry worth an operator’s attention — missing delivery settings, and templates no message renders.',
  points: ['Click an entry for the full explanation and, for a template, a jump to it.'],
  note: 'Not a list of bugs: an unused template is expected when another service sends it.',
};

function PanelHeading({
  icon: Icon,
  tone,
  title,
  info,
}: {
  icon: typeof Send;
  tone: 'accent' | 'good';
  title: string;
  info?: AdminInfo;
}) {
  return (
    <div className="mb-2 flex items-center gap-1">
      <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
        <Icon
          className={cn('h-3.5 w-3.5', tone === 'good' ? 'text-good' : 'text-accent')}
          aria-hidden="true"
        />
        {title}
      </h2>
      {info ? <InfoButton info={info} label={`About ${title}`} icon={Icon} /> : null}
    </div>
  );
}

/**
 * The registry at a glance: what kinds of template exist, whether mail can
 * leave this deploy, and how many health notes are waiting.
 */
function RegistrySummary({ model }: { model: TemplatesModel }) {
  const counts = useMemo(() => {
    const messages = model.rows.filter((row) => row.kind === 'message');
    const templates = model.rows.filter((row) => row.kind === 'template');
    const inApp = model.rows.filter((row) => row.kind === 'in-app');
    return {
      messages: messages.length,
      templated: messages.filter((row) => row.templateId).length,
      templates: templates.length,
      unused: templates.filter((row) => row.usedBy.length === 0).length,
      inApp: inApp.length,
      editable: inApp.filter((row) => row.editorPath).length,
    };
  }, [model.rows]);
  const delivery = model.delivery;
  const attention = model.warnings.filter((warning) => warning.severity === 'warn').length;
  return (
    <StatGrid className="xl:grid-cols-5">
      <StatCard
        icon={Mail}
        label="Email messages"
        value={model.mailRegistryLoaded ? counts.messages : '—'}
        sub={
          model.mailRegistryLoaded
            ? `${counts.templated} render through a template`
            : 'Mail registry not loaded'
        }
        {...(model.mailRegistryLoaded && counts.messages > 0
          ? {
              ring: {
                value: counts.templated,
                max: counts.messages,
                label: 'Messages rendered through a template',
              },
            }
          : {})}
        info={{ summary: 'Every email the API can send, each with its subject and trigger.' }}
      />
      <StatCard
        icon={FileCode2}
        label="Email templates"
        value={model.mailRegistryLoaded ? counts.templates : '—'}
        tone="info"
        sub={
          model.mailRegistryLoaded
            ? counts.unused > 0
              ? `${counts.unused} not used by any message`
              : 'All used by a message'
            : 'Mail registry not loaded'
        }
        info={{
          summary:
            'The compiled layouts messages render through, with their variables. Edited as code, not here.',
        }}
      />
      <StatCard
        icon={AppWindow}
        label="In-app templates"
        value={counts.inApp}
        tone="neutral"
        sub={`${counts.editable} with a console editor`}
        info={{
          summary:
            'Data definitions the app ships — plan templates, interview rubrics, memory-scene starters — and where each is edited.',
        }}
      />
      <StatCard
        icon={Send}
        label="Outbound mail"
        value={delivery ? (delivery.configured ? 'Live' : 'Off') : '—'}
        tone={delivery ? (delivery.configured ? 'good' : 'bad') : 'neutral'}
        alarm={delivery ? !delivery.configured : false}
        sub={
          delivery
            ? delivery.configured
              ? `via ${delivery.provider}`
              : 'Sends are logged and dropped'
            : 'No answer from the API yet'
        }
        info={{
          summary: 'Whether this deploy can deliver mail at all. Details in the Delivery panel.',
        }}
      />
      <StatCard
        icon={ShieldCheck}
        label="Health notes"
        value={model.warnings.length}
        tone={attention > 0 ? 'warn' : 'good'}
        sub={attention > 0 ? `${attention} need attention` : 'Nothing needs attention'}
        info={{ summary: 'Entries in the Registry health panel; amber ones affect delivery.' }}
      />
    </StatGrid>
  );
}

function LoadFailure({ model, announce }: { model: TemplatesModel; announce: boolean }) {
  return (
    // `announce` on exactly one panel: the same failure renders in three, and
    // three role="alert" nodes is the message read three times.
    <div {...(announce ? { role: 'alert' } : {})} className="flex flex-col items-start gap-1.5">
      <p className="text-xs text-bad">Could not load the mail registry.</p>
      <p className="text-[11px] text-ink3">{model.loadError}</p>
      <p className="text-[11px] text-ink3">In-app templates are still listed in the registry.</p>
      <button type="button" className={btnCls} onClick={() => void model.reload()}>
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        Try again
      </button>
    </div>
  );
}

/** How many in-app groups the list is showing — the rows are the one source. */
function inAppCount(model: TemplatesModel): number {
  return model.rows.filter((row) => row.kind === 'in-app').length;
}

function RegistryPanel({ model }: { model: TemplatesModel }) {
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
            <Search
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
            ref={filterButtonRef}
            type="button"
            className={cn(btnCls, 'shrink-0 justify-center')}
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <ListFilter className="h-3.5 w-3.5" aria-hidden="true" />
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
              <button type="button" className={btnCls} onClick={model.clearFilters}>
                Clear
              </button>
              <button type="button" className={primaryBtnCls} onClick={() => setFiltersOpen(false)}>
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

const rowKey = (row: TemplateRow) => row.key;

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
        ref={triggerRef}
        type="button"
        className="inline-grid size-8 place-items-center rounded-lg border border-transparent text-ink3 outline-none transition hover:border-edge hover:bg-panel2 hover:text-ink focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
        aria-label={`Actions for ${row.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>
      <Popover
        open={open}
        onClose={() => onOpenChange(false)}
        anchorRef={triggerRef}
        role="menu"
        label={`Actions for ${row.name}`}
        className="w-48"
      >
        <button type="button" role="menuitem" className={itemClass} onClick={() => run(onSelect)}>
          <Eye className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          View template
        </button>
        <button
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => run(() => guardedNavigate(editorPath))}
        >
          <FileCode2 className="h-3.5 w-3.5 text-warn" aria-hidden="true" />
          Open editor
        </button>
      </Popover>
    </>
  );
}

function PreviewPanel({ model }: { model: TemplatesModel }) {
  const selected = model.selected;
  const canOpenEditor = useCanOpenEditor();
  if (!selected) {
    return <div className={consoleChrome.empty}>Select a template to preview it.</div>;
  }
  if (!selected.previewable) {
    return (
      <div className="flex h-full flex-col items-start gap-2">
        <p className="text-xs text-ink2">{selected.name} has no rendered form.</p>
        {/* Only an in-app row reaches this: every mail row is previewable. */}
        <p className="text-[11px] leading-relaxed text-ink3">
          These are data definitions the app consumes rather than documents — a preview would be a
          screenshot of a feature, not a render of a template.
        </p>
        {selected.entries.length > 0 ? (
          <ul className="flex flex-wrap gap-1">
            {selected.entries.map((entry) => (
              <li key={entry} className={consoleChrome.badge}>
                {entry}
              </li>
            ))}
          </ul>
        ) : null}
        {canOpenEditor && selected.editorPath ? (
          <GuardedLink to={selected.editorPath} className={btnCls}>
            Open the editor
          </GuardedLink>
        ) : null}
      </div>
    );
  }
  return (
    <TemplatePreview
      actions={<SendTestButton row={selected} configured={model.delivery?.configured ?? false} />}
      html={model.preview.html}
      title={selected.name}
      loading={model.preview.loading}
      error={model.preview.error}
      width={model.previewWidth}
      onWidthChange={model.setPreviewWidth}
      onRetry={() => void model.reloadPreview(selected)}
    />
  );
}

/**
 * "Send test to me": the rendered sample, mailed to the operator's own inbox.
 *
 * The server takes no recipient, so the confirm names the one address it can
 * reach. Disabled with the reason when delivery is off or the grant is view-only.
 */
function SendTestButton({ row, configured }: { row: TemplateRow; configured: boolean }) {
  const canManage = useAdminModulePermission('templates', 'manage');
  const { profile } = useAuth();
  const { toast } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const email = typeof profile?.email === 'string' ? profile.email.trim() : '';
  if (row.kind === 'in-app') return null;
  const blocked = !canManage
    ? 'Sending a test needs manage access to Templates.'
    : !configured
      ? 'Outbound mail is not configured on this deploy.'
      : !email
        ? 'Your account has no email address.'
        : '';
  // A refusal is thrown so the confirm stays open with it; a normal return
  // closes the dialog as though the test had gone out.
  const send = async () => {
    const res = await sendMailTest(row.kind === 'message' ? 'message' : 'template', row.id);
    if (!res.ok) {
      const reason = res.error || 'Could not send the test email';
      throw new Error(res.status === 429 ? `Slow down — ${reason}` : reason);
    }
    toast(`Test sent to ${res.data.to}`, 'good');
  };
  return (
    <>
      <button
        type="button"
        className={btnCls}
        disabled={Boolean(blocked)}
        title={blocked || `Send a test of ${row.name} to ${email}`}
        onClick={() => setConfirmOpen(true)}
      >
        <Send className="h-3.5 w-3.5" aria-hidden="true" />
        Send test to me
      </button>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Send a test email?"
        description={`${row.name} is rendered with its sample data, marked [Test], and sent only to your own inbox.`}
        confirmLabel={`Send to ${email}`}
        onConfirm={send}
      />
    </>
  );
}

function DetailsPanel({ model }: { model: TemplatesModel }) {
  const canOpenEditor = useCanOpenEditor();
  const row = model.selected;
  const headingRef = useRef<HTMLHeadingElement>(null);

  /**
   * Selects a row and puts focus somewhere that still exists.
   *
   * Both cross-panel controls delete themselves by working: a message row
   * carries no `usedBy`, so the badge that jumped here unmounts, and a template
   * row carries no `templateId`, so the "Open the … template" button unmounts
   * too. Focus would land on `<body>` and a keyboard user would restart from
   * the top of the console, so it moves to this panel's heading — which has
   * just been rewritten to name whatever they selected.
   */
  const goTo = (key: string) => {
    model.setSelectedKey(key);
    requestAnimationFrame(() => headingRef.current?.focus());
  };
  if (!row) {
    return <div className={consoleChrome.empty}>Select a template to see how it is built.</div>;
  }
  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5 overflow-y-auto pr-1">
      <header className="flex flex-col gap-1">
        {/* Focusable so `goTo` has somewhere to land, with a real focus ring:
            `outline-none` here would hide the move from the keyboard users the
            whole mechanism exists for. */}
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="rounded text-sm font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
        >
          {row.name}
        </h3>
        <p className={consoleChrome.metaLabel}>{kindLabel(row.kind)}</p>
        {row.description ? (
          <p className="text-xs leading-relaxed text-ink2">{row.description}</p>
        ) : null}
      </header>

      <dl className="flex flex-col gap-1.5">
        {row.subject ? <DetailChip label="Subject" value={row.subject} /> : null}
        {/* An in-app group has no send to be triggered; what `trigger` carries
            for it is where the definitions live and how they change. Labelling
            that "Trigger" asked the operator to read it as something it is not. */}
        <DetailChip label={row.kind === 'in-app' ? 'Stored' : 'Trigger'} value={row.trigger} />
        {/* Humanised, matching the filter that offers the same values — the raw
            codes were the one place this panel spoke in schema. */}
        <DetailChip label="Audience" value={audienceLabel(row.audience)} />
        <DetailChip label="Renders as" value={row.engine} />
        <DetailChip label="Source" value={`${row.repo}/${row.sourcePath}`} />
      </dl>

      {row.notes ? (
        <section className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-2">
          <h4 className={cn(consoleChrome.metaLabel, 'mb-1')}>Operator notes</h4>
          <p className="text-[11px] leading-relaxed text-ink2">{row.notes}</p>
        </section>
      ) : null}

      {row.variables.length > 0 ? (
        <section>
          <h4 className={cn(consoleChrome.metaLabel, 'mb-1')}>
            Variables · {row.variables.length}
          </h4>
          <ul className="flex flex-col gap-1">
            {row.variables.map((variable) => (
              <li
                key={variable.name}
                className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-2"
              >
                <p className="flex flex-wrap items-center gap-1.5">
                  <code className="font-mono text-[11px] font-semibold text-ink">
                    {variable.name}
                  </code>
                  <span className="font-mono text-[10px] text-ink3">{variable.type}</span>
                  {variable.required ? (
                    <span
                      className={cn(
                        consoleChrome.badge,
                        'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] text-warn',
                      )}
                    >
                      required
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-ink3">
                  {variable.description}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {row.usedBy.length > 0 ? (
        <section>
          <h4 className={cn(consoleChrome.metaLabel, 'mb-1')}>
            Messages using it · {row.usedBy.length}
          </h4>
          <ul className="flex flex-wrap gap-1">
            {row.usedBy.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  className={cn(
                    consoleChrome.badge,
                    'hover:border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] hover:text-accent',
                  )}
                  onClick={() => goTo(`message:${id}`)}
                >
                  {id}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Only offered when the target row is actually present. The API ships
          separately from this console, so a message can name a template this
          snapshot does not carry — and selecting a missing key blanks both the
          preview and these details with no way back. */}
      {row.templateId && model.rows.some((r) => r.key === `template:${row.templateId}`) ? (
        <button
          type="button"
          className={cn(btnCls, 'self-start')}
          onClick={() => goTo(`template:${row.templateId}`)}
        >
          <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
          Open the {row.templateId} template
        </button>
      ) : row.templateId ? (
        <p className="text-[11px] text-ink3">
          Renders through <code className="font-mono text-ink2">{row.templateId}</code>, which this
          API did not return.
        </p>
      ) : null}

      {row.entries.length > 0 ? (
        <section>
          <h4 className={cn(consoleChrome.metaLabel, 'mb-1')}>
            Shipped entries · {row.entries.length}
          </h4>
          <ul className="flex flex-wrap gap-1">
            {row.entries.map((entry) => (
              <li key={entry} className={consoleChrome.badge}>
                {entry}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {canOpenEditor && row.editorPath ? (
        <GuardedLink to={row.editorPath} className={cn(btnCls, 'self-start')}>
          Open the editor
        </GuardedLink>
      ) : null}
    </div>
  );
}

function DetailChip({ label, value }: { label: string; value: string }) {
  return (
    <div className={consoleChrome.statusChip}>
      <dt className={consoleChrome.statusChipLabel}>{label}</dt>
      <dd
        className={cn(consoleChrome.statusChipValue, 'min-w-0 max-w-full break-words text-right')}
      >
        {value}
      </dd>
    </div>
  );
}

function DeliveryPanel({ model }: { model: TemplatesModel }) {
  const delivery = model.delivery;
  if (!delivery) {
    return (
      <div className={consoleChrome.empty}>
        <span>Delivery status comes from the API, which has not answered yet on this load.</span>
        <button type="button" className={btnCls} onClick={() => void model.reload()}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <div
        className={cn(
          'flex items-center gap-2 rounded-lg border px-2.5 py-1.5',
          delivery.configured
            ? 'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)]'
            : 'border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)]',
        )}
      >
        <Mail
          className={cn('h-4 w-4 shrink-0', delivery.configured ? 'text-good' : 'text-bad')}
          aria-hidden="true"
        />
        <p className="text-xs font-semibold text-ink">
          {delivery.configured
            ? `Outbound email is live via ${delivery.provider}`
            : 'Outbound email is not configured'}
        </p>
      </div>
      <dl className="flex flex-col gap-1.5">
        <DetailChip label="From" value={delivery.from || '— unset —'} />
        <DetailChip label="Ops inbox" value={delivery.contactTo || '— unset —'} />
        <DetailChip label="App URL" value={delivery.appBaseUrl || '— unset —'} />
      </dl>
      {delivery.configured ? (
        <AdminDisclosure summary="What happens when a send fails">
          <p className="text-[11px] leading-relaxed text-ink3">
            Sends are best-effort throughout: a delivery failure is logged and never fails the
            operation that triggered it, so a customer can miss a mail without anything else going
            wrong.
          </p>
        </AdminDisclosure>
      ) : (
        <p className="text-[11px] leading-relaxed text-ink3">
          Every send in this registry is logged and dropped. Set RESEND_API_KEY or SMTP_HOST
          alongside SMTP_FROM to enable delivery.
        </p>
      )}
    </div>
  );
}

/** The template a "not used by any message" note is about, when it is listed. */
function warningTemplateKey(warning: TemplateWarning, model: TemplatesModel): string | null {
  if (!warning.id.startsWith('unused-')) return null;
  const key = `template:${warning.id.slice('unused-'.length)}`;
  return model.rows.some((row) => row.key === key) ? key : null;
}

function HealthPanel({ model }: { model: TemplatesModel }) {
  const setSelectedKey = model.setSelectedKey;
  const detail = useDetailRows({
    rows: model.warnings,
    keyOf: (warning) => warning.id,
    build: (warning) => {
      const templateKey = warningTemplateKey(warning, model);
      return {
        title: warning.title,
        subtitle: 'Registry health',
        icon: warning.severity === 'warn' ? AlertTriangle : Info,
        badges: (
          <span
            className={cn(
              'text-[11px] font-semibold',
              warning.severity === 'warn' ? 'text-warn' : 'text-ink3',
            )}
          >
            {warning.severity === 'warn' ? 'Needs attention' : 'For information'}
          </span>
        ),
        body: (
          <AdminDetailSection
            title="What it means"
            fields={[
              { label: 'Detail', value: warning.detail, wide: true },
              { label: 'Check', value: <code>{warning.id}</code> },
            ]}
          />
        ),
        ...(templateKey
          ? {
              actions: (
                <button
                  type="button"
                  className={btnCls}
                  onClick={() => setSelectedKey(templateKey)}
                >
                  <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Show the template
                </button>
              ),
            }
          : {}),
      };
    },
  });
  if (model.warnings.length === 0) {
    return (
      <div className={consoleChrome.empty}>
        Every template is described, renders, and is used by at least one message.
      </div>
    );
  }
  return (
    <ul className="flex flex-col gap-1.5" aria-label="Registry health notes">
      {model.warnings.map((warning, index) => (
        <li
          key={warning.id}
          {...detail.rowProps(
            index,
            cn(
              'flex gap-2 rounded-lg border p-2',
              warning.severity === 'warn'
                ? 'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)]'
                : 'border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)]',
            ),
          )}
        >
          {warning.severity === 'warn' ? (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" aria-hidden="true" />
          ) : (
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink">{warning.title}</p>
            <p
              className={cn(
                'mt-0.5 text-[11px] leading-relaxed text-ink3',
                // The sidebar carries the whole explanation once a note is clickable.
                detail.enabled && 'line-clamp-2',
              )}
            >
              {warning.detail}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
