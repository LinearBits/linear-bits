import {
  decodeRoutePart,
  getHashBody,
  pushAppUrl,
  readCurrentPage,
  replaceAppUrl,
  subscribeAppUrl,
} from './appRoute';
import { canonicalItemId } from '@/lib/content/itemAliases';

/**
 * Library deep-link on `/learn/studio?page=gallery`:
 * - `#p/{itemId}` — feature that lesson or problem in its topic
 *
 * Guest-token fragments (`guestToken=`) stay ignored.
 */
export function parseStudioGalleryProblemId(hash: string, pathname?: string): string | undefined {
  const page = pathname !== undefined ? readCurrentPage(pathname) : readCurrentPage();
  if (page !== 'workspace') return undefined;
  const body = getHashBody(hash);
  if (!body) return undefined;
  const path = body.split('&')[0] ?? '';
  if (!path || path.includes('=')) return undefined;
  const parts = path.split('/').map(decodeRoutePart).filter(Boolean);
  if (parts[0] === 'p' && parts[1]) return canonicalItemId(parts[1]);
  return undefined;
}

/** Hash body for a library problem target — `p/{itemId}`, or '' to clear. */
export function studioGalleryHashBody(problemId?: string | null): string {
  const id = typeof problemId === 'string' ? problemId.trim() : '';
  return id ? `p/${encodeURIComponent(id)}` : '';
}

/** Shareable library URL for a featured item. Keeps the current query. */
export function studioGalleryShareUrl(problemId: string, href?: string): string {
  const id = problemId.trim();
  const fallback =
    typeof location === 'undefined' ? 'http://localhost/learn/studio?page=gallery' : location.href;
  const url = new URL(href ?? fallback);
  if (!url.searchParams.get('page')) url.searchParams.set('page', 'gallery');
  url.hash = studioGalleryHashBody(id);
  return url.toString();
}

/**
 * Write `#p/{id}` on the studio library without dropping query params.
 * Replaces by default so paging cards does not stack history.
 */
export function writeStudioGalleryHash(
  problemId?: string | null,
  opts?: { replace?: boolean },
): void {
  if (typeof location === 'undefined') return;
  if (readCurrentPage() !== 'workspace') return;
  const body = studioGalleryHashBody(problemId);
  const next = `${location.pathname}${location.search}${body ? `#${body}` : ''}`;
  const current = `${location.pathname}${location.search}${location.hash}`;
  if (next === current) return;
  if (opts?.replace === false) {
    pushAppUrl(next);
    return;
  }
  replaceAppUrl(next);
}

/** Subscribe to hash and programmatic URL writes for the library deep-link. */
export function subscribeStudioGalleryHash(
  onChange: (problemId: string | undefined) => void,
): () => void {
  const sync = () => onChange(parseStudioGalleryProblemId(location.hash, location.pathname));
  window.addEventListener('popstate', sync);
  window.addEventListener('hashchange', sync);
  const unsub = subscribeAppUrl(sync);
  return () => {
    window.removeEventListener('popstate', sync);
    window.removeEventListener('hashchange', sync);
    unsub();
  };
}
