/** Same-origin `/catalog/*` art from the configured origin or bundled files. */
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { pipeline } from 'node:stream';
import {
  hasSuspiciousProxyPath,
  rawRequestPath,
  relayBody,
  sendText,
  withoutHopByHopHeaders,
} from './http.mjs';
import { staticSecurityHeaders } from './securityHeaders.mjs';
import { isConfiguredLearnHost, isPublicLearnHost } from './shared.mjs';
import { runtimeEnv } from './config.mjs';

/**
 * Request headers the catalog proxy passes on. Objects are public and the same
 * for everyone, but the session cookie is host-only on this hub, so the browser
 * attaches it (and Referer, Origin, the visitor's address) to every <img>. An
 * allowlist keeps those off a second service's logs; the rest is what
 * revalidation and range reads need.
 */
const CATALOG_FORWARDED_REQUEST_HEADERS = new Set([
  'accept',
  'accept-encoding',
  'if-none-match',
  'if-modified-since',
  'if-range',
  'range',
  'user-agent',
]);

/**
 * The published catalog as served by the public hub, for development servers
 * only. A deployed hub sets `CATALOG_UPSTREAM` to its catalog Worker instead:
 * `assets.linearbits.com` is the hub itself, and proxying to it would loop.
 */
export const PUBLISHED_CATALOG_ORIGIN = 'https://assets.linearbits.com';

function catalogUpstreamValue(env) {
  return env.CATALOG_UPSTREAM?.trim() || '';
}

export function catalogUpstreamOrigin(env = runtimeEnv(), { allowedPublicOrigin } = {}) {
  const raw = catalogUpstreamValue(env);
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.href !== `${url.origin}/`) return null;
  if (url.origin === 'https://catalog-origin.linearbits.com') {
    if (isConfiguredLearnHost(url, env)) return null;
  } else if (url.origin !== allowedPublicOrigin && isPublicLearnHost(url, env)) return null;
  if (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    return url;
  if (url.protocol !== 'https:') return null;
  return url;
}

/**
 * Width derivatives (`<plate>.w800.webp` and `.w800.avif`) ship in dist/ beside the full plate,
 * and the assets CDN holds the full plates only (see memoryRoomPlate.ts). Proxying
 * one would 404 a file this hub serves itself, so it is left to the static server.
 */
const SHIPPED_CATALOG_DERIVATIVE = /\.w\d+\.(?:webp|avif)$/;
const MAX_VIDEO_RANGE_FALLBACK_BYTES = 32 * 1024 * 1024;

function singleByteRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return null;
  if (size < 1) return { unsatisfiable: true };
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix < 1) return { unsatisfiable: true };
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(match[1]);
  const requestedEnd = match[2] ? Number(match[2]) : size - 1;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(requestedEnd) ||
    start >= size ||
    requestedEnd < start
  )
    return { unsatisfiable: true };
  return { start, end: Math.min(requestedEnd, size - 1) };
}

/**
 * What the catalog is expected to hold: raster plates, fonts, JSON. Anything
 * else the upstream answers with — an SVG, HTML, a missing type — is relayed
 * same-origin with the app and so could script against it; those bytes get a
 * sandboxing CSP so they render inert.
 */
const INERT_SAFE_CONTENT_TYPES =
  /^(?:image\/(?:png|jpeg|webp|gif|avif)|font\/(?:woff2?|ttf|otf)|application\/(?:json|font-woff2?)|text\/plain)(?:\s*;|$)/i;

export function catalogResponseNeedsSandbox(contentType) {
  return !INERT_SAFE_CONTENT_TYPES.test(String(contentType ?? '').trim());
}

export function isCatalogProxyPath(pathname) {
  if (typeof pathname !== 'string' || pathname.length === 0) return false;
  return (
    pathname.startsWith('/catalog/') &&
    !pathname.endsWith('/') &&
    pathname.length > '/catalog/'.length &&
    !SHIPPED_CATALOG_DERIVATIVE.test(pathname)
  );
}

