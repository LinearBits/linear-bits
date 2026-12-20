/**
 * Static serving: the loopback `serve` child behind cache and security headers,
 * the SPA shell (rewritten per route, compressed, ETagged) for deep links, and a
 * recovery module for chunks a deploy removed.
 */
import { createHash } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { extname } from 'node:path';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import { proxyHeadersTrusted } from './clientIp.mjs';
import { firstHeaderValue, relayBody, sendText, withoutHopByHopHeaders } from './http.mjs';
import { originOf, staticSecurityHeaders } from './securityHeaders.mjs';
import {
  applySeoRouteShell,
  escapeHtmlAttribute,
  isApiPath,
  isSpaShellCleanUrlPath,
  shellVariantKey,
  shouldSpaFallback,
  spaFallbackStatus,
} from './spaShell.mjs';
import { runtimeEnv } from './config.mjs';

const BODY_HEADERS = new Set(['host', 'content-length']);

/**
 * Vite emits flat `name-<8 base64url chars>.ext` bundles into /assets, but
 * public/assets is copied in beside them with its names untouched, and a
 * year-long immutable cache on one of those can never be evicted by a deploy.
 * The lookahead rejects a tail that reads as kebab-case words and numbers —
 * lowercase words (optionally numbered, `v2`) or digit runs joined by hyphens. That covers
 * mobile-swipe-deck.svg (`ipe-deck` has no leading hyphen anyway) and, the case
 * a plain "has a capital, digit, `_` or `-`" test let through,
 * logo-icon-256.webp, whose `icon-256` is eight characters of the hash
 * alphabet. Real hashes with no capital still match (`-0axy_g2k`, `--uw1j9nd`:
 * a piece mixing letters and digits, an `_`, or a leading hyphen is not
 * kebab-case); the rare real hash that does read as words gets a short cache,
 * which is the safe way to be wrong. `.map` files share their chunk's content
 * hash, so they take the same immutable policy. The service worker's
 * CacheFirst rule in vite.config.ts carries the same lookahead.
 */
export const HASHED_ASSET =
  /^\/assets\/[^/]+-(?!(?:[a-z]+\d*|\d+)(?:-(?:[a-z]+\d*|\d+))*\.)[A-Za-z0-9_-]{8}\.[A-Za-z0-9]+(?:\.map)?$/;
/**
 * Media copied from public/ into a subdirectory of /assets (landing videos,
 * onboarding plates, quiz art), and the self-hosted fonts. The names are stable but the bytes can change on
 * a deploy, so they must not be immutable — yet a one-hour lifetime re-downloaded
 * the landing videos (1.3 MB) for every returning visitor. A day plus background
 * revalidation keeps repeat visits free and still picks up a new deploy.
 */
const UNHASHED_NESTED_MEDIA =
  /^\/(?:assets\/[^/]+\/(?:[^/]+\/)*[^/]+\.(?:avif|gif|jpe?g|mp4|png|svg|webm|webp)|fonts\/files\/[^/]+\.woff2)$/i;
/**
 * Art for outbound email (backend/shared/mail). Mail clients and their image
 * proxies load it from other sites, so the zone-wide `same-site` resource
 * policy would blank every hero in a webmail that fetches images directly.
 * The directory is versioned (`/assets/email/v1/`): a redraw ships as a new
 * version, so the bytes under one name never change and can be immutable.
 */
const EMAIL_ART = /^\/assets\/email\/v\d+\/[a-z0-9-]+\.(?:png|jpg|svg)$/;

export function isEmailArt(pathname) {
  return EMAIL_ART.test(pathname);
}

const REVALIDATED_PATHS = new Set([
  '/',
  '/index.html',
  '/sw.js',
  '/registerSW.js',
  '/manifest.webmanifest',
  '/pos-manifest.webmanifest',
]);

/** Service-worker scripts must never sit in a shared CDN/browser cache. */
export function isServiceWorkerScript(pathname) {
  return (
    pathname === '/sw.js' || pathname === '/registerSW.js' || /^\/workbox-[^/]*\.js$/.test(pathname)
  );
}

