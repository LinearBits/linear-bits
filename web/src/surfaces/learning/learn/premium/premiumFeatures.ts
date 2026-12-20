import { useCallback, useMemo } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { billingDevUnlock } from '@linearbits/shared/billing/helpers';
import { useAuthOptional } from '@/platform/session/authContext';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useSessionIntegrity } from '@/surfaces/commerce/billing/checkout/sessionIntegrity';
import {
  freePlanIncludes,
  hasFeature,
  type FeatureKey,
  type PlanId,
} from '@/platform/api/billingApi';

/**
 * Which plan holds a feature is the billing catalog's call (admin → Billing
 * catalog → Pro features). Whatever the Free plan includes is open to every
 * viewer, guests too; everything else needs a plan that grants it.
 */
export const PREMIUM_CONTENT = 'premium_content' satisfies FeatureKey;
export const PROBLEM_SCENES = 'problem_scenes' satisfies FeatureKey;
export const EXTRA_SOLUTIONS = 'extra_solutions' satisfies FeatureKey;
export const PRINTABLE_PACKS = 'printable_packs' satisfies FeatureKey;
export const TIMED_ASSESSMENTS = 'timed_assessments' satisfies FeatureKey;
export const PERSONALIZATION = 'personalization' satisfies FeatureKey;
export const COMPANY_LOOPS = 'company_loops' satisfies FeatureKey;
export const DEPTH_ROOMS = 'depth_rooms' satisfies FeatureKey;

export interface PremiumFeatureState {
  /**
   * True when the viewer may use the feature. Features the Free plan includes
   * stay open while auth settles; the rest require a trusted session.
   */
  allowed: boolean;
  /** True while billing catalog / me is still resolving — avoid lock-flash. */
  loading: boolean;
  /**
   * True once `allowed` is trustworthy enough to upsell on. The shared
   * EntitlementsProvider mounts with loading=false and me=null, so a cold
   * deep-link briefly reports allowed=false for a paying user; gates must not
   * show the upsell until either /api/billing/me arrived (flags known), it
   * errored (fail to upsell), or the user is anonymous (can never be entitled).
   */
  resolved: boolean;
  /** Cheapest plan that includes the feature (for upsell copy). */
  minPlan: PlanId;
  /**
   * True when the signed-in session was found gone mid-session. Hosts show
   * "sign in again" instead of an upgrade pitch — the viewer may well be a
   * subscriber whose cookie simply lapsed.
   */
  sessionExpired: boolean;
}

/**
 * {@link usePremiumFeature} for a list: one subscription that answers for any
 * number of features, so a page of cards does not open one per card.
 */
export function usePremiumFeatureReader(): (feature: FeatureKey) => PremiumFeatureState {
  const { can, loading, minPlan, catalog } = useEntitlements();
  const shared = useOptionalEntitlements();
  const auth = useAuthOptional();
  const integrity = useSessionIntegrity();

  const authLoading = auth?.loading ?? false;
  const isAnonymous = auth?.isAnonymous ?? true;
  const profile = auth?.profile;

  const devUnlock = billingDevUnlock();

  const resolved = devUnlock
    ? true
    : authLoading
      ? false
      : // A re-check in flight is the one case where the cached answer is known to
        // be under review — hold the placeholder rather than upsell a subscriber.
        integrity.revalidating
        ? false
        : shared
          ? isAnonymous || shared.me !== null || shared.meError || shared.meHidden === true
          : !loading;

  const meError = shared?.meError === true;
  const { sessionExpired, trusted } = integrity;
  return useCallback(
    (feature) => {
      // A failed billing read fail-closes `can()` to Free. The settled profile still
      // names a plan the learner holds, and these surfaces should stay open for it.
      // A comp that exists only on billing/me stays shut until that read succeeds.
      const heldByProfile =
        meError &&
        !authLoading &&
        !isAnonymous &&
        trusted &&
        hasFeature(
          profile?.plan_id,
          profile?.subscription_status,
          feature,
          false,
          catalog,
          profile?.current_period_end,
        );
      // The Free plan's own list decides, live when the catalog has answered and
      // the bundled rows before that (or when it cannot be read). Open features
      // never wait on auth or billing: there is nothing to check for them.
      const publicFeature = devUnlock || freePlanIncludes(feature, catalog);
      return {
        // `trusted` is the fail-closed half: an entitlement snapshot older than the
        // grace window, or one behind a session that no longer exists, must not keep
        // paid content open for the rest of the tab's life.
        allowed: publicFeature || (!authLoading && trusted && (can(feature) || heldByProfile)),
        loading: publicFeature ? false : loading,
        resolved: publicFeature || resolved,
        minPlan: publicFeature ? 'free' : minPlan(feature),
        sessionExpired,
      };
    },
    [
      authLoading,
      can,
      catalog,
      devUnlock,
      isAnonymous,
      loading,
      meError,
      minPlan,
      profile?.current_period_end,
      profile?.plan_id,
      profile?.subscription_status,
      resolved,
      sessionExpired,
      trusted,
    ],
  );
}

/** One-liner premium check: `const { allowed } = usePremiumFeature(PROBLEM_SCENES)`. */
export function usePremiumFeature(feature: FeatureKey): PremiumFeatureState {
  // 24 call sites read this, several of them feeding a context value. Returned
  // raw it was a new object every render, which silently defeats any `React.memo`
  // downstream of it.
  const { allowed, loading, resolved, minPlan, sessionExpired } =
    usePremiumFeatureReader()(feature);
  return useMemo(
    () => ({ allowed, loading, resolved, minPlan, sessionExpired }),
    [allowed, loading, resolved, minPlan, sessionExpired],
  );
}
