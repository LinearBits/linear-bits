import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  DownloadIcon,
  NotebookPenIcon,
  Trash2Icon,
} from 'lucide-react';
import { downloadText } from '@/lib/utils/downloadBlob';
import { EmptyStatePresentational, TimestampInfo } from '@linearbits/design';
import { useLiveCatalog } from '@/content/catalogStore';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import {
  SCRATCH_PAD_ITEM_ID,
  clearItemNote,
  setItemNote,
  setItemNoteArchived,
  useNoteStaysOnDevice,
  useProblemNotes,
} from '@/store/persistence/notes';
import { formatNoteDate } from './noteDate';
import { InterviewCheatSheetButton } from '@/hooks/InterviewCheatSheetButton';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import { isEditableTarget } from '@/lib/utils/keyboard';
import './notes-library.css';
import { countLabel } from '@/lib/utils/plural';

interface NoteRowView {
  itemId: string;
  title: string;
  body: string;
  updatedAt: number;
  updatedLabel: string;
  archived: boolean;
}

function formatUpdated(at: number): string {
  return at ? formatNoteDate(at) : 'Saved';
}

function DeviceOnlyNote({ itemId }: { itemId: string }) {
  return useNoteStaysOnDevice(itemId) ? (
    <small className="learning-notes__meta">Over the 50 KB sync cap · on this device only</small>
  ) : null;
}

/**
 * Every note the learner has written, newest first by default.
 *
 * Reads the same `store/persistence/notes` blob the problem-side editors write —
 * there is deliberately no second store, so a note edited here is the same row
 * that syncs, and deleting one here fires the same tombstoned DELETE.
 */
