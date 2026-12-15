/**
 * sitemap.xml builder — one `<url>` per row of the route table, so a page can
 * never be indexable in the app but missing from the sitemap.
 */
import { SEO_ROUTES, type SeoRoute } from './routes';
import { SITE_LANGUAGE, absoluteUrl } from './site';

/** XML-escape a text node. Paths are ours, but `&` in a query string is not theoretical. */
function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function urlEntry(origin: string, route: SeoRoute, lastmod?: string): string {
  const loc = escapeXml(absoluteUrl(origin, route.path));
  return [
    '  <url>',
    `    <loc>${loc}</loc>`,
    lastmod ? `    <lastmod>${lastmod}</lastmod>` : null,
    `    <changefreq>${route.changefreq}</changefreq>`,
    `    <priority>${route.priority.toFixed(1)}</priority>`,
    // Single-locale site: `x-default` still tells crawlers this URL is the one
    // to serve for every unmatched language, instead of leaving it ambiguous.
    `    <xhtml:link rel="alternate" hreflang="${SITE_LANGUAGE}" href="${loc}" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${loc}" />`,
    '  </url>',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

export interface SitemapOptions {
  /** ISO date (YYYY-MM-DD) stamped on every entry. Omit to leave `lastmod` off. */
  lastmod?: string;
  /** Defaults to the full indexable route table. */
  routes?: readonly SeoRoute[];
}

export function buildSitemapXml(origin: string, options: SitemapOptions = {}): string {
  const routes = options.routes ?? SEO_ROUTES;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...routes.map((route) => urlEntry(origin, route, options.lastmod)),
    '</urlset>',
    '',
  ].join('\n');
}
