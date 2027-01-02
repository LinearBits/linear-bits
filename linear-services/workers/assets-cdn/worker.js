/**
 * Public catalog CDN: assets.linearbits.com → R2 bucket `linearbits-assets`.
 *
 * Only GET/HEAD under /catalog/* — hashed object keys with immutable cache.
 * A single `Range` is answered 206 from R2 (video); whole objects are cached
 * at the edge. No directory listing. CORS open for cross-origin <img> from Learn / Memory.
 */

const CATALOG_PREFIX = 'catalog/';
const IMMUTABLE = 'public, max-age=31536000, immutable';
const PORTRAIT_KEY = /^catalog\/pattern-verse\/(?:city-cast\/portraits|characters)\/[^/]+\.webp$/;
const PORTRAIT_WIDTHS = new Set([512, 768]);
const REQUEST_ID_RE = /^[A-Za-z0-9._-]{1,128}$/;

function resolveRequestId(request) {
  const incoming = (request.headers.get('X-Request-ID') || '').trim();
  if (REQUEST_ID_RE.test(incoming)) return incoming;
  return crypto.randomUUID().replaceAll('-', '').slice(0, 24);
}

function withResponseMeta(response, requestId) {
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

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  };
}

function contentTypeForKey(key) {
  const lower = String(key || '').toLowerCase();
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.woff2')) return 'font/woff2';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  return 'application/octet-stream';
}

/** Reject path traversal and non-catalog keys. */
function objectKeyFromPath(pathname) {
  if (!pathname.startsWith('/catalog/')) return null;
  // Strip leading slash; R2 keys are catalog/...
  const key = pathname.slice(1);
  if (!key.startsWith(CATALOG_PREFIX)) return null;
  if (key.includes('..') || key.includes('\\') || key.includes('\0') || key.includes('%')) return null;
  // Require a filename segment (no trailing slash / directory listing).
  if (key.endsWith('/') || key === CATALOG_PREFIX) return null;
  return key;
}

function objectHeaders(key, object) {
  const headers = new Headers(corsHeaders());
  headers.set('Cache-Control', IMMUTABLE);
  const contentType = contentTypeForKey(key);
  headers.set('Content-Type', contentType);
  if (contentType === 'image/svg+xml') {
    headers.set(
      'Content-Security-Policy',
      "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:",
    );
  }
  if (object.httpEtag) headers.set('ETag', object.httpEtag);
  if (object.size != null) headers.set('Content-Length', String(object.size));
  // Said on every whole-object answer: Safari decides whether a <video> source
  // is seekable (and, for some files, playable at all) from this header.
  headers.set('Accept-Ranges', 'bytes');
  // Same as the static catalog's _headers: an object whose key has no known
  // extension goes out as octet-stream, and must not be sniffed into HTML.
  headers.set('X-Content-Type-Options', 'nosniff');
  return headers;
}

/**
 * A single `bytes=` range, as the three forms a media element sends: `a-b`,
 * `a-` and `-n`. Anything else (another unit, several ranges, bad syntax)
 * returns null and the request is answered with the whole object, which RFC
 * 9110 allows a server that does not support that form.
 */
function parseRange(header) {
  const match = /^bytes=(\d*)-(\d*)$/.exec((header ?? '').trim());
  if (!match || (match[1] === '' && match[2] === '')) return null;
  if (match[1] === '') return { suffix: Number(match[2]) };
  const start = Number(match[1]);
  const end = match[2] === '' ? null : Number(match[2]);
  if (!Number.isSafeInteger(start) || (end !== null && !Number.isSafeInteger(end))) return null;
  if (end !== null && end < start) return null;
  return { start, end };
}

/** The absolute `{ offset, length }` of a parsed range, or null when it cannot be satisfied. */
function resolveRange(range, size) {
  if ('suffix' in range) {
    if (!Number.isSafeInteger(range.suffix) || range.suffix === 0 || size === 0) return null;
    const length = Math.min(range.suffix, size);
    return { offset: size - length, length };
  }
  if (range.start >= size) return null;
  const end = range.end === null ? size - 1 : Math.min(range.end, size - 1);
  return { offset: range.start, length: end - range.start + 1 };
}

/**
 * `If-Range` makes a range conditional on the copy the client already holds.
 * Only a strong entity-tag match keeps the range; a date, a weak tag or a
 * different tag means the client's partial copy is of something else and it
 * must get the whole object.
 */
function ifRangeAllows(ifRange, etag) {
  if (!ifRange) return true;
  const value = ifRange.trim();
  return Boolean(etag) && !value.startsWith('W/') && value === etag;
}

/**
 * Answer one byte range straight from R2. A partial body never enters the edge
 * cache: the cache key is the object URL, and a stored 206 would be handed to
 * the next visitor asking for the whole file.
 */