export function NotesLibraryPanel({
  onOpenProblem,
  query: controlledQuery,
  onQueryChange,
  bare = false,
}: {
  onOpenProblem: (id: string) => void;
  /** Optional controlled search pair — the scratch pad's note-jump pre-filters
      the panel through it; the dashboard host omits both and self-manages. */
  query?: string;
  onQueryChange?: (query: string) => void;
  /** The host already heads the panel (a Scratch library view): skip the title row. */
  bare?: boolean;
}) {
  const { canSave, planUnresolved } = usePersonalizationAccess();
  const catalog = useLiveCatalog();
  const notes = useProblemNotes();
  const [internalQuery, setInternalQuery] = useState('');
  const query = controlledQuery ?? internalQuery;
  const setQuery = onQueryChange ?? setInternalQuery;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  // Per-note drafts: moving Edit to another note must not destroy the pending
  // text — like deletion, an unsaved edit is the learner's own writing.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // The stored body each draft was started from. A sync can land a newer body
  // from another device while the draft is open; saving over it unasked lost
  // that edit, so Save asks first when the stored body moved on.
  const [draftBases, setDraftBases] = useState<Record<string, string>>({});
  const [conflictId, setConflictId] = useState<string | null>(null);
  // Archived notes leave the working list but stay readable under Archived.
  const [showArchived, setShowArchived] = useState(false);
  const [sort, setSort] = useState('newest');
  const [exportFailed, setExportFailed] = useState(false);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const panelRef = useRef<HTMLElement>(null);
  const searchId = useId();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!editingId && !confirmingId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.altKey || event.ctrlKey || event.metaKey) return;
      // Only an Escape aimed at this panel (or at nothing in particular) is
      // ours. One pressed in a code pad beside it, a filter box or a dialog
      // belongs to that control, and dropping the unsaved edit on it lost the
      // learner's writing without a word.
      const target = event.target;
      const aimedHere =
        !(target instanceof Node) ||
        target === document ||
        target === document.body ||
        Boolean(panelRef.current?.contains(target));
      if (!aimedHere) return;
      // The panel's own search box clears itself on Escape (not prevented, so the
      // native clear runs); only the note editor's Escape cancels the edit. It
      // still stops here, so a host drawer's trap does not close over the edit.
      if (isEditableTarget(target) && !target.closest('.learning-notes__editor')) {
        event.stopPropagation();
        return;
      }
      event.preventDefault();
      // Capture phase, and this Escape stops here: a host dialog (Quick
      // Scratch) closes on Escape too, and would take the open edit with it.
      event.stopPropagation();
      if (editingId) {
        setEditingId(null);
        setConflictId(null);
        setDrafts(({ [editingId]: _dropped, ...rest }) => rest);
        setDraftBases(({ [editingId]: _dropped, ...rest }) => rest);
        return;
      }
      setConfirmingId(null);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [confirmingId, editingId]);

  const rows = useMemo((): NoteRowView[] => {
    return (
      Object.entries(notes)
        // The free-form scratch note rides the same store under a reserved id;
        // only the My Scratch pad renders it — here it is not a problem note.
        .filter(([itemId, entry]) => itemId !== SCRATCH_PAD_ITEM_ID && entry.body.trim().length > 0)
        .map(([itemId, entry]) => ({
          itemId,
          // A note can outlive its catalog item (renamed course, trimmed catalog);
          // showing the id beats dropping the learner's writing from the list.
          title: catalog.getItem(itemId)?.title ?? itemId,
          body: entry.body,
          updatedAt: entry.updatedAt,
          updatedLabel: formatUpdated(entry.updatedAt),
          archived: entry.archivedAt !== undefined,
        }))
        .sort((left, right) => right.updatedAt - left.updatedAt)
    );
  }, [catalog, notes]);

  const archivedCount = useMemo(() => rows.filter((row) => row.archived).length, [rows]);
  const listRows = useMemo(() => {
    const list = rows.filter((row) => row.archived === showArchived);
    if (sort === 'oldest') list.reverse();
    if (sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
    return list;
  }, [rows, showArchived, sort]);

  const needle = query.trim().toLowerCase();
  const searching = needle.length > 0;
  // Lowercased once per notes change rather than per search keystroke — a body
  // can run to 50 KB — and not at all until the learner searches.
  const lowered = useMemo(
    () =>
      searching
        ? listRows.map((row) => ({
            title: row.title.toLowerCase(),
            body: row.body.toLowerCase(),
          }))
        : null,
    [listRows, searching],
  );
  const visible = useMemo(() => {
    if (!lowered) return listRows;
    const terms = needle.split(/\s+/);
    return listRows.filter((_, index) => {
      const text = lowered[index]!;
      return terms.every((term) => text.title.includes(term) || text.body.includes(term));
    });
  }, [listRows, lowered, needle]);

  const exportNotes = () => {
    const content = visible
      .map((row) => `${row.title}\n${row.updatedLabel}\n\n${row.body}`)
      .join('\n\n---\n\n');
    try {
      downloadText(showArchived ? 'archived-notes.txt' : 'problem-notes.txt', content);
      setExportFailed(false);
    } catch {
      setExportFailed(true);
    }
  };

  const toggleArchived = async (row: NoteRowView) => {
    if (archivingId) return;
    setConfirmingId(null);
    setArchiveError(null);
    setArchivingId(row.itemId);
    try {
      const ok = await setItemNoteArchived(row.itemId, !row.archived);
      if (!ok && mountedRef.current) {
        setArchiveError(
          row.archived
            ? `Could not restore the note for ${row.title}. Try again.`
            : `Could not archive the note for ${row.title}. Try again.`,
        );
      }
    } finally {
      if (mountedRef.current) setArchivingId(null);
    }
  };

  const dropDraft = (itemId: string) => {
    setDrafts(({ [itemId]: _dropped, ...rest }) => rest);
    setDraftBases(({ [itemId]: _dropped, ...rest }) => rest);
  };

  const startEdit = (row: NoteRowView) => {
    setEditingId(row.itemId);
    setConfirmingId(null);
    setConflictId(null);
    setDrafts((current) =>
      current[row.itemId] == null ? { ...current, [row.itemId]: row.body } : current,
    );
    setDraftBases((current) =>
      current[row.itemId] == null ? { ...current, [row.itemId]: row.body } : current,
    );
  };

  const commitEdit = (itemId: string) => {
    const draft = drafts[itemId] ?? '';
    if (draft.trim()) setItemNote(itemId, draft);
    else clearItemNote(itemId);
    setEditingId(null);
    setConflictId(null);
    dropDraft(itemId);
  };

  const saveEdit = (itemId: string) => {
    const base = draftBases[itemId];
    const stored = Object.hasOwn(notes, itemId) ? notes[itemId]?.body : undefined;
    const draft = drafts[itemId] ?? '';
    if (base != null && stored != null && stored !== base && stored !== draft) {
      setConflictId(itemId);
      return;
    }
    commitEdit(itemId);
  };

  const cancelEdit = (itemId: string) => {
    setEditingId(null);
    setConflictId(null);
    dropDraft(itemId);
  };

  // Notes are kept in this browser for guests and Free accounts; only a
  // read-only staff view has none to show.
  if (!canSave && !planUnresolved) {
    return (
      <section className="learning-command__panel learning-notes" aria-label="Your notes">
        <p role="status">Problem notes are not available in this view.</p>
      </section>
    );
  }

  return (
    <section
      ref={panelRef}
      className="learning-command__panel learning-command__panel--signal learning-notes"
      aria-label="Your notes"
    >
      {bare ? null : (
        <div className="learning-command__section-title">
          <span role="heading" aria-level={2}>
            <NotebookPenIcon /> Your notes
          </span>
          <p>
            {rows.length === 0
              ? 'Notes you write on a problem collect here.'
              : `${countLabel(listRows.length, showArchived ? 'archived note' : 'note')}, ${sort === 'title' ? 'by title' : `${sort} first`}.`}
          </p>
        </div>
      )}
      <SaveToAccountHint source="notes-library" what="notes" />

      {rows.length > 0 ? (
        <div className="learning-notes__search">
          <label htmlFor={searchId}>Search notes</label>
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder="Problem title or note text"
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            aria-label="Sort notes"
            className="learning-notes__filter"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="title">Title A–Z</option>
          </select>
          <button
            tabIndex={0}
            type="button"
            className="learning-notes__filter"
            onClick={exportNotes}
            disabled={!visible.length || editingId !== null}
            title="Download the displayed notes as text"
          >
            <DownloadIcon aria-hidden />
            Export {visible.length}
          </button>
          <InterviewCheatSheetButton className="learning-notes__filter" />
          {archivedCount > 0 || showArchived ? (
            <button
              tabIndex={0}
              type="button"
              className="learning-notes__filter"
              aria-pressed={showArchived}
              data-testid="notes-filter-archived"
              onClick={() => {
                setConfirmingId(null);
                setShowArchived((prev) => !prev);
              }}
            >
              <ArchiveIcon aria-hidden="true" />
              Archived
              <span className="learning-notes__filter-count">{archivedCount}</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {exportFailed && (
        <p role="alert" className="learning-notes__error">
          Could not download the notes. Try again.
        </p>
      )}
      {archiveError ? (
        <p className="learning-notes__error" role="alert">
          {archiveError}
        </p>
      ) : null}

      {visible.length === 0 ? (
        rows.length === 0 ? (
          <div className="space-y-2">
            <EmptyStatePresentational
              compact
              icon={NotebookPenIcon}
              title="No problem notes yet"
              description="Open any problem, write a note in the Notes panel, and it will wait for you here."
              className="learning-saved-hint mt-2"
            />
            <div className="flex justify-center">
              <InterviewCheatSheetButton />
            </div>
          </div>
        ) : (
          <p className="learning-saved-hint">
            {searching
              ? `No note matches “${query.trim()}”.`
              : showArchived
                ? 'No archived notes.'
                : 'Every note is archived. Open Archived to read them.'}
          </p>
        )
      ) : (
        <ul className="learning-notes__list">
          {visible.map((row) => {
            const editing = editingId === row.itemId;
            return (
              <li
                key={row.itemId}
                className="learning-notes__item border-border-default bg-surface-100"
              >
                <div className="learning-notes__row">
                  <button
                    tabIndex={0}
                    type="button"
                    className="learning-notes__open"
                    onClick={() => onOpenProblem(row.itemId)}
                  >
                    {row.title}
                  </button>
                  {row.updatedAt > 0 ? (
                    <TimestampInfo
                      value={row.updatedAt}
                      label={row.updatedLabel}
                      className="learning-notes__meta"
                    />
                  ) : (
                    <small className="learning-notes__meta font-mono tabular-nums">
                      {row.updatedLabel}
                    </small>
                  )}
                  <DeviceOnlyNote itemId={row.itemId} />
                </div>
                <CompanyInterviewTags
                  problem={catalog.getItem(row.itemId) ?? row.itemId}
                  compact
                  maxVisible={2}
                  className="mt-1.5"
                />

                {editing ? (
                  <>
                    <textarea
                      className="learning-notes__editor"
                      aria-label={`Edit note for ${row.title}`}
                      value={drafts[row.itemId] ?? row.body}
                      rows={5}
                      onChange={(event) => {
                        const value = event.target.value;
                        setDrafts((current) => ({ ...current, [row.itemId]: value }));
                      }}
                    />
                    {conflictId === row.itemId ? (
                      <>
                        <p className="learning-notes__error" role="alert">
                          This note changed elsewhere while you were editing.
                        </p>
                        <div className="learning-notes__actions">
                          <button
                            tabIndex={0}
                            type="button"
                            aria-label={`Keep my edit of the note for ${row.title}`}
                            onClick={() => commitEdit(row.itemId)}
                          >
                            Keep mine
                          </button>
                          <button
                            tabIndex={0}
                            type="button"
                            aria-label={`Use the newer note for ${row.title}`}
                            onClick={() => cancelEdit(row.itemId)}
                          >
                            Use theirs
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="learning-notes__actions">
                        <button
                          tabIndex={0}
                          type="button"
                          aria-label={`Save note for ${row.title}`}
                          onClick={() => saveEdit(row.itemId)}
                        >
                          Save
                        </button>
                        <button
                          tabIndex={0}
                          type="button"
                          aria-label={`Cancel editing note for ${row.title}`}
                          onClick={() => cancelEdit(row.itemId)}
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <p className="learning-notes__body">{row.body}</p>
                    <div className="learning-notes__actions">
                      <button
                        tabIndex={0}
                        type="button"
                        aria-label={`Edit note for ${row.title}`}
                        onClick={() => startEdit(row)}
                      >
                        Edit
                      </button>
                      {/* Archive only tidies this list: the note still shows on its
                          problem, and Restore brings it back here. */}
                      <button
                        tabIndex={0}
                        type="button"
                        className="learning-notes__archive"
                        aria-label={`${row.archived ? 'Restore' : 'Archive'} note for ${row.title}`}
                        title={row.archived ? 'Restore from the archive' : 'Archive for reference'}
                        disabled={archivingId != null}
                        onClick={() => void toggleArchived(row)}
                      >
                        {row.archived ? (
                          <>
                            <ArchiveRestoreIcon aria-hidden="true" /> Restore
                          </>
                        ) : (
                          <>
                            <ArchiveIcon aria-hidden="true" /> Archive
                          </>
                        )}
                      </button>
                      {/* Two-step: a note is the learner's own writing and there is
                          no undo, so one stray click must not destroy it. */}
                      {confirmingId === row.itemId ? (
                        <>
                          <button
                            tabIndex={0}
                            type="button"
                            className="learning-notes__delete"
                            aria-label={`Confirm deleting note for ${row.title}`}
                            onClick={() => {
                              clearItemNote(row.itemId);
                              setConfirmingId(null);
                            }}
                          >
                            <Trash2Icon aria-hidden="true" /> Confirm delete
                          </button>
                          <button
                            tabIndex={0}
                            type="button"
                            aria-label={`Keep note for ${row.title}`}
                            onClick={() => setConfirmingId(null)}
                          >
                            Keep
                          </button>
                        </>
                      ) : (
                        <button
                          tabIndex={0}
                          type="button"
                          className="learning-notes__delete"
                          aria-label={`Delete note for ${row.title}`}
                          onClick={() => setConfirmingId(row.itemId)}
                        >
                          <Trash2Icon aria-hidden="true" /> Delete
                        </button>
                      )}
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
