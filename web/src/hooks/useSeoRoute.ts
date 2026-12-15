import { publicAppUrl } from '@linearbits/shared/api/config';
import { seoRoute, type SeoRoute, type SeoRouteKey } from '@/lib/seo/routes';
import type { JsonLdNode } from '@/lib/seo/structuredData';
import { useDepsMemo, usePageSeo } from './usePageSeo';

/** What a page needs to build absolute-`@id` JSON-LD without resolving the origin itself. */
export interface SeoNodeContext {
  /** Public origin, e.g. "https://linearbits.com" (no trailing slash). */
  origin: string;
  route: SeoRoute;
}

/**
 * SEO for a route listed in the indexable route table — title, description, and
 * canonical path come from `src/lib/seo/routes.ts` instead of being restated at
 * the call site, so the page, sitemap.xml, and llms.txt cannot drift apart.
 *
 * `buildNodes` runs on every render by default, which is free for a page whose
 * graph is a handful of literals. Pass `deps` on a page that both re-renders
 * often and publishes a large graph (the map's 26 course nodes on an
 * interactive canvas) to rebuild only when the underlying content changes.
 */
export function useSeoRoute(
  key: SeoRouteKey,
  buildNodes?: (context: SeoNodeContext) => readonly JsonLdNode[],
  deps?: readonly unknown[],
  options?: { enabled?: boolean | undefined },
): void {
  const route = seoRoute(key);
  const nodes = useDepsMemo(() => buildNodes?.({ origin: publicAppUrl(), route }), deps);
  usePageSeo({
    title: route.title,
    description: route.description,
    path: route.path,
    robots: 'index,follow',
    ...(nodes ? { structuredData: nodes } : {}),
    enabled: options?.enabled,
  });
}
