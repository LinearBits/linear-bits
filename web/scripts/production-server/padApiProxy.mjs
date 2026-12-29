/*
 * Same-origin pad API. `api.linearbits.com` cannot terminate TLS on Railway
 * (stale Host map + expired cert; Cloudflare's orange-cloud edge times out),
 * so Learn forwards `/api`, `/ws`, `/new`, and pad's one well-known path to the
 * pad process on the private network, and bridges WebSocket upgrades on `/ws`
 * and `/collab` there too (proxyPadApiUpgrade). `/healthz` and `/readyz` stay Learn's own
 * probes — the SPA health check uses `/api/healthz`, rewritten to pad `/healthz`.
 */
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import {
  edgeProxyIsTrusted,
  isClientIdentityHeader,
  proxyHeadersTrusted,
  resolveClientIp,
  upstreamClientHeaders,
} from './clientIp.mjs';
import {
  cloudflareVisitorProtocol,
  firstHeaderValue,
  hasSuspiciousProxyPath,
  rawRequestPath,
  relayBody,
  sendText,
  withoutHopByHopHeaders,
} from './http.mjs';
import { staticSecurityHeaders } from './securityHeaders.mjs';
import { boundedInteger, padApiUpstreamOrigin, runtimeEnv } from './config.mjs';
import { createRateLimiter } from './shared.mjs';

export { padApiUpstreamOrigin, padApiUpstreamRejection } from './config.mjs';

// pad answers exactly these well-known paths: the credential JWKS, OAuth
// discovery documents, MCP Server Card, and Official MCP Registry HTTP proof.
// Everything else under /.well-known is Learn's own and ships in dist/
// (security.txt), so a blanket prefix would hand those files to pad's JSON 404
// ahead of the static server.
const PAD_API_WELL_KNOWN_PATHS = new Set([
  '/.well-known/linearbits-credential-jwks.json',
  '/.well-known/oauth-protected-resource',
  '/.well-known/oauth-protected-resource/api/mcp',
  '/.well-known/oauth-authorization-server',
  '/.well-known/oauth-authorization-server/api/mcp',
  '/.well-known/openid-configuration',
  '/.well-known/mcp/server-card.json',
  '/.well-known/mcp.json',
  '/.well-known/mcp-registry-auth',
]);

export function isPadApiProxyPath(pathname) {
  if (typeof pathname !== 'string' || pathname.length === 0) return false;
  // Never expose internal service-to-service endpoints through the public web edge.
  if (pathname === '/api/internal' || pathname.startsWith('/api/internal/')) return false;
  return (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname === '/ws' ||
    pathname.startsWith('/ws/') ||
    pathname === '/new' ||
    // Uploaded lesson media, tenant files, plugin assets, and ERP OpenAPI/health
    // endpoints served directly by Go server/ERP. `/erp/docs` stays in the SPA.
    pathname.startsWith('/uploads/public/') ||
    pathname.startsWith('/v1/files/') ||
    pathname.startsWith('/v1/objects/') ||
    pathname.startsWith('/v1/plugins/') ||
    pathname === '/openapi.json' ||
    pathname === '/docs' ||
    pathname.startsWith('/docs/') ||
    pathname === '/workerz' ||
    pathname === '/startupz' ||
    PAD_API_WELL_KNOWN_PATHS.has(pathname)
  );
}

export function padApiUpstreamPath(pathname) {
  if (pathname === '/api/healthz') return '/healthz';
  if (pathname === '/api/readyz') return '/readyz';
  return pathname;
}

function incomingHost(request) {
  return firstHeaderValue(request.headers?.host);
}

/**
 * How long the Pad API may stay silent on a proxied request. The API's own
 * WriteTimeout is five minutes and several routes legitimately think for more
 * than half a minute before the first byte (AI at 55s, storage at 75s), so the
 * 30s that used to sit here cut those off from the hub side with a 502. It has
 * to outlast the API's timeout, never race it.
 */
export const PAD_API_UPSTREAM_IDLE_MS = 310_000;
/**
 * A dead or unroutable upstream must still fail fast: the idle window above
 * would otherwise be how long a visitor waits to learn the API is down.
 */
export const PAD_API_UPSTREAM_CONNECT_MS = 10_000;

function upstreamTimeout(code) {
  return Object.assign(new Error('API upstream timeout'), { code });
}

function logUpstreamFailure(error, pathname, startedAt) {
  const code = /^[A-Z][A-Z0-9_]{0,39}$/.test(error?.code ?? '') ? error.code : 'UNKNOWN';
  console.warn('[pad-api] upstream request failed', {
    code,
    probe: pathname === '/api/readyz' || pathname === '/api/healthz',
    elapsedMs: Math.max(0, Date.now() - startedAt),
  });
}

