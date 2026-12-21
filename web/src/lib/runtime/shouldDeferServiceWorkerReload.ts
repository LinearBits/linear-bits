import { hasPendingRecordingRisk } from '@/lib/navigation/pendingRecordingGuard';

/**
 * Service-worker updates must not reload a tab mid-edit. Marketing pages take
 * the new shell immediately — otherwise a deploy sits behind the precached
 * index.html until the tab goes idle, which is how /pricing kept showing the
 * previous release after a ship.
 *
 * The read-only pages that may reload at once are listed; every other route
 * waits for idle or a hidden tab. It used to be the other way round, a list of
 * routes to protect, and every surface missing from it reloaded on a ship: the
 * Scratch pad mid-run, a half-typed booking or refund form, the profile editor,
 * the resume builder, a Blind-spot quiz in progress. Waiting costs a stale page
 * for at most a minute of idle; the preload recovery still catches a dead chunk.
 */
const IMMEDIATE_PATHS = new Set([
  '/',
  '/home',
  '/about',
  '/pricing',
  '/terms',
  '/privacy',
  '/jobs/overview',
  '/erp/site',
  '/showcase',
  '/integrations/discord',
  '/learn',
]);

/** CMS pages (`/pages/privacy`) are read-only content. */
const IMMEDIATE_PREFIXES = ['/pages'] as const;

/** Live shop terminals must never silently reload and lose in-memory auth or carts. */
const NEVER_AUTO_RELOAD_PREFIXES = ['/erp/pos/terminal'] as const;

function normalizePath(pathname: string): string {
  return (pathname.split(/[?#]/, 1)[0] ?? pathname).replace(/\/+$/, '') || '/';
}

export function shouldNeverAutoReloadServiceWorker(pathname: string): boolean {
  const path = normalizePath(pathname);
  return NEVER_AUTO_RELOAD_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
}

export function shouldDeferServiceWorkerReload(pathname: string): boolean {
  const path = normalizePath(pathname);
  if (IMMEDIATE_PATHS.has(path)) return false;
  return !IMMEDIATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * A cross-origin form is in use: the Stripe checkout dialog is open, or focus
 * sits in an embedded frame. Typing there never reaches this window, so the idle
 * countdown read a learner entering card details as idle and reloaded the
 * checkout away (or reloaded it when they switched tabs for a one-time code).
 */
function embeddedFormInProgress(doc: Document): boolean {
  if (doc.querySelector('.embedded-checkout')) return true;
  return doc.activeElement?.tagName === 'IFRAME';
}

/**
 * Whether a waiting service worker may take over now, or must wait out another
 * idle spell. `update` is the worker arriving: a hidden tab or a read-only page
 * takes it at once, any other page waits for idle. `idle` and `hidden` are that
 * wait ending. Nothing applies under an embedded form or on a live POS terminal.
 */
export function serviceWorkerUpdateReady(
  trigger: 'update' | 'idle' | 'hidden',
  doc: Document = document,
  pathname: string = location.pathname,
): boolean {
  if (
    hasPendingRecordingRisk() ||
    embeddedFormInProgress(doc) ||
    shouldNeverAutoReloadServiceWorker(pathname)
  ) {
    return false;
  }
  if (trigger !== 'update') return true;
  return doc.visibilityState === 'hidden' || !shouldDeferServiceWorkerReload(pathname);
}
