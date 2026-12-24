/**
 * SEO seam — everything that describes this app to a machine.
 *
 * Pure and app-free by design: the same modules feed the runtime `<head>`
 * (src/hooks/usePageSeo) and the build-time artifact generator
 * (scripts/build-seo-assets.mts), so the two can never disagree.
 */
export { HOME_FAQ } from './faq';
export { learnLandingNodes } from './learnLanding';
export { buildLlmsFullTxt, buildLlmsTxt } from './llmsTxt';
export type { LlmsCourse } from './llmsTxt';
export { buildRobotsTxt } from './robotsTxt';
export {
  CMS_PAGE_SEO_KEYS,
  NOINDEX_SHELL_TITLES,
  SEO_ROUTES,
  isIndexablePath,
  isRouteShipped,
  seoRoute,
  seoRouteForCmsSlug,
} from './routes';
export type { SeoRoute } from './routes';
export {
  CANONICAL_ORIGIN,
  FREE_PROBLEMS_PROMISE,
  LEARNING_ACCESS_CLAIM,
  MEMORY_GALLERY_LABEL,
  MEMORY_HOUSE_PROMISE,
  SITE_ABSTRACT,
  SITE_CONTACT_EMAIL,
  SITE_NAME,
  SITE_TAGLINE,
  TITLE_SUFFIX,
  absoluteUrl,
  fitPageDescription,
  fitPageTitle,
  pageTitle,
} from './site';
export { buildSitemapXml } from './sitemapXml';
export {
  articleNode,
  breadcrumbNode,
  courseNode,
  definedTermSetNode,
  faqNode,
  itemListNode,
  learningResourceNode,
  seoGraph,
  softwareApplicationNode,
  webPageNode,
} from './structuredData';
export type { JsonLdNode } from './structuredData';