function failSlowConnect(upstream, connectTimeoutMs) {
  upstream.once('socket', (upstreamSocket) => {
    // A reused keep-alive socket is already connected.
    if (!upstreamSocket.connecting) return;
    const timer = setTimeout(
      () => upstream.destroy(upstreamTimeout('UPSTREAM_CONNECT_TIMEOUT')),
      connectTimeoutMs,
    );
    const clear = () => clearTimeout(timer);
    upstreamSocket.once('connect', clear);
    upstream.once('close', clear);
  });
}

/**
 * Headers for a request this hub sends to the Pad API on a visitor's behalf.
 * One function for HTTP and for the WebSocket handshake, so the two cannot
 * drift on the part that matters: the API trusts the client address and every
 * X-LinearBits-* header only from this hop (production: next to the edge
 * secret), so they are stated here and never copied from the visitor. Passing
 * the secret while leaving a visitor's X-LinearBits-Country in place would let
 * anyone pick their price book.
 */
function padApiRequestHeaders(request, upstreamOrigin, env) {
  const headers = withoutHopByHopHeaders(request.headers, new Set(['host']));
  for (const name of Object.keys(headers)) {
    if (isClientIdentityHeader(name)) delete headers[name];
  }
  if (!edgeProxyIsTrusted(request, env)) {
    delete headers['cf-visitor'];
  }
  Object.assign(headers, upstreamClientHeaders(request, env));
  headers.host = upstreamOrigin.host;
  const visitorHost = incomingHost(request);
  if (visitorHost) headers['x-forwarded-host'] = visitorHost;
  headers['x-forwarded-proto'] = forwardedProtocol(request, env);
  return headers;
}

/**
 * The visitor's scheme for Pad (`/new` builds its Origin from it). `cf-visitor`
 * is believed only from the edge Worker that proved itself with the shared
 * secret: production `linearbits.com` is DNS-only, so there anyone can send that
 * header and it reached Pad as fact. Otherwise the platform proxy's
 * X-Forwarded-Proto, and https (the only scheme the public hosts serve) when
 * that is missing or not a scheme.
 */
function forwardedProtocol(request, env) {
  if (edgeProxyIsTrusted(request, env)) {
    const scheme = cloudflareVisitorProtocol(request.headers, env);
    if (scheme) return scheme;
  }
  if (!proxyHeadersTrusted(env)) return 'https';
  const forwarded = firstHeaderValue(request.headers?.['x-forwarded-proto']).toLowerCase();
  return forwarded === 'http' || forwarded === 'https' ? forwarded : 'https';
}

function padApiRequestTarget(upstreamOrigin, path, method, headers) {
  return {
    protocol: upstreamOrigin.protocol,
    hostname: upstreamOrigin.hostname,
    port: upstreamOrigin.port || (upstreamOrigin.protocol === 'https:' ? 443 : 80),
    path,
    method,
    headers,
  };
}

