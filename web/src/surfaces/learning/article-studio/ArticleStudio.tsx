import { useEffect, useMemo, useState } from 'react';
import { XIcon } from 'lucide-react';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { publishedArticlesQuery } from '@/platform/api/queries/articleStudioQueries';
import { fitPageDescription, fitPageTitle, pageTitle, usePageSeo } from '@/hooks/useDocumentTitle';
import { articleStudioStructuredData } from './articleStudioStructuredData';
import { pathnameRest, pushAppUrl, replaceAppUrl, subscribeAppUrl } from '@/hooks/appRoute';
import { useCanAuthorStudioContent } from '@/hooks/useStudioAuthoring';
import { ALL_ARTICLES, articleFor, seriesFor } from './catalog';
import { ArticleComposer } from './ArticleComposer';
import {
  CUSTOM_ARTICLES_EVENT,
  type ServerHydratedArticleInput,
  applyServerArticleStatuses,
  applyServerArticlesHydration,
  dropPublishedArticlesMissingFromServer,
  getArticleStatus,
  listPendingArticleUploadSlugs,
} from './articleDrafts';
import { Library } from './ArticleLibrary';
import { ArticlesLanding } from './ArticlesLanding';
import { Reader } from './ArticleReader';
import { LIBRARY_PARAMS, LIBRARY_SEGMENT, articleHref, articlesRoot, libraryRoot } from './shared';
import './articleStudio.css';
import './articleLibrary.css';
import './articleReader.css';
import './articleDoc.css';
import './articleLanding.css';

// The studio client bundles the private editorial scripts, so the public
// reader loads it only when an author saves or deletes.
const loadStudioApi = () => import('@/surfaces/learning/article-studio/articleStudioApi');

function currentSlug() {
  const rest = pathnameRest(window.location.pathname);
  const root = pathnameRest(articlesRoot());
  if (!rest.startsWith(`${root}/`)) return null;
  const slug = rest.slice(root.length + 1).replace(/\/$/, '');
  if (!slug || slug.includes('/') || slug === LIBRARY_SEGMENT) return null;
  try {
    return decodeURIComponent(slug);
  } catch {
    return null;
  }
}

/** Tests reach the server only through a mocked fetch. */
function canFetchPublished(): boolean {
  return (
    typeof window.fetch === 'function' &&
    (import.meta.env.MODE !== 'test' || Boolean((window.fetch as { mock?: unknown }).mock))
  );
}

type ShelfPage = 'landing' | 'library';

/**
 * The front page owns `/learn/articles`; the filterable index owns
 * `/learn/articles/library`. A filter link shared before the front page
 * existed (`/learn/articles?tag=…`) still lands on the library.
 */
function currentShelfPage(): ShelfPage {
  const rest = pathnameRest(window.location.pathname).replace(/\/$/, '');
  if (rest === pathnameRest(libraryRoot())) return 'library';
  const params = new URLSearchParams(window.location.search);
  return LIBRARY_PARAMS.some((key) => params.get(key)) ? 'library' : 'landing';
}

function currentComposerState(): { active: boolean; editSlug: string | null } {
  const params = new URLSearchParams(window.location.search);
  const editSlug = params.get('edit');
  const compose = params.get('compose') === '1' || Boolean(editSlug);
  return { active: compose, editSlug: editSlug || currentSlug() };
}

function MissingArticle({
  title,
  body,
  linkLabel,
}: {
  title: string;
  body: string;
  linkLabel: string;
}) {
  return (
    <div className="article-studio article-studio__missing">
      <XIcon size={30} aria-hidden="true" />
      <h1>{title}</h1>
      <p>{body}</p>
      <a href={articlesRoot()}>{linkLabel}</a>
    </div>
  );
}

