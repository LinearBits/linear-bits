import { useState, type FormEvent } from 'react';
import {
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  ListChecksIcon,
  PlayIcon,
  Trash2Icon,
  UploadIcon,
} from 'lucide-react';
import { useSyncedStudyLists } from '@/hooks/useStudyListsSync';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';
import { useToast } from '@/shell/ToastProvider';
import { studioChrome } from '@/shell/studioChrome';
import {
  createStudyList,
  deleteStudyList,
  exportStudyListJson,
  parseStudyListJson,
  STUDY_LIST_COLORS,
  type StudyListRecord,
} from '@/store/persistence/studyLists';
import { recordGalleryPagerSession } from '@/store/study/galleryPagerSession';
import { useLearningStateResolver } from '@/store/study';
import { useCatalog } from '@/content/catalogLive';
import { buildWorkspaceEntryUrl } from '@/store/navigation/shareState';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import { CustomListCreateForm, type CustomListSource } from './CustomListCreateForm';

/**
 * User-curated Custom Study Lists shelf in Practice → Sessions.
 * Lets learners create, practice, filter in Library, share/import JSON, and delete lists.
 */
export function CustomListsShelf({ plans = [] }: { plans?: readonly CustomListSource[] }) {
  const { lists, source } = useSyncedStudyLists();
  const { catalog } = useCatalog();
  const learningStateFor = useLearningStateResolver();
  const nav = useOptionalWorkspaceNavigation();
  const openProblem = (itemId: string) => {
    if (nav) nav.openProblem(itemId);
    else navigateToAppUrl(buildWorkspaceEntryUrl({ itemId }));
  };

  const [importing, setImporting] = useState(false);
  const [query, setQuery] = useState('');
  const [unfinishedOnly, setUnfinishedOnly] = useState(false);
  const [sort, setSort] = useState('default');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const { copiedKey: copiedId, copy: copyWithFeedback } = useKeyedCopyFeedback<string>(1600);
  const { push: pushToast } = useToast();

  const isSolved = (itemId: string) => {
    const item = catalog.getItem(itemId);
    if (!item) return false;
    const state = learningStateFor(item);
    return state.completed || state.mastered;
  };

  const needle = query.trim().toLowerCase();
  const visible = lists
    .filter(
      (list) =>
        list.title.toLowerCase().includes(needle) ||
        list.description.toLowerCase().includes(needle),
    )
    .map((list) => {
      const solvedCount = list.itemIds.filter(isSolved).length;
      const progress = solvedCount / Math.max(1, list.itemIds.length);
      return { list, solvedCount, progress };
    })
    .filter(({ list, solvedCount }) => !unfinishedOnly || solvedCount < list.itemIds.length);
  if (sort === 'progress') visible.sort((a, b) => b.progress - a.progress);
  if (sort === 'least') visible.sort((a, b) => a.progress - b.progress);

  const handleImport = async (e: FormEvent) => {
    e.preventDefault();
    if (importing) return;
    const parsed = parseStudyListJson(importText);
    if (!parsed) {
      setImportError('Paste valid LinearBits study list JSON (must include title & itemIds).');
      return;
    }
    setImportError(null);
    setActionError(null);
    setImporting(true);
    try {
      const created = await createStudyList(parsed);
      if (!created) {
        setImportError('Could not import study list. Please try again.');
        return;
      }
      setImportText('');
      setImportOpen(false);
    } finally {
      setImporting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (deletingId) return;
    setDeletingId(id);
    setActionError(null);
    try {
      const deleted = await deleteStudyList(id);
      if (!deleted) {
        setActionError('Could not delete study list. Please try again.');
      }
    } finally {
      setDeletingId(null);
    }
  };

  const practiceList = (list: StudyListRecord) => {
    if (list.itemIds.length === 0) {
      navigateToAppUrl(`/learn/studio?list=${encodeURIComponent(list.id)}`);
      return;
    }
    recordGalleryPagerSession({
      itemIds: [...list.itemIds],
      filterDescription: `List · ${list.title}`,
      scope: `list:${list.id}`,
    });
    const next =
      list.itemIds.find((id) => {
        const item = catalog.getItem(id);
        if (!item) return false;
        const st = learningStateFor(item);
        return !st.completed && !st.mastered;
      }) ?? list.itemIds[0]!;
    openProblem(next);
  };

  const copyList = async (list: StudyListRecord) => {
    if (!(await copyWithFeedback(list.id, exportStudyListJson(list)))) {
      pushToast("Couldn't copy to the clipboard.", 'bad');
    }
  };

  return (
    <section
      data-testid="custom-lists-shelf"
      className="studio-surface-card"
      aria-labelledby="custom-lists-title"
    >
      <div className="studio-surface-card__head">
        <div>
          <span className={studioChrome.metaLabel}>
            custom playlists · {source === 'cloud' ? 'synced' : 'browser'}
          </span>
          <h2 id="custom-lists-title">My custom lists</h2>
        </div>
        <button
          tabIndex={0}
          type="button"
          onClick={() => setImportOpen((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg border border-edge bg-panel2 px-2 py-1 text-xs text-ink2 transition hover:text-ink"
        >
          <UploadIcon className="h-3 w-3" aria-hidden="true" />
          Import JSON
        </button>
      </div>

      <div className="studio-surface-card__body space-y-3">
        <CustomListCreateForm
          lists={lists}
          plans={plans}
          isSolved={isSolved}
          onError={setActionError}
        />

        {importOpen ? (
          <form
            onSubmit={(e) => void handleImport(e)}
            className="space-y-2 rounded-lg border border-edge bg-panel2/60 p-2.5"
          >
            <textarea
              id="custom-list-import-json"
              name="custom-list-import-json"
              rows={3}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='Paste exported study list JSON: {"title":"...","itemIds":["prep-arrays-two-sum"]}'
              aria-label="Import study list JSON"
              className="w-full rounded-md border border-edge bg-panel p-2 font-mono text-xs text-ink outline-none focus:border-accent"
            />
            {importError ? (
              <p role="alert" className="m-0 text-xs text-bad">
                {importError}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <button
                tabIndex={importing ? -1 : 0}
                type="button"
                disabled={importing}
                onClick={() => setImportOpen(false)}
                className="rounded-md px-2.5 py-1 text-xs text-ink3 hover:text-ink disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                tabIndex={importing ? -1 : 0}
                type="submit"
                disabled={importing}
                className="rounded-md bg-accent px-2.5 py-1 text-xs font-semibold text-accent-contrast disabled:opacity-50"
              >
                {importing ? 'Importing…' : 'Import list'}
              </button>
            </div>
          </form>
        ) : null}

        {actionError ? (
          <p role="alert" className="m-0 text-xs text-bad">
            {actionError}
          </p>
        ) : null}

        {lists.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="search"
              aria-label="Search custom lists"
              placeholder="Search lists"
              className="min-w-0 flex-1 rounded-md border border-edge bg-panel px-2 py-1.5 text-ink"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <select
              aria-label="Sort custom lists"
              className="rounded-md border border-edge bg-panel px-2 py-1.5 text-ink"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
            >
              <option value="default">List order</option>
              <option value="progress">Most progress</option>
              <option value="least">Least progress</option>
            </select>
            <button
              tabIndex={0}
              type="button"
              aria-pressed={unfinishedOnly}
              onClick={() => setUnfinishedOnly(!unfinishedOnly)}
              className="rounded-md border border-edge px-2 py-1.5 text-ink2 aria-pressed:bg-accent/12 aria-pressed:text-accent"
            >
              Unfinished only
            </button>
          </div>
        ) : null}
        {lists.length === 0 ? (
          <p className="m-0 rounded-lg border border-dashed border-edge p-3 text-xs text-ink3">
            No custom lists yet. Create one above or click the <strong>+ List</strong> button on any
            problem in the Library or Skill Roadmap.
          </p>
        ) : visible.length === 0 ? (
          <div role="status" className="flex items-center gap-2 text-xs text-ink3">
            No matching lists.
            <button
              tabIndex={0}
              type="button"
              className="text-accent"
              onClick={() => {
                setQuery('');
                setUnfinishedOnly(false);
              }}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <ul className="space-y-2">
            {visible.map(({ list, solvedCount, progress }) => {
              const dot = STUDY_LIST_COLORS.find((c) => c.id === list.color)?.dot ?? '#3b82f6';
              const pct = Math.round(progress * 100);

              return (
                <li
                  key={list.id}
                  className="space-y-2 rounded-lg border border-edge bg-panel px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: dot }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm font-semibold text-ink">{list.title}</span>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs tabular-nums text-ink3">
                      <ListChecksIcon className="h-3 w-3" aria-hidden="true" />
                      {solvedCount}/{list.itemIds.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-panel2"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full bg-accent transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => practiceList(list)}
                        className="inline-flex items-center gap-1 rounded-md bg-accent/12 px-2.5 py-1 text-xs font-semibold text-accent transition hover:bg-accent/20"
                      >
                        <PlayIcon className="h-3 w-3" aria-hidden="true" />
                        Practice
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() =>
                          navigateToAppUrl(`/learn/studio?list=${encodeURIComponent(list.id)}`)
                        }
                        title="Open filtered in Library"
                        className="rounded-md border border-edge p-1 text-ink3 transition hover:bg-panel2 hover:text-ink"
                      >
                        <ExternalLinkIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => void copyList(list)}
                        title="Copy list JSON to share"
                        aria-label={
                          copiedId === list.id
                            ? `Copied ${list.title}`
                            : `Copy ${list.title} as JSON`
                        }
                        className="rounded-md border border-edge p-1 text-ink3 transition hover:bg-panel2 hover:text-ink"
                      >
                        {copiedId === list.id ? (
                          <CheckIcon className="h-3.5 w-3.5 text-good" aria-hidden="true" />
                        ) : (
                          <CopyIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        tabIndex={deletingId === list.id ? -1 : 0}
                        type="button"
                        aria-label={`Delete ${list.title}`}
                        disabled={deletingId === list.id}
                        onClick={() => void handleDelete(list.id)}
                        className="rounded-md border border-edge p-1 text-ink3 transition hover:border-bad/40 hover:text-bad disabled:opacity-50"
                      >
                        <Trash2Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
