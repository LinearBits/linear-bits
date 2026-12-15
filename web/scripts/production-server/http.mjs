/** Response and header plumbing every route and proxy here shares. */
import { timingSafeEqual } from 'node:crypto';
import { pipeline } from 'node:stream';
import { staticSecurityHeaders } from './securityHeaders.mjs';
import { runtimeEnv } from './config.mjs';

export function sendText(response, status, message, env = runtimeEnv()) {
  if (response.headersSent || response.writableEnded || response.destroyed) return;
  response.writeHead(status, {
    ...staticSecurityHeaders(env),
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(message);
}

/**
 * RFC 9110 §7.6.1 connection-specific fields. They describe one hop, so a proxy
 * that relays them in either direction states things about a connection the
 * other side is not on (a `Keep-Alive: timeout=` that is the upstream's, not
 * ours). `proxy-connection` is the legacy spelling some clients still send.
 */
const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

/**
 * A copy of Node-parsed (lowercased) headers without the hop-by-hop fields,
 * including any extra field the sender named in its own `Connection` header,
 * and without anything in `dropped`.
 */
export function withoutHopByHopHeaders(headers, dropped = new Set()) {
  const nominated = new Set(
    String(headers?.connection ?? '')
      .split(',')
      .map((token) => token.trim().toLowerCase())
      .filter(Boolean),
  );
  const out = {};
  for (const [name, value] of Object.entries(headers ?? {})) {
    if (value == null || HOP_BY_HOP_HEADERS.has(name) || nominated.has(name) || dropped.has(name))
      continue;
    out[name] = value;
  }
  return out;
}

/**
 * Stream an upstream body to the visitor. `pipe()` never ends or destroys its
 * destination when the source is cut short, so an upstream that reset, or that
 * the 30s socket timeout destroyed, mid-body left the visitor's response open
 * for good: the dead `headersSent` branch of the request's error handler cannot
 * fire once a response exists. `pipeline` destroys the visitor's response in
 * that case, and aborts the upstream if the visitor leaves first.
 */
export function relayBody(upstreamResponse, response) {
  if (response.destroyed || response.writableEnded) {
    upstreamResponse.destroy();
    return;
  }
  try {
    pipeline(upstreamResponse, response, () => {});
  } catch {
    // The visitor can close between the upstream headers and the pipeline.
    upstreamResponse.destroy();
    response.destroy();
  }
}

export function firstHeaderValue(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === 'string' ? (raw.split(',')[0]?.trim() ?? '') : '';
}

export function cloudflareVisitorProtocol(headers, env) {
  const expectedSecret = String(env?.EDGE_PROXY_SECRET ?? '').trim();
  if (!expectedSecret) return '';
  const actualSecret = firstHeaderValue(headers?.['x-linearbits-edge-secret']);
  const expectedBytes = Buffer.from(expectedSecret, 'utf8');
  const actualBytes = Buffer.from(actualSecret, 'utf8');
  if (expectedBytes.length !== actualBytes.length || !timingSafeEqual(expectedBytes, actualBytes)) {
    return '';
  }
  const cloudflareVisitor = firstHeaderValue(headers?.['cf-visitor']);
  if (cloudflareVisitor) {
    try {
      const scheme = JSON.parse(cloudflareVisitor)?.scheme;
      if (scheme === 'http' || scheme === 'https') return scheme;
    } catch {
      // cf-visitor is attacker-supplied on any request that reaches us without
      // Cloudflare in front. Malformed JSON means "no trusted scheme", which is
      // exactly the empty-string fallthrough below.
    }
  }
  return '';
}

const SUSPICIOUS_PROXY_PATH_RE = /(?:%2f|%5c|%00|\\)|(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i;

function hasControlChar(value) {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/**
 * Raw target path before `?`/`#`, stripping an optional absolute-form origin.
 * Returns null if the target is scheme-relative (`//host/...`) or not rooted.
 */
export function rawRequestPath(rawUrl) {
  const target = String(rawUrl ?? '/').split(/[?#]/, 1)[0];
  if (target.startsWith('//')) return null;
  if (/^https?:\/\//i.test(target)) {
    const slash = target.indexOf('/', target.indexOf('://') + 3);
    return slash === -1 ? '/' : target.slice(slash);
  }
  return target.startsWith('/') ? target : null;
}

/**
 * True when the raw request target carries traversal or delimiter-confusion
 * sequences (`..`, `.`, `%2e`, `%2f`, `%5c`, `\`, NUL/control bytes, or `//`)
 * that WHATWG URL normalization and upstream routers decode differently.
 */
export function hasSuspiciousProxyPath(rawUrl) {
  const raw = rawRequestPath(rawUrl);
  if (raw === null) return true;
  return hasControlChar(raw) || SUSPICIOUS_PROXY_PATH_RE.test(raw);
}

export function visitorProtocol(headers, env) {
  const cloudflareProtocol = cloudflareVisitorProtocol(headers, env);
  if (cloudflareProtocol) return cloudflareProtocol;
  return firstHeaderValue(headers?.['x-forwarded-proto']).toLowerCase();
}
