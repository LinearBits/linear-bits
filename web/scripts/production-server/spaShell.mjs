/**
 * Which paths get the SPA shell, with what status, and the route-specific SEO
 * head and prerendered body stamped into it.
 */
import { readFileSync } from 'node:fs';
import { publicArtifactCandidates } from './publicArtifacts.mjs';

/**
 * SPA deep-links (e.g. /learn/studio) fall back to the app shell at `/`.
 * Hashed /assets/* and other real static files must 404 when missing — never
 * return HTML, or browsers reject the module with a MIME type error after deploys.
 */
export function shouldSpaFallback(pathname) {
  if (typeof pathname !== 'string' || pathname.length === 0) return false;
  if (pathname.startsWith('/assets/')) return false;
  if (isApiPath(pathname)) return false;
  const base = pathname.split('/').pop() ?? '';
  if (base.includes('.') && !base.endsWith('.html')) return false;
  return true;
}

/**
 * Paths this server answers that the client route table (`ROUTE_DEFS`) does not
 * own: the retired standalone Vim and puzzle apps, which
 * `useAppNavigation.ts` forwards to the dojo by first segment. `/` (the shell's
 * own URL) and `/pages/{slug}` (CMS pages) are added below for the same reason.
 * Every other app path comes from `spa-routes.json`.
 */
const SERVER_ONLY_PATHS = ['/vim', '/puzzle'];

/**
 * Turn `spa-routes.json` (the client route table as paths, written by
 * build-seo-assets from `src/lib/navigation/spaRoutes.ts`) into the exact paths
 * and nested prefixes that answer 200. Pages behind a development-only flag are
 * left out by the generator, so they answer 404 here.
 *
 * A file of the wrong shape throws rather than yielding a short list: an empty
 * allowlist answers every off-sitemap app route 404 with nothing else failing.
 */
export function spaRouteAllowlist(value) {
  const list = (key) => {
    const paths = value?.[key];
    if (
      !Array.isArray(paths) ||
      paths.some((path) => typeof path !== 'string' || !path.startsWith('/'))
    ) {
      throw new Error(`spa-routes.json: "${key}" must be a list of paths.`);
    }
    return paths;
  };
  const pages = list('pages');
  if (pages.length === 0) throw new Error('spa-routes.json lists no pages.');
  const moved = list('moved');
  return {
    exact: new Set(['/', ...SERVER_ONLY_PATHS, ...pages, ...list('legacy'), ...moved]),
    // `/pages/{slug}` is resolved by the API after hydration, so any slug gets the shell.
    prefixes: ['/pages', ...SERVER_ONLY_PATHS, ...list('nestedFamilies'), ...moved].map(
      (path) => `${path}/`,
    ),
  };
}

/**
 * Missing is fatal, like the sitemap below and unlike the SEO shells: without
 * the allowlist the server would still start and answer every off-sitemap app
 * route 404. The image build imports this module (see the Dockerfile), so a
 * build that lost the file fails there instead of deploying.
 */
function loadSpaRouteAllowlist() {
  for (const candidate of publicArtifactCandidates('spa-routes.json')) {
    let source;
    try {
      source = readFileSync(candidate, 'utf8');
    } catch (error) {
      if (error && typeof error === 'object' && error.code === 'ENOENT') continue;
      throw error;
    }
    return spaRouteAllowlist(JSON.parse(source));
  }
  throw new Error('Unable to load the SPA route allowlist (spa-routes.json).');
}

const SPA_ROUTES = loadSpaRouteAllowlist();

function loadPublicSitemapPaths() {
  for (const candidate of publicArtifactCandidates('sitemap.xml')) {
    try {
      const xml = readFileSync(candidate, 'utf8');
      const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
        (match) => new URL(match[1]).pathname,
      );
      if (paths.length > 0) return new Set(paths);
    } catch (error) {
      if (error && typeof error === 'object' && error.code === 'ENOENT') continue;
      throw error;
    }
  }
  throw new Error('Unable to load the public sitemap route allowlist.');
}

const PUBLIC_SITEMAP_PATHS = loadPublicSitemapPaths();

function loadSeoRouteShells() {
  for (const candidate of publicArtifactCandidates('seo-route-shells.json')) {
    try {
      const value = JSON.parse(readFileSync(candidate, 'utf8'));
      if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    } catch (error) {
      if (error && typeof error === 'object' && error.code === 'ENOENT') continue;
      throw error;
    }
  }
  return {};
}

const SEO_ROUTE_SHELLS = loadSeoRouteShells();