export function proxyPadApiRequest(
  request,
  response,
  env = runtimeEnv(),
  { idleTimeoutMs = PAD_API_UPSTREAM_IDLE_MS, connectTimeoutMs = PAD_API_UPSTREAM_CONNECT_MS } = {},
) {
  const upstreamOrigin = padApiUpstreamOrigin(env);
  if (!upstreamOrigin) return false;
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
    (isPadApiProxyPath(incoming.pathname) || (rawPath !== null && isPadApiProxyPath(rawPath)))
  ) {
    sendText(response, 400, 'Bad request.', env);
    return true;
  }
  if (!isPadApiProxyPath(incoming.pathname)) return false;

  const targetPath = `${padApiUpstreamPath(incoming.pathname)}${incoming.search}`;
  const headers = padApiRequestHeaders(request, upstreamOrigin, env);
  // Browsers omit Origin on a same-origin GET, while Pad requires it to mint
  // a room code. Only a browser request marked same-origin may borrow this
  // hop's public origin; explicit and cross-site origins pass through unchanged.
  if (
    incoming.pathname === '/new' &&
    request.method === 'GET' &&
    !headers.origin &&
    headers['sec-fetch-site'] === 'same-origin'
  ) {
    const host = incomingHost(request);
    const protocol = headers['x-forwarded-proto'];
    if (host && (protocol === 'http' || protocol === 'https')) {
      headers.origin = `${protocol}://${host}`;
    }
  }

  const startedAt = Date.now();
  const requestFn = upstreamOrigin.protocol === 'https:' ? httpsRequest : httpRequest;
  const upstream = requestFn(
    padApiRequestTarget(upstreamOrigin, targetPath, request.method ?? 'GET', headers),
    (upstreamResponse) => {
      if (response.destroyed || response.writableEnded) {
        upstreamResponse.destroy();
        return;
      }
      const status = upstreamResponse.statusCode ?? 502;
      const outHeaders = withoutHopByHopHeaders(upstreamResponse.headers);
      // The API decides its own CSP and framing; only the transport-level pair
      // is filled in when the API left it out.
      const hsts = staticSecurityHeaders(env)['Strict-Transport-Security'];
      if (hsts) outHeaders['strict-transport-security'] ??= hsts;
      outHeaders['x-content-type-options'] ??= 'nosniff';
      if (
        (request.headers.cookie || request.headers.authorization) &&
        !outHeaders['cache-control']
      ) {
        outHeaders['cache-control'] = 'private, no-store';
      }
      response.writeHead(status, outHeaders);
      relayBody(upstreamResponse, response);
    },
  );
  failSlowConnect(upstream, connectTimeoutMs);
  upstream.setTimeout(idleTimeoutMs, () => {
    upstream.destroy(upstreamTimeout('UPSTREAM_IDLE_TIMEOUT'));
  });
  const abortUpstream = () => {
    request.unpipe(upstream);
    upstream.destroy();
  };
  request.once('aborted', abortUpstream);
  request.on('error', abortUpstream);
  response.once('close', abortUpstream);
  upstream.on('error', (error) => {
    request.unpipe(upstream);
    if (response.destroyed || response.writableEnded) return;
    logUpstreamFailure(error, incoming.pathname, startedAt);
    if (response.headersSent) {
      response.destroy();
      return;
    }
    sendText(response, 502, 'The API origin is unreachable.', env);
  });
  request.pipe(upstream);
  return true;
}

/**
 * The WebSocket endpoints the Pad API serves: the realtime hub at exactly `/ws`
 * (backend/internal/transport/http/server.go), the embedded collab relay at
 * `/collab` and below (backend/internal/domains/collab/collabrelay), and the embedded ERP's
 * realtime socket at exactly `/api/v1/ws` (backend/internal/domains/enterprise/erpbridge, which
 * keeps ERP's own cookie and Origin checks on the upgrade). Interview rooms
 * use the public canvas socket with a 64-character guest token.
 */
export function isPadApiUpgradePath(pathname) {
  return (
    pathname === '/ws' ||
    pathname === '/api/v1/ws' ||
    /^\/api\/v1\/public\/interview-canvas\/[a-f0-9]{64}\/ws$/.test(pathname) ||
    pathname === '/collab' ||
    pathname.startsWith('/collab/')
  );
}

/**
 * Admission to the bridge: a per-visitor upgrade rate and a hub-wide ceiling
 * on open tunnels, both answered on the socket before anything is dialled.
 * Generous by design — a learner reconnecting through a flaky network stays
 * well under them; a loop opening sockets does not.
 */
export const PAD_API_UPGRADE_LIMITS = Object.freeze({
  rateLimitWindowMs: 60_000,
  rateLimitMax: 30,
  maxOpenTunnels: 2000,
});

function isPrivateOrLoopbackIp(address) {
  if (!address || address === 'unknown') return false;
  const normalized = address.startsWith('::ffff:') ? address.slice(7) : address;
  return (
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized.startsWith('10.') ||
    normalized.startsWith('192.168.') ||
    /^172\.(?:1[6-9]|2\d|3[01])\./.test(normalized) ||
    /^fe[89ab][0-9a-f]:/i.test(normalized) ||
    /^f[cd][0-9a-f]{2}:/i.test(normalized)
  );
}

