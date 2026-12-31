/**
 * Path-scoping helpers for multi-service VitePWA deployments sharing one apex
 * origin (`linearbits.com`). Product SPAs scope their Service Workers strictly
 * to their own mount prefix (`/learn/`, `/erp/`, `/jobs/`), while Core excludes
 * every non-Core product path from root `navigateFallback` handling.
 */

export const CORE_NAVIGATE_FALLBACK_DENYLIST: readonly RegExp[] = [
  /^\/learn(?:\/|$)/,
  /^\/courses(?:\/|$)/,
  /^\/workspace(?:\/|$)/,
  /^\/dojo(?:\/|$)/,
  /^\/experiments(?:\/|$)/,
  /^\/articles(?:\/|$)/,
  /^\/games(?:\/|$)/,
  /^\/erp(?:\/|$)/,
  /^\/accept-invite(?:\/|$)/,
  /^\/jobs(?:\/|$)/,
  /^\/r\//,
  /^\/__runner(?:\/|$)/,
  /^\/api(?:\/|$)/,
];

/** Normalizes a product router/Vite base into a canonical leading-and-trailing-slash prefix. */
export function normalizePwaBase(rawBase: string | undefined): string {
  const trimmed = (rawBase ?? '').trim();
  if (!trimmed || trimmed === '/') return '/';
  const withLead = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLead.endsWith('/') ? withLead : `${withLead}/`;
}

/** Returns the VitePWA `scope` matching base (`/erp/`, `/jobs/`, `/learn/`, or `/`). */
export function serviceWorkerScopeForBase(rawBase: string | undefined): string {
  return normalizePwaBase(rawBase);
}

/**
 * Checks whether a navigation pathname belongs inside `scopeBase`, returning
 * false when a Core root Service Worker must let the edge gateway route the
 * request to another isolated product origin.
 */
export function isPathWithinPwaScope(pathname: string, scopeBase: string | undefined): boolean {
  const normalizedScope = normalizePwaBase(scopeBase);
  if (normalizedScope === '/') {
    return !CORE_NAVIGATE_FALLBACK_DENYLIST.some((pattern) => pattern.test(pathname));
  }
  const bare = normalizedScope.slice(0, -1);
  return pathname === bare || pathname.startsWith(normalizedScope);
}
