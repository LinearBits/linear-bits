import { decodeRoutePart, getHashBody, readCurrentPage, writeAppUrl } from './appRoute';

/** Parsed Practice deep-link from the URL hash. */
export interface PlansHashTarget {
  /** Which plan's detail is open; absent means the hub. */
  planId?: string | undefined;
}

function plansRouteBody(hash: string, pathname?: string): string | null {
  const page = pathname !== undefined ? readCurrentPage(pathname) : readCurrentPage();
  if (page !== 'plans') return null;
  return getHashBody(hash);
}

/** True when the current URL is the Practice route. */
export function isPlansHash(hash: string, pathname?: string): boolean {
  return plansRouteBody(hash, pathname) !== null;
}

/**
 * Parse Practice hash routes on `/learn/plans`:
 * - `/learn/plans#` — the hub list
 * - `/learn/plans#plan/{planId}` — that plan's detail
 */
export function parsePlansHash(hash: string, pathname?: string): PlansHashTarget | null {
  const rest = plansRouteBody(hash, pathname);
  if (rest === null) return null;
  if (!rest) return {};
  const parts = rest.split('/').map(decodeRoutePart).filter(Boolean);
  if (parts[0] === 'plan' && parts[1]) return { planId: parts[1] };
  return {};
}

/** Hash body for a plan target — `plan/{planId}`, or '' for the hub. */
export function plansHashBody(planId?: string | null): string {
  const id = typeof planId === 'string' ? planId.trim() : '';
  return id ? `plan/${encodeURIComponent(id)}` : '';
}

/**
 * Write the Practice route. Open pushes by default so Back leaves detail;
 * pass `{ replace: true }` for explicit returns to the hub.
 */
export function writePlansHash(planId?: string | null, opts?: { replace?: boolean }): void {
  if (typeof location === 'undefined') return;
  writeAppUrl('plans', plansHashBody(planId), { replace: opts?.replace === true });
}

/**
 * When opening a plan from another page writes `/learn/plans#plan/…` before
 * `enterPlans` runs, that navigator must not wipe the hash. Armed only when
 * the plans page was not already showing; consumed by the next `enterPlans`.
 */
const KEEP_PLANS_HASH_KEY = 'linearbits:keep-plans-hash';

export function armKeepPlansHash(): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(KEEP_PLANS_HASH_KEY, '1');
  } catch {
    // Storage unavailable (private mode / restricted iframe).
  }
}

export function takeKeepPlansHash(): boolean {
  try {
    if (typeof sessionStorage === 'undefined') return false;
    const next = sessionStorage.getItem(KEEP_PLANS_HASH_KEY) === '1';
    if (next) sessionStorage.removeItem(KEEP_PLANS_HASH_KEY);
    return next;
  } catch {
    return false;
  }
}

export function readPlanTarget() {
  return typeof location === 'undefined' ? null : parsePlansHash(location.hash, location.pathname);
}