export function escapeHtmlAttribute(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// The (attribute, key) pairs are a fixed set of ~15, so compile each pattern
// once instead of on every call; a shell render used to compile and run 14
// fresh RegExps (test + replace = two full-document scans each).
const META_PATTERNS = new Map();

function metaPattern(attribute, key) {
  const cacheKey = `${attribute}\u0000${key}`;
  let pattern = META_PATTERNS.get(cacheKey);
  if (!pattern) {
    const escapedKey = String(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    pattern = new RegExp(`<meta\\s+${attribute}="${escapedKey}"[^>]*>`, 'i');
    META_PATTERNS.set(cacheKey, pattern);
  }
  return pattern;
}

function setMeta(html, attribute, key, value) {
  const tag = `<meta ${attribute}="${escapeHtmlAttribute(key)}" content="${escapeHtmlAttribute(value)}" />`;
  // One pass: the callback both substitutes and records that it matched (and,
  // unlike a string replacement, never interprets `$&` inside the tag).
  let replaced = false;
  const next = html.replace(metaPattern(attribute, key), () => {
    replaced = true;
    return tag;
  });
  return replaced ? next : html.replace('</head>', () => `    ${tag}\n  </head>`);
}

function imageMimeType(url) {
  const lower = String(url || '')
    .split(/[?#]/)[0]
    .toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  return null;
}

function removeMeta(html, attribute, key) {
  return html.replace(new RegExp(`\\s*${metaPattern(attribute, key).source}`, 'i'), '');
}

function scrubIndexMetadataForNoindex(html, title) {
  let next = setMeta(html, 'name', 'robots', 'noindex,nofollow');
  next = next.replace(/\s*<link\s+rel="canonical"[^>]*>/i, '');
  next = removeMeta(next, 'property', 'og:url');
  next = removeMeta(next, 'name', 'description');
  if (title) {
    next = setMeta(next, 'property', 'og:title', title);
    next = setMeta(next, 'name', 'twitter:title', title);
  }
  next = removeMeta(next, 'property', 'og:description');
  next = removeMeta(next, 'name', 'twitter:description');
  next = next.replace(/\s*<script[^>]*data-page-seo[^>]*>[\s\S]*?<\/script>/i, '');
  return next;
}

/** Inject build-generated, route-specific semantic HTML and head metadata into the SPA shell. */
export function applySeoRouteShell(
  shellHtml,
  pathname,
  routeShells = SEO_ROUTE_SHELLS,
  { forceNoindex = false } = {},
) {
  const normalized = String(pathname || '/').replace(/\/+$/, '') || '/';
  const route = routeShells[normalized];
  if (!route || typeof route !== 'object') {
    if (!forceNoindex && PUBLIC_SITEMAP_PATHS.has(normalized)) {
      if (normalized === '/') return shellHtml;
      // Never stamp the root canonical onto a non-root sitemap page whose shell is missing.
      return String(shellHtml).replace(/\s*<link\s+rel="canonical"[^>]*>/i, '');
    }
    const html = String(shellHtml);
    const title = spaFallbackStatus(normalized) === 404 ? 'Page not found · LinearBits' : undefined;
    const retitled = title
      ? html.replace(
          /<title>[\s\S]*?<\/title>/i,
          () => `<title>${escapeHtmlAttribute(title)}</title>`,
        )
      : html;
    return scrubIndexMetadataForNoindex(retitled, title);
  }

  // Every replacement below is a function: a string replacement expands `$&`,
  // `$'`, `` $` `` and `$$` in the generated text (a problem statement with
  // re.match('^[a-z]+$') carries `$'`, "the rest of the document"), and would
  // splice the shell into itself.
  let html = String(shellHtml);
  if (typeof route.html === 'string' && route.html.includes('fetchpriority="high"')) {
    // The prerendered image is visible before the app needs its entry module.
    html = html.replace(
      /<html\b/i,
      `<html data-lcp-image-shell${normalized.startsWith('/learn/memory/grammar/') ? ' data-lcp-chapter-shell' : ''}`,
    );
    html = html.replace(/<script type="module"([^>]*)>/i, (tag, attributes) =>
      attributes.includes('fetchpriority=')
        ? tag
        : `<script type="module"${attributes} fetchpriority="low">`,
    );
    html = html.replace(/<link rel="modulepreload"[^>]*>/gi, (tag) =>
      tag.includes('fetchpriority=') ? tag : tag.replace(/>$/, ' fetchpriority="low">'),
    );
  }
  html = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    () => `<title>${escapeHtmlAttribute(route.title)}</title>`,
  );
  // A head-only shell (a noindex app route such as /start) or a non-canonical
  // deployment carries just its title and noindex. The landing canonical is
  // dropped — it would claim this URL is the home page (or index a dev host).
  if (forceNoindex || !route.canonical) {
    return scrubIndexMetadataForNoindex(html, route.title);
  }
  html = setMeta(html, 'name', 'description', route.description);
  html = setMeta(html, 'name', 'robots', route.robots || 'index,follow');
  html = html.replace(
    /<link\s+rel="canonical"[^>]*>/i,
    () => `<link rel="canonical" href="${escapeHtmlAttribute(route.canonical)}" />`,
  );
  html = setMeta(html, 'property', 'og:type', route.type || 'website');
  html = setMeta(html, 'property', 'og:url', route.canonical);
  html = setMeta(html, 'property', 'og:title', route.title);
  html = setMeta(html, 'property', 'og:description', route.description);
  html = setMeta(html, 'name', 'twitter:title', route.title);
  html = setMeta(html, 'name', 'twitter:description', route.description);
  if (route.image) {
    html = setMeta(html, 'property', 'og:image', route.image);
    html = setMeta(html, 'name', 'twitter:image', route.image);
    const mime = imageMimeType(route.image);
    html = mime
      ? setMeta(html, 'property', 'og:image:type', mime)
      : removeMeta(html, 'property', 'og:image:type');
    html = route.imageWidth
      ? setMeta(html, 'property', 'og:image:width', route.imageWidth)
      : removeMeta(html, 'property', 'og:image:width');
    html = route.imageHeight
      ? setMeta(html, 'property', 'og:image:height', route.imageHeight)
      : removeMeta(html, 'property', 'og:image:height');
  } else {
    if (route.imageWidth) html = setMeta(html, 'property', 'og:image:width', route.imageWidth);
    if (route.imageHeight) html = setMeta(html, 'property', 'og:image:height', route.imageHeight);
  }
  if (route.imageAlt) {
    html = setMeta(html, 'property', 'og:image:alt', route.imageAlt);
    html = setMeta(html, 'name', 'twitter:image:alt', route.imageAlt);
  }

  html = html.replace(/<script[^>]*data-page-seo[^>]*>[\s\S]*?<\/script>/i, '');
  const jsonLd = String(route.jsonLd || '').replace(/</g, '\\u003C');
  if (jsonLd) {
    html = html.replace(
      '</head>',
      () => `    <script type="application/ld+json" data-page-seo>${jsonLd}</script>\n  </head>`,
    );
  }
  if (!route.html) return html;
  html = html.replace(
    /<div id="root">[\s\S]*?<\/div>\s*<noscript>/i,
    () =>
      `<div id="root"><main class="boot-shell seo-prerender-shell" aria-label="${escapeHtmlAttribute(route.title)}">${route.html}</main></div>\n    <noscript>`,
  );
  return html;
}

/**
 * Paths vercel `serve` rewrites via cleanUrls. Workbox precaches `index.html`
 * and NavigationRoute serves it for SPA deep-link navigations; a 3xx/redirected
 * Response cannot be used when the browser's navigation request has redirect
 * mode "manual" (Chrome: FetchEvent network error).
 */
export function isSpaShellCleanUrlPath(pathname) {
  return pathname === '/index.html' || pathname === '/index';
}

/**
 * Return the transport status for a path that receives the SPA shell.
 * Unknown routes still need the shell so React can render its accessible 404,
 * but sending that shell with 200 makes crawlers, caches and uptime checks see
 * a successful document. Dynamic CMS slugs remain 200 because their validity
 * is resolved by the API after hydration.
 */
export function spaFallbackStatus(pathname) {
  if (typeof pathname !== 'string' || pathname.length === 0) return 404;
  const normalized = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  // Workbox precaches /index.html; a 404 shell would fail install/update.
  if (isSpaShellCleanUrlPath(normalized)) return 200;
  if (SPA_ROUTES.exact.has(normalized)) return 200;
  if (PUBLIC_SITEMAP_PATHS.has(normalized)) return 200;
  // Nested families answer by prefix, not by sitemap row: a child published
  // after the last build has no row yet and is still a route the SPA owns.
  if (
    SPA_ROUTES.prefixes.some(
      (prefix) => normalized.startsWith(prefix) && normalized.length > prefix.length,
    )
  )
    return 200;
  return 404;
}

/**
 * A misconfigured VITE_API_SERVER_URL points the SPA's /api/* calls at this
 * static origin. Answering them with the shell at HTTP 200 made every call
 * read as a successful empty response, so the app silently rendered
 * "no data" instead of surfacing the broken deploy.
 */
export function isApiPath(pathname) {
  return (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname === '/__runner' ||
    pathname.startsWith('/__runner/') ||
    pathname.startsWith('/v1/files/') ||
    pathname.startsWith('/v1/objects/') ||
    pathname.startsWith('/v1/plugins/') ||
    pathname === '/openapi.json' ||
    pathname === '/docs' ||
    pathname.startsWith('/docs/') ||
    pathname === '/workerz' ||
    pathname === '/startupz'
  );
}

/** Which rewritten shell a path receives — the cache key, not the path itself. */
export function shellVariantKey(pathname, forceNoindex = false) {
  const normalized = String(pathname || '/').replace(/\/+$/, '') || '/';
  const suffix = forceNoindex ? '\u0000forceNoindex' : '';
  const route = SEO_ROUTE_SHELLS[normalized];
  if (route && typeof route === 'object') return `${normalized}${suffix}`;
  if (!forceNoindex && PUBLIC_SITEMAP_PATHS.has(normalized)) {
    return normalized === '/' ? '\u0000verbatim' : '\u0000sitemapNoShell';
  }
  return `${spaFallbackStatus(normalized) === 404 ? '\u0000notFound' : '\u0000noindex'}${suffix}`;
}
