import { useMemo } from 'react';
import { hasFreeRules, NO_FREE_SET, type CatalogFreeSet } from '@/content/catalogLock';
import { useSiteConfig } from '@/platform/config/siteConfigContext';

/**
 * The curated starter set, read from the boot site-config fetch.
 *
 * Three properties this module exists to keep straight:
 *
 * The policy has two halves: an authored list of ids, and category RULES
 * ("every Easy problem", "the whole System Design chapter"). Either half alone
 * is a complete policy; they are unioned, never subtractive.
 *
 * 1. The set selects the Free Practice starter template. It does not limit
 *    access to the rest of the published catalog.
 * 2. An empty list means OFF, so an unseeded config cannot narrow that template.
 *
 * `setCatalogFreeSet` mirrors the same values into the catalog-lock module
 * store for the navigation layer, which resolves verdicts outside React.
 */
export function useFreeSetConfig(): CatalogFreeSet {
  const { config } = useSiteConfig();
  const free = config.freeAccess;
  const enabled = Boolean(free?.enabled);
  const itemIds = free?.itemIds;
  const guestTasteCount = free?.guestTasteCount;
  const rules = free?.rules;
  const keepStarterProblems = free?.keepStarterProblems;
  return useMemo(() => {
    const hasPolicy = Boolean(itemIds?.length) || hasFreeRules(rules);
    if (!enabled || !hasPolicy) return NO_FREE_SET;
    return {
      enabled: true,
      itemIds: itemIds ?? [],
      guestTasteCount: Math.max(0, Math.floor(guestTasteCount ?? 0)),
      ...(rules ? { rules } : {}),
      keepStarterProblems: keepStarterProblems !== false,
    };
  }, [enabled, itemIds, guestTasteCount, rules, keepStarterProblems]);
}
