import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { fetchBillingCatalog } from '@linearbits/shared/billing/api';
import { readSharedAdminBillingCatalog } from './billingCatalogApi';

/**
 * The only plan ids the API will actually store. `NormalizePlanID`
 * (backend/internal/domains/commerce/billing/plans.go) switches on exactly
 * free/starter/pro and maps every other id — including an active catalog plan
 * like `team` — to `free`, so offering one in an assignment select silently
 * downgrades a paying customer. Keep this list in sync with that switch; until
 * the server accepts catalog ids, the console must not offer more than this.
 *
 * It doubles as the fallback for both lists when the catalog request fails: a
 * select with no options is worse than a short one, and these three are always
 * assignable.
 */
const SERVER_ACCEPTED_PLAN_IDS = ['free', 'starter', 'pro'];

/** Mirrors NormalizePlanID's `strings.TrimSpace(strings.ToLower(...))`. */
function acceptedByServer(id: string): boolean {
  return SERVER_ACCEPTED_PLAN_IDS.includes(id.toLowerCase());
}

export type PlanCatalogAudience = 'admin' | 'public';

/**
 * `planIds` is the whole live catalog, for filter selects — every console
 * filter used to hardcode free/starter/pro, so a plan added (or retired) in the
 * Billing Catalog was unfilterable and the subscribers still on it could not be
 * found. `assignablePlanIds` is the subset a write may safely use.
 */
export function usePlanOptions(audience: PlanCatalogAudience = 'admin'): {
  planIds: string[];
  assignablePlanIds: string[];
  loading: boolean;
} {
  const runtime = useAppRuntime();
  const catalogQuery = useAccountQuery(
    accountQuery(
      ['admin', 'billing', 'plan-options', audience],
      async () => {
        try {
          const catalog =
            audience === 'admin'
              ? await readSharedAdminBillingCatalog(runtime)
              : await fetchBillingCatalog();
          // A null catalog is a failed read, not an empty catalog — that is the
          // one case the hardcoded fallback describes, so leave it standing.
          if (!catalog) {
            return {
              planIds: SERVER_ACCEPTED_PLAN_IDS,
              assignablePlanIds: SERVER_ACCEPTED_PLAN_IDS,
            };
          }
          const entries = (catalog.plans ?? [])
            .map((plan) => ({ id: String(plan.id).trim(), active: plan.active !== false }))
            .filter((plan) => plan.id);
          const ids = Array.from(new Set(entries.map((plan) => plan.id)));
          // Deactivated plans stay filterable (the admin catalog route reads
          // `CatalogAll`, so it returns them on purpose) but must never be
          // assignable — and neither must an active plan the server would coerce.
          const assignable = Array.from(
            new Set(
              entries
                .filter((plan) => plan.active && acceptedByServer(plan.id))
                .map((plan) => plan.id),
            ),
          );
          return { planIds: ids, assignablePlanIds: assignable };
        } catch {
          // Keep the fallback ids — the caller renders a usable select either way.
          return {
            planIds: SERVER_ACCEPTED_PLAN_IDS,
            assignablePlanIds: SERVER_ACCEPTED_PLAN_IDS,
          };
        }
      },
      { staleTime: 0 },
    ),
  );

  return {
    planIds: catalogQuery.data?.planIds ?? SERVER_ACCEPTED_PLAN_IDS,
    assignablePlanIds: catalogQuery.data?.assignablePlanIds ?? SERVER_ACCEPTED_PLAN_IDS,
    loading: catalogQuery.isFetching,
  };
}
