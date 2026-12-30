import { useEffect, useMemo, useRef } from 'react';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { setPageSeo, type JsonLd } from '@linearbits/shared/ui/pageSeo';
import {
  DEFAULT_TITLE,
  deploymentCopy,
  deploymentShareImageAlt,
  deploymentTitle,
  fitPageDescription,
  fitPageTitle,
  OG_IMAGE_ALT,
  OG_IMAGE_PATH,
  pageTitle,
  PLATFORM_DESCRIPTION,
  PLATFORM_TITLE,
  siteOperator,
} from '@/lib/seo/site';
import type { PageSeoOptions } from '@/lib/seo/pageSeoOptions';
import { seoGraph, type JsonLdNode } from '@/lib/seo/structuredDataGraph';

/** Re-exported from `@/lib/seo/site` — the app's canonical `<head>` defaults. */
export const DEFAULT_DOCUMENT_TITLE = DEFAULT_TITLE;
/** Title and description fitting, for surfaces that may only reach SEO through hooks. */
export { fitPageDescription, fitPageTitle, pageTitle };

export type UsePageSeoOptions = PageSeoOptions;

/**
 * Syncs `document.title` (and, for indexable marketing/content routes, the
 * description/canonical/OG/Twitter/robots meta plus JSON-LD) while a route is
 * mounted, restoring the site defaults on unmount so unrelated routes never
 * inherit stale metadata.
 */
export function usePageSeo({
  title,
  description,
  path,
  robots,
  type,
  image,
  imageAlt,
  structuredData,
  enabled = true,
}: UsePageSeoOptions): void {
  // Call sites build node arrays inline, so a reference dep would re-run the
  // effect every render. The serialized graph is the value that actually
  // changes, and it is what gets written to the document either way. Callers
  // that memoize their nodes skip the serialization too.
  const graphKey = useMemo(
    () => (structuredData?.length ? JSON.stringify(structuredData) : null),
    [structuredData],
  );
  const origin = publicAppUrl();
  const operator = useMemo(
    () => siteOperator(origin, import.meta.env.VITE_PUBLIC_OPERATOR),
    [origin],
  );

  const graph = useMemo<JsonLd | null>(() => {
    if (!graphKey) return null;
    return seoGraph(origin, JSON.parse(graphKey) as JsonLdNode[], operator);
  }, [graphKey, origin, operator]);

  useEffect(() => {
    if (!enabled) return;
    const brandedTitle = deploymentTitle(title, operator);
    const defaultImage = operator.shareImagePath ?? OG_IMAGE_PATH;
    setPageSeo({
      title: brandedTitle,
      ...(description !== undefined ? { description: deploymentCopy(description, operator) } : {}),
      ...(path !== undefined ? { path, publicUrl: origin } : {}),
      robots: robots ?? 'noindex,nofollow',
      // Always written, never left to inherit: a page that set `article` would
      // otherwise leave every later route mislabelled.
      type: type ?? 'website',
      ...(image !== undefined ? { image: image === OG_IMAGE_PATH ? defaultImage : image } : {}),
      ...(imageAlt !== undefined
        ? {
            imageAlt:
              imageAlt === OG_IMAGE_ALT
                ? deploymentShareImageAlt(operator)
                : deploymentCopy(imageAlt, operator),
          }
        : {}),
      structuredData: graph,
    });
    return () => {
      if (!enabled) return;
      if (document.title !== brandedTitle) return;
      // Back to what a cold load of '/' shows: index.html's platform head.
      setPageSeo({
        title: deploymentTitle(PLATFORM_TITLE, operator),
        description: deploymentCopy(PLATFORM_DESCRIPTION, operator),
        path: '/',
        publicUrl: origin,
        image: defaultImage,
        imageAlt: deploymentShareImageAlt(operator),
        robots: 'index,follow',
        type: 'website',
        structuredData: null,
      });
    };
  }, [title, description, path, robots, type, image, imageAlt, graph, enabled, origin, operator]);
}

/**
 * `useMemo` with a deps list the caller may omit. `useMemo` cannot express
 * "recompute every render unless deps are given" — its deps argument has to be
 * statically analysable — so the comparison lives here instead.
 */
export function useDepsMemo<T>(factory: () => T, deps: readonly unknown[] | undefined): T {
  const cache = useRef<{ deps: readonly unknown[]; value: T } | null>(null);
  const previous = cache.current;
  const hit =
    deps !== undefined &&
    previous !== null &&
    previous.deps.length === deps.length &&
    previous.deps.every((prev, index) => Object.is(prev, deps[index]));
  if (hit) return previous.value;
  const next = { deps: deps ?? [], value: factory() };
  cache.current = next;
  return next.value;
}

/** Title-only convenience for app-shell routes (dashboard, profile, studio, …) — always `noindex`. */
export function useDocumentTitle(title: string, options?: { enabled?: boolean }): void {
  usePageSeo({ title, robots: 'noindex,nofollow', enabled: options?.enabled });
}
