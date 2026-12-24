import { type MouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import { announce } from '@linearbits/sdk/ui';
import { requestAlert, requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { SimulatorStackPicker } from '@/surfaces/learning/article-studio/SimulatorUnitView';
import { ArticleComposer } from '@/surfaces/learning/article-studio/ArticleComposer';
import { Reader } from '@/surfaces/learning/article-studio/ArticleReader';
import {
  CUSTOM_ARTICLES_EVENT,
  getArticleStatus,
  type StudioArticleStatus,
  exportArticleMarkdown,
  getCustomArticle,
} from '@/surfaces/learning/article-studio/articleDrafts';
import {
  articleFor,
  bundledArticleQuery,
  localArticle,
} from '@/surfaces/learning/article-studio/catalog';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { ArticleBoundary } from './ArticleBoundary';
import { StudioArticleCatalog } from './StudioArticleCatalog';
import { StudioEditorialBar } from './StudioEditorialBar';
import { type StudioAIDraft, StudioAIDraftBanner } from './StudioAIDraftBanner';
import { StudioStagedNoteBar } from './StudioStagedNoteBar';
import { countStudioArticles, filterStudioArticles } from './studioCatalog';
import { useStudioCatalogFilters } from './useStudioCatalogFilters';
import { focusWasLost, usePageKey, writeQueryParams, type LeaveGuard } from './viewerHooks';
import {
  type StudioArticleSummaryRecord,
  buildStudioArticlesCatalog,
  deleteStudioArticleFromServer,
  flushAllStudioArticleStagedNotes,
  resendPendingArticleUploads,
  saveAIArticleDraftToCatalog,
  saveStudioArticleToServer,
  setStudioArticleArchived,
  toggleStudioArticleStaged,
  updateStudioArticleStatus,
  type StudioAIAction,
} from './articleStudioApi';
// The reader preview needs the public reader's styles, which otherwise load only with /learn/articles.
import '@/surfaces/learning/article-studio/articleStudio.css';
import '@/surfaces/learning/article-studio/articleReader.css';

export interface StudioArticlesTabProps {
  initialSelectedSlug?: string | null;
  pendingAIDraft?: StudioAIDraft | null;
  onDismissAIDraft?: () => void;
  onOpenAICopilot?: (
    action: StudioAIAction,
    articleCtx: { slug: string; title: string; markdown: string; category: string },
  ) => void;
  /** Receives the open composer's unsaved-changes guard, so the host can ask before switching away. */
  onLeaveGuardChange?: (guard: LeaveGuard | null) => void;
}

export function StudioArticlesTab({
  initialSelectedSlug,
  pendingAIDraft,
  onDismissAIDraft,
  onOpenAICopilot,
  onLeaveGuardChange,
}: StudioArticlesTabProps = {}) {
  const [versionTick, setVersionTick] = useState(0);
  // The filter and search live in the address (?status=…&q=…), so a reload or a
  // shared link opens the same view; the selection rides on ?article=.
  const { statusFilter, setStatusFilter, searchQuery, setSearchQuery } = useStudioCatalogFilters();
  const [selectedSlug, setSelectedSlug] = useState<string>(
    () =>
      initialSelectedSlug || buildStudioArticlesCatalog()[0]?.slug || 'why-you-remember-the-road',
  );
  const [composerSlug, setComposerSlug] = useState<string | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [showArticleList, setShowArticleList] = useState(false);
  const [stackOpen, setStackOpen] = useState(false);
  const [statusPending, setStatusPending] = useState(false);
  const [noteDraft, setNoteDraft] = useState<{ slug: string; note: string } | null>(null);
  // A second click while the first save awaits the server would pick `<slug>-2`
  // and create a duplicate article.
  const savingAIDraftRef = useRef(false);
  const [savingAIDraft, setSavingAIDraft] = useState(false);

  useEffect(() => {
    if (initialSelectedSlug) {
      setSelectedSlug(initialSelectedSlug);
    }
  }, [initialSelectedSlug]);

  useEffect(() => {
    const onCustomChange = () => setVersionTick((v) => v + 1);
    window.addEventListener(CUSTOM_ARTICLES_EVENT, onCustomChange);
    return () => window.removeEventListener(CUSTOM_ARTICLES_EVENT, onCustomChange);
  }, []);

  // A save that reached only this browser is sent again when the studio opens.
  useEffect(() => {
    void resendPendingArticleUploads().catch(() => undefined);
  }, []);

  // Staged notes save on a short debounce; leaving the tab or the page sends
  // the ones still waiting instead of dropping them.
  useEffect(() => {
    const flush = () => void flushAllStudioArticleStagedNotes();
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  const articles = useMemo(() => {
    void versionTick;
    return buildStudioArticlesCatalog();
  }, [versionTick]);

  const counts = useMemo(() => countStudioArticles(articles), [articles]);
  const filteredArticles = useMemo(
    () => filterStudioArticles(articles, statusFilter, searchQuery),
    [articles, statusFilter, searchQuery],
  );

  const activeArticleRecord =
    articles.find((a) => a.slug === selectedSlug) ?? filteredArticles[0] ?? articles[0] ?? null;

  const activeSummary = activeArticleRecord ? articleFor(activeArticleRecord.slug) : null;

  // The body the AI actions send and the preview shows, read as the article is
  // selected: never the previously selected article's while this one loads.
  // A save here reads the stored copy again; nothing else swaps the body under the preview.
  const [savedBodies, setSavedBodies] = useState(0);
  const activeSlug = activeArticleRecord?.slug ?? null;
  const activeLocalArticle = useMemo(() => {
    void savedBodies;
    return activeSlug ? localArticle(activeSlug) : null;
  }, [activeSlug, savedBodies]);
  const activeBundled = useAccountQuery(
    activeSlug && !activeLocalArticle ? bundledArticleQuery(activeSlug) : null,
  );
  const activeLoadedArticle = activeLocalArticle ?? activeBundled.data ?? null;

  const handleStatusChange = async (
    slug: string,
    title: string,
    nextStatus: StudioArticleStatus,
  ) => {
    if (statusPending || nextStatus === activeArticleRecord?.status) return;
    if (
      nextStatus === 'published' &&
      !(await requestConfirm({
        title: 'Publish article?',
        body: `Publish “${title}”? Readers can open it as soon as it is published.`,
        confirmLabel: 'Publish',
        tone: 'primary',
      }))
    ) {
      return;
    }
    setStatusPending(true);
    try {
      await updateStudioArticleStatus(slug, nextStatus);
    } catch (error) {
      void requestAlert(error instanceof Error ? error.message : 'Could not change the status.');
    } finally {
      setStatusPending(false);
    }
  };

  const handleToggleStaged = async (slug: string, e?: MouseEvent) => {
    e?.stopPropagation();
    try {
      await toggleStudioArticleStaged(slug);
    } catch (error) {
      void requestAlert(
        error instanceof Error ? error.message : 'Could not update the Current story.',
      );
    }
  };

  // Delete asks first, and the article leaves the list only once the server
  // has deleted it; a bundled article stays in the catalog, unpublished.
  const handleDeleteArticle = async (slug: string, title: string) => {
    if (
      !(await requestConfirm({
        title: 'Delete article?',
        body: `Delete “${title}”? This removes the article from the studio and the server.`,
        confirmLabel: 'Delete',
        ...(getArticleStatus(slug) === 'published' ? { confirmText: title } : {}),
      }))
    )
      return;
    try {
      await deleteStudioArticleFromServer(slug);
      setVersionTick((v) => v + 1);
      announce(`Deleted “${title}”.`);
      // The Delete control leaves with the article; focus goes to the article now shown.
      window.requestAnimationFrame(() => {
        if (focusWasLost()) {
          document.querySelector<HTMLElement>('[data-testid="edit-studio-article-btn"]')?.focus();
        }
      });
    } catch (error) {
      void requestAlert(error instanceof Error ? error.message : 'Could not delete the article.');
    }
  };

  const handleToggleArchived = async (slug: string, archived: boolean, e?: MouseEvent) => {
    e?.stopPropagation();
    const title = articles.find((article) => article.slug === slug)?.title ?? slug;
    try {
      await setStudioArticleArchived(slug, archived);
      announce(archived ? `Archived “${title}”.` : `Restored “${title}”.`);
    } catch (error) {
      void requestAlert(error instanceof Error ? error.message : 'Could not update the archive.');
    }
  };

  const openCopilot = (action: StudioAIAction, record: StudioArticleSummaryRecord) =>
    onOpenAICopilot?.(action, {
      slug: record.slug,
      title: record.title,
      markdown: activeLoadedArticle
        ? exportArticleMarkdown(activeLoadedArticle)
        : `${record.summary}\n\n${record.invariant}`,
      category: record.category,
    });

  // Every selection is written to ?article=, which the host reads back on its
  // next render: one left stale there would pull the selection back to it.
  const selectArticle = (slug: string) => {
    setSelectedSlug(slug);
    writeQueryParams({ article: slug });
  };

  const saveAIDraft = (draft: StudioAIDraft) => {
    if (savingAIDraftRef.current) return;
    savingAIDraftRef.current = true;
    setSavingAIDraft(true);
    void saveAIArticleDraftToCatalog(draft)
      .then(
        (slug) => {
          selectArticle(slug);
          setComposerSlug(slug);
          setVersionTick((v) => v + 1);
          onDismissAIDraft?.();
        },
        (error: unknown) =>
          void requestAlert(
            error instanceof Error ? error.message : 'Could not save the AI draft as an article.',
          ),
      )
      .finally(() => {
        savingAIDraftRef.current = false;
        setSavingAIDraft(false);
      });
  };

  const composerOpen = isCreatingNew || composerSlug !== null;
  usePageKey('n', () => setIsCreatingNew(true), !composerOpen);

  if (composerOpen) {
    return (
      <div className="yt-articles-composer-wrap" data-testid="yt-articles-composer">
        <ArticleComposer
          initialSlug={isCreatingNew ? null : composerSlug}
          onLeaveGuardChange={onLeaveGuardChange}
          onSaved={(savedArticle) => {
            setSavedBodies((count) => count + 1);
            selectArticle(savedArticle.slug);
            setIsCreatingNew(false);
            setComposerSlug(savedArticle.slug);
            return saveStudioArticleToServer(savedArticle, { alreadySavedLocally: true });
          }}
          onDeleted={(deletedSlug) =>
            deleteStudioArticleFromServer(deletedSlug).then(() => {
              setIsCreatingNew(false);
              setComposerSlug(null);
            })
          }
          onClose={() => {
            setIsCreatingNew(false);
            setComposerSlug(null);
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`yt-articles-tab-shell ${showArticleList ? '' : 'is-list-collapsed'}`}
      data-testid="yt-studio-articles-tab"
    >
      <StudioArticleCatalog
        articles={filteredArticles}
        counts={counts}
        filter={statusFilter}
        onFilterChange={setStatusFilter}
        query={searchQuery}
        onQueryChange={setSearchQuery}
        activeSlug={activeArticleRecord?.slug}
        collapsed={!showArticleList}
        onClose={() => setShowArticleList(false)}
        onSelect={(slug) => {
          selectArticle(slug);
          setShowArticleList(false);
        }}
        onToggleStaged={(slug, e) => void handleToggleStaged(slug, e)}
        onToggleArchived={(slug, archived, e) => void handleToggleArchived(slug, archived, e)}
      />

      {/* Right pane: Article Editorial Bar + Reader Preview */}
      <section
        className="yt-articles-preview-pane"
        aria-label="Article Preview and Editorial Controls"
      >
        {activeArticleRecord && activeSummary ? (
          <>
            <StudioEditorialBar
              record={activeArticleRecord}
              articleCount={articles.length}
              listOpen={showArticleList}
              onToggleList={() => setShowArticleList((value) => !value)}
              onOpenStack={() => setStackOpen(true)}
              onEdit={() => setComposerSlug(activeArticleRecord.slug)}
              onNewArticle={() => setIsCreatingNew(true)}
              statusPending={statusPending}
              onStatusChange={(status) =>
                void handleStatusChange(activeArticleRecord.slug, activeArticleRecord.title, status)
              }
              onToggleStaged={() => void handleToggleStaged(activeArticleRecord.slug)}
              onToggleArchived={() =>
                void handleToggleArchived(activeArticleRecord.slug, !activeArticleRecord.isArchived)
              }
              canDelete={Boolean(getCustomArticle(activeArticleRecord.slug))}
              onDelete={() =>
                void handleDeleteArticle(activeArticleRecord.slug, activeArticleRecord.title)
              }
              onCopilot={
                onOpenAICopilot ? (action) => openCopilot(action, activeArticleRecord) : undefined
              }
            />

            {activeArticleRecord.isStaged ? (
              <StudioStagedNoteBar
                record={activeArticleRecord}
                draft={noteDraft}
                onDraftChange={setNoteDraft}
              />
            ) : null}

            {pendingAIDraft ? (
              <StudioAIDraftBanner
                draft={pendingAIDraft}
                saving={savingAIDraft}
                onSave={() => saveAIDraft(pendingAIDraft)}
                onDismiss={onDismissAIDraft}
              />
            ) : null}

            <div className="yt-articles-reader-scroll" data-testid="yt-articles-reader-scroll">
              <ArticleBoundary
                what="the article preview"
                resetKeys={[activeSummary.slug, activeLoadedArticle]}
              >
                <Reader
                  summary={activeSummary}
                  showStudioLink={false}
                  {...(activeLoadedArticle?.slug === activeSummary.slug
                    ? { initialArticle: activeLoadedArticle }
                    : {})}
                />
              </ArticleBoundary>
            </div>
          </>
        ) : (
          <div className="yt-empty-workspace" role="status">
            <p>Select an article from the left pane to preview or edit.</p>
            {showArticleList ? null : (
              <button
                tabIndex={0}
                type="button"
                className="yt-btn yt-btn-secondary yt-btn-sm"
                onClick={() => setShowArticleList(true)}
              >
                Show the article list
              </button>
            )}
          </div>
        )}
      </section>
      {stackOpen ? <SimulatorStackPicker onClose={() => setStackOpen(false)} /> : null}
    </div>
  );
}
