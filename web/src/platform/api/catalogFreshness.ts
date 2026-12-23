import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

/**
 * A signed-in catalog is `private, max-age=60`, and a Stripe return is a full
 * page load whose first catalog pull reuses that cache. A learner who paid in
 * under a minute came back to the catalog painted before checkout, with the
 * Pro problems they had just bought still locked.
 *
 * Boot notes the return (`?billing=success`, or `?billing=portal` after a plan
 * change) before any handler strips it from the URL; the next catalog pull in
 * this tab revalidates instead of reusing the browser copy. The note lives in
 * sessionStorage because the return can reach the catalog through another
 * full navigation (the thank-you page, a resumed premium action).
 */

const STORAGE_KEY = 'linear-pad.catalog.checkout-return.v1';
/** Past this the pre-checkout copy has long outlived its 60 s max-age. */
const NOTE_TTL_MS = 10 * 60_000;
const STALE_RETURNS = new Set(['success', 'portal']);

interface CatalogFreshnessState {
  notedAt: number | null;
}

const CATALOG_FRESHNESS_TOKEN = createRuntimeToken<CatalogFreshnessState>(
  'platform/api/catalogFreshness',
);

function freshnessStateFor(runtime: AppRuntime): CatalogFreshnessState {
  return runtime.get(CATALOG_FRESHNESS_TOKEN, () => ({ notedAt: null }));
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** Call once at boot, before routing can rewrite the URL. */
export function noteCheckoutReturn(
  search?: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  let query = search;
  if (query === undefined) {
    if (typeof window === 'undefined') return;
    query = window.location.search;
  }
  let billing: string | null;
  try {
    billing = new URLSearchParams(query).get('billing');
  } catch {
    return;
  }
  if (!billing || !STALE_RETURNS.has(billing)) return;
  const now = Date.now();
  if (runtime) freshnessStateFor(runtime).notedAt = now;
  try {
    storage()?.setItem(STORAGE_KEY, String(now));
  } catch {
    // Private mode: the per-runtime note still covers this page load.
  }
}

/** True once after a checkout return: the caller must bypass the HTTP cache. */
export function takeFreshCatalogAfterCheckout(runtime: AppRuntime = currentAppRuntime()): boolean {
  const state = freshnessStateFor(runtime);
  let at = state?.notedAt ?? null;
  const store = storage();
  try {
    const stored = Number(store?.getItem(STORAGE_KEY));
    if (Number.isFinite(stored) && stored > 0) at = Math.max(at ?? 0, stored);
    store?.removeItem(STORAGE_KEY);
  } catch {
    // Unreadable storage leaves the per-runtime note.
  }
  if (state) state.notedAt = null;
  return at !== null && Date.now() - at < NOTE_TTL_MS;
}
