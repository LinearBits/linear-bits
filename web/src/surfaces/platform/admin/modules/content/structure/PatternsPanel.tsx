import { useCallback, useState } from 'react';
import { EmptyState } from '@linearbits/design/ui/EmptyState';
import {
  archivePatternCard,
  createPatternCard,
  deletePatternCard,
  pullAdminContentPatterns,
  unarchivePatternCard,
  updatePatternCard,
  type ApiPatternCard,
} from '@linearbits/shared/api/contentApi';
import { notifyCatalogChanged } from '@linearbits/shared/catalogSync';
import { applyMutationResult, type MutationResult } from '@admin/lib/mutationResult';
import { useDraft } from '@admin/lib/useDraft';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { useToast } from '@admin/shell/ToastProvider';
import { ConfirmDialog } from '@admin/shell/overlays';
import { Field, inputCls, slugify, useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { useConfirmAction, useDiscardGuard } from '../adminUi';
import {
  EditorActions,
  EntityColumn,
  EntityList,
  STRUCTURE_GRID_STYLE,
  StructureHeader,
  StructureLoadGate,
  parseSortOrder,
  useStructureLoad,
} from './structureUi';

const emptyDraft = {
  id: '',
  title: '',
  idea: '',
  whenToUse: '',
  complexity: '',
  realWorld: '',
  interviewTip: '',
  pitfall: '',
  tradeoff: '',
  // A string so the field can be cleared while typing; blank keeps the stored
  // order on save (or appends, on create).
  sortOrder: '',
};

type PatternDraft = typeof emptyDraft;

function draftFromCard(card: ApiPatternCard): PatternDraft {
  return {
    id: card.id,
    title: card.title,
    idea: card.idea,
    whenToUse: card.whenToUse ?? '',
    complexity: card.complexity ?? '',
    realWorld: card.realWorld ?? '',
    interviewTip: card.interviewTip ?? '',
    pitfall: card.pitfall ?? '',
    tradeoff: card.tradeoff ?? '',
    sortOrder: String(card.sortOrder ?? 0),
  };
}

function cardBody(draft: PatternDraft, fallbackSortOrder: number) {
  return {
    title: draft.title.trim(),
    idea: draft.idea.trim(),
    whenToUse: draft.whenToUse,
    complexity: draft.complexity,
    realWorld: draft.realWorld,
    interviewTip: draft.interviewTip,
    pitfall: draft.pitfall || null,
    tradeoff: draft.tradeoff || null,
    sortOrder: parseSortOrder(draft.sortOrder) ?? fallbackSortOrder,
  };
}

const NO_CARDS: ApiPatternCard[] = [];

const TEXT_FIELDS: readonly {
  key: Exclude<keyof PatternDraft, 'id' | 'title' | 'sortOrder'>;
  label: string;
  multiline?: boolean;
}[] = [
  { key: 'idea', label: 'Idea', multiline: true },
  { key: 'whenToUse', label: 'When to use', multiline: true },
  { key: 'complexity', label: 'Complexity' },
  { key: 'realWorld', label: 'Real world', multiline: true },
  { key: 'interviewTip', label: 'Interview tip', multiline: true },
  { key: 'pitfall', label: 'Pitfall', multiline: true },
  { key: 'tradeoff', label: 'Tradeoff', multiline: true },
];

async function loadPatterns(): Promise<ApiPatternCard[]> {
  const data = await pullAdminContentPatterns();
  if (!data) throw new Error('Could not load pattern cards.');
  return data;
}

/**
 * Writes here notify learner tabs only (`notifyCatalogChanged`): the admin course tree
 * that `refreshAdminCatalog` reloads carries no pattern cards.
 */
export function PatternsPanel() {
  const { toast } = useToast();
  const canCreate = useAdminPermission('content', 'create');
  const canEdit = useAdminPermission('content', 'edit');
  const canDelete = useAdminPermission('content', 'delete');
  const patterns = useStructureLoad(loadPatterns);
  const cards = patterns.data ?? NO_CARDS;
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { draft, setDraft, dirty: isDirty, commit: commitDraft } = useDraft(emptyDraft);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const selectedCard = cards.find((card) => card.id === selectedId) ?? null;

  useUnsavedChangesWarning(isDirty);

  const open = useCallback(
    (card: ApiPatternCard | null) => {
      setSelectedId(card?.id ?? null);
      commitDraft(card ? draftFromCard(card) : emptyDraft);
      setFormError(null);
    },
    [commitDraft],
  );

  const { request: requestConfirm, dialog: actionDialog } = useConfirmAction();
  const { guard: guardDiscard, dialog: discardDialog } = useDiscardGuard({
    dirty: isDirty,
    title: 'Discard unsaved pattern changes?',
    description: 'The edits to this pattern card have not been saved.',
  });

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
        void patterns.load();
      },
    });
    if (!res.ok) setFormError(res.error);
    return res.ok;
  };

  const save = () => {
    if (!canEdit || !selectedId) return;
    if (!draft.title.trim() || !draft.idea.trim()) {
      return setFormError('Title and idea are required to save a pattern.');
    }
    const stored = selectedCard?.sortOrder ?? 0;
    void write(() => updatePatternCard(selectedId, cardBody(draft, stored)), 'Pattern saved', open);
  };

  const add = () => {
    if (!canCreate) return;
    const id = slugify(draft.id || draft.title);
    // `save()` already enforces the title; without the same guard here an
    // explicit slug plus a blank title created a card named after its tag id.
    if (!id || !draft.title.trim() || !draft.idea.trim()) {
      return setFormError('Title and idea are required to create a pattern.');
    }
    void write(
      () => createPatternCard({ id, ...cardBody(draft, cards.length) }),
      'Pattern created',
      open,
    );
  };

  const runToggleArchive = async () => {
    if (!canEdit || !selectedCard) return;
    const restoring = Boolean(selectedCard.archived);
    const ok = await write(
      () =>
        restoring ? unarchivePatternCard(selectedCard.id) : archivePatternCard(selectedCard.id),
      restoring ? 'Pattern restored' : 'Pattern archived',
    );
    if (!ok) throw new Error('Could not change the archive state');
  };

  const toggleArchive = () => {
    if (!canEdit || !selectedCard) return;
    if (selectedCard.archived) {
      void runToggleArchive().catch(() => undefined);
      return;
    }
    requestConfirm({
      title: 'Archive this pattern?',
      description: 'Learners stop seeing this pattern card until it is restored.',
      confirmLabel: 'Archive',
      run: runToggleArchive,
    });
  };

  const remove = async (id: string) => {
    if (!canDelete) return;
    const res = await deletePatternCard(id);
    if (!res.ok) throw new Error(res.error);
    toast('Pattern deleted', 'good');
    open(null);
    notifyCatalogChanged();
    void patterns.load();
  };

  const bind = (key: keyof PatternDraft) => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) =>
      setDraft((d) => ({ ...d, [key]: e.target.value })),
  });

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-auto p-1">
      <StructureHeader
        title="Pattern cards"
        info={{
          summary: (
            <>
              Keyed by tag id (e.g. <code className="text-ink">bfs</code>); problems with a matching
              tag show the card in their Pattern / Cheat panels.
            </>
          ),
          points: [
            'Select a card to edit its idea, when to use it, complexity and tips.',
            'Archive hides a card from learners until it is restored; delete removes it.',
            'Blank sort order keeps the stored position (or appends a new card).',
          ],
          note: 'Learners read cards from the database on each refresh; the authored bundle is used only while the pattern API is unavailable.',
        }}
        meta={`${cards.filter((card) => !card.archived).length} live · ${cards.filter((card) => card.archived).length} archived`}
        refreshing={patterns.loading}
        onRefresh={() => void patterns.load()}
      />
      <StructureLoadGate
        loaded={patterns.data !== null}
        loading={patterns.loading}
        error={patterns.error}
        loadingLabel="Loading patterns…"
        onRetry={() => void patterns.load()}
      >
        <div
          className="grid min-h-0 flex-1 gap-2 overflow-auto"
          style={{ ...STRUCTURE_GRID_STYLE, gridAutoRows: 'minmax(18rem, 1fr)' }}
        >
          <EntityColumn
            heading="Cards"
            count={cards.length}
            {...(canCreate ? { addLabel: 'New', onAdd: () => guardDiscard(() => open(null)) } : {})}
            addDisabled={saving}
            className="overflow-hidden"
          >
            <EntityList
              items={cards}
              selectedId={selectedId}
              labelOf={(card) => card.title}
              onSelect={(card) => {
                if (selectedId !== card.id) guardDiscard(() => open(card));
              }}
              empty={
                canCreate
                  ? 'No pattern cards yet. Create the first reusable card here.'
                  : 'No pattern cards yet.'
              }
            />
          </EntityColumn>
          <div className="min-h-0 space-y-2 overflow-y-auto rounded-lg border border-edge p-3">
            {!selectedId ? (
              <EmptyState
                layout="inline"
                title={canCreate ? 'No card selected' : 'Select a card to view.'}
                {...(canCreate
                  ? { hint: 'Select a card or fill the form and create a new one.' }
                  : {})}
              />
            ) : null}
            {selectedId || canCreate ? (
              <>
                <fieldset disabled={selectedId ? !canEdit : !canCreate} className="space-y-2">
                  <div className="grid grid-cols-[1fr_1fr_5rem] gap-2">
                    <Field label="Id (tag)">
                      <input className={inputCls} disabled={Boolean(selectedId)} {...bind('id')} />
                    </Field>
                    <Field label="Title">
                      <input className={inputCls} {...bind('title')} />
                    </Field>
                    <Field label="Sort order">
                      <input type="number" className={inputCls} {...bind('sortOrder')} />
                    </Field>
                  </div>
                  {TEXT_FIELDS.map((field) => (
                    <Field key={field.key} label={field.label}>
                      {field.multiline ? (
                        <textarea
                          className={cn(
                            inputCls,
                            field.key === 'idea' ? 'min-h-[72px]' : 'min-h-[48px]',
                          )}
                          {...bind(field.key)}
                        />
                      ) : (
                        <input className={inputCls} {...bind(field.key)} />
                      )}
                    </Field>
                  ))}
                </fieldset>
                <EditorActions
                  mode={selectedId ? 'edit' : 'create'}
                  saving={saving}
                  dirty={isDirty}
                  error={formError}
                  archived={Boolean(selectedCard?.archived)}
                  {...(canEdit ? { onSave: save } : {})}
                  {...(canEdit && selectedCard ? { onArchive: toggleArchive } : {})}
                  {...(canDelete && selectedId
                    ? { onDelete: () => setPendingDeleteId(selectedId) }
                    : {})}
                  {...(canCreate ? { onCreate: add } : {})}
                />
              </>
            ) : null}
          </div>
        </div>
      </StructureLoadGate>

      {discardDialog}
      {actionDialog}

      {canDelete && pendingDeleteId ? (
        <ConfirmDialog
          open
          onClose={() => setPendingDeleteId(null)}
          title={`Delete pattern ${pendingDeleteId}?`}
          description="Problems tagged with this pattern lose their Pattern / Cheat card. Archive instead if you only want it hidden."
          confirmLabel="Delete pattern"
          destructive
          onConfirm={() => remove(pendingDeleteId)}
        />
      ) : null}
    </div>
  );
}