async function rangeResponse(env, key, range, meta, ifNoneMatch) {
  const headers = objectHeaders(key, meta);
  if (etagMatches(ifNoneMatch, meta.httpEtag)) return notModified(headers);
  const span = resolveRange(range, meta.size);
  if (!span) return unsatisfiableRange(meta.size);
  // Pinned to the version just measured: the offsets are only right for it.
  const object = await env.ASSETS.get(key, {
    range: span,
    ...(meta.etag ? { onlyIf: { etagMatches: meta.etag } } : {}),
  });
  if (!object?.body) return null;
  headers.set('Content-Length', String(span.length));
  headers.set('Content-Range', `bytes ${span.offset}-${span.offset + span.length - 1}/${meta.size}`);
  return new Response(object.body, { status: 206, headers });
}

function unsatisfiableRange(size) {
  const headers = new Headers(corsHeaders());
  headers.set('Content-Range', `bytes */${size}`);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'no-store');
  return new Response(null, { status: 416, headers });
}

function discardBody(response) {
  const cancel = response?.body?.cancel;
  if (typeof cancel === 'function') void Promise.resolve(cancel.call(response.body)).catch(() => {});
}

async function matchCache(cache, request) {
  try {
    return await cache?.match(request);
  } catch {
    return undefined;
  }
}

export async function saveCache(cache, request, response, ctx) {
  if (!cache) return;
  const copy = response.clone();
  const stored = Promise.resolve()
    .then(() => cache.put(request, copy))
    .catch(() => discardBody(copy));
  if (ctx?.waitUntil) ctx.waitUntil(stored);
  else await stored;
}

