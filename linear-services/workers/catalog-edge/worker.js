import catalog, { saveCache } from '../assets-cdn/worker.js';
import { configuredHttpsUrl } from '../../lib/proxy.mjs';

const FORWARDED_HEADERS = ['if-none-match', 'if-modified-since', 'range', 'if-range'];
const SAFE_TYPE = /^(?:image\/(?:png|jpeg|webp|avif|gif|svg\+xml)|video\/(?:mp4|webm)|font\/(?:woff2?|ttf|otf)|application\/json)(?:\s*;|$)/i;
const REQUEST_ID_RE = /^[A-Za-z0-9._-]{1,128}$/;

function resolveRequestId(request) {
  const incoming = (request.headers.get('X-Request-ID') || '').trim();
  if (REQUEST_ID_RE.test(incoming)) return incoming;
  return crypto.randomUUID().replaceAll('-', '').slice(0, 24);
}

function logEvent(level, requestId, msg, extra = {}) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    service: 'catalog-edge',
    request_id: requestId,
    msg,
    ...extra,
  });
  if (level === 'error') console.error(line);
  else console.warn(line);
}

function withEdgeHeaders(response, requestId) {
  const headers = new Headers(response.headers);
  headers.set('X-Request-ID', requestId);
  if (!headers.has('Cross-Origin-Resource-Policy')) {
    headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function variesOnAcceptOrWildcard(varyHeader) {
  if (!varyHeader) return false;
  return varyHeader
    .split(',')
    .some((token) => {
      const normalized = token.trim().toLowerCase();
      return normalized === '*' || normalized === 'accept';
    });
}

export default {
  async fetch(request, env, ctx) {
    const requestId = resolveRequestId(request);
    const finish = (response) => withEdgeHeaders(response, requestId);
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/catalog/') || /%|\\|\.\./.test(url.pathname)) {
      return finish(new Response('Not found', { status: 404 }));
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      return finish(new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD, OPTIONS' } }));
    }
    // Only bounded, public headers reach the object service or fallback host.
    const headers = new Headers();
    headers.set('X-Request-ID', requestId);
    for (const name of FORWARDED_HEADERS) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const cleanUrl = new URL(url.origin + url.pathname);
    const width = url.searchParams.get('w');
    if (width === '512' || width === '768') cleanUrl.searchParams.set('w', width);
    const cleanRequest = new Request(cleanUrl, { method: request.method, headers });
    let object;
    try {
      object = await catalog.fetch(cleanRequest, env, ctx);
      if (object.status !== 404 && object.status < 500) return finish(object);
      await object.body?.cancel?.().catch(() => {});
    } catch (err) {
      logEvent('warn', requestId, 'primary catalog read failed; trying hub fallback', {
        error: err instanceof Error ? err.message : String(err),
      });
    }

    const hub = configuredHttpsUrl(env.HUB_ORIGIN);
    if (!hub || hub.hostname === url.hostname) {
      return finish(new Response('Catalog origin unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } }));
    }

    // Some reviewed plates and width derivatives ship only in the app bundle.
    // Its Railway hostname bypasses this zone route and retains the existing fallback.
    let fallback;
    try {
      fallback = await fetch(hub.origin + cleanUrl.pathname + cleanUrl.search, {
        method: request.method,
        headers,
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
      });
    } catch (err) {
      logEvent('error', requestId, 'catalog hub fallback fetch failed', {
        error: err instanceof Error ? err.message : String(err),
      });
      return finish(new Response('Catalog temporarily unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } }));
    }
    if (fallback.status >= 500) {
      await fallback.body?.cancel?.().catch(() => {});
      return finish(new Response('Catalog temporarily unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } }));
    }
    if (![200, 206, 304, 416].includes(fallback.status) ||
        ([200, 206].includes(fallback.status) && !SAFE_TYPE.test(fallback.headers.get('content-type') ?? ''))) {
      await fallback.body?.cancel?.().catch(() => {});
      if (!object || object.status >= 500) return finish(new Response('Catalog temporarily unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } }));
      return finish(new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } }));
    }
    const resultHeaders = new Headers();
    for (const name of ['content-type', 'content-range', 'accept-ranges', 'etag', 'last-modified', 'cache-control', 'vary']) {
      const value = fallback.headers.get(name);
      if (value) resultHeaders.set(name, value);
    }
    if (/^image\/svg\+xml(?:\s*;|$)/i.test(resultHeaders.get('content-type') ?? '')) {
      resultHeaders.set(
        'Content-Security-Policy',
        "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:",
      );
    }
    resultHeaders.set('X-Content-Type-Options', 'nosniff');
    resultHeaders.set('Access-Control-Allow-Origin', '*');
    resultHeaders.set('Cross-Origin-Resource-Policy', 'cross-origin');
    const emptyBody = fallback.status === 304 || request.method === 'HEAD';
    if (emptyBody) await fallback.body?.cancel?.().catch(() => {});
    const result = new Response(emptyBody ? null : fallback.body, {
      status: fallback.status,
      headers: resultHeaders,
    });
    if (request.method === 'GET' && result.status === 200 &&
        /^public, max-age=\d+, immutable$/.test(resultHeaders.get('cache-control') ?? '') &&
        !variesOnAcceptOrWildcard(resultHeaders.get('vary')) &&
        typeof caches !== 'undefined') {
      await saveCache(caches.default, new Request(cleanUrl), result, ctx);
    }
    return finish(result);
  },
};
