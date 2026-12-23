/**
 * SEO seam — everything that describes this app to a machine.
 *
 * Pure and app-free by design: the same modules feed the runtime `<head>`
 * (src/hooks/usePageSeo) and the build-time artifact generator
 * (scripts/build-seo-assets.mts), so the two can never disagree.
 */
export { AD_LANDING_CRAWLERS, AI_CRAWLERS, crawlersByPurpose } from './crawlers';
export type { CrawlerPolicy, CrawlerPurpose } from './crawlers';
export { COVERED_TOPICS, FREE_TIER_FAQ_QUESTION, HOME_FAQ } from './faq';
export { learnLandingNodes, learnSurfaces } from './learnLanding';
export { buildLlmsFullTxt, buildLlmsTxt } from './llmsTxt';
export type { LlmsContent, LlmsCourse } from './llmsTxt';
export {
  NON_CRAWLABLE_REDIRECT_PREFIXES,
  buildRobotsTxt,
  deriveRedirectAllowPaths,
} from './robotsTxt';
export type { BuildRobotsTxtOptions } from './robotsTxt';
export {
  CMS_PAGE_SEO_KEYS,
  CRAWLABLE_NOINDEX_PATHS,
  DISALLOWED_PREFIXES,
  NOINDEX_SHELL_TITLES,
  ROUTE_LIST,
  SEO_ROUTES,
  isIndexablePath,
  isRouteShipped,
  reAllowedPaths,
  seoRoute,
  seoRouteForCmsSlug,
} from './routes';
export type { SeoRoute, SeoRouteKey } from './routes';
export {
  CANONICAL_ORIGIN,
  CERTIFICATIONS_PROMISE,
  CITY_CAST_PROMISE,
  COURSE_MAP_PROMISE,
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  DOJO_HUB_LABEL,
  DOJO_PROMISE,
  DOJO_SUMMARY,
  FREE_PROBLEMS_PROMISE,
  LEARNING_ACCESS_CLAIM,
  LEARN_LANDING_PATH,
  LEARN_NAME,
  LOGO_PATH,
  MEMORY_ALPHABET_PROMISE,
  MEMORY_GALLERY_LABEL,
  MEMORY_HOUSE_PROMISE,
  MEMORY_LANGUAGE_PROMISE,
  MIND_MAPS_PROMISE,
  OG_IMAGE_ALT,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_PATH,
  OG_IMAGE_WIDTH,
  PLATFORM_DESCRIPTION,
  PLATFORM_SUMMARY,
  PLATFORM_TITLE,
  REFERENCE_SITE_OPERATOR,
  SCENE_BOOK_PROMISE,
  SITE_ABSTRACT,
  SITE_AUTHOR,
  SITE_CONTACT_EMAIL,
  SITE_LANGUAGE,
  SITE_NAME,
  SITE_SOCIAL_PROFILES,
  SITE_TAGLINE,
  TITLE_SUFFIX,
  absoluteUrl,
  deploymentCopy,
  deploymentShareImageAlt,
  deploymentTitle,
  fitPageDescription,
  fitPageTitle,
  pageTitle,
  siteOperator,
} from './site';
export type { SiteOperator } from './site';
export { buildSitemapXml } from './sitemapXml';
export type { SitemapOptions } from './sitemapXml';
export {
  articleNode,
  breadcrumbNode,
  courseNode,
  definedTermSetNode,
  faqNode,
  itemListNode,
  learningResourceNode,
  organizationNode,
  seoGraph,
  softwareApplicationNode,
  webPageNode,
} from './structuredData';
export type {
  ArticleInput,
  CourseInput,
  DefinedTermInput,
  FaqEntry,
  JsonLdGraph,
  JsonLdNode,
  LearningResourceInput,
  ListItemInput,
  OfferInput,
  WebPageInput,
} from './structuredData';
