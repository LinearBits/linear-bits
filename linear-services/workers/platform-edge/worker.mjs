import { configuredHttpsUrl } from '../../lib/proxy.mjs';

const REQUEST_ID_RE = /^[A-Za-z0-9._-]{1,128}$/;
const COUNTRY_RE = /^[A-Z]{2}$/;

const LEARN_SPA_RE =
  /^\/(?:learn|courses|workspace|dojo|experiments|articles|games|r|__runner)(?:\/|$)/;
const JOBS_SPA_RE = /^\/jobs(?:\/|$)/;
const ERP_SPA_RE = /^\/(?:erp|erp-apps|accept-invite)(?:\/|$)/;

const JOBS_API_PREFIXES = [
  '/api/jobs',
  '/api/employer',
  '/api/extension',
  '/api/extension-storage',
  '/api/resumes',
  '/api/public/resumes',
  '/api/public/offer-shares',
  '/api/mail/inbound',
];

const ERP_API_PREFIXES = ['/api/v1', '/api/platform'];

const LEARN_API_PREFIXES = [
  '/api/achievements',
  '/api/activity',
  '/api/analytics',
  '/api/articles',
  '/api/assessments',
  '/api/assignments',
  '/api/bookmarks',
  '/api/canvases',
  '/api/certifications',
  '/api/coaching',
  '/api/content',
  '/api/content-reactions',
  '/api/credentials',
  '/api/daily-challenge',
  '/api/dojo',
  '/api/drafts',
  '/api/educator',
  '/api/enrollments',
  '/api/ext',
  '/api/games',
  '/api/learn',
  '/api/learning',
  '/api/learning-drip',
  '/api/learning-email',
  '/api/learning-reminders',
  '/api/memory-room-annotations',
  '/api/memory-room-choices',
  '/api/memory-room-overrides',
  '/api/memory-scene-preferences',
  '/api/notes',
  '/api/orbit',
  '/api/prep-plans',
  '/api/problem-canvases',
  '/api/problem-memory-cards',
  '/api/problem-tags',
  '/api/problem-verifications',
  '/api/progress',
  '/api/reads',
  '/api/reviews',
  '/api/rooms',
  '/api/studio',
  '/api/tech-skills',
  '/api/typealong-progress',
  '/api/voice',
];

function matchesPrefix(pathname, prefix) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function matchesAnyPrefix(pathname, prefixes) {
  return prefixes.some((prefix) => matchesPrefix(pathname, prefix));
}

function resolveRequestId(request) {
  const incoming = (request.headers.get('X-Request-ID') || '').trim();
  if (REQUEST_ID_RE.test(incoming)) return incoming;
  return crypto.randomUUID().replaceAll('-', '').slice(0, 24);
}

function logEvent(level, requestId, msg, extra = {}) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    service: 'platform-edge',
    request_id: requestId,
    msg,
    ...extra,
  });
  if (level === 'error') console.error(line);
  else console.warn(line);
}

