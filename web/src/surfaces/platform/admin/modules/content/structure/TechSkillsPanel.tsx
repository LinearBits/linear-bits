import { useCallback, useMemo, useState } from 'react';
import { applyMutationResult, type MutationResult } from '@admin/lib/mutationResult';
import { useDraft } from '@admin/lib/useDraft';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { useToast } from '@admin/shell/ToastProvider';
import { ConfirmDialog } from '@admin/shell/overlays';
import { inputCls, slugify, useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { useDiscardGuard } from '../adminUi';
import {
  createTechSkill,
  deleteTechSkill,
  deleteTechSkillCategory,
  fetchTechSkillsCatalog,
  updateTechSkill,
  upsertTechSkillCategory,
  type AdminTechSkill,
  type AdminTechSkillCatalog,
  type AdminTechSkillCategory,
} from './techSkillsApi';
import {
  categoryDraftToWrite,
  categoryToDraft,
  draftToWrite,
  emptyCategoryDraft,
  emptySkillDraft,
  extendedFieldsError,
  metadataError,
  relationError,
  skillToDraft,
} from './techSkillDraft';
import { CategoryFields, SkillFields } from './TechSkillForm';
import {
  EditorActions,
  EntityColumn,
  EntityList,
  STRUCTURE_GRID_STYLE,
  StructureHeader,
  StructureLoadGate,
  splitIds,
  useStructureLoad,
} from './structureUi';

type DeleteTarget = { kind: 'skill' | 'category'; id: string };

const EMPTY_CATALOG: AdminTechSkillCatalog = { categories: [], skills: [] };

async function loadCatalog(): Promise<AdminTechSkillCatalog> {
  const res = await fetchTechSkillsCatalog();
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

export function TechSkillsPanel() {
  const { toast } = useToast();
  const canCreate = useAdminPermission('content', 'create');
  const canEdit = useAdminPermission('content', 'edit');
  const canDelete = useAdminPermission('content', 'delete');
  const catalog = useStructureLoad(loadCatalog);
  const { categories, skills } = catalog.data ?? EMPTY_CATALOG;
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [creatingSkill, setCreatingSkill] = useState(false);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const skill = useDraft(emptySkillDraft);
  const category = useDraft(emptyCategoryDraft);
  const { commit: commitSkill } = skill;
  const { commit: commitCategory } = category;
  const [pendingDelete, setPendingDelete] = useState<DeleteTarget | null>(null);

  const skillOpen = Boolean(selectedSkillId || creatingSkill);
  const categoryOpen = Boolean(selectedCategoryId || creatingCategory);
  const skillDirty = skillOpen && skill.dirty;
  const categoryDirty = categoryOpen && category.dirty;
  const hasDirtyDraft = skillDirty || categoryDirty;
  const draftSkillId = selectedSkillId ?? slugify(skill.draft.id || skill.draft.name);
  const relationProblem = useMemo(
    () => relationError(skill.draft, draftSkillId),
    [skill.draft, draftSkillId],
  );
  const metadataProblem = useMemo(() => metadataError(skill.draft), [skill.draft]);
  const extendedProblem = useMemo(() => extendedFieldsError(skill.draft), [skill.draft]);
  // A typo here drops the skill out of its encyclopedia group, and the
  // categories it should match are already in state.
  const unknownCategoryIds = useMemo(() => {
    const known = new Set(categories.map((entry) => entry.id));
    return splitIds(skill.draft.categoryIds).filter((id) => !known.has(id));
  }, [categories, skill.draft.categoryIds]);
  const visibleSkills = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (!needle) return skills;
    return skills.filter(
      (entry) =>
        entry.id.toLowerCase().includes(needle) || entry.name.toLowerCase().includes(needle),
    );
  }, [filter, skills]);

  useUnsavedChangesWarning(hasDirtyDraft);

  const { guard: guardDiscard, dialog: discardDialog } = useDiscardGuard({
    dirty: hasDirtyDraft,
    title: 'Discard unsaved tech skill changes?',
    description: 'The edits to this skill or category have not been saved.',
  });

  /** Opens one editor and closes the other; `null` entity means a blank create draft. */
  const openSkill = useCallback(
    (entry: AdminTechSkill | null) => {
      setSelectedCategoryId(null);
      setCreatingCategory(false);
      setSelectedSkillId(entry?.id ?? null);
      setCreatingSkill(entry === null);
      commitSkill(entry ? skillToDraft(entry) : emptySkillDraft);
      setFormError(null);
    },
    [commitSkill],
  );

  const openCategory = useCallback(
    (entry: AdminTechSkillCategory | null) => {
      setSelectedSkillId(null);
      setCreatingSkill(false);
      setSelectedCategoryId(entry?.id ?? null);
      setCreatingCategory(entry === null);
      commitCategory(entry ? categoryToDraft(entry) : emptyCategoryDraft);
      setFormError(null);
    },
    [commitCategory],
  );

  const closeEditors = () => {
    setSelectedSkillId(null);
    setSelectedCategoryId(null);
    setCreatingSkill(false);
    setCreatingCategory(false);
    commitSkill(emptySkillDraft);
    commitCategory(emptyCategoryDraft);
    setFormError(null);
  };

  /** Runs one write; on success re-opens the returned row and re-reads the catalog. */
  const write = async <T,>(
    run: () => Promise<MutationResult<T>>,
    successMessage: string,
    reopen: (data: T) => void,
  ) => {
    setSaving(true);
    setFormError(null);
    const res = await run();
    setSaving(false);
    applyMutationResult(res, toast, {
      successMessage,
      onSuccess: (data) => {
        reopen(data);
        void catalog.load();
      },
    });
    if (!res.ok) setFormError(res.error);
  };

  const skillDraftProblem = (id: string): string | null => {
    if (!id || !skill.draft.name.trim() || !skill.draft.summary.trim()) {
      return 'Skill id, name, and summary are required.';
    }
    return relationProblem ?? extendedProblem ?? metadataProblem;
  };

  const saveSkill = () => {
    if (!canEdit || !selectedSkillId) return;
    const problem = skillDraftProblem(selectedSkillId);
    if (problem) return setFormError(problem);
    const stored = skills.find((entry) => entry.id === selectedSkillId)?.sortOrder ?? 0;
    void write<AdminTechSkill>(
      () => updateTechSkill(selectedSkillId, draftToWrite(skill.draft, selectedSkillId, stored)),
      'Skill saved',
      openSkill,
    );
  };

  const addSkill = () => {
    if (!canCreate || !creatingSkill) return;
    const id = slugify(skill.draft.id || skill.draft.name);
    const problem = skillDraftProblem(id);
    if (problem) return setFormError(problem);
    void write<AdminTechSkill>(
      () => createTechSkill(draftToWrite(skill.draft, id, skills.length)),
      'Skill created',
      openSkill,
    );
  };

  const saveCategory = () => {
    if (!canEdit || !selectedCategoryId) return;
    if (!category.draft.title.trim()) return setFormError('Category title is required.');
    const stored = categories.find((entry) => entry.id === selectedCategoryId)?.sortOrder ?? 0;
    void write<AdminTechSkillCategory>(
      () =>
        upsertTechSkillCategory(
          categoryDraftToWrite(category.draft, selectedCategoryId, stored),
          selectedCategoryId,
        ),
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
    // The API answers 409 for a taken id; checking the loaded list first says so
    // before the round trip.
    if (categories.some((entry) => entry.id === id)) {
      return setFormError(`A category with id "${id}" already exists. Choose another id.`);
    }
    void write<AdminTechSkillCategory>(
      () =>
        upsertTechSkillCategory(
          categoryDraftToWrite(
            { ...category.draft, icon: category.draft.icon || 'FolderTree' },
            id,
            categories.length,
          ),
        ),
      'Category created',
      openCategory,
    );
  };

  const runDelete = async (target: DeleteTarget) => {
    if (!canDelete) return;
    const res =
      target.kind === 'skill'
        ? await deleteTechSkill(target.id)
        : await deleteTechSkillCategory(target.id);
    if (!res.ok) throw new Error(res.error);
    toast(target.kind === 'skill' ? 'Skill deleted' : 'Category deleted', 'good');
    closeEditors();
    void catalog.load();
  };

  const cancelCreate = () => guardDiscard(closeEditors);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-auto p-1">
      <StructureHeader
        title="Tech skills knowledge base"
        info={{
          summary: (
            <>
              Entries behind <code className="text-ink">/learn/tech</code> and the resume and
              interview lookups; live when the Tech Encyclopedia flag is on.
            </>
          ),
          points: [
            'Select a category or skill to inspect or edit it.',
            'Create skills and categories; a category id that already exists is refused.',
            'Delete removes a skill or category from the learner page on its next load.',
          ],
          note: 'A fresh database serves the bundled tech_skills.json; the first edit copies it into the database, which is authoritative from then on — even if every skill is deleted.',
        }}
        refreshing={catalog.loading}
        onRefresh={() => void catalog.load()}
      />
      <StructureLoadGate
        loaded={catalog.data !== null}
        loading={catalog.loading}
        error={catalog.error}
        loadingLabel="Loading tech skills…"
        onRetry={() => void catalog.load()}
      >
        <div className="grid min-h-0 flex-1 gap-2 overflow-auto" style={STRUCTURE_GRID_STYLE}>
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
                  ? 'No tech skill categories yet. Create one to group the knowledge base.'
                  : 'No tech skill categories yet.'
              }
            />
            {categoryOpen ? (
              <div className="space-y-2 border-t border-edge pt-2">
                <CategoryFields
                  draft={category.draft}
                  setDraft={category.setDraft}
                  editable={selectedCategoryId ? canEdit : canCreate}
                  idLocked={Boolean(selectedCategoryId)}
                />
                <EditorActions
                  mode={selectedCategoryId ? 'edit' : 'create'}
                  saving={saving}
                  dirty={categoryDirty}
                  error={formError}
                  saveLabel="Save category"
                  deleteLabel="Delete category"
                  createLabel="Create category"
                  {...(canEdit ? { onSave: saveCategory } : {})}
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

          <EntityColumn
            heading="Skills"
            count={skills.length}
            {...(canCreate
              ? { addLabel: 'Skill', onAdd: () => guardDiscard(() => openSkill(null)) }
              : {})}
            addDisabled={saving}
          >
            <input
              className={inputCls}
              aria-label="Filter skills"
              placeholder="Filter by id or name"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <EntityList
              items={visibleSkills}
              selectedId={selectedSkillId}
              labelOf={(entry) => entry.name}
              onSelect={(entry) => {
                if (selectedSkillId !== entry.id) guardDiscard(() => openSkill(entry));
              }}
              empty={
                skills.length === 0
                  ? canCreate
                    ? 'No tech skills yet. Create one to start the knowledge base.'
                    : 'No tech skills yet.'
                  : 'No skill matches that filter.'
              }
            />
            {skillOpen ? (
              <div className="space-y-2 border-t border-edge pt-2">
                <SkillFields
                  draft={skill.draft}
                  setDraft={skill.setDraft}
                  editable={selectedSkillId ? canEdit : canCreate}
                  idLocked={Boolean(selectedSkillId)}
                  unknownCategoryIds={unknownCategoryIds}
                  relationProblem={relationProblem}
                  metadataProblem={metadataProblem}
                  extendedProblem={extendedProblem}
                />
                <EditorActions
                  mode={selectedSkillId ? 'edit' : 'create'}
                  saving={saving}
                  dirty={skillDirty}
                  error={formError}
                  saveLabel="Save skill"
                  deleteLabel="Delete skill"
                  createLabel="Create skill"
                  {...(canEdit ? { onSave: saveSkill } : {})}
                  {...(canDelete && selectedSkillId
                    ? { onDelete: () => setPendingDelete({ kind: 'skill', id: selectedSkillId }) }
                    : {})}
                  {...(canCreate ? { onCreate: addSkill } : {})}
                  onCancel={cancelCreate}
                />
              </div>
            ) : null}
          </EntityColumn>
        </div>
      </StructureLoadGate>

      {discardDialog}

      {canDelete && pendingDelete ? (
        <ConfirmDialog
          open
          onClose={() => setPendingDelete(null)}
          title={`Delete ${pendingDelete.kind} ${pendingDelete.id}?`}
          description={
            pendingDelete.kind === 'skill'
              ? 'This skill is removed from the live catalog, resume lookups, and the encyclopedia. There is no undo.'
              : 'The database row is removed for good. Skills stay, but they lose this grouping in the encyclopedia.'
          }
          confirmLabel={`Delete ${pendingDelete.kind}`}
          destructive
          confirmText={pendingDelete.id}
          onConfirm={() => runDelete(pendingDelete)}
        />
      ) : null}
    </div>
  );
}
