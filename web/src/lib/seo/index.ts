/**
 * SEO seam — everything that describes this app to a machine.
 *
 * Pure and app-free by design: the same modules feed the runtime `<head>`
 * (src/hooks/usePageSeo) and the build-time artifact generator
 * (scripts/build-seo-assets.mts), so the two can never disagree.
 */
export * from './crawlers';
export * from './faq';
export * from './learnLanding';
export * from './llmsTxt';
export * from './robotsTxt';
export * from './routes';
export * from './site';
export * from './sitemapXml';
export * from './structuredData';
