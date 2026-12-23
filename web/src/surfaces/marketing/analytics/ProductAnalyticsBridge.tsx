import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';

import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { setAnalyticsIdentity, setAnalyticsSurface } from '@/lib/analytics/posthogClient';
import { getAnalyticsSurface, isReplaySafeSurface } from '@/lib/analytics/surfaces';
import { track } from '@/lib/analytics/track';
import { getConsent, subscribeConsent } from '@/lib/consent/consentStore';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useWorkspaceNavigation } from '@/store/workspace';
import { effectivePlanId } from '@/platform/api/billingApi';
import { useAuth } from '@/platform/session/authContext';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { useCmsPageSlug } from '@/surfaces/marketing/pages/useCmsPageSlug';

function analyticsPlan(planId: string | undefined): 'free' | 'starter' | 'pro' {
  if (planId === 'pro') return 'pro';
  if (planId === 'starter') return 'starter';
  return 'free';
}

export function ProductAnalyticsBridge() {
  const runtime = useAppRuntime();
  const { route, hubPage } = useWorkspaceNavigation();
  const cmsSlug = useCmsPageSlug();
  const { impersonating, isAnonymous, loading, profile } = useAuth();
  const entitlements = useOptionalEntitlements();
  const staff = useStaffAccess();
  const consent = useSyncExternalStore(subscribeConsent, getConsent, () => null);
  const surface = getAnalyticsSurface(route, hubPage, Boolean(cmsSlug));
  const replaySafe = isReplaySafeSurface(surface);
  // Read here, not inside the effect below: the effect should depend on what it
  // concludes from the billing payload, not on the payload object itself.
  const billedPlan = entitlements?.effectivePlanId;
  const billingUnread = entitlements?.meError === true || planPayloadUnread(entitlements);

  useLayoutEffect(() => {
    setAnalyticsSurface(surface, replaySafe, runtime);
  }, [replaySafe, runtime, surface]);

  useLayoutEffect(() => {
    if (loading) return;
    // Comps and grandfathered plans live on billing/me, and an admin flag can
    // land there before the session profile. The stored plan stays as-is for
    // staff — the bypass is an account type, not a Pro purchase.
    // A failed billing read fail-closes the effective plan to Free. Recording
    // that would mark a subscriber as free for the whole outage. A plan that
    // is still on the last billing payload (a comp) keeps winning.
    const profilePlan = effectivePlanId(
      profile?.plan_id,
      profile?.subscription_status,
      profile?.current_period_end,
    );
    // The first paint fail-closes to Free the same way a failed read does.
    // Recording that would mark a subscriber as free until billing answers.
    // A plan still on the last payload keeps winning over the profile.
    // Never the raw profile plan_id: an expired comp keeps plan_id='pro'
    // (nothing resets it), so falling back to it recorded Free learners as Pro.
    const planId = billingUnread
      ? billedPlan && billedPlan !== 'free'
        ? billedPlan
        : profilePlan
      : (billedPlan ?? profilePlan);
    setAnalyticsIdentity(
      {
        accountType: staff ? 'admin' : 'learner',
        impersonating,
        isAnonymous,
        plan: analyticsPlan(planId),
        profileId: profile?.id ?? null,
      },
      runtime,
    );
  }, [
    billedPlan,
    billingUnread,
    impersonating,
    isAnonymous,
    loading,
    profile?.current_period_end,
    profile?.id,
    profile?.plan_id,
    profile?.subscription_status,
    runtime,
    staff,
  ]);

  useEffect(() => {
    if (!loading && consent?.analytics) track('screen_view', { surface }, runtime);
  }, [consent?.analytics, loading, runtime, surface]);

  return null;
}
