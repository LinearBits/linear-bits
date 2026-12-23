import { PageRenderer } from '@linearbits/shared';
import { DocumentReader } from '@linearbits/design/ui/DocumentReader';
import type { BlockNode } from '@linearbits/shared/blocks/types';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { usePageSeo, DEFAULT_DOCUMENT_TITLE } from '@/hooks/useDocumentTitle';
import { breadcrumbNode, pageTitle, seoRouteForCmsSlug, webPageNode } from '@/lib/seo';
import { pagePath } from '@/lib/navigation/appRoute';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { NotFoundPanel } from '@/shell/NotFoundPanel';
import { useWorkspaceNavigation } from '@/store/workspace';
import { AlertCircleIcon, Loader2Icon } from 'lucide-react';
import { usePublicPage } from './usePublicPage';
import { cmsSlugTitle } from './useCmsPageSlug';
import { legalPageCanonicalPath } from '@/lib/navigation/legalPages';
import { documentSections } from './documentSections';

/**
 * CMS pages served at their own first-class route. `/help` renders the `help`
 * page, so both it and the `/pages/help` alias name `/help` as canonical — the
 * route the sitemap lists — rather than pointing crawlers at the alias.
 */
function cmsCanonicalPath(slug: string): string {
  return slug === 'help' ? pagePath('help') : legalPageCanonicalPath(slug);
}

/** "5 August 2026" from the record's own timestamp; empty when it is unusable. */
function formatUpdatedAt(value: string | null | undefined): string {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * The seeded legal pages open with a hero block that repeats the document
 * title, so the page read its heading twice. The article header already
 * carries it; the hero's subtitle stays as the lede.
 */
function withoutRepeatedHero(nodes: readonly BlockNode[], title: string): BlockNode[] {
  const [first, ...rest] = nodes;
  if (!first || first.pluginId !== 'hero') return [...nodes];
  if (String(first.data?.title ?? '').trim() !== title.trim()) return [...nodes];
  const subtitle = String(first.data?.subtitle ?? '').trim();
  return subtitle ? [{ ...first, pluginId: 'text', data: { body: subtitle } }, ...rest] : rest;
}

export function PageView({ slug }: { slug: string }) {
  const { goHome } = useWorkspaceNavigation();
  const { loading, error, data, retry } = usePublicPage(slug);
  const nodes = data ? withoutRepeatedHero(data.content?.root ?? [], data.title) : [];
  const documentContent = documentSections(slug, nodes);
  // The route table names the document in `<title>`, exactly as the crawler
  // shell does; the CMS row's own title stays the visible heading.
  const seoRow = seoRouteForCmsSlug(slug);
  const description = seoRow?.description ?? data?.summary;
  const lastUpdated = formatUpdatedAt(data?.updated_at);
  const title = loading ? '' : error ? 'Page unavailable' : data ? data.title : 'Page not found';
  useAppHeader({ title: title || cmsSlugTitle(slug), onBack: goHome, backLabel: 'Home' });
  // Published CMS pages need their own canonical. First-class legal routes use
  // `/terms` and `/privacy`; their retained `/pages/*` aliases point at the
  // same canonical so search engines do not index duplicate documents.
  const path = cmsCanonicalPath(slug);
  const origin = publicAppUrl();
  usePageSeo({
    // Preserve the server-rendered legal/help shell until the CMS response settles
    // instead of flickering to noindex and stripping the canonical and JSON-LD.
    enabled: !loading,
    title: data ? (seoRow?.title ?? pageTitle(data.title)) : DEFAULT_DOCUMENT_TITLE,
    ...(data ? { path } : {}),
    ...(data && description ? { description } : {}),
    robots: data ? 'index,follow' : 'noindex,nofollow',
    // CMS pages are standalone documents (terms, privacy, …), not app surfaces.
    ...(data ? { type: 'article' as const } : {}),
    ...(data
      ? {
          structuredData: [
            webPageNode(origin, {
              path,
              name: data.title,
              // CMS pages are free-form; the title is the only description the
              // record always carries.
              description: description ?? data.title,
              breadcrumb: [{ name: data.title, path }],
              ...(data.updated_at ? { dateModified: data.updated_at } : {}),
            }),
            breadcrumbNode(origin, path, [{ name: data.title, path }]),
          ],
        }
      : {}),
  });

  // Unknown slug → the shared app-wide not-found, not a "Docs"-branded panel.
  if (!loading && !error && !data) {
    return <NotFoundPanel message="This page is not available." />;
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-clip bg-studio text-foreground">
      <div
        key={slug}
        className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 pb-12 sm:px-6 sm:pb-16 lg:px-8 print:overflow-visible"
      >
        {loading ? (
          <div className="grid place-items-center py-20" role="status">
            <div className="flex items-center gap-3 rounded-lg border border-border-default bg-surface-100 px-4 py-3 shadow-sm">
              <Loader2Icon className="h-5 w-5 animate-spin text-brand" />
              <span className="text-sm font-medium text-foreground-light">Loading document…</span>
              <span className="sr-only">Loading page</span>
            </div>
          </div>
        ) : error ? (
          <div className="grid place-items-center py-16 text-center">
            <div
              role="alert"
              className="flex min-w-0 max-w-md flex-col items-center gap-4 rounded-xl border border-border-default bg-surface-100 p-5 shadow-sm sm:p-6"
            >
              <div className="grid size-9 place-items-center rounded-md border border-border-destructive bg-badbg text-bad">
                <AlertCircleIcon className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h1 className="heading-section text-foreground">Page unavailable</h1>
                <p className="text-sm leading-relaxed text-foreground-light">
                  This page could not be loaded. Check your connection and try again.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  tabIndex={0}
                  type="button"
                  onClick={retry}
                  className="min-h-10 rounded-md border border-border-brand bg-primary-solid px-4 py-2 text-sm font-medium text-primary-solid-foreground transition-colors hover:border-brand hover:bg-primary-solid-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11"
                >
                  Try again
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={goHome}
                  className="min-h-10 rounded-md border border-border-default bg-surface-75 px-4 py-2 text-sm font-medium text-foreground-light transition-colors hover:border-border-control-hover hover:bg-surface-200 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11"
                >
                  Back to home
                </button>
              </div>
            </div>
          </div>
        ) : data ? (
          <div className="mx-auto mt-8 w-full max-w-4xl sm:mt-12 [&_article]:max-w-none [&_header]:border-border-default [&_header]:pb-6 [&_h1]:heading-title [&_h1]:text-foreground [&_h2]:heading-section [&_h2]:text-foreground [&_section]:border-t [&_section]:border-border-muted [&_section]:pt-6 [&_nav]:border-border-default">
            <DocumentReader
              title={data.title}
              metadata={
                lastUpdated ? (
                  <p className="font-mono text-xs text-foreground-lighter">
                    Last updated <time dateTime={data.updated_at ?? undefined}>{lastUpdated}</time>
                  </p>
                ) : null
              }
              sections={documentContent?.sections ?? []}
              introduction={
                documentContent?.introduction ??
                (nodes.length ? (
                  <PageRenderer nodes={nodes} mode="view" />
                ) : (
                  <p className="py-8 text-center text-sm text-foreground-lighter">
                    This page has no content yet.
                  </p>
                ))
              }
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