/** One policy for everything is why index.html and hashed chunks cached alike. */
export function cacheControlFor(pathname) {
  // `serve` defaults to max-age=14400; Cloudflare has been observed keeping that
  // on sw.js via revalidated edge objects. no-store + CDN directives force a
  // fresh SW check after every deploy so tabs do not keep a dead module graph.
  if (isServiceWorkerScript(pathname)) {
    return 'no-store, no-cache, must-revalidate';
  }
  if (REVALIDATED_PATHS.has(pathname)) return 'no-cache';
  if (HASHED_ASSET.test(pathname) || isEmailArt(pathname)) {
    return 'public, max-age=31536000, immutable';
  }
  if (pathname.endsWith('.html')) return 'no-cache';
  if (UNHASHED_NESTED_MEDIA.test(pathname)) {
    return 'public, max-age=86400, stale-while-revalidate=604800';
  }
  return 'public, max-age=3600';
}

const PRECOMPRESSED_TYPES = new Map([
  ['.js', 'application/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
]);

/** Bundles that `precompress-dist.mjs` stores a `.br` copy of at build time. */
export function isPrecompressedAsset(pathname) {
  return HASHED_ASSET.test(pathname) && PRECOMPRESSED_TYPES.has(extname(pathname));
}

const MISSING_HASHED_MODULE = /^\/(?:remoteEntry-|assets\/[^/]+-)[A-Za-z0-9_-]{8}\.(?:js|mjs)$/;
const STALE_MODULE_RECOVERY = `
const key = 'linear-learn:missing-module-recovery-v1:' + import.meta.url;
let previous = 0;
try { previous = Number(sessionStorage.getItem(key)); } catch {}
if (previous && Date.now() - previous < 120000) {
  const show = () => {
    const notice = document.createElement('div');
    notice.setAttribute('role', 'alert');
    const title = document.createElement('h1');
    title.textContent = 'LinearBits needs a fresh copy';
    const button = document.createElement('button');
    button.textContent = 'Reload page';
    button.addEventListener('click', () => {
      try { sessionStorage.removeItem(key); } catch {}
      location.reload();
    });
    notice.append(title, button);
    document.body.replaceChildren(notice);
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', show, { once: true });
  } else {
    show();
  }
} else {
  try { sessionStorage.setItem(key, String(Date.now())); } catch {}
  let reloaded = false;
  const reload = () => {
    if (reloaded) return;
    reloaded = true;
    clearTimeout(deadline);
    location.reload();
  };
  const deadline = setTimeout(reload, 5000);
  void Promise.allSettled([
    (async () => {
      if (!navigator.serviceWorker) return;
      const registration = await navigator.serviceWorker.getRegistration();
      await registration?.unregister();
    })(),
    (async () => {
      if (typeof caches === 'undefined') return;
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith('workbox-') || name.startsWith('linear-learn-'))
          .map((name) => caches.delete(name)),
      );
    })(),
  ]).then(reload, reload);
}
export function init() { return new Promise(() => {}); }
export default {};
`;

function sendStaleModuleRecovery(response, method, env) {
  const body = Buffer.from(STALE_MODULE_RECOVERY);
  response.writeHead(200, {
    ...staticSecurityHeaders(env),
    'Content-Type': 'text/javascript; charset=utf-8',
    'Cache-Control': 'no-store',
    'CDN-Cache-Control': 'no-store',
    'Cloudflare-CDN-Cache-Control': 'no-store',
    'Content-Length': String(body.length),
  });
  response.end(method === 'HEAD' ? undefined : body);
}

/** Header names this server owns; whatever `serve` sent for them is dropped. */
const MANAGED_HEADERS = new Set([
  'cache-control',
  'cdn-cache-control',
  'cloudflare-cdn-cache-control',
  'content-security-policy',
  'content-security-policy-report-only',
  'strict-transport-security',
  'x-content-type-options',
  'x-frame-options',
  'referrer-policy',
  'permissions-policy',
  'cross-origin-opener-policy',
  'cross-origin-resource-policy',
  'x-robots-tag',
]);

const CANONICAL_PRODUCTION_HOST = 'linearbits.com';
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const PRODUCTION_ENV_NAME_RE = /^(?:production|prod)$/i;

function parseHostHeader(raw) {
  const value = firstHeaderValue(raw);
  if (!value) return '';
  try {
    return new URL(`http://${value}`).hostname.toLowerCase();
  } catch {
    return '';
  }
}

/**
 * True when running a non-production environment or serving a non-canonical
 * host (e.g. learn-dev.linearbits.com or *.up.railway.app) so search engines
 * do not index preview/staging deployments alongside linearbits.com.
 */
export function isIndexingDisabled(request, env = runtimeEnv()) {
  for (const name of [env.RAILWAY_ENVIRONMENT_NAME, env.RAILWAY_ENVIRONMENT, env.APP_ENV]) {
    const trimmed = String(name ?? '').trim();
    if (trimmed && !PRODUCTION_ENV_NAME_RE.test(trimmed)) return true;
  }
  const configuredOrigin =
    originOf(env.PUBLIC_CANONICAL_ORIGIN) ?? originOf(env.VITE_PUBLIC_APP_URL);
  let canonicalHostname = CANONICAL_PRODUCTION_HOST;
  if (configuredOrigin) {
    canonicalHostname = new URL(configuredOrigin).hostname.toLowerCase();
    if (canonicalHostname !== CANONICAL_PRODUCTION_HOST && !LOOPBACK_HOSTS.has(canonicalHostname)) {
      return true;
    }
  }
  if (!request?.headers) return false;
  const hostHeader = parseHostHeader(request.headers.host);
  if (hostHeader && hostHeader.endsWith('-dev.linearbits.com')) return true;
  if (proxyHeadersTrusted(env)) {
    const forwardedHost = parseHostHeader(request.headers['x-forwarded-host']);
    if (
      forwardedHost &&
      forwardedHost !== canonicalHostname &&
      forwardedHost !== `www.${canonicalHostname}` &&
      !LOOPBACK_HOSTS.has(forwardedHost)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Single place both static writeHead calls go through, so the shell served via
 * SPA fallback and a passed-through asset can never disagree.
 */
function staticResponseHeaders(
  pathname,
  upstreamHeaders,
  { html = false, env, status = 200, noindex = false },
) {
  // Node lowercases proxied header names; leaving a managed one in would emit
  // the header twice with conflicting values. `serve`'s hop-by-hop fields
  // describe the loopback connection, not the visitor's.
  const headers = withoutHopByHopHeaders(upstreamHeaders, MANAGED_HEADERS);
  // The path's policy describes the file, not an error in its place: a missing
  // plate derivative kept for an hour outlived the deploy that shipped it.
  const cacheControl = html ? 'no-cache' : status >= 400 ? 'no-store' : cacheControlFor(pathname);
  const next = {
    ...headers,
    ...staticSecurityHeaders(env),
    'Cache-Control': cacheControl,
  };
  if (noindex) next['X-Robots-Tag'] = 'noindex, nofollow';
  if (status < 400 && pathname.endsWith('.avif')) next['content-type'] = 'image/avif';
  if (isServiceWorkerScript(pathname)) {
    // Keep Railway/Cloudflare edge from retaining the previous SW by ETag.
    next['CDN-Cache-Control'] = 'no-store';
    next['Cloudflare-CDN-Cache-Control'] = 'no-store';
  }
  if (isEmailArt(pathname)) next['Cross-Origin-Resource-Policy'] = 'cross-origin';
  if (html && isEmbeddableShell(pathname)) allowThirdPartyFraming(next);
  return next;
}

/**
 * Pages the app hands out as `<iframe>` snippets: a memory room for a blog
 * (`/embed/room`) and a booking page (`/book/<token>`). Every other shell keeps
 * `frame-ancestors 'none'`.
 */
function isEmbeddableShell(pathname) {
  return pathname.startsWith('/embed/') || pathname.startsWith('/book/');
}

function allowThirdPartyFraming(headers) {
  delete headers['X-Frame-Options'];
  for (const name of ['Content-Security-Policy', 'Content-Security-Policy-Report-Only']) {
    if (typeof headers[name] === 'string') {
      headers[name] = headers[name].replace("frame-ancestors 'none'", 'frame-ancestors https:');
    }
  }
}

/**
 * vercel `serve-handler` directory pages (title "Files within …"). With
 * `cleanUrls: false`, `/` is a 200 listing unless rewrites/directoryListing are
 * set — accepting that HTML as the SPA shell blanked production.
 */
export function isServeDirectoryListing(body) {
  if (!Buffer.isBuffer(body) || body.length === 0) return false;
  const head = body.subarray(0, Math.min(body.length, 768)).toString('utf8');
  return head.includes('Files within') || /<title>\s*Index of\b/i.test(head);
}

const SHELL_FETCH_TIMEOUT_MS = 10_000;

/**
 * Load the SPA shell from the upstream static server.
 * Prefer `/index.html` (real file when serve `cleanUrls` is false). Fall back to
 * `/` for older cleanUrls setups. Follow a short same-origin redirect chain —
 * never expose those redirects to the browser, or deep links lose path/query.
 */
function fetchSpaShellAt(port, path, onDone, redirectsLeft = 3) {
  // A reset mid-body fires both the request's and the response's `error`, and a
  // second answer would write every waiting response's head twice (a throw out of
  // the event loop). A loopback that never answers must not pin the waiters.
  let settled = false;
  const done = (status, headers, body) => {
    if (settled) return;
    settled = true;
    onDone(status, headers, body);
  };
  const req = httpRequest(
    {
      hostname: '127.0.0.1',
      port,
      path,
      method: 'GET',
      headers: { host: `127.0.0.1:${port}` },
    },
    (shellResponse) => {
      const status = shellResponse.statusCode ?? 502;
      if (status >= 300 && status < 400 && redirectsLeft > 0) {
        const location = shellResponse.headers.location;
        shellResponse.resume();
        if (typeof location !== 'string' || location.length === 0) {
          done(status, shellResponse.headers, null);
          return;
        }
        let nextPath = location;
        try {
          const resolved = new URL(location, `http://127.0.0.1:${port}`);
          if (resolved.hostname !== '127.0.0.1' && resolved.hostname !== 'localhost') {
            done(status, shellResponse.headers, null);
            return;
          }
          nextPath = `${resolved.pathname}${resolved.search}`;
        } catch {
          done(status, shellResponse.headers, null);
          return;
        }
        settled = true;
        fetchSpaShellAt(port, nextPath, onDone, redirectsLeft - 1);
        return;
      }

      const chunks = [];
      let totalBytes = 0;
      const MAX_SPA_SHELL_BYTES = 2 * 1024 * 1024;
      shellResponse.on('data', (chunk) => {
        totalBytes += chunk.length;
        if (totalBytes > MAX_SPA_SHELL_BYTES) {
          shellResponse.destroy();
          done(502, {}, null);
          return;
        }
        chunks.push(chunk);
      });
      shellResponse.on('end', () => {
        done(status, shellResponse.headers, Buffer.concat(chunks, totalBytes));
      });
      shellResponse.on('error', () => done(502, {}, null));
    },
  );
  req.setTimeout(SHELL_FETCH_TIMEOUT_MS, () => req.destroy());
  req.on('error', () => done(503, {}, null));
  req.end();
}

function acceptSpaShell(status, headers, body) {
  if (status < 200 || status >= 300 || !body) return false;
  return !isServeDirectoryListing(body);
}

/**
 * `dist` is immutable for the life of the process, so the upstream shell bytes
 * are held for a few seconds per upstream port: one loopback fetch (and one
 * digest) per window instead of one per SPA navigation and 404 fallback.
 * Concurrent misses share a single in-flight fetch; failures are never cached.
 */
const SHELL_FETCH_CACHE_MS = 5_000;
const shellFetchCache = new Map();

function fetchSpaShellUncached(port, onDone) {
  fetchSpaShellAt(port, '/index.html', (status, headers, body) => {
    if (acceptSpaShell(status, headers, body)) {
      onDone(status, headers, body);
      return;
    }
    fetchSpaShellAt(port, '/', (status2, headers2, body2) => {
      if (!acceptSpaShell(status2, headers2, body2)) {
        onDone(502, {}, null);
        return;
      }
      onDone(status2, headers2, body2);
    });
  });
}

export function fetchSpaShell(port, onDone) {
  const cached = shellFetchCache.get(port);
  const now = Date.now();
  if (cached?.body && now - cached.at < SHELL_FETCH_CACHE_MS) {
    onDone(cached.status, cached.headers, cached.body);
    return;
  }
  if (cached?.waiters) {
    cached.waiters.push(onDone);
    return;
  }
  const pending = { at: now, waiters: [onDone], status: 0, headers: {}, body: null };
  shellFetchCache.set(port, pending);
  fetchSpaShellUncached(port, (status, headers, body) => {
    const waiters = pending.waiters;
    if (status >= 200 && status < 300 && body) {
      shellFetchCache.set(port, { at: Date.now(), status, headers, body });
    } else {
      shellFetchCache.delete(port);
    }
    for (const waiter of waiters) waiter(status, headers, body);
  });
}

/**
 * The shell is buffered from an upstream fetch that sends no Accept-Encoding,
 * so it arrives identity — recompress per the client's preference or every
 * navigation ships the full ~65 KB document uncompressed. Honors q-values:
 * `br;q=0.1, gzip;q=0.9` picks gzip, `identity` alone (or q=0 on both) none.
 */
export function negotiateShellEncoding(acceptEncoding) {
  const prefs = new Map();
  for (const part of String(acceptEncoding ?? '')
    .toLowerCase()
    .split(',')) {
    const token = part.trim();
    if (!token) continue;
    const [name, ...params] = token.split(';').map((piece) => piece.trim());
    let q = 1;
    for (const param of params) {
      const match = /^q=([0-9]*\.?[0-9]+)$/.exec(param);
      if (match) q = Number(match[1]);
    }
    if (name) prefs.set(name, q);
  }
  const qFor = (name) => prefs.get(name) ?? prefs.get('*') ?? 0;
  const br = qFor('br');
  const gzip = qFor('gzip');
  if (br <= 0 && gzip <= 0) return null;
  return br >= gzip ? 'br' : 'gzip';
}

/**
 * Rewritten shells, keyed by (upstream shell digest, shell variant). The
 * rewrite is a couple of dozen regex passes and the encode is max-quality
 * brotli — both synchronous on the event loop — and both used to run on every
 * SPA navigation: the old encode cache held ONE entry and cleared itself on a
 * miss, under a key (length + first/last 64 bytes) that is identical for every
 * route of this shell, so it both thrashed and could serve another route's
 * body. Keying on a real digest of the upstream bytes means a deploy that
 * changes index.html invalidates everything, and the variant count is bounded:
 * one per SEO route plus the shared noindex and verbatim shells.
 */
// Sized to hold every SEO route (~460, one per public problem statement) plus
// the two shared variants, so a full crawl does not thrash the brotli encode.
// Each entry is the ~30 KB rewritten shell plus its compressed forms (~25 MB).
const SHELL_CACHE_MAX = 640;
const routeShellCache = new Map();

function digestOf(buffer) {
  return createHash('sha1').update(buffer).digest('base64url');
}

/**
 * Connection hints for the runtime-configured cross-origin hosts, which the static
 * index.html cannot name. The pad API is called right after boot with credentials,
 * so it gets a credentialed preconnect.
 */
export function originHints(env = runtimeEnv()) {
  const page = originOf(env.VITE_PUBLIC_APP_URL);
  const hints = [];
  const add = (origin, link) => {
    if (!origin?.startsWith('https://') || origin === page) return;
    if (hints.some((hint) => hint.includes(`"${origin}"`))) return;
    hints.push(link(escapeHtmlAttribute(origin)));
  };
  add(
    originOf(env.VITE_API_SERVER_URL),
    (href) => `<link rel="preconnect" href="${href}" crossorigin="use-credentials" />`,
  );
  return hints.join('\n    ');
}

/** Put the runtime origin hints ahead of the first static preconnect, or at the end of head. */
export function injectOriginHints(html, env = runtimeEnv()) {
  const hints = originHints(env);
  if (!hints) return html;
  const anchor = html.indexOf('<link rel="preconnect"');
  if (anchor !== -1) return `${html.slice(0, anchor)}${hints}\n    ${html.slice(anchor)}`;
  return html.replace('</head>', () => `    ${hints}\n  </head>`);
}

function routeShellEntry(shellBody, pathname, env, forceNoindex = false) {
  const hintsDigest = digestOf(originHints(env));
  const key = `${digestOf(shellBody)}\u0000${shellVariantKey(pathname, forceNoindex)}\u0000${hintsDigest}`;
  let entry = routeShellCache.get(key);
  if (entry) {
    // Refresh recency (Map iteration order is insertion order).
    routeShellCache.delete(key);
    routeShellCache.set(key, entry);
    return entry;
  }
  const body = Buffer.from(
    injectOriginHints(
      applySeoRouteShell(shellBody.toString('utf8'), pathname, undefined, { forceNoindex }),
      env,
    ),
  );
  entry = { body, digest: digestOf(body), encodings: {} };
  routeShellCache.set(key, entry);
  if (routeShellCache.size > SHELL_CACHE_MAX) {
    routeShellCache.delete(routeShellCache.keys().next().value);
  }
  return entry;
}

function encodeShellEntry(entry, encoding) {
  if (encoding !== 'br' && encoding !== 'gzip') return entry.body;
  if (!entry.encodings[encoding]) {
    entry.encodings[encoding] =
      encoding === 'br'
        ? brotliCompressSync(entry.body, {
            params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 5 },
          })
        : gzipSync(entry.body, { level: 6 });
  }
  return entry.encodings[encoding];
}

/** `If-None-Match` is a comma-separated list of entity tags (or `*`). */
function etagMatches(ifNoneMatch, etag) {
  if (typeof ifNoneMatch !== 'string' || !ifNoneMatch) return false;
  return ifNoneMatch.split(',').some((candidate) => {
    const tag = candidate.trim();
    return tag === '*' || tag === etag;
  });
}

function sendSpaShell(request, response, port, pathname, env, noindex) {
  const method = request.method ?? 'GET';
  const acceptEncoding = request.headers['accept-encoding'];
  const ifNoneMatch = request.headers['if-none-match'];
  fetchSpaShell(port, (shellStatus, shellHeaders, shellBody) => {
    if (shellStatus < 200 || shellStatus >= 300 || !shellBody) {
      sendText(response, 503, 'The application is starting.', env);
      return;
    }
    const headers = staticResponseHeaders(pathname, shellHeaders, { html: true, env, noindex });
    // Never forward serve's cleanUrls Location — the shell must stay at
    // the original deep-link URL so the SPA can read search/hash.
    delete headers.location;
    delete headers.Location;
    // We buffered the body; drop framing headers that no longer match.
    delete headers['transfer-encoding'];
    delete headers['content-encoding'];
    delete headers.etag;
    const entry = routeShellEntry(shellBody, pathname, env, noindex);
    const encoding = negotiateShellEncoding(acceptEncoding);
    const body = encodeShellEntry(entry, encoding);
    const status = spaFallbackStatus(pathname);
    headers.vary = 'Accept-Encoding';
    // The shell is `no-cache`, i.e. "revalidate before use" — without a
    // validator every repeat navigation re-downloaded the whole document. The
    // weak tag names the rewritten body plus its encoding. A 404 shell has the
    // same body, so it carries no tag: a stored 404 must not be revalidated into
    // a 304 once a later deploy serves that path as a 200.
    if (status === 200) {
      const etag = `W/"${entry.digest}${encoding ? `-${encoding}` : ''}"`;
      headers.etag = etag;
      if (etagMatches(ifNoneMatch, etag)) {
        delete headers['content-length'];
        delete headers['content-encoding'];
        response.writeHead(304, headers);
        response.end();
        return;
      }
    }
    if (encoding) headers['content-encoding'] = encoding;
    headers['content-length'] = String(body.length);
    response.writeHead(status, headers);
    if (method === 'HEAD') {
      response.end();
      return;
    }
    response.end(body);
  });
}

/**
 * Answer with the build's `.br` copy of a bundle, or call `onMissing` when the
 * build has none. `serve` would compress the same file again on every request,
 * at a quality that ships about a sixth more bytes.
 */
function sendPrecompressed(request, response, port, pathname, { env, noindex }, onMissing) {
  const headers = { host: `127.0.0.1:${port}`, 'accept-encoding': 'identity' };
  const ifNoneMatch = request.headers['if-none-match'];
  if (ifNoneMatch) headers['if-none-match'] = ifNoneMatch;
  const upstream = httpRequest(
    { hostname: '127.0.0.1', port, path: `${pathname}.br`, method: request.method, headers },
    (upstreamResponse) => {
      const status = upstreamResponse.statusCode ?? 502;
      if (status !== 200 && status !== 304) {
        upstreamResponse.resume();
        onMissing();
        return;
      }
      const next = staticResponseHeaders(pathname, upstreamResponse.headers, {
        env,
        status,
        noindex,
      });
      // `serve` described the `.br` file itself.
      delete next['content-disposition'];
      delete next['accept-ranges'];
      next.vary = 'Accept-Encoding';
      if (status === 200) {
        next['content-type'] = PRECOMPRESSED_TYPES.get(extname(pathname));
        next['content-encoding'] = 'br';
      }
      response.writeHead(status, next);
      relayBody(upstreamResponse, response);
    },
  );
  response.once('close', () => upstream.destroy());
  upstream.setTimeout(15_000, () => upstream.destroy());
  upstream.on('error', () => {
    if (response.headersSent || response.destroyed) response.destroy();
    else onMissing();
  });
  upstream.end();
}

export function proxyStaticRequest(request, response, port, env = runtimeEnv()) {
  let pathname = '/';
  try {
    pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
  } catch {
    sendText(response, 400, 'Bad request.', env);
    return;
  }

  const method = request.method ?? 'GET';
  const canFallback = method === 'GET' || method === 'HEAD';
  const noindex = isIndexingDisabled(request, env);

  // Non-production / non-canonical hosts stay crawlable without a sitemap hint
  // so search engines can recrawl previously indexed URLs and drop them via noindex.
  if (canFallback && noindex && pathname === '/robots.txt') {
    const body = Buffer.from('User-agent: *\nAllow: /\n', 'utf8');
    response.writeHead(200, {
      ...staticSecurityHeaders(env),
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Content-Length': String(body.length),
    });
    response.end(method === 'HEAD' ? undefined : body);
    return;
  }

  // Resolve the shell ourselves before `serve` can 301 /index.html → /index → /
  // or (with cleanUrls:false) return a 200 directory listing for `/`.
  // The service worker fetches /index.html during precache + navigateFallback.
  if (canFallback && (pathname === '/' || isSpaShellCleanUrlPath(pathname))) {
    sendSpaShell(request, response, port, pathname, env, noindex);
    return;
  }

  const forward = () => forwardStaticRequest(request, response, port, pathname, { env, noindex });
  if (
    canFallback &&
    isPrecompressedAsset(pathname) &&
    !request.headers.range &&
    negotiateShellEncoding(request.headers['accept-encoding']) === 'br'
  ) {
    sendPrecompressed(request, response, port, pathname, { env, noindex }, forward);
    return;
  }
  forward();
}

function forwardStaticRequest(request, response, port, pathname, { env, noindex }) {
  const method = request.method ?? 'GET';
  const canFallback = method === 'GET' || method === 'HEAD';
  const upstream = httpRequest(
    {
      hostname: '127.0.0.1',
      port,
      path: request.url,
      method,
      // GET and HEAD are sent with no body (`upstream.end()` below). Forwarding
      // a visitor's Content-Length or Transfer-Encoding anyway leaves `serve`
      // waiting for bytes that never come on a kept-alive socket, and the next
      // visitor's request on it is read as that body: a 503 for someone else.
      headers: {
        ...withoutHopByHopHeaders(request.headers, canFallback ? BODY_HEADERS : new Set(['host'])),
        host: `127.0.0.1:${port}`,
      },
    },
    (upstreamResponse) => {
      const status = upstreamResponse.statusCode ?? 502;

      // A precached old shell can import a chunk removed by this deploy before
      // main.tsx runs. Give that module a one-shot cache/SW reset instead of an
      // HTML 404 that leaves the app on its loading splash indefinitely.
      if (status === 404 && canFallback && MISSING_HASHED_MODULE.test(pathname)) {
        upstreamResponse.resume();
        sendStaleModuleRecovery(response, method, env);
        return;
      }

      if (status === 404 && pathname.startsWith('/assets/')) {
        upstreamResponse.resume();
        sendText(response, 404, 'Asset not found.', env);
        return;
      }

      if (status === 404 && isApiPath(pathname)) {
        upstreamResponse.resume();
        sendText(response, 404, 'No API is mounted on this origin.', env);
        return;
      }

      if (status === 404 && canFallback && shouldSpaFallback(pathname)) {
        upstreamResponse.resume();
        // fetchSpaShell loads /index.html (cleanUrls:false) or follows cleanUrls
        // redirects to `/`. Never forward those Locations — that kicked browsers
        // off deep links like `/learn/studio?item=…` onto `/`.
        sendSpaShell(request, response, port, pathname, env, noindex);
        return;
      }

      response.writeHead(
        status,
        staticResponseHeaders(pathname, upstreamResponse.headers, { env, status, noindex }),
      );
      // Not a bare pipe: when the visitor aborts a large download the upstream
      // response would stall unread and hold its socket and file handle open.
      relayBody(upstreamResponse, response);
    },
  );
  response.once('close', () => upstream.destroy());
  upstream.setTimeout(15_000, () => {
    upstream.destroy();
  });
  upstream.on('error', () => {
    // After headers are out there is nothing left to answer with; writing a
    // second head here would throw out of the event loop.
    if (response.headersSent || response.destroyed) {
      response.destroy();
      return;
    }
    sendText(response, 503, 'The application is starting.', env);
  });
  if (canFallback) {
    upstream.end();
  } else {
    request.pipe(upstream);
  }
}
