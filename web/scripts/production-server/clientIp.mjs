import { timingSafeEqual } from 'node:crypto';
import net from 'node:net';
import { runtimeEnv } from './config.mjs';

const EDGE_SECRET_HEADER = 'x-linearbits-edge-secret';
// What Node accepts in an outgoing header value. Anything else makes http.request
// throw ERR_INVALID_CHAR while it builds the request.
const HEADER_VALUE = /^[\t\x20-\x7e\x80-\xff]+$/;
const CLIENT_IDENTITY_HEADERS = new Set([
  'x-forwarded-for',
  'forwarded',
  'x-real-ip',
  'cf-connecting-ip',
]);

function headerValue(headers, name) {
  const value = headers?.[name];
  return Array.isArray(value) ? value[0] : value;
}

/** The request carries the edge Worker's shared secret (compared in constant time). */
export function edgeProxyIsTrusted(request, env) {
  const expected = String(env.EDGE_PROXY_SECRET ?? '').trim();
  const actual = String(headerValue(request.headers, EDGE_SECRET_HEADER) ?? '').trim();
  if (!expected || !actual) return false;
  const expectedBytes = Buffer.from(expected);
  const actualBytes = Buffer.from(actual);
  return expectedBytes.length === actualBytes.length && timingSafeEqual(expectedBytes, actualBytes);
}

/** Whether forwarding headers may be believed at all: exactly `true` or `1`. */
export function proxyHeadersTrusted(env = runtimeEnv()) {
  return env.TRUST_PROXY_HEADERS === 'true' || env.TRUST_PROXY_HEADERS === '1';
}

export function resolveClientIp(request, env = runtimeEnv()) {
  if (proxyHeadersTrusted(env)) {
    const cfRaw = String(headerValue(request.headers, 'cf-connecting-ip') ?? '').trim();
    if (cfRaw && net.isIP(cfRaw) && edgeProxyIsTrusted(request, env)) return cfRaw;

    const forwarded = headerValue(request.headers, 'x-forwarded-for');
    const raw = Array.isArray(forwarded) ? forwarded.join(',') : forwarded;
    if (typeof raw === 'string' && raw.trim() !== '') {
      // Match backend/shared/clientip: only the rightmost entry appended by our
      // immediate trusted proxy is trustworthy; never walk left past malformed entries.
      const lastComma = raw.lastIndexOf(',');
      const candidate = raw.slice(lastComma + 1).trim();
      if (net.isIP(candidate)) return candidate;
    }
  }
  const remote = request.socket?.remoteAddress ?? 'unknown';
  return remote.startsWith('::ffff:') ? remote.slice(7) : remote;
}

/**
 * True for a request header that claims who the client is, or that a trusted
 * edge relayed it. The Go API (`backend/shared/clientip`) believes the address
 * headers, and every `X-LinearBits-*` header (edge secret, country, route
 * pattern), so a hop that vouches for the client must drop the visitor's copies
 * first. `x-linearbits-` is a prefix because it names a class, not a list.
 */
export function isClientIdentityHeader(name) {
  const lower = String(name).toLowerCase();
  return CLIENT_IDENTITY_HEADERS.has(lower) || lower.startsWith('x-linearbits-');
}

/**
 * The shared edge secret as an outgoing header value: trimmed, or '' when it is
 * unset or could not be sent. A pasted newline or smart quote in a dashboard
 * variable would otherwise throw inside the request listener, which is an
 * uncaught exception that takes the whole hub down on the first /api request.
 */
export function forwardableEdgeSecret(env = runtimeEnv()) {
  const secret = String(env.EDGE_PROXY_SECRET ?? '').trim();
  return HEADER_VALUE.test(secret) ? secret : '';
}

/**
 * What this hub asserts about the client to an upstream that applies the Go
 * API's rule: the one address it resolved for its own limiters, and the shared
 * EDGE_PROXY_SECRET that makes the API believe it. In production the API
 * ignores X-Forwarded-For without that secret and keys every per-IP limit on
 * the hub's address, so with no secret configured the address is still sent
 * (honestly, never the visitor's own claim) and nothing else is. The same
 * secret must be set on this service and on the API.
 */
export function upstreamClientHeaders(request, env = runtimeEnv()) {
  const headers = {};
  const ip = resolveClientIp(request, env);
  if (net.isIP(ip)) headers['x-forwarded-for'] = ip;
  const secret = forwardableEdgeSecret(env);
  if (secret) headers[EDGE_SECRET_HEADER] = secret;
  const country = trustedEdgeCountry(request, env);
  if (secret && country) headers['x-linearbits-country'] = country;
  return headers;
}

/**
 * The visitor's country as the edge Worker stated it, believed only next to
 * the shared secret (as `cf-connecting-ip` is). Pad picks the regional price
 * book from it and validates the code again; a visitor's own copy never counts.
 */
function trustedEdgeCountry(request, env) {
  if (!proxyHeadersTrusted(env) || !edgeProxyIsTrusted(request, env)) return '';
  const raw = String(headerValue(request.headers, 'x-linearbits-country') ?? '')
    .trim()
    .toUpperCase();
  return /^[A-Z]{2}$/.test(raw) ? raw : '';
}
