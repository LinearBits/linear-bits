/** Redirects answered before any route: the canonical origin, `/login`, and moved paths. */
import { readFileSync } from 'node:fs';
import { cloudflareVisitorProtocol, firstHeaderValue, visitorProtocol } from './http.mjs';
import { originOf, staticSecurityHeaders } from './securityHeaders.mjs';
import { publicArtifactCandidates } from './publicArtifacts.mjs';
import { runtimeEnv } from './config.mjs';

/** Learn's own probes: Railway reads them on whatever host it dials. */
const PROBE_PATHS = new Set(['/healthz', '/readyz']);

/**
 * Fixed-origin redirect for the public HTTP and optional www entry points.
 * Railway may pass its `*.up.railway.app` host to this server even when the
 * visitor used the canonical domain, so redirecting that host loops. The
 * destination never comes from request headers, and probes are never redirected.
 */
export function canonicalRedirect(request, env = runtimeEnv()) {
  const canonical = originOf(env.PUBLIC_CANONICAL_ORIGIN) ?? originOf(env.VITE_PUBLIC_APP_URL);
  if (!canonical) return null;

  const canonicalUrl = new URL(canonical);
  if (canonicalUrl.protocol !== 'https:') return null;

  const rawHost = firstHeaderValue(request.headers?.host);
  let requestHostname = '';
  try {
    requestHostname = new URL(`http://${rawHost}`).hostname.toLowerCase();
  } catch {
    return null;
  }

  const canonicalHostname = canonicalUrl.hostname.toLowerCase();
  const wwwHostname = `www.${canonicalHostname}`;
  const forwardedProtocol = visitorProtocol(request.headers, env);
  const isCloudflareHttp = cloudflareVisitorProtocol(request.headers, env) === 'http';
  const isCanonicalHttp =
    forwardedProtocol === 'http' && (requestHostname === canonicalHostname || isCloudflareHttp);
  const isWwwAlias = requestHostname === wwwHostname;
  if (!isCanonicalHttp && !isWwwAlias) return null;

  let incoming;
  try {
    incoming = new URL(request.url ?? '/', canonicalUrl);
  } catch {
    return null;
  }
  if (PROBE_PATHS.has(incoming.pathname)) return null;
  return {
    status: 308,
    location: `${canonicalUrl.origin}${incoming.pathname}${incoming.search}`,
  };
}

export function sendCanonicalRedirect(request, response, env) {
  const redirect = canonicalRedirect(request, env);
  if (!redirect) return false;
  response.writeHead(redirect.status, {
    ...staticSecurityHeaders(env),
    Location: redirect.location,
    'Cache-Control': 'no-store',
    'Content-Type': 'text/plain; charset=utf-8',
  });
  if (request.method === 'HEAD') response.end();
  else response.end(`Redirecting to ${redirect.location}\n`);
  return true;
}

export function loginEntryRedirect(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  let incoming;
  try {
    incoming = new URL(request.url ?? '/', 'http://localhost');
  } catch {
    return null;
  }
  if (incoming.pathname.replace(/\/+$/, '') !== '/login') return null;
  incoming.searchParams.set('auth', 'login');
  return `/${incoming.search}`;
}

export function sendLoginEntryRedirect(request, response, env) {
  const location = loginEntryRedirect(request);
  if (!location) return false;
  response.writeHead(302, {
    ...staticSecurityHeaders(env),
    Location: location,
    'Cache-Control': 'no-store',
    'Content-Type': 'text/plain; charset=utf-8',
  });
  if (request.method === 'HEAD') response.end();
  else response.end(`Redirecting to ${location}\n`);
  return true;
}

/**
 * Permanent path moves, old path → new path, from `public/seo-redirects.json`
 * (written by build-seo-assets): a problem re-published under a clean slug
 * leaves its old item-id URL here. Prefer the build's routes and use the
 * checked-in routes when no build is present.
 */
function loadPathRedirects() {
  for (const candidate of publicArtifactCandidates('seo-redirects.json')) {
    try {
      const value = JSON.parse(readFileSync(candidate, 'utf8'));
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      return new Map(
        Object.entries(value).filter(
          ([from, to]) => typeof to === 'string' && from.startsWith('/') && to.startsWith('/'),
        ),
      );
    } catch (error) {
      if (error && typeof error === 'object' && error.code === 'ENOENT') continue;
      throw error;
    }
  }
  return new Map();
}

const PATH_REDIRECTS = loadPathRedirects();

/**
 * The 301 target for a moved path (query kept), or null. Navigation methods only.
 * `/home` is not a move: it is Learn's landing page (`/` is the company platform)
 * and answers 200 with its own route shell for everyone.
 */
export function pathRedirect(request, redirects = PATH_REDIRECTS) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  let incoming;
  try {
    incoming = new URL(request.url ?? '/', 'http://localhost');
  } catch {
    return null;
  }
  const pathname = incoming.pathname.replace(/\/+$/, '') || '/';
  // Other casings of /home (old links and ads) land on Learn's landing.
  if (pathname !== '/home' && pathname.toLowerCase() === '/home') return `/home${incoming.search}`;
  const to = redirects.get(pathname);
  if (!to) return null;
  if (!incoming.search) return to;
  const target = new URL(to, 'http://localhost');
  for (const [key, value] of incoming.searchParams) {
    if (!target.searchParams.has(key)) target.searchParams.append(key, value);
  }
  return `${target.pathname}${target.search}${target.hash}`;
}

export function sendPathRedirect(request, response, env) {
  const location = pathRedirect(request);
  if (!location) return false;
  response.writeHead(301, {
    ...staticSecurityHeaders(env),
    Location: location,
    'Cache-Control': 'public, max-age=3600',
    'Content-Type': 'text/plain; charset=utf-8',
  });
  if (request.method === 'HEAD') response.end();
  else response.end(`Moved to ${location}\n`);
  return true;
}

/*
 * There was a `launchDisabledEntryRedirect` here that 302'd every /learn/tech*
 * to /learn/map. It is deliberately gone. This process serves static files and
 * knows nothing about feature flags — the redirect was keyed on a hardcoded
 * path, so turning the `tech` flag ON in /admin/flags could never make the page
 * reachable on a cold load, which made the console switch a lie.
 *
 * A flag-dark route is the SPA's job: `ROUTES.tech` carries `requiredFlags` and
 * a `disabledRedirect`, so React sends the visitor to the library using the LIVE
 * flag value. Do not reintroduce a path-keyed redirect here; if a route must be
 * blocked at the edge, it needs the flag value as an input.
 *
 * /learn/tech stays out of sitemap.xml, so `applySeoRouteShell` still stamps it
 * `noindex,nofollow` — reachable is not the same as advertised.
 */
