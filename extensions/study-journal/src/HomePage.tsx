import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { BookMarkedIcon, NotebookPenIcon } from 'lucide-react';
import { usePlatformContext, usePlatformHost } from '@linearbits/sdk';
import { Badge, Button, cn, ConfirmDialog, MiniBarHistogramSvg } from '@linearbits/sdk/ui';
import { usePageKeys } from './controls';
import { useDiscardGuard } from './discardGuard';
import { EntriesPanel } from './EntriesPanel';
import { EntryEditor } from './EntryEditor';
import { withoutUntouchedInvariant } from './entryTemplates';
import { queryItemId } from './entryView';
import { countOf } from './format';
import { useJournalEntries, usePref, useSaveEntry } from './hooks';
import { deleteJournalEntry, type JournalEntry, type EntryDraft } from './journalClient';
import { PAGE_PAD, SECTION_GAP } from './ui';

const EDITOR_OPEN_KEY = 'pref.editor-open';

const EMPTY_DRAFT: EntryDraft = { itemId: '', takeaway: '', invariantNote: '' };

const NO_ENTRIES: readonly JournalEntry[] = [];

export default function HomePage() {
  const host = usePlatformHost();
  const context = usePlatformContext();
  const journal = useJournalEntries();
  const entries = journal.status === 'ready' ? journal.entries : NO_ENTRIES;
  const { status } = journal;
  const [draft, setDraft] = useState<EntryDraft>(() => ({
    itemId: queryItemId(context.search) ?? context.problemId ?? context.lessonId ?? '',
    takeaway: '',
    invariantNote: '',
  }));
  const [editorPref, setEditorPref] = usePref(EDITOR_OPEN_KEY, true);
  // A deep link shows the editor for this visit without changing the remembered choice.
  const [editorLinked, setEditorLinked] = useState(false);
  const editorOpen = editorPref || editorLinked;
  const [focusRequest, setFocusRequest] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<JournalEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { saving, save, lastSyncMode } = useSaveEntry();
  const prefilledSearch = useRef<string | undefined>(undefined);
  const entriesHeading = useRef<HTMLHeadingElement>(null);
  const takeawayRef = useRef<HTMLTextAreaElement>(null);
  const syncMode =
    lastSyncMode ??
    (journal.status === 'ready' ? journal.syncMode : host.viewer.signedIn ? 'cloud' : 'local');

  useEffect(() => {
    if (focusRequest) takeawayRef.current?.focus();
  }, [focusRequest]);

  const openEditor = (entry?: JournalEntry) => {
    if (entry) {
      setDraft({
        itemId: entry.itemId,
        takeaway: entry.takeaway,
        invariantNote: entry.invariantNote,
      });
    }
    setEditorPref(true);
    setFocusRequest((count) => count + 1);
  };

  const savedDraft = entries.find((row) => row.itemId === draft.itemId.trim());
  const unsaved =
    Boolean(draft.takeaway.trim() || draft.invariantNote.trim()) &&
    (draft.takeaway !== (savedDraft?.takeaway ?? '') ||
      draft.invariantNote !== (savedDraft?.invariantNote ?? ''));

  const { guard, dialog: discardDialog } = useDiscardGuard(unsaved);
  const draftName = draft.itemId.trim() || 'a new entry';

  const editEntry = (entry: JournalEntry) =>
    guard(
      {
        title: 'Replace your unsaved note?',
        body: `What you wrote for ${draftName} is not saved. Editing ${entry.itemId} replaces it.`,
        confirmLabel: 'Replace note',
      },
      () => openEditor(entry),
    );

  const newEntry = () =>
    guard(
      {
        title: 'Discard your unsaved note?',
        body: `What you changed for ${draftName} is not saved. Starting a new entry discards it.`,
        confirmLabel: 'Discard note',
      },
      () => setDraft(EMPTY_DRAFT),
    );

  const fillLinked = useEffectEvent((target: string, fill: () => void) => {
    if (draft.itemId === target) {
      fill();
      return;
    }
    guard(
      {
        title: 'Replace your unsaved note?',
        body: `What you wrote for ${draftName} is not saved. Opening ${target} replaces it.`,
        confirmLabel: 'Replace note',
      },
      fill,
    );
  });

  // A ?item= deep link fills the form once its entries have loaded, not again after each save;
  // after a failed load it opens the editor and fills the rest once a retry succeeds, unless
  // the learner has started writing that item's note meanwhile. A link opened on the open
  // page asks before it replaces another item's unsaved note.
  useEffect(() => {
    const target = queryItemId(context.search);
    if (!target) {
      prefilledSearch.current = undefined;
      return;
    }
    if (status === 'loading' || prefilledSearch.current === context.search) return;
    if (status === 'ready') prefilledSearch.current = context.search;
    setEditorLinked(true);
    const match = entries.find((row) => row.itemId === target);
    fillLinked(target, () =>
      setDraft((prev) =>
        prev.itemId === target && (prev.takeaway || prev.invariantNote)
          ? prev
          : {
              itemId: target,
              takeaway: match?.takeaway ?? '',
              invariantNote: match?.invariantNote ?? '',
            },
      ),
    );
  }, [context.search, entries, status]);

  const backToLearn = () =>
    guard(
      {
        title: 'Discard your unsaved note?',
        body: `What you wrote for ${draftName} is not saved. Going back to Learn discards it.`,
        confirmLabel: 'Discard note',
      },
      () => host.navigate('/learn'),
    );

  usePageKeys({ n: () => openEditor() });

  const hideEditor = () => {
    setEditorPref(false);
    setEditorLinked(false);
  };

  const handleSave = async () => {
    if (saving || !draft.itemId.trim() || !draft.takeaway.trim()) return;
    const submitted = draft;
    const invariantNote = withoutUntouchedInvariant(submitted.invariantNote);
    const result = await save({ ...submitted, invariantNote, language: context.language ?? '' });
    if (!result) return;
    const { entry: saved } = result;
    journal.update((rows) => [saved, ...rows.filter((row) => row.itemId !== saved.itemId)]);
    setDraft((prev) => (prev === submitted ? EMPTY_DRAFT : prev));
    host.notify(
      result.syncMode === 'local-fallback'
        ? 'Saved locally on this device (cloud sync unavailable).'
        : 'Saved Study Journal entry.',
      'success',
    );
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const { itemId } = pendingDelete;
    setDeleting(true);
    try {
      await deleteJournalEntry(host, itemId);
      journal.update((rows) => rows.filter((row) => row.itemId !== itemId));
      if (draft.itemId.trim() === itemId && !unsaved) setDraft(EMPTY_DRAFT);
      host.notify(`Deleted the journal entry for ${itemId}.`, 'success');
      setPendingDelete(null);
    } catch {
      host.notify('Could not delete the Study Journal entry.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const recentCadence = (() => {
    const now = Date.now();
    const buckets = [0, 0, 0, 0, 0, 0, 0];
    for (const entry of entries) {
      const ts = Date.parse(entry.updatedAt || '');
      if (!Number.isFinite(ts)) continue;
      const daysAgo = Math.floor((now - ts) / 86_400_000);
      if (daysAgo >= 0 && daysAgo < 7) {
        buckets[6 - daysAgo] = (buckets[6 - daysAgo] ?? 0) + 1;
      }
    }
    return buckets;
  })();

  return (
    <section className={cn('mx-auto flex w-full max-w-6xl flex-col', PAGE_PAD, SECTION_GAP)}>
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <BookMarkedIcon className="size-4 text-accent" aria-hidden />
          <h1 className="text-xl font-bold leading-tight text-ink">Study Journal</h1>
          <Badge
            tone={
              syncMode === 'cloud' ? 'good' : syncMode === 'local-fallback' ? 'warn' : 'neutral'
            }
          >
            {syncMode === 'cloud'
              ? 'Cloud synced'
              : syncMode === 'local-fallback'
                ? 'Saved locally (sync unavailable)'
                : 'Device draft'}
          </Badge>
          {entries.length > 0 ? (
            <span
              title={`${countOf(entries.length, 'note')}. The bars show notes updated in the past 7 days.`}
              className="hidden items-center gap-1.5 rounded-full border border-edge/70 bg-panel2/50 px-2 py-0.5 text-[11px] font-medium tabular-nums text-ink3 sm:inline-flex"
            >
              <MiniBarHistogramSvg values={recentCadence} width={38} height={12} tone="accent" />
              <span>{entries.length}</span>
            </span>
          ) : null}
        </div>
        <div
          data-print="hide"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-edge/70 bg-panel2/50 p-0.5"
        >
          {editorOpen ? null : (
            <Button variant="primary" size="sm" aria-keyshortcuts="n" onClick={() => openEditor()}>
              <NotebookPenIcon className="size-3.5" aria-hidden />
              Record a takeaway
            </Button>
          )}
          <Button variant="quiet" size="sm" onClick={backToLearn}>
            Back to Learn
          </Button>
        </div>
      </header>

      <div
        className={cn(
          'grid items-start',
          SECTION_GAP,
          editorOpen && 'lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]',
        )}
      >
        {editorOpen ? (
          <aside
            aria-label="Journal editor"
            data-print="hide"
            className="lg:sticky lg:top-0 lg:col-start-2 lg:row-start-1"
          >
            <EntryEditor
              draft={draft}
              onChange={setDraft}
              takeawayRef={takeawayRef}
              saving={saving}
              editingExisting={Boolean(savedDraft)}
              onCancelEdit={newEntry}
              onSave={() => void handleSave()}
              onHide={hideEditor}
            />
          </aside>
        ) : null}

        <EntriesPanel
          headingRef={entriesHeading}
          status={journal.status}
          entries={entries}
          onRetry={journal.retry}
          onCreate={() => openEditor()}
          onEdit={editEntry}
          onDelete={setPendingDelete}
        />
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this journal entry?"
        body={`The takeaway and invariant saved for ${pendingDelete?.itemId ?? ''} will be removed. This cannot be undone.`}
        confirmLabel="Delete entry"
        busy={deleting}
        restoreFocusTo={entriesHeading}
        onConfirm={() => void confirmDelete()}
        onClose={() => setPendingDelete(null)}
      />

      {discardDialog}
    </section>
  );
}
