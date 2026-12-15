import { HOME_FAQ } from './faq';
import { SEO_ROUTES, type SeoRoute } from './routes';
import { SITE_NAME, TITLE_SUFFIX } from './site';
import {
  faqNode,
  itemListNode,
  softwareApplicationNode,
  webPageNode,
  type FaqEntry,
  type JsonLdNode,
} from './structuredData';

/** Every advertised Learn surface, as the landing lists them. */
export function learnSurfaces(): { name: string; path: string; description: string }[] {
  return SEO_ROUTES.filter((entry) => entry.section === 'learn').map((entry) => ({
    name: entry.title.replace(TITLE_SUFFIX, '').trim(),
    path: entry.path,
    description: entry.summary,
  }));
}

/**
 * Learn's landing graph (`/home`): the page, the app node, the FAQ and the map
 * of where every Learn surface lives — the entity an answer engine resolves
 * "LinearBits Learn" to. LandingPage publishes it at runtime and
 * build-seo-assets writes it into the `/home` crawler shell, so the cold HTML
 * and the hydrated head describe the same page.
 */
export function learnLandingNodes(
  origin: string,
  route: SeoRoute,
  faq: readonly FaqEntry[] = HOME_FAQ,
): JsonLdNode[] {
  return [
    webPageNode(origin, { path: route.path, name: route.title, description: route.description }),
    softwareApplicationNode(origin),
    faqNode(origin, route.path, faq),
    itemListNode(origin, route.path, `${SITE_NAME} surfaces`, learnSurfaces()),
  ];
}
