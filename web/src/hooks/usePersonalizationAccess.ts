import { useCallback, useMemo } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { hasStaffEntitlements } from '@linearbits/shared/permissions';
import { effectivePlanId, hasFeature, type FeatureKey } from '@/platform/api/billingApi';
import { accountStandingKey } from '@/platform/session/accountStanding';
import { useAuthOptional, type AuthApi } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { readSignedInHint } from '@/store/auth/signedInHint';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { useLearningStorageMode } from '@/store/user-prefs/learningStoragePrefs';

const PROBLEM_MARKS_AUTH_SOURCE = 'problem-marks';

function isSignedInAccount(auth: AuthApi): boolean {
  return auth.isAnonymous === false && (Boolean(auth.userId) || Boolean(auth.profile?.id));
}

export function usePersonalizationAccess(options?: {
  source?: string;
  title?: string;
  lede?: string;
  /** The entitlement this action needs; saved learning by default. */
  feature?: FeatureKey;
  /** Verified credential issuance is distinct from storing learning progress. */
  requiresPro?: boolean;
}): {
  /**
   * The plan saves this to the account (Pro for saved learning). Gate server
   * writes and account-only features on this, never on `canSave`.
   */
  canMark: boolean;
  /**
   * The viewer may save this somewhere: in this browser for guests and Free
   * accounts, in the account for Pro. False only while identity is settling
   * or for a read-only staff view. Surfaces with a local store should save
   * on this and offer the account with `requireAccount` as a soft upgrade.
   */
  canSave: boolean;
  /**
   * Learning written now reaches the account: `canMark`, and the learner has
   * not chosen to keep saved learning on this device only. Background sync
   * (settings, plans, game progress) follows this.
   */
  savesToAccount: boolean;
  hideForGuest: boolean;
  needsSignIn: boolean;
  /** Auth or the billing read has not settled; the verdict is not final yet. */
  pending: boolean;
  /**
   * The plan is not known yet: still loading, or a signed-in billing read
   * failed. Pro walls wait on this so a Pro learner is never shown an upsell.
   */
  planUnresolved: boolean;
  accountScope: string;
  accountId: string | null;
  verifiedAccountId: string | null;
  accountBlocked: boolean;
  requireAccount: () => boolean;
} {
  const auth = useAuthOptional();
  const source = options?.source ?? PROBLEM_MARKS_AUTH_SOURCE;
  const title = options?.title ?? 'Save your learning with Pro';
  const lede =
    options?.lede ?? 'Pro keeps your notes, progress, and study defaults across sessions.';
  const feature = options?.feature ?? 'personalization';
  const entitlements = useOptionalEntitlements();
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const signedIn = Boolean(auth && isSignedInAccount(auth));
  const identityPending = Boolean(
    auth && (auth.loading || auth.authUnavailable || (!auth.configured && readSignedInHint())),
  );
  const profile = auth?.profile;
  const accountId = profile?.id ?? auth?.userId ?? null;
  const accountBlocked = Boolean(identityPending || auth?.impersonating);
  const verifiedAccountId =
    auth?.configured && !accountBlocked && !auth.isAnonymous && !profile?.is_anonymous
      ? (profile?.id ?? null)
      : null;
  const accountScope = JSON.stringify([
    accountId,
    auth?.identityEpoch ?? null,
    accountStandingKey(profile ?? null),
  ]);
  const hasSavedFeature =
    entitlements && typeof entitlements.can === 'function'
      ? entitlements.can(feature)
      : hasFeature(
          profile?.plan_id,
          profile?.subscription_status,
          feature,
          hasStaffEntitlements(profile),
          undefined,
          profile?.current_period_end,
        );
  const heldPlan =
    entitlements?.me?.effective_plan_id ??
    effectivePlanId(profile?.plan_id, profile?.subscription_status, profile?.current_period_end);
  const hasAccess = options?.requiresPro
    ? hasStaffEntitlements(profile) || heldPlan === 'pro'
    : hasSavedFeature;
  const canMark =
    !auth || (!identityPending && (auth.configured === false || (signedIn && hasAccess)));
  const canSave = canMark || !accountBlocked;
  const storageMode = useLearningStorageMode(signedIn ? accountId : null);
  // Only saved learning honours "keep on this device"; another entitlement
  // (credentials, AI keys) is an explicit account action.
  const deviceChoiceApplies = feature === 'personalization' && options?.requiresPro !== true;
  const savesToAccount = canMark && signedIn && (!deviceChoiceApplies || storageMode !== 'device');
  const needsSignIn = !signedIn;
  const hideForGuest = false;
  const pending = Boolean(
    identityPending ||
    (signedIn &&
      entitlements &&
      (entitlements.loading || (entitlements.me === null && !entitlements.meError))),
  );

  const planUnresolved = pending || (signedIn && entitlements?.meError === true);

  const requireAccount = useCallback(() => {
    if (canMark) return true;
    if (pending) return false;
    if (needsSignIn) {
      openAuthDialog({ tab: 'signup', source });
    } else if (premiumUpgrade) {
      premiumUpgrade.open({ source, planId: 'pro', title, lede });
    } else if (typeof window !== 'undefined') {
      window.location.assign('/pricing');
    }
    return false;
  }, [canMark, needsSignIn, pending, premiumUpgrade, source, title, lede]);

  return useMemo(
    () => ({
      canMark,
      canSave,
      savesToAccount,
      hideForGuest,
      needsSignIn,
      pending,
      planUnresolved,
      accountScope,
      accountId,
      verifiedAccountId,
      accountBlocked,
      requireAccount,
    }),
    [
      canMark,
      canSave,
      savesToAccount,
      hideForGuest,
      needsSignIn,
      pending,
      planUnresolved,
      accountScope,
      accountId,
      verifiedAccountId,
      accountBlocked,
      requireAccount,
    ],
  );
}