export function createPadApiUpgradeAdmission({ env = runtimeEnv(), openTunnels = () => 0 } = {}) {
  const windowMs = boundedInteger(
    env.PAD_API_WS_RATE_LIMIT_WINDOW_MS,
    PAD_API_UPGRADE_LIMITS.rateLimitWindowMs,
    1_000,
    3_600_000,
  );
  const max = boundedInteger(
    env.PAD_API_WS_RATE_LIMIT_MAX,
    PAD_API_UPGRADE_LIMITS.rateLimitMax,
    1,
    100_000,
  );
  const maxOpen = boundedInteger(
    env.PAD_API_WS_MAX_OPEN,
    PAD_API_UPGRADE_LIMITS.maxOpenTunnels,
    1,
    1_000_000,
  );
  const rateLimit = createRateLimiter({ windowMs, max });
  // Without trusted proxy headers every visitor behind a private/proxy hop shares
  // that proxy's address; direct public peers still retain distinct remote IPs.
  const perVisitor = proxyHeadersTrusted(env);
  return function admitUpgrade(request, socket) {
    socket.on('error', () => {});
    if (openTunnels() >= maxOpen) {
      refuseUpgrade(
        socket,
        503,
        'Service Unavailable',
        'Too many open connections. Try again shortly.',
      );
      return false;
    }
    const clientAddress = resolveClientIp(request, env);
    const shouldRateLimit = perVisitor || !isPrivateOrLoopbackIp(clientAddress);
    const verdict = shouldRateLimit ? rateLimit(clientAddress) : { limited: false };
    if (verdict.limited) {
      refuseUpgrade(
        socket,
        429,
        'Too Many Requests',
        'Too many connection attempts. Try again shortly.',
        {
          'Retry-After': String(Math.max(1, Math.ceil(verdict.retryAfterMs / 1000))),
        },
      );
      return false;
    }
    return true;
  };
}

const UPGRADE_HANDSHAKE_MS = 15_000;
const UPGRADE_KEEPALIVE_MS = 30_000;
const UPGRADE_EARLY_BYTES_MAX = 64 * 1024;
/** Dropped from an upstream answer that is relayed as a plain, closing response. */
const UPGRADE_REFUSAL_DROPPED_HEADERS = new Set(['connection', 'keep-alive', 'transfer-encoding']);

export function isWebSocketUpgrade(request) {
  return String(firstHeaderValue(request.headers?.upgrade) ?? '').toLowerCase() === 'websocket';
}

function rawHeaderLines(rawHeaders, dropped = new Set()) {
  const lines = [];
  for (let index = 0; index + 1 < rawHeaders.length; index += 2) {
    if (dropped.has(rawHeaders[index].toLowerCase())) continue;
    lines.push(`${rawHeaders[index]}: ${rawHeaders[index + 1]}`);
  }
  return lines;
}

function refuseUpgrade(socket, status, reason, message, extraHeaders = {}) {
  if (socket.destroyed || !socket.writable) {
    socket.destroy();
    return;
  }
  // destroySoon, not end: this socket is half-open and unread, so after a bare
  // end() it would wait forever for a FIN nobody is listening for.
  socket.write(
    [
      `HTTP/1.1 ${status} ${reason}`,
      'Connection: close',
      'Content-Type: text/plain; charset=utf-8',
      'Cache-Control: no-store',
      'X-Content-Type-Options: nosniff',
      ...Object.entries(extraHeaders).map(([name, value]) => `${name}: ${value}`),
      `Content-Length: ${Buffer.byteLength(message)}`,
      '',
      message,
    ].join('\r\n'),
  );
  socket.destroySoon();
}

/**
 * Carry a WebSocket to the Pad API. Without this the hub cannot: Node hands an
 * upgrade to the `request` listener as a plain GET when nobody listens for
 * `upgrade`, and the HTTP proxy strips `Upgrade`/`Connection` as hop-by-hop
 * headers, so the realtime client's `${VITE_API_SERVER_URL}/ws` never left the
 * handshake.
 *
 * `Origin` (and the session cookie) go through untouched — the API owns the
 * origin allowlist and the session. The client's identity headers do not; see
 * padApiRequestHeaders. After the 101 both sockets are plain byte pipes with
 * no HTTP timer left on either: the server's requestTimeout/headersTimeout stop
 * applying once the parser lets go, and the idle timer is cleared explicitly so
 * a quiet room is not a dead one. TCP keepalive finds the peers that vanished.
 */
