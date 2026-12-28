import type { ReactNode } from 'react';
import { FEATURE_LABELS, planDisplayName, type FeatureKey } from '@/platform';
import { ProductPlanGate } from '@/shell/auth/ProductPlanGate';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { SessionExpiredNotice } from '@/surfaces/commerce/billing/checkout/SessionExpiredNotice';
import { useFeaturePlanAccess } from './featurePlanAccess';
import { PremiumFeatureUpsell } from './PremiumFeatureUpsell';

/**
 * One wrapper for every surface whose plan is the admin's call (Billing catalog
 * → Pro features). While the Free plan includes the feature nothing changes;
 * once it does not, a viewer without it gets the standard wall instead of the
 * surface: the full-page {@link ProductPlanGate} for a route, or the compact
 * {@link PremiumFeatureUpsell} inside a dialog or panel.
 */
export function FeaturePlanGate({
  feature,
  children,
  title,
  lede,
  variant = 'page',
  className,
  bypass = false,
  headerTitle,
  wallHead,
  onFollowDetails,
}: {
  feature: FeatureKey;
  /** Dismiss the containing dialog on same-tab navigation from the inline wall. */
  onFollowDetails?: () => void;
  children: ReactNode;
  /**
   * Route walls only: names the tab while the wall stands in for a page whose
   * own useAppHeader never mounts. Omit it inside a page that sets its header.
   */
  headerTitle?: string;
  /**
   * Route walls only: rendered beside the page wall, for the route's own
   * document head (its page, which would set it, never mounts).
   */
  wallHead?: ReactNode;
  /**
   * Let the children through regardless of plan (a guest joining someone
   * else's room). Kept as a prop rather than a different parent element, so
   * flipping it never remounts the subtree.
   */
  bypass?: boolean;
  title?: string;
  lede?: string;
  /** `page`: full-bleed wall for a route. `inline`: compact card for a dialog or panel. */
  variant?: 'page' | 'inline';
  className?: string;
}) {
  const access = useFeaturePlanAccess(feature);
  const { catalog } = useEntitlements();
  const walled = !bypass && !access.open;
  useAppHeader({
    ...(headerTitle !== undefined ? { title: headerTitle } : {}),
    enabled: walled && variant === 'page' && headerTitle !== undefined,
  });
  if (!walled) return <>{children}</>;
  const head = variant === 'page' ? wallHead : null;
  if (access.sessionExpired) {
    return (
      <div
        className={className ?? 'grid flex-1 place-items-center p-6'}
        data-testid={`feature-plan-gate-${feature}-session`}
      >
        {head}
        <SessionExpiredNotice />
      </div>
    );
  }
  if (variant === 'inline') {
    const planName = planDisplayName(access.minPlan, catalog);
    const label = FEATURE_LABELS[feature];
    return (
      <div
        className={className ?? 'flex flex-1 items-center justify-center p-6'}
        data-testid={`feature-plan-gate-${feature}`}
      >
        <PremiumFeatureUpsell
          onFollowDetails={onFollowDetails}
          feature={feature}
          title={title ?? `${label} comes with ${planName}`}
          lede={lede ?? `${label} is included in the ${planName} plan.`}
        />
      </div>
    );
  }
  return (
    <>
      {head}
      <ProductPlanGate
        feature={feature}
        headingLevel="h1"
        {...(title !== undefined ? { title } : {})}
        {...(lede !== undefined ? { lede } : {})}
      />
    </>
  );
}
