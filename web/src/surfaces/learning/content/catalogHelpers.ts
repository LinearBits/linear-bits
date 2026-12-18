import type { PlatformResult } from '@/platform/api/platformClient';

/** Routes whose deep links may point at items absent from the thin boot seed. */
export function isEagerCatalogFallbackPath(pathname: string): boolean {
  return (
    /^\/learn\/problems\/[^/]+\/?$/.test(pathname) ||
    /^\/learn\/memory\/rooms(?:\/[^/]+)?\/?$/.test(pathname)
  );
}

export function isCatalogAbortError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : typeof err === 'string' ? err.trim() : '';
  return (
    (err instanceof DOMException && (err.name === 'AbortError' || err.name === 'TimeoutError')) ||
    (err instanceof Error && err.name === 'AbortError') ||
    /^signal timed out\.?$/i.test(message) ||
    /^the user aborted a request\.?$/i.test(message)
  );
}

export function isExpectedCatalogCancellation(result: PlatformResult<unknown>): boolean {
  return (
    !result.ok &&
    (result.reason === 'audience-changed' ||
      result.reason === 'aborted' ||
      result.reason === 'timed-out' ||
      // A plain network drop (status 0, no deadline): the static catalog
      // serves, and platformClient leaves the same failure unreported.
      (result.status === 0 && result.reason === undefined) ||
      // platformClient already reports a real deadline (and mutes one a
      // backgrounded tab caused); a second catalog crash would double it.
      result.reason === 'deadline-exceeded' ||
      isCatalogAbortError(result.error))
  );
}
