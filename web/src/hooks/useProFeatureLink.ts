import { proFeatureForKey, proFeaturePath } from '@/lib/billing/proFeatures';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useAppLink, type AppLinkProps } from './useAppLink';

/** Link props for the page that explains a plan key, or null when no page does. */
export function useProFeatureLink(planKey: string, onFollow?: () => void): AppLinkProps | null {
  const link = useAppLink();
  const released = useFeatureFlag('billing');
  const feature = proFeatureForKey(planKey);
  return released && feature ? link(proFeaturePath(feature.id), onFollow) : null;
}