/** `If-None-Match` is a list of entity tags (weak or strong), or `*`. */
function etagMatches(ifNoneMatch, etag) {
  if (!ifNoneMatch || !etag) return false;
  const bare = (tag) => tag.trim().replace(/^W\//, '');
  return ifNoneMatch.split(',').some((tag) => tag.trim() === '*' || bare(tag) === bare(etag));
}

function notModified(headers) {
  const kept = new Headers(corsHeaders());
  for (const name of ['Cache-Control', 'ETag']) {
    const value = headers.get(name);
    if (value) kept.set(name, value);
  }
  return new Response(null, { status: 304, headers: kept });
}

/** The per-colo Cache API; absent outside the Workers runtime. */
function edgeCache() {
  return typeof caches === 'undefined' ? null : caches.default;
}

function portraitWidth(url, key, env) {
  if (!env.IMAGES || !PORTRAIT_KEY.test(key)) return null;
  const raw = url.searchParams.get('w');
  if (!raw || !/^\d+$/.test(raw)) return null;
  const width = Number(raw);
  return PORTRAIT_WIDTHS.has(width) ? width : null;
}

export default {
  /**
   * Objects are immutable, so every successful GET is kept in the edge cache and a
   * revalidation answers 304 — before this, every request (including HEAD) paid an
   * R2 read and re-streamed the whole body.
   *
   * @param {Request} request
   * @param {{ ASSETS: R2Bucket, IMAGES?: ImagesBinding }} env
   * @param {{ waitUntil?: (promise: Promise<unknown>) => void }} [ctx]
   */
  async fetch(request, env, ctx) {
    const requestId = resolveRequestId(request);
    const finish = (response) => withResponseMeta(response, requestId);
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return finish(new Response(null, { status: 204, headers: corsHeaders() }));
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return finish(new Response('Method Not Allowed', {
        status: 405,
        headers: { Allow: 'GET, HEAD, OPTIONS', ...corsHeaders() },
      }));
    }

    if (url.pathname === '/health' || url.pathname === '/healthz') {
      return finish(new Response(JSON.stringify({ ok: true, service: 'assets-cdn' }), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          ...corsHeaders(),
        },
      }));
    }

    const key = objectKeyFromPath(url.pathname);
    if (!key) {
      return finish(new Response('Not Found', { status: 404, headers: corsHeaders() }));
    }

    const ifNoneMatch = request.headers.get('If-None-Match');
    const width = portraitWidth(url, key, env);
    const cache = edgeCache();
    // Only the two supported portrait widths vary the bytes.
    const cacheKey = new Request(`${url.origin}${url.pathname}${width ? `?w=${width}` : ''}`);
    const rangeHeader = request.headers.get('Range');
    const range = !width && request.method === 'GET' ? parseRange(rangeHeader) : null;
    const ifRange = request.headers.get('If-Range');
    const cached = await matchCache(cache, cacheKey);
    if (cached) {
      if (etagMatches(ifNoneMatch, cached.headers.get('ETag'))) {
        discardBody(cached);
        return finish(notModified(cached.headers));
      }
      if (request.method === 'HEAD') {
        discardBody(cached);
        return finish(new Response(null, { status: 200, headers: cached.headers }));
      }
      if (!range || !ifRangeAllows(ifRange, cached.headers.get('ETag'))) return finish(cached);

      discardBody(cached);
      const size = cached.headers.get('Content-Length');
      if (size !== null) {
        const total = Number(size);
        const span = resolveRange(range, total);
        if (!span) return finish(unsatisfiableRange(total));
        // Cloudflare can slice a cached full object without reading it from R2.
        const end = span.offset + span.length - 1;
        const partial = await matchCache(
          cache,
          new Request(cacheKey, { headers: { Range: `bytes=${span.offset}-${end}` } }),
        );
        if (partial?.status === 206) return finish(partial);
        discardBody(partial);
      }
    }

    try {
      if (request.method === 'HEAD') {
        const object = await env.ASSETS.head(key);
        if (!object) return finish(new Response('Not Found', { status: 404, headers: corsHeaders() }));
        const headers = objectHeaders(key, object);
        if (width) {
          headers.delete('Content-Length');
          headers.delete('ETag');
          headers.delete('Accept-Ranges');
          return finish(new Response(null, { status: 200, headers }));
        }
        if (etagMatches(ifNoneMatch, object.httpEtag)) return finish(notModified(headers));
        return finish(new Response(null, { status: 200, headers }));
      }

      // A <video> element asks for byte ranges, and Safari will not play a source
      // that answers them with the whole file at 200. Resized portraits are
      // generated bytes with no stable length, so they stay whole.
      if (range) {
        // The size decides whether the range can be satisfied, and the tag
        // whether an If-Range still describes this object.
        const meta = await env.ASSETS.head(key);
        if (!meta) return finish(new Response('Not Found', { status: 404, headers: corsHeaders() }));
        if (ifRangeAllows(ifRange, meta.httpEtag)) {
          const partial = await rangeResponse(env, key, range, meta, ifNoneMatch);
          // null: the object changed between the two reads. Fall through and
          // serve whatever is there now, whole.
          if (partial) return finish(partial);
        }
      }

      // With `onlyIf`, R2 returns the metadata without a body when the tag matches.
      // Only If-None-Match goes through: R2 also drops the body when an If-Match or
      // If-Unmodified-Since precondition fails, and that must not become a 304 for a
      // client holding no copy.
      const object = await env.ASSETS.get(
        key,
        !width && ifNoneMatch ? { onlyIf: new Headers({ 'If-None-Match': ifNoneMatch }) } : undefined,
      );
      if (!object) {
        return finish(new Response('Not Found', { status: 404, headers: corsHeaders() }));
      }
      const headers = objectHeaders(key, object);
      if (!('body' in object) || !object.body) return finish(notModified(headers));

      if (width) {
        try {
          const resized = (
            await env.IMAGES.input(object.body).transform({ width }).output({ format: 'image/webp' })
          ).response({
            headers: {
              ...corsHeaders(),
              'Cache-Control': IMMUTABLE,
              'X-Content-Type-Options': 'nosniff',
            },
          });
          if (!resized.ok) {
            discardBody(resized);
            throw new Error(`Image transform failed: ${resized.status}`);
          }
          await saveCache(cache, cacheKey, resized, ctx);
          return finish(resized);
        } catch (err) {
          console.warn(JSON.stringify({
            ts: new Date().toISOString(),
            level: 'warn',
            service: 'assets-cdn',
            request_id: requestId,
            msg: 'image transform unavailable; serving original object',
            error: err instanceof Error ? err.message : String(err),
          }));
          // Keep the cast usable when image transforms are temporarily unavailable.
          discardBody(object);
          const original = await env.ASSETS.get(key);
          if (!original?.body) return finish(new Response('Not Found', { status: 404, headers: corsHeaders() }));
          const fallbackHeaders = objectHeaders(key, original);
          fallbackHeaders.set('Cache-Control', 'no-store');
          return finish(new Response(original.body, { status: 200, headers: fallbackHeaders }));
        }
      }

      const response = new Response(object.body, { status: 200, headers });
      await saveCache(cache, cacheKey, response, ctx);
      return finish(response);
    } catch (err) {
      console.error(JSON.stringify({
        ts: new Date().toISOString(),
        level: 'error',
        service: 'assets-cdn',
        request_id: requestId,
        msg: 'asset storage read failed',
        error: err instanceof Error ? err.message : String(err),
      }));
      return finish(new Response('Storage temporarily unavailable', {
        status: 503,
        headers: { 'Cache-Control': 'no-store', ...corsHeaders() },
      }));
    }
  },
};
