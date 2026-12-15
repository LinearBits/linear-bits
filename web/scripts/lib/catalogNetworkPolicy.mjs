const CATALOG_ORIGIN = 'https://assets.linearbits.com';
// URL keeps the brackets on an IPv6 hostname: '[::1]', never '::1'.
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export const CATALOG_FETCH_PATTERN = `${CATALOG_ORIGIN}/catalog/*`;

export function parseLocalCatalogTarget(raw) {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  const target = new URL(value);
  if (target.protocol !== 'http:' || !LOOPBACK_HOSTS.has(target.hostname)) {
    throw new Error('LINEAR_LEARN_LOCAL_CATALOG_URL must be loopback HTTP');
  }
  if (target.username || target.password || target.search || target.hash) {
    throw new Error('LINEAR_LEARN_LOCAL_CATALOG_URL cannot include credentials, query, or hash');
  }
  target.pathname = `${target.pathname.replace(/\/+$/, '')}/`;
  return target;
}

export function rewriteCatalogRequestUrl(rawRequestUrl, target) {
  if (!target) return null;
  const request = new URL(rawRequestUrl);
  if (request.origin !== CATALOG_ORIGIN || !request.pathname.startsWith('/catalog/')) return null;
  return new URL(`${request.pathname.replace(/^\/+/, '')}${request.search}`, target).href;
}

export function loopbackNetworkViolation(rawRequestUrl, { required = false, catalogTarget } = {}) {
  if (!required) return null;
  let request;
  try {
    request = new URL(rawRequestUrl);
  } catch {
    return `invalid network request URL: ${String(rawRequestUrl)}`;
  }
  if (!['http:', 'https:', 'ws:', 'wss:'].includes(request.protocol)) return null;
  if (LOOPBACK_HOSTS.has(request.hostname)) return null;
  if (rewriteCatalogRequestUrl(request.href, catalogTarget)) return null;
  return `non-loopback network request: ${request.href}`;
}

export function isExpectedInterceptionCancellation(error) {
  const message = error instanceof Error ? error.message : String(error);
  return /Invalid InterceptionId|No resource with given identifier found/i.test(message);
}