export function proxyCatalogRequest(request, response, env = runtimeEnv(), options = {}) {
  const onUpstreamMiss = options.onUpstreamMiss;
  let handedOff = false;
  let incoming;
  try {
    incoming = new URL(request.url ?? '/', 'http://localhost');
  } catch {
    sendText(response, 400, 'Bad request.', env);
    return true;
  }
  const rawPath = rawRequestPath(request.url);
  if (
    hasSuspiciousProxyPath(request.url) &&
    (isCatalogProxyPath(incoming.pathname) || (rawPath !== null && rawPath.startsWith('/catalog/')))
  ) {
    sendText(response, 400, 'Bad request.', env);
    return true;
  }
  if (!isCatalogProxyPath(incoming.pathname)) return false;

  const method = (request.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    response.writeHead(405, { Allow: 'GET, HEAD, OPTIONS', ...staticSecurityHeaders(env) });
    response.end('Method Not Allowed');
    return true;
  }

  const upstreamOrigin = catalogUpstreamOrigin(env, options);
  if (!upstreamOrigin) {
    if (catalogUpstreamValue(env)) {
      sendText(response, 502, 'The catalog origin is invalid.', env);
    } else if ((method === 'GET' || method === 'HEAD') && typeof onUpstreamMiss === 'function') {
      onUpstreamMiss();
    } else {
      sendText(response, 404, 'Not found.', env);
    }
    return true;
  }

  const headers = {};
  for (const [name, value] of Object.entries(request.headers)) {
    if (value == null || !CATALOG_FORWARDED_REQUEST_HEADERS.has(name)) continue;
    headers[name] = value;
  }
  headers.host = upstreamOrigin.host;

  const requestFn = upstreamOrigin.protocol === 'https:' ? httpsRequest : httpRequest;
  const upstream = requestFn(
    {
      protocol: upstreamOrigin.protocol,
      hostname: upstreamOrigin.hostname,
      port: upstreamOrigin.port || (upstreamOrigin.protocol === 'https:' ? 443 : 80),
      path: `${incoming.pathname}${incoming.search}`,
      method,
      headers,
    },
    (upstreamResponse) => {
      if (response.destroyed || response.writableEnded) {
        upstreamResponse.destroy();
        return;
      }
      const status = upstreamResponse.statusCode ?? 502;
      // A 404 from the assets worker must not hide a plate that also ships in
      // dist/. The miss handler answers only when that static file is a real
      // catalog object; anything else (the SPA shell, HTML, a dead static
      // port) stays a 404.
      if (
        status === 404 &&
        !handedOff &&
        (method === 'GET' || method === 'HEAD') &&
        typeof onUpstreamMiss === 'function'
      ) {
        handedOff = true;
        upstreamResponse.resume();
        onUpstreamMiss();
        return;
      }
      // This is a public, cookie-independent origin. Nothing it sends may set
      // state on the hub's origin, and what it serves is never content-sniffed
      // (an .svg here is same-origin with the app).
      const outHeaders = withoutHopByHopHeaders(upstreamResponse.headers, new Set(['set-cookie']));
      outHeaders['x-content-type-options'] = 'nosniff';
      if (incoming.pathname.endsWith('.mp4') && status === 200) {
        outHeaders['accept-ranges'] = 'bytes';
      }
      if (catalogResponseNeedsSandbox(outHeaders['content-type'])) {
        outHeaders['content-security-policy'] = "sandbox; default-src 'none'";
      }
      const range = request.headers.range;
      const ifRange = request.headers['if-range'];
      const rangeValidatorMatches =
        !ifRange || ifRange === outHeaders.etag || ifRange === outHeaders['last-modified'];
      const videoSize = Number(outHeaders['content-length']);
      const requestedRange =
        method === 'GET' &&
        status === 200 &&
        incoming.pathname.endsWith('.mp4') &&
        typeof range === 'string' &&
        rangeValidatorMatches &&
        Number.isSafeInteger(videoSize) &&
        videoSize >= 0 &&
        videoSize <= MAX_VIDEO_RANGE_FALLBACK_BYTES
          ? singleByteRange(range, videoSize)
          : null;
      if (requestedRange?.unsatisfiable) {
        response.writeHead(416, {
          ...outHeaders,
          'content-length': '0',
          'content-range': `bytes */${videoSize}`,
        });
        upstreamResponse.resume();
        response.end();
        return;
      }
      if (requestedRange) {
        // Some origins ignore Range. Safari needs a real 206 for video seeking.
        const { start, end } = requestedRange;
        response.writeHead(206, {
          ...outHeaders,
          'content-length': String(end - start + 1),
          'content-range': `bytes ${start}-${end}/${videoSize}`,
        });
        pipeline(
          upstreamResponse,
          async function* (chunks) {
            let offset = 0;
            for await (const chunk of chunks) {
              const from = Math.max(0, start - offset);
              const to = Math.min(chunk.length, end + 1 - offset);
              offset += chunk.length;
              if (from < to) yield chunk.subarray(from, to);
            }
          },
          response,
          () => {},
        );
        return;
      }
      response.writeHead(status, outHeaders);
      if (method === 'HEAD' || method === 'OPTIONS') {
        upstreamResponse.resume();
        response.end();
        return;
      }
      relayBody(upstreamResponse, response);
    },
  );
  upstream.setTimeout(30_000, () => {
    upstream.destroy();
  });
  response.once('close', () => upstream.destroy());
  upstream.on('error', () => {
    if (handedOff || response.destroyed || response.writableEnded) return;
    if (response.headersSent) {
      response.destroy();
      return;
    }
    sendText(response, 502, 'The catalog origin is unreachable.', env);
  });
  upstream.end();
  return true;
}

/**
 * CDN miss fallback. Relay the loopback static file only when it is a raster
 * plate, font, or JSON. A 200 HTML shell for the same path is not that file,
 * and a refused static port stays a 404 rather than a 502.
 */
export function relayShippedCatalog(request, response, port, env = runtimeEnv()) {
  const method = (request.method ?? 'GET').toUpperCase();
  const miss = () => {
    if (response.destroyed || response.writableEnded || response.headersSent) return;
    sendText(response, 404, 'Not found.', env);
  };
  const upstream = httpRequest(
    {
      hostname: '127.0.0.1',
      port,
      path: request.url,
      method,
      headers: {
        host: `127.0.0.1:${port}`,
        ...(request.headers.accept ? { accept: request.headers.accept } : {}),
        ...(request.headers.range ? { range: request.headers.range } : {}),
      },
    },
    (upstreamResponse) => {
      if (response.destroyed || response.writableEnded) {
        upstreamResponse.destroy();
        return;
      }
      const status = upstreamResponse.statusCode ?? 502;
      const contentType = upstreamResponse.headers['content-type'];
      if ((status !== 200 && status !== 206) || catalogResponseNeedsSandbox(contentType)) {
        upstreamResponse.resume();
        miss();
        return;
      }
      const outHeaders = withoutHopByHopHeaders(upstreamResponse.headers, new Set(['set-cookie']));
      outHeaders['x-content-type-options'] = 'nosniff';
      response.writeHead(status, outHeaders);
      if (method === 'HEAD') {
        upstreamResponse.resume();
        response.end();
        return;
      }
      relayBody(upstreamResponse, response);
    },
  );
  upstream.setTimeout(30_000, () => upstream.destroy());
  response.once('close', () => upstream.destroy());
  upstream.on('error', () => miss());
  upstream.end();
}
