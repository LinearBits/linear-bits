import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  Loader2Icon,
  SaveIcon,
  SendIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { pullAdminCatalogShared } from '../contentSelection';
import { type ApiContentCourse } from '@linearbits/shared/api/types';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { useDraft } from '@admin/lib/useDraft';
import {
  UnsavedPill,
  btnCls,
  dangerCls,
  LoadingLine,
  primaryBtnCls,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { useToast } from '@admin/shell/ToastProvider';
import { useDiscardGuard } from '../adminUi';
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
} from './planTemplatesApi';
import {
  actionDescription,
  actionLabel,
  actionTitle,
  draftFromTemplate,
  EMPTY_DRAFT,
  flattenCatalog,
  normalizeDraft,
  PLAN_TEMPLATE_CSV_COLUMNS,
  validateDraft,
  type Draft,
  type PendingAction,
} from './planTemplatesHelpers';
import { PlanTemplateItemsEditor, StatusBadge } from './PlanTemplateItemsEditor';
import { PlanTemplatesSidebar } from './PlanTemplatesSidebar';
import { PlanTemplateFieldsGrid } from './PlanTemplateFieldsGrid';

export function PlanTemplatesPanel() {
  const runtime = useAppRuntime();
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
          pullAdminCatalogShared(runtime, { reuseSettled: true }),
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
    [applyTemplate, commitDraft, request, runtime],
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
        <PlanTemplatesSidebar
          canEdit={canEdit}
          saving={saving}
          loading={loading}
          exporting={exporting}
          reordering={reordering}
          dirty={dirty}
          query={query}
          status={status}
          templatesCount={templates.length}
          filteredTemplates={filteredTemplates}
          selectedId={selected?.id ?? null}
          creating={creating}
          onStartNew={startNew}
          onQueryChange={setQuery}
          onStatusChange={setStatus}
          onExport={() => void exportTemplates()}
          onRefresh={() => guardDiscard(() => void load(selected?.id))}
          onOpenTemplate={openTemplate}
          onMoveTemplate={(id, delta) => void moveTemplate(id, delta)}
        />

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

          <PlanTemplateFieldsGrid
            draft={draft}
            setDraft={setDraft}
            creating={creating}
            canEdit={canEdit}
            saving={saving}
            fieldsDisabled={fieldsDisabled}
          />

          <PlanTemplateItemsEditor
            itemsManagedInFreeSet={itemsManagedInFreeSet}
            selectedAddID={selectedAddID}
            addableOptions={addableOptions}
            itemControlsDisabled={itemControlsDisabled}
            itemIds={draft.itemIds}
            previewByID={previewByID}
            unresolvedDraftIDs={unresolvedDraftIDs}
            draftStats={draftStats}
            referencedPlanCount={selected ? selected.referencedPlanCount : null}
            onSelectAddID={setAddItemID}
            onAddItem={addItem}
            onMoveItem={moveItem}
            onRemoveItem={(id) =>
              setDraft((current) => ({
                ...current,
                itemIds: current.itemIds.filter((itemID) => itemID !== id),
              }))
            }
          />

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
          key={selected?.id}
          open
          onClose={() => setPendingAction(null)}
          title={actionTitle(pendingAction, selected?.title ?? '')}
          description={actionDescription(pendingAction, selected)}
          confirmLabel={actionLabel(pendingAction)}
          {...(pendingAction === 'delete' && selected ? { confirmText: selected.title } : {})}
          destructive={pendingAction === 'archive' || pendingAction === 'delete'}
          onConfirm={confirmAction}
        />
      ) : null}
    </div>
  );
}
