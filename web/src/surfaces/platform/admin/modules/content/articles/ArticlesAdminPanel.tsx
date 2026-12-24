import { useEffect, useMemo, useState } from 'react';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { apiUrl } from '@linearbits/shared/api/request';
import { EmptyState } from '@linearbits/design/ui/EmptyState';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  BookOpenIcon,
  ExternalLinkIcon,
  FilePlus2Icon,
  PenSquareIcon,
  SearchIcon,
  SparklesIcon,
  Trash2Icon,
} from 'lucide-react';
import { ArticleComposer } from '@/surfaces/learning/article-studio/ArticleComposer';
import {
  CUSTOM_ARTICLES_EVENT,
  type ServerHydratedArticleInput,
  applyServerArticlesHydration,
  isArticleArchived,
  listCustomArticles,
} from '@/surfaces/learning/article-studio/articleDrafts';
import {
  ARTICLE_SERIES,
  allArticlesWithCustom,
  seriesFor,
} from '@/surfaces/learning/article-studio/catalog';
import { getArticleStatus } from '@/surfaces/learning/article-studio/articleDraftMeta';
import { articleHref } from '@/surfaces/learning/article-studio/shared';
import { countLabel } from '@/lib/utils/plural';
import { btnCls, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';

// Saves and deletes go to the studio database, as the reader's composer does;
// a browser-only draft is erased by the studio's next authoritative load.
const loadStudioApi = () => import('@/surfaces/learning/article-studio/articleStudioApi');

export function ArticlesAdminPanel() {
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [seriesFilter, setSeriesFilter] = useState<string>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [composerState, setComposerState] = useState<{
    open: boolean;
    slug: string | null;
  }>({ open: false, slug: null });
  const [version, setVersion] = useState(0);
  // The studio database is the catalog: until it loads, this browser's copy can
  // miss articles and hold stale archive flags, so nothing is listed or changed.
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<{ slug: string; title: string } | null>(null);

  useEffect(() => {
    const onCustomChange = () => setVersion((v) => v + 1);
    window.addEventListener(CUSTOM_ARTICLES_EVENT, onCustomChange);
    return () => window.removeEventListener(CUSTOM_ARTICLES_EVENT, onCustomChange);
  }, []);

  const articlesQuery = useAccountQuery(
    accountQuery(
      ['admin', 'youtube', 'articles', 'panel', loadAttempt],
      async (signal) => {
        // A save the server takes while this list is on its way is missing from it but not deleted.
        const requestedAt = Date.now();
        const response = await window.fetch(apiUrl('/api/admin/youtube/articles'), {
          credentials: 'include',
          signal,
        });
        if (!response.ok) throw new Error('Could not load the article database.');
        const data = (await response.json()) as { articles?: ServerHydratedArticleInput[] };
        if (Array.isArray(data.articles)) {
          applyServerArticlesHydration(data.articles, { authoritative: true, requestedAt });
        }
        return true;
      },
      { staleTime: 0 },
    ),
  );
  const catalog: 'loading' | 'ready' | 'error' =
    articlesQuery.isFetching || (articlesQuery.isPending && !articlesQuery.isError)
      ? 'loading'
      : articlesQuery.isError
        ? 'error'
        : 'ready';

  const customSlugs = useMemo(() => {
    void version;
    return new Set(listCustomArticles().map((article) => article.slug));
  }, [version]);

  const articles = useMemo(() => {
    void version;
    return allArticlesWithCustom();
  }, [version]);

  const archivedSlugs = useMemo(() => {
    void version;
    return new Set(articles.filter((a) => isArticleArchived(a.slug)).map((a) => a.slug));
  }, [articles, version]);

  // Archived articles leave the working list and stay readable under Archived.
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((article) => {
      if (archivedSlugs.has(article.slug) !== showArchived) return false;
      if (seriesFilter !== 'all' && article.seriesId !== seriesFilter) return false;
      if (!q) return true;
      return (
        article.title.toLowerCase().includes(q) ||
        article.slug.toLowerCase().includes(q) ||
        article.category.toLowerCase().includes(q) ||
        article.dek.toLowerCase().includes(q)
      );
    });
  }, [articles, archivedSlugs, query, seriesFilter, showArchived]);

  if (catalog !== 'ready') {
    return catalog === 'loading' ? (
      <p role="status" className="text-xs text-ink3">
        Loading the article database…
      </p>
    ) : (
      <div role="alert" className="space-y-2 text-xs text-ink2">
        <p>Could not load the article database. Retry before editing.</p>
        <button
          tabIndex={0}
          type="button"
          className={btnCls}
          onClick={() => {
            setLoadAttempt((n) => n + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  if (composerState.open) {
    return (
      <div className="rounded-xl border border-edge overflow-hidden">
        <ArticleComposer
          initialSlug={composerState.slug}
          onClose={() => setComposerState({ open: false, slug: null })}
          onSaved={(saved) => {
            setVersion((v) => v + 1);
            return loadStudioApi().then((api) =>
              api.saveStudioArticleToServer(saved, { alreadySavedLocally: true }),
            );
          }}
          onDeleted={(slug) =>
            // Returned so the composer keeps the draft when the server refuses.
            // Closed once it lands: left open on the deleted article, the next
            // Save recreated it.
            loadStudioApi()
              .then((api) => api.deleteStudioArticleFromServer(slug))
              .then(() => {
                setVersion((v) => v + 1);
                setComposerState({ open: false, slug: null });
                toast('Article deleted', 'good');
              })
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-ink">
            Articles Studio Catalog ({articles.length - archivedSlugs.size} articles ·{' '}
            {customSlugs.size} custom drafts)
          </h3>
          <p className="text-xs text-ink3">
            Create new articles or edit existing ones with the rich Block Editor, Memory Room route
            stops, and Markdown/JSON export.
          </p>
        </div>

        <button
          tabIndex={0}
          type="button"
          className={primaryBtnCls}
          onClick={() => setComposerState({ open: true, slug: null })}
        >
          <FilePlus2Icon className="h-3.5 w-3.5" aria-hidden="true" />
          New Article in Block Editor
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative flex-1 min-w-[14rem]">
          <SearchIcon
            className="h-3.5 w-3.5 text-ink3 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search articles catalog"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by title, slug, topic, or summary…"
            className={`${inputCls} pl-8 w-full`}
          />
        </label>

        <select
          aria-label="Filter by series"
          value={seriesFilter}
          onChange={(e) => setSeriesFilter(e.target.value)}
          className={inputCls}
        >
          <option value="all">All series ({ARTICLE_SERIES.length})</option>
          {ARTICLE_SERIES.map((series) => (
            <option key={series.id} value={series.id}>
              {series.title}
            </option>
          ))}
        </select>

        {archivedSlugs.size > 0 || showArchived ? (
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            aria-pressed={showArchived}
            onClick={() => setShowArchived((value) => !value)}
            data-testid="admin-articles-filter-archived"
          >
            <ArchiveIcon className="h-3 w-3" aria-hidden="true" />
            Archived ({archivedSlugs.size})
          </button>
        ) : null}
      </div>

      <div className="overflow-x-auto rounded-lg border border-edge">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-edge bg-surface text-ink3 uppercase tracking-wider text-[11px]">
            <tr>
              <th className="px-3 py-2">Article</th>
              <th className="px-3 py-2">Series &amp; Part</th>
              <th className="px-3 py-2">Topic</th>
              <th className="px-3 py-2">Rooms / Time</th>
              <th className="px-3 py-2">Source</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-edge">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-2">
                  <EmptyState
                    icon={<SearchIcon aria-hidden="true" />}
                    title={
                      showArchived
                        ? 'No archived articles match these filters'
                        : 'No articles match these filters'
                    }
                    hint={
                      query.trim() || seriesFilter !== 'all'
                        ? 'Try a different search or clear your active filters.'
                        : showArchived
                          ? 'Archived articles appear here for reference without leaving the database.'
                          : 'Create an article in Block Editor to get started.'
                    }
                    action={
                      query.trim() || seriesFilter !== 'all' ? (
                        <button
                          type="button"
                          tabIndex={0}
                          className={btnCls}
                          onClick={() => {
                            setQuery('');
                            setSeriesFilter('all');
                          }}
                        >
                          Clear filters
                        </button>
                      ) : showArchived ? (
                        <button
                          type="button"
                          tabIndex={0}
                          className={btnCls}
                          onClick={() => setShowArchived(false)}
                        >
                          Show active articles
                        </button>
                      ) : undefined
                    }
                  />
                </td>
              </tr>
            ) : null}
            {filtered.map((article) => {
              const series = seriesFor(article.seriesId);
              const isCustom = customSlugs.has(article.slug);
              const isArchived = archivedSlugs.has(article.slug);
              return (
                <tr
                  key={article.slug}
                  className="hover:bg-[color:color-mix(in_srgb,var(--surface)_60%,transparent)]"
                >
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-ink">{article.title}</div>
                    <div className="font-mono text-[11px] text-ink3">{article.slug}</div>
                  </td>
                  <td className="px-3 py-2.5 text-ink2">
                    {series?.title ?? article.seriesId} · Part {article.part}
                  </td>
                  <td className="px-3 py-2.5 text-ink2">{article.category}</td>
                  <td className="px-3 py-2.5 text-ink3">
                    {countLabel(article.sceneCount, 'room')} · {article.readingMinutes} min
                  </td>
                  <td className="px-3 py-2.5">
                    {isCustom ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[color:color-mix(in_srgb,var(--good)_12%,transparent)] px-2 py-0.5 text-[11px] font-medium text-good">
                        <SparklesIcon className="h-3 w-3" aria-hidden="true" />
                        Custom Draft
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-panel2 px-2 py-0.5 text-[11px] text-ink3">
                        <BookOpenIcon className="h-3 w-3" aria-hidden="true" />
                        Catalog
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        tabIndex={0}
                        type="button"
                        className={btnCls}
                        onClick={() => setComposerState({ open: true, slug: article.slug })}
                      >
                        <PenSquareIcon className="h-3 w-3" aria-hidden="true" />
                        Edit in Block Editor
                      </button>
                      <a
                        href={articleHref(article.slug)}
                        className={btnCls}
                        title="Open in Articles Studio"
                      >
                        <ExternalLinkIcon className="h-3 w-3" aria-hidden="true" />
                        Reader
                      </a>
                      <button
                        tabIndex={0}
                        type="button"
                        aria-label={`${isArchived ? 'Restore' : 'Archive'} ${article.title}`}
                        title={isArchived ? 'Restore from the archive' : 'Archive for reference'}
                        className={btnCls}
                        data-testid={`admin-archive-article-${article.slug}`}
                        onClick={() => {
                          void loadStudioApi()
                            .then((api) => api.setStudioArticleArchived(article.slug, !isArchived))
                            .catch((error: unknown) => {
                              toast(
                                error instanceof Error
                                  ? error.message
                                  : 'Could not update the archive.',
                                'bad',
                              );
                            });
                        }}
                      >
                        {isArchived ? (
                          <ArchiveRestoreIcon className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <ArchiveIcon className="h-3 w-3" aria-hidden="true" />
                        )}
                      </button>
                      {isCustom ? (
                        <button
                          tabIndex={0}
                          type="button"
                          aria-label={`Delete custom draft ${article.slug}`}
                          className={btnCls}
                          onClick={() =>
                            setPendingDelete({ slug: article.slug, title: article.title })
                          }
                        >
                          <Trash2Icon className="h-3 w-3 text-bad" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ConfirmDialog
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title="Delete this custom draft?"
        description={
          pendingDelete
            ? `“${pendingDelete.title}” (${pendingDelete.slug}) is removed from the article database. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete draft"
        destructive
        {...(pendingDelete && getArticleStatus(pendingDelete.slug) === 'published'
          ? { confirmText: pendingDelete.title }
          : {})}
        onConfirm={async () => {
          if (!pendingDelete) return;
          // The server delete removes the local copy only once it lands, so a
          // refusal leaves the draft listed instead of hiding a row that is
          // still stored and comes back on the next load.
          const api = await loadStudioApi();
          await api.deleteStudioArticleFromServer(pendingDelete.slug);
          setVersion((v) => v + 1);
        }}
      />
    </div>
  );
}
