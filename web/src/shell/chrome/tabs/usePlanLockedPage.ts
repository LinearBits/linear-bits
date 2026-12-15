import type { FeatureKey } from '@/platform/api/billingApi';
import type { AppPage } from '@/lib/navigation/appRoute';
import { PAGE_PLAN_FEATURE } from '@/lib/navigation/routeDefs';
import { useFeaturePlanAccess } from '@/surfaces/learning/learn/premium/featurePlanLock';

/**
 * Pages whose content sits behind a plan wall, by the feature that opens them.
 * Typed here because `lib` cannot name `FeatureKey`: a route record whose plan
 * feature is not one fails to compile on this line.
 */
const PLAN_FEATURE_BY_PAGE: Partial<Record<AppPage, FeatureKey>> = PAGE_PLAN_FEATURE;

/**
 * Whether a tab reopening `page` leads to a plan wall for this viewer. `learn`
 * stands in for pages with no plan feature: every plan includes it, so the read
 * is open and the hook count stays fixed.
 */
export function usePlanLockedPage(page: AppPage | null): boolean {
  const feature = page ? PLAN_FEATURE_BY_PAGE[page] : undefined;
  const access = useFeaturePlanAccess(feature ?? 'learn');
  return feature ? access.locked : false;
}
