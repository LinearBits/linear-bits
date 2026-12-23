import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { platformFetchStatus, type FetchResult } from '@linearbits/shared/api/client';
import { fetchAdminBillingCatalog } from '@linearbits/shared/billing/adminApi';
import type { AdminBillingCatalog, CreditPack } from '@linearbits/shared/billing/types';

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

interface SharedBillingCatalogState {
  catalog: { catalog: AdminBillingCatalog; at: number } | null;
  inFlight: Promise<AdminBillingCatalog | null> | null;
}

const SHARED_BILLING_CATALOG_TOKEN = createRuntimeToken<SharedBillingCatalogState>(
  'admin/shared-billing-catalog',
);

function sharedCatalogState(runtime: AppRuntime): SharedBillingCatalogState {
  return runtime.get(SHARED_BILLING_CATALOG_TOKEN, (rt) => {
    const state: SharedBillingCatalogState = { catalog: null, inFlight: null };
    rt.onAccountReset(() => {
      state.catalog = null;
      state.inFlight = null;
    });
    return state;
  });
}

/**
 * The admin catalog for surfaces that only derive plan ids or counts from it
 * (plan selects in Users and Billing, the launcher teaser). They share one
 * request and reuse a settled read for a minute instead of each downloading
 * the whole plans/offers/paywalls catalog on every mount. A failed read is not
 * kept. The catalog editor reads fresh and calls
 * {@link invalidateSharedAdminBillingCatalog} after every write.
 */
export function readSharedAdminBillingCatalog(
  runtime: AppRuntime,
): Promise<AdminBillingCatalog | null> {
  const state = sharedCatalogState(runtime);
  if (state.catalog && Date.now() - state.catalog.at < SHARED_CATALOG_TTL_MS) {
    return Promise.resolve(state.catalog.catalog);
  }
  if (state.inFlight) return state.inFlight;
  const pending: Promise<AdminBillingCatalog | null> = fetchAdminBillingCatalog()
    .then((catalog) => {
      if (catalog && state.inFlight === pending) {
        state.catalog = { catalog, at: Date.now() };
      }
      return catalog;
    })
    .finally(() => {
      if (state.inFlight === pending) state.inFlight = null;
    });
  state.inFlight = pending;
  return pending;
}

export function invalidateSharedAdminBillingCatalog(runtime: AppRuntime): void {
  const state = sharedCatalogState(runtime);
  state.catalog = null;
  state.inFlight = null;
}

/**
 * Status-carrying read of the public credit packs. `fetchCreditPacks` answers
 * `[]` on failure, which the Revenue mirror rendered as "no packs configured".
 */
export async function fetchCreditPacksResult(): Promise<FetchResult<CreditPack[]>> {
  const res = await platformFetchStatus<{ packs: CreditPack[] }>('/api/billing/credits/packs');
  return res.ok ? { ...res, data: res.data?.packs ?? [] } : res;
}
