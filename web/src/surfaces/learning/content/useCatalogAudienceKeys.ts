import { useMemo } from 'react';
import { effectivePlanId, hasFeature, type FeatureKey } from '@/platform';
import { useAuthOptional } from '@/platform/session/authContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { hasStaffEntitlements } from '@linearbits/shared/permissions';
import { useSiteConfig } from '@/platform/config/siteConfigContext';

export function useCatalogAudienceKeys() {
  const auth = useAuthOptional();
  const authReady = auth?.loading !== true;
  const entitlements = useOptionalEntitlements();
  const { config: siteConfig } = useSiteConfig();
  const profile = auth?.profile;
  const contentGrantMap = entitlements?.me?.content;
  // A failed billing read fail-closes the effective plan to Free. That change
  // is not a new audience: recovering the real plan would wipe lesson bodies
  // the profile was already allowed to keep.
  const billedPlan = entitlements?.effectivePlanId ?? '';
  const profilePlan = effectivePlanId(
    profile?.plan_id,
    profile?.subscription_status,
    profile?.current_period_end,
  );
  const planUnconfirmed =
    entitlements?.meError === true && (billedPlan === '' || billedPlan === 'free');
  const heldFeature = (feature: FeatureKey) =>
    planUnconfirmed
      ? hasFeature(
          profile?.plan_id,
          profile?.subscription_status,
          feature,
          false,
          undefined,
          profile?.current_period_end,
        )
      : (entitlements?.can(feature) ?? false);
  const canPremiumContent = heldFeature('premium_content');
  const canProblemScenes = heldFeature('problem_scenes');
  const canExtraSolutions = heldFeature('extra_solutions');
  const freeAccess = siteConfig.freeAccess;
  // The API serves admins an unlocked catalog, so turning staff changes the audience.
  const staffAudience = hasStaffEntitlements(profile);
  const identityAudienceKey = useMemo(
    () => JSON.stringify([auth?.isAnonymous ?? true, profile?.id ?? '', staffAudience]),
    [auth?.isAnonymous, profile?.id, staffAudience],
  );
  const profileLockKey = useMemo(
    () => JSON.stringify([profile?.plan_id ?? '', profile?.subscription_status ?? '']),
    [profile?.plan_id, profile?.subscription_status],
  );
  const policyAudienceKey = useMemo(
    () =>
      JSON.stringify([
        Boolean(freeAccess?.enabled),
        freeAccess?.guestTasteCount ?? 0,
        freeAccess?.itemIds?.join(',') ?? '',
        freeAccess?.keepStarterProblems ?? true,
        JSON.stringify(freeAccess?.rules ?? {}),
      ]),
    [freeAccess],
  );
  /**
   * Billing/me is a second RTT after auth. Until it lands, treat entitlements
   * as pending so the first catalog pull is not discarded the moment flags fill
   * in. Real plan changes after hydration still refresh. A guest has no
   * billing/me: their flags fill in from the public price list, which says
   * nothing about what the server already gave this visitor.
   */
  const guest = Boolean(auth?.isAnonymous || !profile?.id);
  const entitlementsHydrated = Boolean(
    !entitlements || entitlements.meError || (guest ? entitlements.fullCatalog : entitlements.me),
  );
  const entitlementsAudienceKey = useMemo(() => {
    if (!entitlementsHydrated) return 'pending';
    const contentGrants = Object.entries(contentGrantMap ?? {})
      .filter(([, granted]) => granted)
      .map(([key]) => key)
      .sort()
      .join(',');
    return JSON.stringify([
      planUnconfirmed ? profilePlan : (entitlements?.effectivePlanId ?? ''),
      planUnconfirmed
        ? (profile?.subscription_status ?? '')
        : (entitlements?.subscriptionStatus ?? ''),
      entitlements?.isAdmin ?? false,
      canPremiumContent,
      canProblemScenes,
      canExtraSolutions,
      contentGrants,
    ]);
  }, [
    entitlementsHydrated,
    entitlements?.effectivePlanId,
    entitlements?.subscriptionStatus,
    entitlements?.isAdmin,
    canPremiumContent,
    canProblemScenes,
    canExtraSolutions,
    contentGrantMap,
    planUnconfirmed,
    profilePlan,
    profile?.subscription_status,
  ]);
  const hardResetAudienceKey = useMemo(
    () => JSON.stringify([identityAudienceKey, profileLockKey, policyAudienceKey]),
    [identityAudienceKey, profileLockKey, policyAudienceKey],
  );
  const accessAudienceKey = useMemo(
    () => JSON.stringify([hardResetAudienceKey, entitlementsAudienceKey]),
    [hardResetAudienceKey, entitlementsAudienceKey],
  );
  return {
    authReady,
    identityAudienceKey,
    entitlementsAudienceKey,
    hardResetAudienceKey,
    accessAudienceKey,
  };
}
