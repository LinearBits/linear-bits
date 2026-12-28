import { useCallback, useMemo, useState } from 'react';
import {
  archiveBrowseCategory,
  createBrowseCategory,
  createBrowseTrack,
  deleteBrowseCategory,
  deleteBrowseTrack,
  pullAdminContentBrowse,
  unarchiveBrowseCategory,
  updateBrowseCategory,
  updateBrowseTrack,
  type ApiBrowseCategory,
  type ApiBrowseTaxonomy,
  type ApiBrowseTrack,
} from '@linearbits/shared/api/contentApi';
import { notifyCatalogChanged } from '@linearbits/shared/catalogSync';
import { applyMutationResult, type MutationResult } from '@admin/lib/mutationResult';
import { useDraft } from '@admin/lib/useDraft';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { useToast } from '@admin/shell/ToastProvider';
import { ConfirmDialog } from '@admin/shell/overlays';
import { cn } from '@linearbits/shared/ui/cn';
import { Field, inputCls, slugify, useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { useConfirmAction, useDiscardGuard } from '../adminUi';
import {
  EditorActions,
  EntityColumn,
  EntityList,
  STRUCTURE_GRID_STYLE,
  StructureHeader,
  StructureLoadGate,
  parseSortOrder,
  splitIds,
  useStructureLoad,
} from './structureUi';
import {
  categoryToDraft,
  emptyCategoryDraft,
  emptyTrackDraft,
  parseSources,
  trackToDraft,
  type CurriculumContract,
  type ItemMode,
} from './taxonomyDraft';

type DeleteTarget = { kind: 'track' | 'category'; id: string };

const textareaCls = cn(inputCls, 'min-h-[56px]');

const EMPTY_TAXONOMY: ApiBrowseTaxonomy = { tracks: [], categories: [] };

async function loadTaxonomy(): Promise<ApiBrowseTaxonomy> {
  const data = await pullAdminContentBrowse();
  if (!data) throw new Error('Could not load browse taxonomy. Are you signed in as admin?');
  return data;
}

/**
 * Writes here notify learner tabs only (`notifyCatalogChanged`): the admin course tree
 * that `refreshAdminCatalog` reloads carries no taxonomy.
 */
export function TaxonomyPanel() {
  const { toast } = useToast();
  const canCreate = useAdminPermission('content', 'create');
  const canEdit = useAdminPermission('content', 'edit');
  const canDelete = useAdminPermission('content', 'delete');
  const taxonomy = useStructureLoad(loadTaxonomy);
  const { tracks, categories } = taxonomy.data ?? EMPTY_TAXONOMY;
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [creatingTrack, setCreatingTrack] = useState(false);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const track = useDraft(emptyTrackDraft);
  const category = useDraft(emptyCategoryDraft);
  const { commit: commitTrack, setDraft: setTrackDraft } = track;
  const { commit: commitCategory, setDraft: setCategoryDraft } = category;
  const [pendingDelete, setPendingDelete] = useState<DeleteTarget | null>(null);
  const selectedCategory = categories.find((entry) => entry.id === selectedCategoryId) ?? null;
  const trackOpen = Boolean(selectedTrackId || creatingTrack);
  const categoryOpen = Boolean(selectedCategoryId || creatingCategory);
  const trackDirty = trackOpen && track.dirty;
  const categoryDirty = categoryOpen && category.dirty;
  const hasDirtyDraft = trackDirty || categoryDirty;
  // A typo here silently drops the category from the track in learner-facing
  // Browse, and the categories it should match are already in state.
  const unknownCategoryIds = useMemo(() => {
    const known = new Set(categories.map((entry) => entry.id));
    return splitIds(track.draft.categoryIds).filter((id) => !known.has(id));
  }, [categories, track.draft.categoryIds]);
  const {
    sources: categorySources,
    ignored: ignoredSources,
    duplicates: duplicateSources,
  } = useMemo(() => parseSources(category.draft.sources), [category.draft.sources]);

  useUnsavedChangesWarning(hasDirtyDraft);

  const openTrack = useCallback(
    (entry: ApiBrowseTrack | null) => {
      setSelectedCategoryId(null);
      setCreatingCategory(false);
      setSelectedTrackId(entry?.id ?? null);
      setCreatingTrack(entry === null);
      commitTrack(entry ? trackToDraft(entry) : emptyTrackDraft);
      setFormError(null);
    },
    [commitTrack],
  );

  const openCategory = useCallback(
    (entry: ApiBrowseCategory | null) => {
      setSelectedTrackId(null);
      setCreatingTrack(false);
      setSelectedCategoryId(entry?.id ?? null);
      setCreatingCategory(entry === null);
      commitCategory(entry ? categoryToDraft(entry) : emptyCategoryDraft);
      setFormError(null);
    },
    [commitCategory],
  );

  const closeEditors = () => {
    setSelectedTrackId(null);
    setSelectedCategoryId(null);
    setCreatingTrack(false);
    setCreatingCategory(false);
    commitTrack(emptyTrackDraft);
    commitCategory(emptyCategoryDraft);
    setFormError(null);
  };

  const { request: requestConfirm, dialog: actionDialog } = useConfirmAction();
  const { guard: guardDiscard, dialog: discardDialog } = useDiscardGuard({
    dirty: hasDirtyDraft,
    title: 'Discard unsaved taxonomy changes?',
    description: 'The edits to this track or category have not been saved.',
  });

  /** Runs one write; on success notifies learners and re-reads the taxonomy. */
  const write = async <T,>(
    run: () => Promise<MutationResult<T>>,
    successMessage: string,
    reopen?: (data: T) => void,
  ): Promise<boolean> => {
    setSaving(true);
    setFormError(null);
    const res = await run();
    setSaving(false);
    applyMutationResult(res, toast, {
      successMessage,
      onSuccess: (data) => {
        reopen?.(data);
        notifyCatalogChanged();
        void taxonomy.load();
      },
    });
    if (!res.ok) setFormError(res.error);
    return res.ok;
  };

  const sourcesProblem = duplicateSources.length
    ? `List each course once in Sources: ${duplicateSources.join(', ')}.`
    : null;

  const categoryBody = () => ({
    title: category.draft.title.trim(),
    summary: category.draft.summary,
    description: category.draft.description,
    itemMode: category.draft.itemMode,
    curriculumContract: category.draft.curriculumContract,
    sources: categorySources,
  });

  const saveTrack = () => {
    if (!canEdit || !selectedTrackId) return;
    if (!track.draft.title.trim()) return setFormError('Track title is required.');
    void write<ApiBrowseTrack>(
      () =>
        updateBrowseTrack(selectedTrackId, {
          title: track.draft.title.trim(),
          summary: track.draft.summary,
          icon: track.draft.icon,
          sortOrder: parseSortOrder(track.draft.sortOrder),
          categoryIds: splitIds(track.draft.categoryIds),
        }),
      'Track saved',
      openTrack,
    );
  };

  const addTrack = () => {
    if (!canCreate || !creatingTrack) return;
    const id = slugify(track.draft.id || track.draft.title);
    if (!id || !track.draft.title.trim()) return setFormError('Track title and id are required.');
    void write<ApiBrowseTrack>(
      () =>
        createBrowseTrack({
          id,
          title: track.draft.title.trim(),
          summary: track.draft.summary,
          icon: track.draft.icon || 'Network',
          categoryIds: splitIds(track.draft.categoryIds),
          sortOrder: parseSortOrder(track.draft.sortOrder) ?? tracks.length,
        }),
      'Track created',
      openTrack,
    );
  };

  const saveCategory = () => {
    if (!canEdit || !selectedCategoryId) return;
    if (!category.draft.title.trim()) return setFormError('Category title is required.');
    if (sourcesProblem) return setFormError(sourcesProblem);
    void write<ApiBrowseCategory>(
      () =>
        updateBrowseCategory(selectedCategoryId, {
          ...categoryBody(),
          icon: category.draft.icon,
          sortOrder: parseSortOrder(category.draft.sortOrder),
        }),
      'Category saved',
      openCategory,
    );
  };

  const addCategory = () => {
    if (!canCreate || !creatingCategory) return;
    const id = slugify(category.draft.id || category.draft.title);
    if (!id || !category.draft.title.trim()) {
      return setFormError('Category title and id are required.');
    }
    if (sourcesProblem) return setFormError(sourcesProblem);
    void write<ApiBrowseCategory>(
      () =>
        createBrowseCategory({
          id,
          ...categoryBody(),
          icon: category.draft.icon || 'Table',
          sortOrder: parseSortOrder(category.draft.sortOrder) ?? categories.length,
        }),
      'Category created',
      openCategory,
    );
  };

  const runToggleCategoryArchive = async () => {
    if (!canEdit || !selectedCategory) return;
    const restoring = Boolean(selectedCategory.archived);
    const ok = await write(
      () =>
        restoring
          ? unarchiveBrowseCategory(selectedCategory.id)
          : archiveBrowseCategory(selectedCategory.id),
      restoring ? 'Category restored' : 'Category archived',
    );
    if (!ok) throw new Error('Could not change the archive state');
  };

  const toggleCategoryArchive = () => {
    if (!canEdit || !selectedCategory) return;
    if (selectedCategory.archived) {
      void runToggleCategoryArchive().catch(() => undefined);
      return;
    }
    requestConfirm({
      title: 'Archive this category?',
      description: 'Learners stop seeing it in browse until it is restored.',
      confirmLabel: 'Archive',
      run: runToggleCategoryArchive,
    });
  };

  const runDelete = async (target: DeleteTarget) => {
    if (!canDelete) return;
    const res =
      target.kind === 'track'
        ? await deleteBrowseTrack(target.id)
        : await deleteBrowseCategory(target.id);
    if (!res.ok) throw new Error(res.error);
    toast(target.kind === 'track' ? 'Track deleted' : 'Category deleted', 'good');
    closeEditors();
    notifyCatalogChanged();
    void taxonomy.load();
  };

  const cancelCreate = () => guardDiscard(closeEditors);
  const bindTrack = (key: keyof typeof emptyTrackDraft) => ({
    value: track.draft[key],
    onChange: (e: { target: { value: string } }) =>
      setTrackDraft((d) => ({ ...d, [key]: e.target.value })),
  });
  const bindCategory = (
    key: Exclude<keyof typeof emptyCategoryDraft, 'itemMode' | 'curriculumContract'>,
  ) => ({
    value: category.draft[key],
    onChange: (e: { target: { value: string } }) =>
      setCategoryDraft((d) => ({ ...d, [key]: e.target.value })),
  });
  const unknownCount = unknownCategoryIds.length;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-auto p-1">
      <StructureHeader
        title="Browse taxonomy"
        info={{
          summary: (
            <>
              Tracks group categories; a category reaches learners through its{' '}
              <code className="text-ink">sources</code> (course ids).
            </>
          ),
          points: [
            'Select a track or category to edit it beside the lists.',
            'A category stores its content mode (problems or full curriculum) and completion rule.',
            'Create, reorder by sort order, or delete tracks and categories.',
          ],
          note: 'A successful browse API response is authoritative, even an empty one; the bundled taxonomy is only a fallback while the API is unavailable.',
        }}
        refreshing={taxonomy.loading}
        onRefresh={() => void taxonomy.load()}
      />
      <StructureLoadGate
        loaded={taxonomy.data !== null}
        loading={taxonomy.loading}
        error={taxonomy.error}
        loadingLabel="Loading taxonomy…"
        onRetry={() => void taxonomy.load()}
      >
        <div className="grid min-h-0 flex-1 gap-2 overflow-auto" style={STRUCTURE_GRID_STYLE}>
          <EntityColumn
            heading="Tracks"
            count={tracks.length}
            {...(canCreate
              ? { addLabel: 'Track', onAdd: () => guardDiscard(() => openTrack(null)) }
              : {})}
            addDisabled={saving}
          >
            <EntityList
              items={tracks}
              selectedId={selectedTrackId}
              labelOf={(entry) => entry.title}
              onSelect={(entry) => {
                if (selectedTrackId !== entry.id) guardDiscard(() => openTrack(entry));
              }}
              empty={
                canCreate
                  ? 'No browse tracks yet. Create one to organize learner categories.'
                  : 'No browse tracks yet.'
              }
            />
            {trackOpen ? (
              <div className="space-y-2 border-t border-edge pt-2">
                <fieldset disabled={selectedTrackId ? !canEdit : !canCreate} className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Id">
                      <input
                        className={inputCls}
                        disabled={Boolean(selectedTrackId)}
                        {...bindTrack('id')}
                      />
                    </Field>
                    <Field label="Title">
                      <input className={inputCls} {...bindTrack('title')} />
                    </Field>
                  </div>
                  <Field label="Summary">
                    <input className={inputCls} {...bindTrack('summary')} />
                  </Field>
                  <div className="grid grid-cols-[1fr_5rem] gap-2">
                    <Field label="Icon">
                      <input className={inputCls} {...bindTrack('icon')} />
                    </Field>
                    <Field label="Order">
                      <input type="number" className={inputCls} {...bindTrack('sortOrder')} />
                    </Field>
                  </div>
                  <Field
                    label="Category ids (comma-separated)"
                    {...(unknownCount
                      ? {
                          error: `No such ${unknownCount === 1 ? 'category' : 'categories'}: ${unknownCategoryIds.join(', ')}. Learners will not see ${unknownCount === 1 ? 'it' : 'them'} in this track.`,
                        }
                      : {})}
                  >
                    <textarea className={textareaCls} {...bindTrack('categoryIds')} />
                  </Field>
                </fieldset>
                <EditorActions
                  mode={selectedTrackId ? 'edit' : 'create'}
                  saving={saving}
                  dirty={trackDirty}
                  error={formError}
                  createLabel="Create track"
                  {...(canEdit ? { onSave: saveTrack } : {})}
                  {...(canDelete && selectedTrackId
                    ? { onDelete: () => setPendingDelete({ kind: 'track', id: selectedTrackId }) }
                    : {})}
                  {...(canCreate ? { onCreate: addTrack } : {})}
                  onCancel={cancelCreate}
                />
              </div>
            ) : null}
          </EntityColumn>

          <EntityColumn
            heading="Categories"
            count={categories.length}
            {...(canCreate
              ? { addLabel: 'Category', onAdd: () => guardDiscard(() => openCategory(null)) }
              : {})}
            addDisabled={saving}
          >
            <EntityList
              items={categories}
              selectedId={selectedCategoryId}
              labelOf={(entry) => entry.title}
              onSelect={(entry) => {
                if (selectedCategoryId !== entry.id) guardDiscard(() => openCategory(entry));
              }}
              empty={
                canCreate
                  ? 'No browse categories yet. Create one and connect it to a course.'
                  : 'No browse categories yet.'
              }
            />
            {categoryOpen ? (
              <div className="space-y-2 border-t border-edge pt-2">
                <fieldset
                  disabled={selectedCategoryId ? !canEdit : !canCreate}
                  className="space-y-2"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Id">
                      <input
                        className={inputCls}
                        disabled={Boolean(selectedCategoryId)}
                        {...bindCategory('id')}
                      />
                    </Field>
                    <Field label="Title">
                      <input className={inputCls} {...bindCategory('title')} />
                    </Field>
                  </div>
                  <Field label="Summary">
                    <input className={inputCls} {...bindCategory('summary')} />
                  </Field>
                  <Field label="Description">
                    <textarea className={textareaCls} {...bindCategory('description')} />
                  </Field>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Content mode">
                      <select
                        className={inputCls}
                        value={category.draft.itemMode}
                        onChange={(e) =>
                          setCategoryDraft((d) => ({ ...d, itemMode: e.target.value as ItemMode }))
                        }
                      >
                        <option value="problems">Problems</option>
                        <option value="curriculum">Full curriculum</option>
                      </select>
                    </Field>
                    <Field label="Completion rule">
                      <select
                        className={inputCls}
                        value={category.draft.curriculumContract}
                        onChange={(e) =>
                          setCategoryDraft((d) => ({
                            ...d,
                            curriculumContract: e.target.value as CurriculumContract,
                          }))
                        }
                      >
                        <option value="teach-practice-assess">Teach, practice, assess</option>
                        <option value="lesson-only">Lesson only</option>
                      </select>
                    </Field>
                  </div>
                  <div className="grid grid-cols-[1fr_5rem] gap-2">
                    <Field label="Icon">
                      <input className={inputCls} {...bindCategory('icon')} />
                    </Field>
                    <Field label="Order">
                      <input type="number" className={inputCls} {...bindCategory('sortOrder')} />
                    </Field>
                  </div>
                  <Field
                    label="Sources (courseId or courseId:topic|topic)"
                    {...(ignoredSources.length || sourcesProblem
                      ? {
                          error: [
                            ignoredSources.length
                              ? `Ignored — no course id: ${ignoredSources.join(', ')}. ${ignoredSources.length === 1 ? 'That entry' : 'Those entries'} will not be saved.`
                              : '',
                            sourcesProblem ?? '',
                          ]
                            .filter(Boolean)
                            .join(' '),
                        }
                      : {})}
                  >
                    <textarea
                      className={textareaCls}
                      placeholder="arrays, arrays:searching|prep-arrays-all"
                      {...bindCategory('sources')}
                    />
                  </Field>
                </fieldset>
                <EditorActions
                  mode={selectedCategoryId ? 'edit' : 'create'}
                  saving={saving}
                  dirty={categoryDirty}
                  error={formError}
                  createLabel="Create category"
                  archived={Boolean(selectedCategory?.archived)}
                  {...(canEdit ? { onSave: saveCategory } : {})}
                  {...(canEdit && selectedCategory ? { onArchive: toggleCategoryArchive } : {})}
                  {...(canDelete && selectedCategoryId
                    ? {
                        onDelete: () =>
                          setPendingDelete({ kind: 'category', id: selectedCategoryId }),
                      }
                    : {})}
                  {...(canCreate ? { onCreate: addCategory } : {})}
                  onCancel={cancelCreate}
                />
              </div>
            ) : null}
          </EntityColumn>
        </div>
      </StructureLoadGate>

      {discardDialog}
      {actionDialog}

      {canDelete && pendingDelete ? (
        <ConfirmDialog
          open
          onClose={() => setPendingDelete(null)}
          title={`Delete ${pendingDelete.kind} ${pendingDelete.id}?`}
          description={
            pendingDelete.kind === 'track'
              ? 'Learners lose this track in Browse. Its categories are left untouched.'
              : 'Learners lose this category in Browse. Archive instead if you only want it hidden.'
          }
          confirmLabel={`Delete ${pendingDelete.kind}`}
          destructive
          onConfirm={() => runDelete(pendingDelete)}
        />
      ) : null}
    </div>
  );
}
