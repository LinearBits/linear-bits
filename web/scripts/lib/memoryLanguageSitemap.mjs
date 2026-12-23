/**
 * The sitemap rows a detached build must drop. Without the
 * linear-memory-language checkout, `/learn/memory-language` (and its
 * chapters) and `/learn/memory-rooms` serve the `unavailableMemoryLanguage`
 * stubs, so a sitemap listing them advertises pages that are not there. The
 * committed `public/sitemap.xml` is generated attached; the build strips these
 * rows from `dist/sitemap.xml` when the checkout is absent.
 */
export const MEMORY_LANGUAGE_PATH_PREFIXES = Object.freeze([
  '/learn/memory/grammar',
  '/learn/memory/rooms',
  '/learn/memory/worlds/big-o-city',
  '/learn/memory-language',
  '/learn/memory-rooms',
]);

export function isMemoryLanguagePath(pathname) {
  if (pathname === '/learn/memory') return true;
  return MEMORY_LANGUAGE_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** The sitemap without its Memory Language `<url>` rows. */
export function withoutMemoryLanguageUrls(sitemapXml) {
  return sitemapXml.replace(/[ \t]*<url>[\s\S]*?<\/url>\r?\n?/g, (row) => {
    const loc = /<loc>([^<]+)<\/loc>/.exec(row)?.[1];
    return loc && isMemoryLanguagePath(new URL(loc.trim()).pathname) ? '' : row;
  });
}
