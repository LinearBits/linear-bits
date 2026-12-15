import { useMemo } from 'react';
import { useCatalog } from '@/content/catalogLive';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { usePlan } from './PlanContext';
import { planReachableProgress, planUnreachableIds } from './planRunAdvance';

/** The active plan's unreachable steps (see `planUnreachableIds`) and progress over the rest. */
export function usePlanReachable() {
  const { activePlan, itemIds, completed } = usePlan();
  const { catalog } = useCatalog();
  const verdictFor = useCatalogItemVerdict();
  const entries = activePlan?.items;
  const unreachableIds = useMemo(
    () => planUnreachableIds(itemIds, entries, verdictFor),
    // A new catalog can retire ids; the rule reads that from the live store.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [itemIds, entries, verdictFor, catalog],
  );
  return { unreachableIds, reachable: planReachableProgress(itemIds, completed, unreachableIds) };
}