export function ArticleStudio() {
  const canAuthor = useCanAuthorStudioContent();
  const [slug, setSlug] = useState(currentSlug);
  const [shelfPage, setShelfPage] = useState(currentShelfPage);
  const [composer, setComposer] = useState(currentComposerState);
  useEffect(() => {
    if (slug || shelfPage !== 'library') return;
    if (pathnameRest(window.location.pathname).replace(/\/$/, '') === pathnameRest(libraryRoot())) {
      return;
    }
    replaceAppUrl(`${libraryRoot()}${window.location.search}`);
  }, [slug, shelfPage]);
  const [, setCustomVersion] = useState(0);
  // An author's save that reached only this browser is sent again on the next visit.
  useEffect(() => {
    if (!canAuthor || listPendingArticleUploadSlugs().length === 0) return;
    void loadStudioApi()
      .then((api) => api.resendPendingArticleUploads())
      .catch(() => undefined);
  }, [canAuthor]);
  useEffect(() => {
    const onPopState = () => {
      setSlug(currentSlug());
      setShelfPage(currentShelfPage());
      setComposer(currentComposerState());
    };
    const onCustomChange = () => setCustomVersion((v) => v + 1);
    const stopAppUrl = subscribeAppUrl(onPopState);
    window.addEventListener('popstate', onPopState);
    window.addEventListener(CUSTOM_ARTICLES_EVENT, onCustomChange);
    return () => {
      stopAppUrl();
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener(CUSTOM_ARTICLES_EVENT, onCustomChange);
    };
  }, []);
  // Published statuses and custom or edited articles from the server, when it can be
  // reached. Only an answer read since this page opened: an older one would take
  // back what the author changed here since.
  const publishedRead = useAccountQuery(canFetchPublished() ? publishedArticlesQuery() : null);
  const published = publishedRead.isFetchedAfterMount ? publishedRead.data : undefined;
  useEffect(() => {
    if (!published) return;
    const articles = published.articles as ServerHydratedArticleInput[] | undefined;
    if (articles && articles.length > 0) applyServerArticlesHydration(articles);
    if (published.statusBySlug) {
      applyServerArticleStatuses(published.statusBySlug);
      if (articles) {
        dropPublishedArticlesMissingFromServer(
          articles.map((article) => article.slug),
          published.statusBySlug,
          // An author's resend can land while this list is on its way.
          published.requestedAt,
        );
      }
    }
  }, [published]);
  const rawSummary = slug ? articleFor(slug) : null;
  const articleStatus = slug ? getArticleStatus(slug) : 'published';
  const summary = rawSummary && articleStatus === 'published' ? rawSummary : null;
  const onLibrary = !slug && shelfPage === 'library';
  const shelfDescription = onLibrary
    ? 'Every LinearBits article in one searchable library: filter by topic, series and tag, or read newest first.'
    : 'Research-backed articles on memory, spatial learning, study methods and the history of AI — each built as a walkable route of illustrated memory rooms.';

  const structuredData = useMemo(() => {
    if (slug && !summary) return undefined;
    const seriesTitle = summary ? seriesFor(summary.seriesId)?.title : undefined;
    return articleStudioStructuredData(
      articlesRoot(),
      shelfDescription,
      summary
        ? {
            path: articleHref(summary.slug),
            title: summary.title,
            description: summary.dek,
            image: summary.cover.src,
            imageAlt: summary.cover.alt,
            datePublished: summary.date,
            category: summary.category,
            ...(seriesTitle ? { series: seriesTitle } : {}),
          }
        : null,
      ALL_ARTICLES.map((article) => ({
        title: article.title,
        path: articleHref(article.slug),
        description: article.dek,
      })),
    );
  }, [slug, summary, shelfDescription]);

  usePageSeo({
    title: summary
      ? fitPageTitle(summary.title)
      : pageTitle(onLibrary ? 'Article library' : 'Articles'),
    description: summary ? fitPageDescription(summary.dek) : shelfDescription,
    path: summary ? articleHref(summary.slug) : onLibrary ? libraryRoot() : articlesRoot(),
    robots: 'noindex,nofollow',
    type: summary ? 'article' : 'website',
    ...(summary ? { image: summary.cover.src, imageAlt: summary.cover.alt } : {}),
    ...(structuredData ? { structuredData } : {}),
  });
  const closeComposer = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('compose');
    url.searchParams.delete('edit');
    pushAppUrl(`${url.pathname}${url.search}${url.hash}`);
    setSlug(currentSlug());
    setShelfPage(currentShelfPage());
    setComposer(currentComposerState());
  };
  // Articles belong to the admin studio; a compose link only opens the composer for admins.
  if (composer.active && canAuthor) {
    return (
      <ArticleComposer
        initialSlug={composer.editSlug}
        onSaved={(savedArticle) =>
          loadStudioApi().then((api) =>
            api.saveStudioArticleToServer(savedArticle, { alreadySavedLocally: true }),
          )
        }
        onDeleted={async (deletedSlug) => {
          const api = await loadStudioApi();
          await api.deleteStudioArticleFromServer(deletedSlug);
          closeComposer();
        }}
        onClose={closeComposer}
      />
    );
  }
  if (slug && rawSummary && articleStatus !== 'published') {
    return (
      <MissingArticle
        title={
          articleStatus === 'review'
            ? 'Article in editorial review'
            : 'Article is currently unpublished'
        }
        body="This article is managed in Linear YouTube & Articles Studio and is not currently published to the public shelf."
        linkLabel="Browse published articles"
      />
    );
  }
  if (slug && !summary)
    return (
      <MissingArticle
        title="Article not found"
        body="This link may have moved."
        linkLabel="Browse all articles"
      />
    );
  if (summary) return <Reader summary={summary} inHeader />;
  return shelfPage === 'library' ? <Library /> : <ArticlesLanding />;
}
