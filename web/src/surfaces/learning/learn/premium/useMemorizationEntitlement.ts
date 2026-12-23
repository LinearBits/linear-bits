import { useEffect } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useAuthOptional } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { setMemorizationAllowed } from '@/store/study/memorizationGate';
import { usePremiumFeature } from './premiumFeatures';

export interface MemorizationEntitlement {
  /** True when a signed-in learner may use spaced review (saved in this browser, or the account on Pro). */
  allowed: boolean;
  /** True once `allowed` is trustworthy enough to upsell on — never flash a lock before this. */
  resolved: boolean;
  /**
   * A signed-in plan read failed, so `resolved` waits on a retry. Public
   * practice that only orders by the entitlement must not wait on it.
   */
  planUnavailable: boolean;
}

/**
 * Saved reviews, deck ordering, due dials, forecasts, and batch review runs
 * need a signed-in account and a plan that includes the `memorization`
 * entitlement (the admin can move it off Free). The schedule lives in this
 * browser for every plan; Pro also saves it to the account (migration
 * 20261122070000), so this reads `canSave`, not the account-saving `canMark`. The release flag
 * remains an operator kill switch; ordinary memorization practice remains public.
 *
 * Also keeps the store-layer mirror in sync: store hooks (useReviewQueue,
 * useDueCount, useActiveReview) and the non-React plans generator cannot
 * import shell premium code, so they read `@/store/study/memorizationGate`,
 * which this hook writes once the answer resolves.
 */
export function useMemorizationEntitlement(): MemorizationEntitlement {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const { canSave, pending } = usePersonalizationAccess();
  const planReadFailed = useOptionalEntitlements()?.meError === true;
  const flagOn = useFeatureFlag('memorization');
  const { settled } = useSiteConfig();
  const plan = usePremiumFeature('memorization');
  const identityResolved = auth === null || !auth.loading;
  const signedIn = Boolean(
    auth?.configured && auth.profile && !auth.isAnonymous && !auth.authUnavailable,
  );
  const allowed = identityResolved && signedIn && canSave && flagOn && plan.allowed;
  // An unread or failed plan read is unknown, not Free: resolving on it told
  // Pro learners spaced review was "unavailable right now" and emptied their
  // due queue until the plan answered.
  const resolved =
    identityResolved && settled && !pending && plan.resolved && !(signedIn && planReadFailed);
  useEffect(() => {
    if (resolved) setMemorizationAllowed(allowed, runtime);
  }, [allowed, resolved, runtime]);
  return { allowed, resolved, planUnavailable: identityResolved && signedIn && planReadFailed };
}
