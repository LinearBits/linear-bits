import { platformFetchStatus, type FetchResult } from '@linearbits/shared/api/client';
import { fetchAdminBillingCatalog } from '@linearbits/shared/billing/adminApi';
import type { AdminBillingCatalog, CreditPack } from '@linearbits/shared/billing/types';
import { registerAccountSessionReset } from '@/lib/session/accountSession';

/**
 * Go marshals a nil slice as `null`, and the catalog handler builds `services`
 * and `grant_rules` from snapshot slices that stay nil while their tables are
 * empty — so a fresh install answers `"services": null`. Normalising on receipt
 * keeps every panel's `rows.length` honest instead of guarding six call sites.
 */
function catalogWithLists(data: AdminBillingCatalog | null): AdminBillingCatalog {
  return {
    services: data?.services ?? [],
    entitlements: data?.entitlements ?? [],
    plans: data?.plans ?? [],
    offers: data?.offers ?? [],
    plan_prices: (data?.plan_prices ?? []).map((row) => ({
      ...row,
      price_book: row.price_book ?? 'standard',
    })),
    grant_rules: data?.grant_rules ?? [],
    paywalls: data?.paywalls ?? [],
  };
}

/**
 * Status-carrying read of the admin catalog. `fetchAdminBillingCatalog` collapses
 * a 403, a 503 "entitlement engine unavailable" and a dropped connection into the
 * same `null`, so the module had one generic failure line for every cause.
 */
export async function fetchAdminBillingCatalogResult(): Promise<FetchResult<AdminBillingCatalog>> {
  const res = await platformFetchStatus<AdminBillingCatalog>('/api/admin/billing/catalog');
  return res.ok ? { ...res, data: catalogWithLists(res.data) } : res;
}

const SHARED_CATALOG_TTL_MS = 60_000;
let sharedCatalog: { catalog: AdminBillingCatalog; at: number } | null = null;
let sharedCatalogInFlight: Promise<AdminBillingCatalog | null> | null = null;

/**
 * The admin catalog for surfaces that only derive plan ids or counts from it
 * (plan selects in Users and Billing, the launcher teaser). They share one
 * request and reuse a settled read for a minute instead of each downloading
 * the whole plans/offers/paywalls catalog on every mount. A failed read is not
 * kept. The catalog editor reads fresh and calls
 * {@link invalidateSharedAdminBillingCatalog} after every write.
 */
export function readSharedAdminBillingCatalog(): Promise<AdminBillingCatalog | null> {
  if (sharedCatalog && Date.now() - sharedCatalog.at < SHARED_CATALOG_TTL_MS) {
    return Promise.resolve(sharedCatalog.catalog);
  }
  if (sharedCatalogInFlight) return sharedCatalogInFlight;
  const pending: Promise<AdminBillingCatalog | null> = fetchAdminBillingCatalog()
    .then((catalog) => {
      if (catalog && sharedCatalogInFlight === pending) {
        sharedCatalog = { catalog, at: Date.now() };
      }
      return catalog;
    })
    .finally(() => {
      if (sharedCatalogInFlight === pending) sharedCatalogInFlight = null;
    });
  sharedCatalogInFlight = pending;
  return pending;
}

export function invalidateSharedAdminBillingCatalog(): void {
  sharedCatalog = null;
  sharedCatalogInFlight = null;
}

registerAccountSessionReset(invalidateSharedAdminBillingCatalog);

/**
 * Status-carrying read of the public credit packs. `fetchCreditPacks` answers
 * `[]` on failure, which the Revenue mirror rendered as "no packs configured".
 */
export async function fetchCreditPacksResult(): Promise<FetchResult<CreditPack[]>> {
  const res = await platformFetchStatus<{ packs: CreditPack[] }>('/api/billing/credits/packs');
  return res.ok ? { ...res, data: res.data?.packs ?? [] } : res;
}
