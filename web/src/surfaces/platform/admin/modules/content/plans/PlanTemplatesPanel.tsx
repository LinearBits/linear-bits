import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DownloadIcon,
  AlertTriangleIcon,
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  BookMarkedIcon,
  CheckCircle2Icon,
  Clock3Icon,
  Loader2Icon,
  PlusIcon,
  RefreshCwIcon,
  SaveIcon,
  SearchIcon,
  SendIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { pullAdminCatalogShared } from '../contentSelection';
import { type ApiContentCourse } from '@linearbits/shared/api/types';
import { cn } from '@admin/lib/cn';
import { downloadCsv, type CsvColumn } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { consoleChrome } from '@admin/shell/console';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { useDraft } from '@admin/lib/useDraft';
import {
  Field,
  UnsavedPill,
  btnCls,
  dangerCls,
  inputCls,
  LoadingLine,
  primaryBtnCls,
  slugify,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { useToast } from '@admin/shell/ToastProvider';
import { useDiscardGuard } from '../adminUi';
import { SummaryBlockEditor } from '../SummaryBlockEditor';
import { StatCard } from '@admin/shell/StatCard';
import {
  archiveAdminPlanTemplate,
  createAdminPlanTemplate,
  deleteAdminPlanTemplate,
  fetchAdminPlanTemplate,
  fetchAdminPlanTemplates,
  publishAdminPlanTemplate,
  reorderAdminPlanTemplates,
  restoreAdminPlanTemplate,
  updateAdminPlanTemplate,
  type AdminPlanTemplate,
  type PlanTemplateWrite,
} from './planTemplatesApi';

type Draft = {
  id: string;
  title: string;
  tagline: string;
  icon: string;
  accent: string;
  targetMinutes: string;
  sortOrder: number;
  itemIds: string[];
};

const PLAN_TEMPLATE_CSV_COLUMNS: readonly CsvColumn<AdminPlanTemplate>[] = [
  { header: 'id', value: (t) => t.id },
  { header: 'title', value: (t) => t.title },
  { header: 'tagline', value: (t) => t.tagline },
  { header: 'status', value: (t) => t.status },
  { header: 'sort_order', value: (t) => t.sortOrder },
  { header: 'is_free_set', value: (t) => t.isFreeSet },
  { header: 'target_minutes', value: (t) => t.targetMinutes },
  { header: 'item_count', value: (t) => t.stats.itemCount },
  { header: 'unresolved_count', value: (t) => t.stats.unresolvedCount },
  { header: 'referenced_plan_count', value: (t) => t.referencedPlanCount },
  { header: 'version', value: (t) => t.version },
  { header: 'published_at', value: (t) => t.publishedAt },
  { header: 'archived_at', value: (t) => t.archivedAt },
  { header: 'created_at', value: (t) => t.createdAt },
  { header: 'updated_at', value: (t) => t.updatedAt },
];

const EMPTY_DRAFT: Draft = {
  id: '',
  title: '',
  tagline: '',
  icon: 'BookMarked',
  accent: '',
  targetMinutes: '',
  sortOrder: 0,
  itemIds: [],
};

function draftFromTemplate(template: AdminPlanTemplate): Draft {
  return {
    id: template.id,
    title: template.title,
    tagline: template.tagline,
    icon: template.icon,
    accent: template.accent ?? '',
    targetMinutes: template.targetMinutes?.toString() ?? '',
    sortOrder: template.sortOrder,
    itemIds: template.items.map((item) => item.itemId),
  };
}

function normalizeDraft(draft: Draft, creating: boolean): PlanTemplateWrite {
  return {
    ...(creating ? { id: slugify(draft.id || draft.title) } : {}),
    title: draft.title.trim(),
    tagline: draft.tagline.trim(),
    icon: draft.icon.trim() || 'BookMarked',
    accent: draft.accent.trim() || null,
    targetMinutes: draft.targetMinutes.trim() ? Number(draft.targetMinutes) : null,
    sortOrder: Number(draft.sortOrder) || 0,
    itemIds: draft.itemIds,
  };
}

function validateDraft(draft: Draft, creating: boolean) {
  if (!draft.title.trim()) return 'Title is required.';
  if (creating && !slugify(draft.id || draft.title)) return 'A valid template id is required.';
  if (draft.accent && !/^#[0-9a-f]{6}$/i.test(draft.accent)) {
    return 'Accent must be a six-digit hex color.';
  }
  const minutes = Number(draft.targetMinutes);
  if (
    draft.targetMinutes.trim() &&
    (!Number.isInteger(minutes) || minutes < 1 || minutes > 10080)
  ) {
    return 'Target minutes must be a whole number between 1 and 10080.';
  }
  if (
    !Number.isInteger(draft.sortOrder) ||
    draft.sortOrder < -1_000_000 ||
    draft.sortOrder > 1_000_000
  ) {
    return 'Sort order must be a whole number between -1000000 and 1000000.';
  }
  return '';
}

type CatalogOption = {
  id: string;
  title: string;
  live: boolean;
  difficulty: string | undefined;
  estimatedMinutes: number;
};

function flattenCatalog(courses: ApiContentCourse[] | null): CatalogOption[] {
  const items: CatalogOption[] = [];
  for (const course of courses ?? []) {
    for (const topic of course.topics ?? []) {
      for (const item of topic.items ?? []) {
        items.push({
          id: item.id,
          title: item.title || item.id,
          live: !course.archived && !topic.archived && !item.archived && item.published !== false,
          difficulty: item.difficulty,
          estimatedMinutes: item.estimatedMinutes ?? 15,
        });
      }
    }
  }
  return items.sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}

type PendingAction = 'publish' | 'archive' | 'restore' | 'delete' | null;

export function PlanTemplatesPanel() {
  const { toast } = useToast();
  const canEdit = useAdminPermission('content', 'edit');
  const request = useLatestRequest();
  const [templates, setTemplates] = useState<AdminPlanTemplate[]>([]);
  const [selected, setSelected] = useState<AdminPlanTemplate | null>(null);
  const [creating, setCreating] = useState(false);
  const { draft, setDraft, dirty, commit: commitDraft } = useDraft<Draft>(EMPTY_DRAFT);
  const [catalog, setCatalog] = useState<ApiContentCourse[] | null>(null);
  const [addItemID, setAddItemID] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('active');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  useUnsavedChangesWarning(dirty);

  const applyTemplate = useCallback(
    (template: AdminPlanTemplate) => {
      const next = draftFromTemplate(template);
      setSelected(template);
      setCreating(false);
      commitDraft(next);
      setAddItemID('');
      setError('');
    },
    [commitDraft],
  );

  const load = useCallback(
    async (preferredID?: string) => {
      const requestID = request.begin();
      setLoading(true);
      try {
        const [rows, nextCatalog] = await Promise.all([
          fetchAdminPlanTemplates(),
          pullAdminCatalogShared({ reuseSettled: true }),
        ]);
        // The list opens on "Draft + published", so an archived first row would be
        // selected while no row in the list shows as selected.
        const id =
          preferredID && rows.some((row) => row.id === preferredID)
            ? preferredID
            : (rows.find((row) => row.status !== 'archived') ?? rows[0])?.id;
        const detail = id ? await fetchAdminPlanTemplate(id) : null;
        if (!request.isLatest(requestID)) return;
        setTemplates(rows);
        setCatalog(nextCatalog);
        if (detail) {
          applyTemplate(detail!);
        } else {
          setCreating(true);
          setSelected(null);
          commitDraft(EMPTY_DRAFT);
        }
        setError('');
      } catch (loadError) {
        if (!request.isLatest(requestID)) return;
        setError(loadError instanceof Error ? loadError.message : 'Plan templates could not load');
      } finally {
        if (request.isLatest(requestID)) setLoading(false);
      }
    },
    [applyTemplate, commitDraft, request],
  );

  useEffect(() => {
    void load();
    return () => {
      request.begin();
    };
  }, [load, request]);

  const { guard: guardDiscard, dialog: discardDialog } = useDiscardGuard({
    dirty,
    title: 'Discard plan-template changes?',
    description: 'The ordered item list and template fields have unsaved edits.',
  });

  const openTemplate = (id: string) => {
    if (selected?.id === id && !creating) return;
    guardDiscard(() => {
      const requestID = request.begin();
      setLoading(true);
      void fetchAdminPlanTemplate(id)
        .then((detail) => {
          if (request.isLatest(requestID)) applyTemplate(detail);
        })
        .catch((loadError: unknown) => {
          if (request.isLatest(requestID)) {
            setError(loadError instanceof Error ? loadError.message : 'Template could not load');
          }
        })
        .finally(() => {
          if (request.isLatest(requestID)) setLoading(false);
        });
    });
  };

  const startNew = () => {
    if (!canEdit) return;
    guardDiscard(() => {
      request.begin();
      const next = { ...EMPTY_DRAFT, sortOrder: templates.length * 10 };
      setCreating(true);
      setSelected(null);
      commitDraft(next);
      setError('');
    });
  };

  const save = useCallback(async () => {
    // Neither creating nor holding a template happens when the first load fails;
    // the update branch below would then dereference a null `selected`.
    if (!canEdit || !dirty || saving || (!creating && !selected)) return;
    const validationError = validateDraft(draft, creating);
    if (validationError) {
      setError(validationError);
      return;
    }
    setSaving(true);
    const input = normalizeDraft(draft, creating);
    const result = creating
      ? await createAdminPlanTemplate(input)
      : await updateAdminPlanTemplate(selected!.id, {
          ...input,
          expectedVersion: selected!.version,
        });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    applyTemplate(result.data);
    toast(creating ? 'Plan template created' : 'Plan template saved', 'good');
    const rows = await fetchAdminPlanTemplates().catch(() => null);
    if (rows) setTemplates(rows);
  }, [applyTemplate, canEdit, creating, dirty, draft, saving, selected, toast]);

  const saveScope = useAdminSaveShortcut(() => void save(), canEdit && dirty && !saving);

  const catalogOptions = useMemo(() => flattenCatalog(catalog), [catalog]);
  const previewByID = useMemo(() => {
    const preview = new Map(catalogOptions.map((option) => [option.id, option]));
    for (const item of selected?.items ?? []) {
      const catalogItem = preview.get(item.itemId);
      preview.set(item.itemId, {
        id: item.itemId,
        title: item.title || catalogItem?.title || item.itemId,
        live: item.resolved,
        difficulty: item.difficulty || catalogItem?.difficulty,
        estimatedMinutes: item.estimatedMinutes ?? catalogItem?.estimatedMinutes ?? 15,
      });
    }
    return preview;
  }, [catalogOptions, selected?.items]);
  const addableOptions = useMemo(() => {
    const chosen = new Set(draft.itemIds);
    return catalogOptions.filter((option) => !chosen.has(option.id));
  }, [catalogOptions, draft.itemIds]);
  const selectedAddID =
    (addItemID && addableOptions.some((o) => o.id === addItemID)
      ? addItemID
      : addableOptions[0]?.id) ?? '';

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((template) => {
      if (status === 'active' && template.status === 'archived') return false;
      if (status !== 'active' && status !== 'all' && template.status !== status) return false;
      return (
        !q ||
        template.id.toLowerCase().includes(q) ||
        template.title.toLowerCase().includes(q) ||
        template.tagline.toLowerCase().includes(q)
      );
    });
  }, [query, status, templates]);

  /** The list as filtered on screen; the audit row is written before the file. */
  const exportTemplates = async () => {
    setExporting(true);
    try {
      await recordConsoleExport('plan_templates', filteredTemplates.length, {
        q: query.trim(),
        status,
      });
      downloadCsv('plan-templates', PLAN_TEMPLATE_CSV_COLUMNS, filteredTemplates);
      toast(
        `Exported ${filteredTemplates.length} template${filteredTemplates.length === 1 ? '' : 's'}`,
        'good',
      );
    } catch (exportError) {
      toast(
        `Export not recorded, so no file was made: ${exportError instanceof Error ? exportError.message : String(exportError)}`,
        'bad',
      );
    } finally {
      setExporting(false);
    }
  };

  const addItem = () => {
    if (!canEdit || !selectedAddID || draft.itemIds.includes(selectedAddID)) return;
    setDraft((current) => ({ ...current, itemIds: [...current.itemIds, selectedAddID] }));
    setAddItemID('');
  };

  const moveItem = (index: number, delta: number) => {
    if (!canEdit) return;
    const target = index + delta;
    if (target < 0 || target >= draft.itemIds.length) return;
    setDraft((current) => {
      const next = [...current.itemIds];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return { ...current, itemIds: next };
    });
  };

  const moveTemplate = async (id: string, delta: number) => {
    // Swap with the neighbour the operator can see: the list is filtered, and
    // swapping with a hidden archived row "succeeded" with nothing moving.
    const visibleIndex = filteredTemplates.findIndex((template) => template.id === id);
    const neighbour = filteredTemplates[visibleIndex + delta];
    const index = templates.findIndex((template) => template.id === id);
    const target = neighbour ? templates.findIndex((template) => template.id === neighbour.id) : -1;
    if (!canEdit || visibleIndex < 0 || index < 0 || target < 0 || dirty) return;
    const ordered = [...templates];
    [ordered[index], ordered[target]] = [ordered[target]!, ordered[index]!];
    setReordering(true);
    const result = await reorderAdminPlanTemplates(ordered);
    if (!result.ok) {
      // Re-read the versions: a stale list makes every later move conflict again.
      await load(selected?.id);
      setReordering(false);
      setError(result.error);
      return;
    }
    setReordering(false);
    setTemplates(result.data.rows);
    if (selected) {
      try {
        applyTemplate(await fetchAdminPlanTemplate(selected.id));
      } catch (reorderError) {
        setError(
          reorderError instanceof Error
            ? reorderError.message
            : 'Reordered template could not reload',
        );
      }
    }
    toast('Template order saved', 'good');
  };

  const confirmAction = async () => {
    if (!canEdit || !selected || !pendingAction) return;
    const action = pendingAction;
    const result =
      action === 'publish'
        ? await publishAdminPlanTemplate(selected.id, selected.version)
        : action === 'archive'
          ? await archiveAdminPlanTemplate(selected.id, selected.version)
          : action === 'restore'
            ? await restoreAdminPlanTemplate(selected.id, selected.version)
            : await deleteAdminPlanTemplate(selected.id, selected.version);
    if (!result.ok) throw new Error(result.error);
    if (action === 'delete') {
      toast('Plan template deleted', 'good');
      await load();
      return;
    }
    applyTemplate(result.data as AdminPlanTemplate);
    toast(
      action === 'publish'
        ? 'Plan template published'
        : action === 'archive'
          ? 'Plan template archived'
          : 'Plan template restored',
      'good',
    );
    const rows = await fetchAdminPlanTemplates().catch(() => null);
    if (rows) setTemplates(rows);
  };

  const unresolvedDraftIDs = draft.itemIds.filter((id) => !previewByID.get(id)?.live);
  const draftStats = draft.itemIds.reduce(
    (stats, id) => {
      const item = previewByID.get(id);
      if (!item?.live) return stats;
      stats.estimatedMinutes += item.estimatedMinutes;
      if (item.difficulty === 'Easy') stats.easy += 1;
      if (item.difficulty === 'Medium') stats.medium += 1;
      if (item.difficulty === 'Hard') stats.hard += 1;
      return stats;
    },
    { estimatedMinutes: 0, easy: 0, medium: 0, hard: 0 },
  );
  const canPublish =
    Boolean(selected) &&
    !dirty &&
    selected?.status !== 'archived' &&
    draft.itemIds.length > 0 &&
    unresolvedDraftIDs.length === 0;
  // Why Publish is off, said on the button rather than left to guesswork.
  const publishBlocked = dirty
    ? 'Save your changes before publishing.'
    : draft.itemIds.length === 0
      ? 'Add at least one catalog item before publishing.'
      : unresolvedDraftIDs.length > 0
        ? `Resolve or remove ${unresolvedDraftIDs.length} unresolved item${unresolvedDraftIDs.length === 1 ? '' : 's'} before publishing.`
        : '';
  const itemsManagedInFreeSet = selected?.isFreeSet === true;
  // After a failed first load there is no template and no new draft to edit.
  const editorReady = creating || selected !== null;
  const fieldsDisabled = !canEdit || !editorReady || selected?.status === 'archived' || saving;
  const itemControlsDisabled = fieldsDisabled || itemsManagedInFreeSet;

  if (loading && templates.length === 0 && !creating) {
    return <LoadingLine>Loading plan templates…</LoadingLine>;
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-auto">
      {error ? (
        <div
          role="alert"
          className="flex shrink-0 items-start justify-between gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] px-3 py-1.5 text-xs text-bad"
        >
          <span>{error}</span>
          <button
            tabIndex={0}
            type="button"
            className="rounded p-0.5 hover:bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--bad)_40%,transparent)]"
            aria-label="Dismiss error"
            onClick={() => setError('')}
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <div
        className="grid min-h-0 flex-1 gap-3 overflow-auto"
        style={{
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 21rem), 1fr))',
          gridAutoRows: 'minmax(24rem, 1fr)',
        }}
      >
        <aside className="flex min-h-0 flex-col gap-2 overflow-y-auto rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_25%,transparent)] p-2">
          {canEdit ? (
            <button
              tabIndex={saving ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={saving}
              onClick={startNew}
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
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Title or id"
            />
          </label>
          <select
            className={inputCls}
            aria-label="Filter plan template status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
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
                onClick={() => void exportTemplates()}
                aria-label="Export plan templates CSV"
                title="Export the listed templates as CSV"
              >
                <DownloadIcon className="h-3 w-3" aria-hidden="true" /> CSV
              </button>
              <button
                tabIndex={loading ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={loading}
                onClick={() => guardDiscard(() => void load(selected?.id))}
              >
                <RefreshCwIcon className={cn('h-3 w-3', loading && 'animate-spin')} /> Refresh
              </button>
            </span>
          </div>
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto" aria-label="Plan templates">
            {filteredTemplates.length === 0 ? (
              <li className={consoleChrome.empty}>
                {templates.length === 0
                  ? canEdit
                    ? 'No plan templates yet. Create the first draft to get started.'
                    : 'No plan templates yet.'
                  : 'No templates match this search and status filter.'}
              </li>
            ) : null}
            {filteredTemplates.map((template, index) => {
              return (
                <li key={template.id} className="flex items-stretch gap-1">
                  <button
                    tabIndex={0}
                    type="button"
                    className={cn(
                      'min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-left transition',
                      selected?.id === template.id && !creating
                        ? 'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]'
                        : 'border-edge bg-panel hover:border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)]',
                    )}
                    onClick={() => openTemplate(template.id)}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span
                        className="truncate text-xs font-semibold text-ink"
                        title={template.title}
                      >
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
                        onClick={() => void moveTemplate(template.id, -1)}
                      >
                        <ArrowUpIcon className="h-3 w-3" />
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        className="rounded border border-edge px-1 text-ink3 hover:text-accent disabled:opacity-30"
                        aria-label={`Move ${template.title} down`}
                        disabled={reordering || dirty || index >= filteredTemplates.length - 1}
                        onClick={() => void moveTemplate(template.id, 1)}
                      >
                        <ArrowDownIcon className="h-3 w-3" />
                      </button>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </aside>

        <section
          ref={saveScope}
          className="min-h-0 overflow-y-auto rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_20%,transparent)] p-3"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-ink" title={selected?.title}>
                {selected?.title ?? (creating && canEdit ? 'New template' : 'No template selected')}
              </h3>
              <p className="font-mono text-[10px] text-ink3">
                {selected
                  ? `${selected.id} · revision ${selected.version}`
                  : creating && canEdit
                    ? 'Draft until explicitly published'
                    : 'No templates available'}
              </p>
            </div>
            {dirty ? <UnsavedPill /> : selected ? <StatusBadge status={selected.status} /> : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Template id"
              required
              hint={creating ? 'Permanent lowercase slug.' : 'IDs cannot change after creation.'}
            >
              <input
                className={inputCls}
                value={draft.id}
                disabled={!creating || !canEdit || saving}
                onChange={(event) =>
                  // Not `slugify`: it trims a trailing hyphen, so "tree-" typed
                  // key by key came back as "tree" and the id became "treemastery".
                  // Save slugifies the finished id.
                  setDraft((current) => ({
                    ...current,
                    id: event.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, '-')
                      .replace(/^-+/, '')
                      .slice(0, 120),
                  }))
                }
              />
            </Field>
            <Field label="Title" required>
              <input
                className={inputCls}
                value={draft.title}
                disabled={fieldsDisabled}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, title: event.target.value }))
                }
              />
            </Field>
            <Field label="Tagline" className="sm:col-span-2">
              <SummaryBlockEditor
                value={draft.tagline}
                disabled={fieldsDisabled}
                minHeightClass="min-h-20 resize-y"
                placeholder="Write template tagline or type / for commands..."
                onChange={(tagline) => setDraft((current) => ({ ...current, tagline }))}
              />
            </Field>
            <Field label="Icon" hint="Lucide icon name, for example BookMarked.">
              <input
                className={inputCls}
                value={draft.icon}
                disabled={fieldsDisabled}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, icon: event.target.value }))
                }
              />
            </Field>
            <Field label="Accent" hint="Optional six-digit hex color.">
              <div className="flex gap-2">
                <input
                  className="h-8 w-10 shrink-0 rounded-lg border border-edge bg-panel2 p-0.5"
                  type="color"
                  aria-label="Accent color picker"
                  value={draft.accent || '#38bdf8'}
                  disabled={fieldsDisabled}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, accent: event.target.value }))
                  }
                />
                <input
                  className={inputCls}
                  value={draft.accent}
                  disabled={fieldsDisabled}
                  placeholder="No accent"
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, accent: event.target.value }))
                  }
                />
              </div>
            </Field>
            <Field label="Target minutes" hint="Optional learner-facing time budget.">
              <input
                className={inputCls}
                type="number"
                min={1}
                max={10080}
                value={draft.targetMinutes}
                disabled={fieldsDisabled}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, targetMinutes: event.target.value }))
                }
              />
            </Field>
            <Field label="Sort order" hint="Sidebar arrows update this across all templates.">
              <input
                className={inputCls}
                type="number"
                min={-1000000}
                max={1000000}
                value={draft.sortOrder}
                disabled={fieldsDisabled}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    sortOrder: Number(event.target.value) || 0,
                  }))
                }
              />
            </Field>
          </div>

          <div className="mt-3 space-y-2 border-t border-edge pt-3">
            {itemsManagedInFreeSet ? (
              <p className="rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] px-2.5 py-1.5 text-xs text-accent">
                Free Practice v1 has a fixed ordered list. Template metadata remains editable here.
              </p>
            ) : null}
            <div className="flex flex-wrap items-end gap-2">
              <Field
                label="Add catalog item"
                className="min-w-52 flex-1"
                hint="Only catalog-backed IDs can be added from this control."
              >
                <select
                  className={inputCls}
                  value={selectedAddID}
                  disabled={itemControlsDisabled}
                  onChange={(event) => setAddItemID(event.target.value)}
                >
                  {!selectedAddID ? <option value="">Select a problem or lesson…</option> : null}
                  {addableOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.title} · {option.id}
                      {option.live ? '' : ' · not live'}
                    </option>
                  ))}
                </select>
              </Field>
              <button
                tabIndex={!selectedAddID || itemControlsDisabled ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={!selectedAddID || itemControlsDisabled}
                onClick={addItem}
              >
                <PlusIcon className="h-3.5 w-3.5" /> Add
              </button>
            </div>

            {draft.itemIds.length === 0 ? (
              <p className={consoleChrome.empty}>
                Add at least one catalog item before publishing.
              </p>
            ) : (
              <ol className="space-y-1" aria-label="Ordered plan template items">
                {draft.itemIds.map((id, index) => {
                  const item = previewByID.get(id);
                  return (
                    <li
                      key={id}
                      className={cn(
                        'flex items-center gap-2 rounded-lg border px-2 py-1.5',
                        item?.live
                          ? 'border-edge bg-panel'
                          : 'border-[color:color-mix(in_srgb,var(--warn)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)]',
                      )}
                    >
                      <span className="w-5 text-center font-mono text-[10px] text-ink3">
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-ink">
                          {item?.title ?? id}
                        </span>
                        <span className="block truncate font-mono text-[9px] text-ink3">{id}</span>
                      </span>
                      {!item?.live ? (
                        <span className="flex items-center gap-1 text-[9px] font-bold uppercase text-warn">
                          <AlertTriangleIcon className="h-3 w-3" /> Unresolved
                        </span>
                      ) : null}
                      <button
                        tabIndex={0}
                        type="button"
                        className={btnCls}
                        aria-label={`Move ${id} up`}
                        disabled={itemControlsDisabled || index === 0}
                        onClick={() => moveItem(index, -1)}
                      >
                        <ArrowUpIcon className="h-3 w-3" />
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        className={btnCls}
                        aria-label={`Move ${id} down`}
                        disabled={itemControlsDisabled || index === draft.itemIds.length - 1}
                        onClick={() => moveItem(index, 1)}
                      >
                        <ArrowDownIcon className="h-3 w-3" />
                      </button>
                      <button
                        tabIndex={itemControlsDisabled ? -1 : 0}
                        type="button"
                        className={dangerCls}
                        aria-label={`Remove ${id}`}
                        disabled={itemControlsDisabled}
                        onClick={() =>
                          setDraft((current) => ({
                            ...current,
                            itemIds: current.itemIds.filter((itemID) => itemID !== id),
                          }))
                        }
                      >
                        <Trash2Icon className="h-3 w-3" />
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard
              icon={BookMarkedIcon}
              label="Items"
              value={draft.itemIds.length}
              {...(draft.itemIds.length > 0
                ? { bars: [draftStats.easy, draftStats.medium, draftStats.hard] }
                : {})}
              sub="Easy · medium · hard"
            />
            <StatCard
              icon={CheckCircle2Icon}
              label="Resolved"
              value={draft.itemIds.length - unresolvedDraftIDs.length}
              tone="good"
              {...(draft.itemIds.length > 0
                ? {
                    ring: {
                      value: draft.itemIds.length - unresolvedDraftIDs.length,
                      max: draft.itemIds.length,
                      label: 'Items resolved',
                    },
                  }
                : {})}
            />
            <StatCard
              icon={AlertTriangleIcon}
              label="Unresolved"
              value={unresolvedDraftIDs.length}
              tone={unresolvedDraftIDs.length ? 'warn' : 'good'}
              sub={unresolvedDraftIDs.length ? 'Blocks publishing' : 'All items live'}
            />
            <StatCard
              icon={Clock3Icon}
              label="Preview time"
              value={`${draftStats.estimatedMinutes}m`}
              tone="info"
              sub="Sum of item estimates"
            />
          </div>
          {selected ? (
            <p className="mt-2 text-[11px] text-ink3">
              Difficulty preview: {draftStats.easy} easy · {draftStats.medium} medium ·{' '}
              {draftStats.hard} hard. {selected.referencedPlanCount} learner plan
              {selected.referencedPlanCount === 1 ? '' : 's'} reference this template.
            </p>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-edge pt-2.5">
            {canEdit ? (
              <>
                <button
                  tabIndex={0}
                  type="button"
                  className={primaryBtnCls}
                  disabled={!dirty || saving || !editorReady || selected?.status === 'archived'}
                  onClick={() => void save()}
                >
                  {saving ? (
                    <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <SaveIcon className="h-3.5 w-3.5" />
                  )}
                  {creating ? 'Create draft' : 'Save changes'}
                </button>
                {!creating && selected?.status === 'draft' ? (
                  <>
                    <button
                      tabIndex={!canPublish ? -1 : 0}
                      type="button"
                      className={btnCls}
                      disabled={!canPublish}
                      title={publishBlocked || 'Publish this template to learners'}
                      onClick={() => setPendingAction('publish')}
                    >
                      <SendIcon className="h-3.5 w-3.5" /> Publish
                    </button>
                    <button
                      tabIndex={dirty || selected.isFreeSet ? -1 : 0}
                      type="button"
                      className={btnCls}
                      disabled={dirty || selected.isFreeSet}
                      onClick={() => setPendingAction('archive')}
                    >
                      <ArchiveIcon className="h-3.5 w-3.5" /> Archive
                    </button>
                  </>
                ) : null}
                {!creating && selected?.status === 'published' ? (
                  <button
                    tabIndex={dirty || selected.isFreeSet ? -1 : 0}
                    type="button"
                    className={btnCls}
                    disabled={dirty || selected.isFreeSet}
                    onClick={() => setPendingAction('archive')}
                  >
                    <ArchiveIcon className="h-3.5 w-3.5" /> Archive
                  </button>
                ) : null}
                {!creating && selected?.status === 'archived' ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className={btnCls}
                    onClick={() => setPendingAction('restore')}
                  >
                    <ArchiveRestoreIcon className="h-3.5 w-3.5" /> Restore to draft
                  </button>
                ) : null}
                {!creating && selected && selected.status !== 'published' && !selected.isFreeSet ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className={dangerCls}
                    disabled={dirty || selected.referencedPlanCount > 0}
                    onClick={() => setPendingAction('delete')}
                  >
                    <Trash2Icon className="h-3.5 w-3.5" /> Delete
                  </button>
                ) : null}
              </>
            ) : null}
            {selected?.isFreeSet ? (
              <span className="rounded-full border border-[color:color-mix(in_srgb,var(--accent)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] px-2 py-0.5 text-[10px] font-semibold text-accent">
                Free practice source · protected from archive/delete
              </span>
            ) : null}
          </div>
        </section>
      </div>

      {discardDialog}
      {pendingAction && canEdit ? (
        <ConfirmDialog
          open
          onClose={() => setPendingAction(null)}
          title={actionTitle(pendingAction, selected?.title ?? '')}
          description={actionDescription(pendingAction, selected)}
          confirmLabel={actionLabel(pendingAction)}
          destructive={pendingAction === 'archive' || pendingAction === 'delete'}
          onConfirm={confirmAction}
        />
      ) : null}
    </div>
  );
}

function StatusBadge({ status }: { status: AdminPlanTemplate['status'] }) {
  return (
    <span
      className={cn(
        'shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider',
        status === 'published'
          ? 'bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good'
          : status === 'archived'
            ? 'bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn'
            : 'bg-panel2 text-ink3',
      )}
    >
      {status}
    </span>
  );
}

function actionTitle(action: Exclude<PendingAction, null>, title: string) {
  if (action === 'publish') return `Publish ${title}?`;
  if (action === 'archive') return `Archive ${title}?`;
  if (action === 'restore') return `Restore ${title}?`;
  return `Delete ${title}?`;
}

function actionLabel(action: Exclude<PendingAction, null>) {
  if (action === 'publish') return 'Publish template';
  if (action === 'archive') return 'Archive template';
  if (action === 'restore') return 'Restore template';
  return 'Delete template';
}

function actionDescription(
  action: Exclude<PendingAction, null>,
  template: AdminPlanTemplate | null,
) {
  if (action === 'publish') {
    return 'This makes the validated ordered plan available to every learner immediately.';
  }
  if (action === 'archive') {
    return 'Learners can no longer start this template. Existing learner plans keep their history.';
  }
  if (action === 'restore') {
    return 'This returns the template to draft. Review it before publishing again.';
  }
  return `This permanently removes “${template?.title ?? 'this template'}” and its ordered items. It cannot be undone.`;
}