function withResponseHeaders(response, requestId) {
  // Preserve status 101 WebSocket responses cleanly when runtime attaches webSocket.
  if (response.status === 101 && response.webSocket) return response;
  const headers = new Headers(response.headers);
  headers.set('X-Request-ID', requestId);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonError(status, title, detail, requestId) {
  return withResponseHeaders(
    new Response(JSON.stringify({ status, title, detail }), {
      status,
      headers: {
        'Content-Type': 'application/problem+json',
        'Cache-Control': 'no-store',
      },
    }),
    requestId,
  );
}

function parseCustomHosts(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return new Set();
  return new Set(
    raw
      .split(',')
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );
}

function isCustomErpHost(hostname, env) {
  const lower = hostname.toLowerCase();
  if (parseCustomHosts(env.ERP_CUSTOM_HOSTS).has(lower)) return true;
  const base = typeof env.ERP_WILDCARD_BASE === 'string' ? env.ERP_WILDCARD_BASE.trim().toLowerCase() : '';
  return Boolean(base && lower.endsWith(`.${base}`) && lower.length > base.length + 1);
}

/**
 * Classifies an incoming request URL into the owning isolated service target:
 * `'internal_blocked' | 'erp' | 'jobs' | 'learn' | 'core'`.
 */
export function selectUpstreamTarget(url, env = {}) {
  const pathname = url.pathname;
  if (matchesPrefix(pathname, '/api/internal')) return 'internal_blocked';
  if (isCustomErpHost(url.hostname, env)) return 'erp';
  if (pathname === '/api/health') return 'learn';
  if (matchesAnyPrefix(pathname, JOBS_API_PREFIXES) || JOBS_SPA_RE.test(pathname)) return 'jobs';
  if (matchesAnyPrefix(pathname, ERP_API_PREFIXES) || ERP_SPA_RE.test(pathname)) return 'erp';
  if (matchesAnyPrefix(pathname, LEARN_API_PREFIXES) || LEARN_SPA_RE.test(pathname)) return 'learn';
  return 'core';
}

function upstreamUrlForTarget(target, env, incomingHost) {
  const varName =
    target === 'erp'
      ? 'ERP_ORIGIN'
      : target === 'jobs'
        ? 'JOBS_ORIGIN'
        : target === 'learn'
          ? 'LEARN_ORIGIN'
          : 'CORE_ORIGIN';
  const parsed = configuredHttpsUrl(env[varName]);
  if (!parsed || parsed.hostname.toLowerCase() === incomingHost.toLowerCase()) {
    return null;
  }
  return parsed;
}

function buildForwardHeaders(request, url, env, requestId) {
  const headers = new Headers();
  for (const [key, value] of request.headers.entries()) {
    const lower = key.toLowerCase();
    // Strip any client-supplied trust or internal proxy headers before injecting edge metadata.
    if ((lower.startsWith('x-linearbits-') && lower !== 'x-linearbits-studio-account') || lower === 'x-forwarded-host') {
      continue;
    }
    headers.append(key, value);
  }
  headers.set('X-Request-ID', requestId);
  headers.set('X-Forwarded-Host', url.host);
  headers.set('X-Forwarded-Proto', 'https');

  const clientIp = (request.headers.get('CF-Connecting-IP') || '').trim();
  if (clientIp) {
    headers.set('CF-Connecting-IP', clientIp);
    headers.set('X-LinearBits-Client-IP', clientIp);
  }
  const country = typeof request.cf?.country === 'string' ? request.cf.country.trim().toUpperCase() : '';
  if (COUNTRY_RE.test(country) && country !== 'XX') {
    headers.set('X-LinearBits-Country', country);
  }
  const edgeSecret = typeof env.EDGE_PROXY_SECRET === 'string' ? env.EDGE_PROXY_SECRET.trim() : '';
  if (edgeSecret) {
    headers.set('X-LinearBits-Edge-Secret', edgeSecret);
  }
  return headers;
}

export default {
  async fetch(request, env = {}) {
    const requestId = resolveRequestId(request);
    const url = new URL(request.url);
    if (url.pathname.includes('\\') || /(?:^|\/)\.\.(?:\/|$)/.test(url.pathname)) {
      return jsonError(404, 'Not Found', 'Resource not found.', requestId);
    }

    const target = selectUpstreamTarget(url, env);
    if (target === 'internal_blocked') {
      return jsonError(404, 'Not Found', 'Internal API routes are not publicly exposed.', requestId);
    }

    const upstream = upstreamUrlForTarget(target, env, url.hostname);
    if (!upstream) {
      logEvent('warn', requestId, 'unconfigured or self-routing upstream', { target, host: url.hostname });
      return jsonError(503, 'Service Unavailable', `Upstream origin for ${target} is unavailable.`, requestId);
    }

    const targetUrl = `${upstream.origin}${url.pathname}${url.search}`;
    const headers = buildForwardHeaders(request, url, env, requestId);
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';

    try {
      const response = await fetch(targetUrl, {
        method: request.method,
        headers,
        body: hasBody ? request.body : undefined,
        redirect: 'manual',
      });
      return withResponseHeaders(response, requestId);
    } catch (error) {
      logEvent('error', requestId, 'upstream fetch failed', {
        target,
        error: error instanceof Error ? error.message : String(error),
      });
      return jsonError(502, 'Bad Gateway', `Upstream request to ${target} failed.`, requestId);
    }
  },
};