export function proxyPadApiUpgrade(request, socket, head, env = runtimeEnv()) {
  // An upgraded socket has no default error handler; an unhandled reset from a
  // closing tab would otherwise take the whole hub down.
  socket.on('error', () => {});
  if (!isWebSocketUpgrade(request)) {
    refuseUpgrade(socket, 400, 'Bad Request', 'Unsupported upgrade.');
    return;
  }
  let incoming;
  try {
    incoming = new URL(request.url ?? '/', 'http://localhost');
  } catch {
    refuseUpgrade(socket, 400, 'Bad Request', 'Bad request.');
    return;
  }
  if (hasSuspiciousProxyPath(request.url)) {
    refuseUpgrade(socket, 400, 'Bad Request', 'Bad request.');
    return;
  }
  if (!isPadApiUpgradePath(incoming.pathname)) {
    refuseUpgrade(socket, 404, 'Not Found', 'No WebSocket endpoint is mounted here.');
    return;
  }
  const upstreamOrigin = padApiUpstreamOrigin(env);
  if (!upstreamOrigin) {
    refuseUpgrade(socket, 503, 'Service Unavailable', 'The API origin is not configured.');
    return;
  }

  const headers = padApiRequestHeaders(request, upstreamOrigin, env);
  // Hop-by-hop for an ordinary request, the whole point of this one.
  headers.connection = 'Upgrade';
  headers.upgrade = 'websocket';

  const requestFn = upstreamOrigin.protocol === 'https:' ? httpsRequest : httpRequest;
  const upstream = requestFn({
    ...padApiRequestTarget(
      upstreamOrigin,
      `${incoming.pathname}${incoming.search}`,
      'GET',
      headers,
    ),
    // One upstream socket per visitor socket, never a pooled one.
    agent: false,
  });
  const handshake = setTimeout(() => upstream.destroy(), UPGRADE_HANDSHAKE_MS);
  const settle = () => clearTimeout(handshake);
  // Until the 101, the visitor leaving is the only thing that ends the attempt.
  // The socket has to be read to notice: an HTTP socket is half-open and paused
  // here, so a hang-up would otherwise go unseen until the API answered. A
  // client has no business sending frames before the 101, so what arrives is
  // held (briefly, and bounded) rather than dropped.
  const early = [];
  let earlyBytes = head?.length ?? 0;
  const abandon = () => {
    upstream.destroy();
    socket.destroy();
  };
  const holdEarly = (chunk) => {
    earlyBytes += chunk.length;
    if (earlyBytes > UPGRADE_EARLY_BYTES_MAX) {
      abandon();
      return;
    }
    early.push(chunk);
  };
  socket.on('data', holdEarly);
  socket.once('end', abandon);
  socket.once('close', abandon);

  upstream.once('upgrade', (upstreamResponse, upstreamSocket, upstreamHead) => {
    settle();
    socket.off('data', holdEarly);
    socket.off('end', abandon);
    socket.off('close', abandon);
    socket.pause();
    upstreamSocket.on('error', () => {});
    if (socket.destroyed || !socket.writable) {
      upstreamSocket.destroy();
      return;
    }
    const closeBoth = () => {
      socket.destroy();
      upstreamSocket.destroy();
    };
    for (const end of [socket, upstreamSocket]) {
      end.once('close', closeBoth);
      end.once('error', closeBoth);
      end.setTimeout(0);
      end.setNoDelay(true);
      end.setKeepAlive(true, UPGRADE_KEEPALIVE_MS);
    }
    socket.write(
      [
        `HTTP/1.1 101 ${upstreamResponse.statusMessage || 'Switching Protocols'}`,
        ...rawHeaderLines(upstreamResponse.rawHeaders),
        '',
        '',
      ].join('\r\n'),
    );
    if (upstreamHead?.length) socket.write(upstreamHead);
    if (head?.length) upstreamSocket.write(head);
    for (const chunk of early) upstreamSocket.write(chunk);
    upstreamSocket.pipe(socket);
    socket.pipe(upstreamSocket);
  });
  // The API answered without switching protocols: an Origin it does not allow
  // (403), a rate limit (429), a relay that is down (502). Pass its verdict on
  // rather than inventing one, then close.
  upstream.once('response', (upstreamResponse) => {
    settle();
    socket.off('data', holdEarly);
    socket.off('end', abandon);
    socket.off('close', abandon);
    early.length = 0;
    upstreamResponse.on('error', () => socket.destroy());
    if (socket.destroyed || !socket.writable) {
      upstreamResponse.destroy();
      return;
    }
    socket.write(
      [
        `HTTP/1.1 ${upstreamResponse.statusCode ?? 502} ${upstreamResponse.statusMessage ?? ''}`,
        ...rawHeaderLines(upstreamResponse.rawHeaders, UPGRADE_REFUSAL_DROPPED_HEADERS),
        'Connection: close',
        '',
        '',
      ].join('\r\n'),
    );
    socket.once('finish', () => socket.destroy());
    upstreamResponse.pipe(socket);
  });
  let answered = false;
  upstream.once('upgrade', () => {
    answered = true;
  });
  upstream.once('response', () => {
    answered = true;
  });
  upstream.on('error', () => {
    settle();
    if (answered) {
      socket.destroy();
      return;
    }
    refuseUpgrade(socket, 502, 'Bad Gateway', 'The API origin is unreachable.');
  });
  upstream.end();
}
