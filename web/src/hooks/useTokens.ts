import { useCallback, useEffect, useMemo } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { track } from '@/lib/analytics/track';
import { effectivePlanId, planHeldDuringOutage } from '@/platform/api/billingApi';
import type {
  TokenActionKey,
  TokenUnlockActionKey,
  TokenUnlockTargetKind,
} from '@/platform/api/tokensApi';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  ensureTokens,
  isTokenUnlockedLocally,
  noteTokensCharged,
  refreshTokens,
  spendTokensFor,
  tokenCostOf,
  useTokensStore,
  useTokensUnlimitedStore,
  type TokenSpendOutcome,
} from '@/store/billing/tokensStore';

export interface TokensApi {
  identityResolved: boolean;
  /** True once a balance (or an unlimited verdict) is known. */
  ready: boolean;
  loading: boolean;
  /** The endpoint could not answer; access still requires a known grant. */
  errored: boolean;
  /** True for a signed-in viewer, before the balance has loaded. */
  signedIn: boolean;
  /** False for anonymous viewers and when the endpoint could not answer. */
  available: boolean;
  /** Paid plans and admins spend nothing. */
  unlimited: boolean;
  balance: number;
  allowance: number;
  /** Rollover ceiling; 0 means uncapped. */
  cap: number;
  periodEnd: Date | null;
  /** Server price for any action, including the per-run consumables. */
  costOf: (action: TokenActionKey) => number | null;
  canAfford: (action: TokenActionKey) => boolean;
  /** Only unlock actions leave a grant; a run buys one execution and nothing else. */
  isUnlocked: (kind: TokenUnlockTargetKind, targetId: string) => boolean;
  spend: (action: TokenUnlockActionKey, targetId: string) => Promise<TokenSpendOutcome>;
  refresh: () => Promise<void>;
  /**
   * Repaints the balance after a run or a debug trace was charged through
   * POST /api/learning/run-token, which debits the same wallet without passing
   * through this store. Pass the post-debit balance the grant reported.
   */
  noteCharged: (balance?: number) => Promise<void>;
}

/**
 * Token balance, prices and unlocks for the current account.
 *
 * Unlocks are read from two places on purpose. The token state lists what this
 * account bought with tokens, while entitlements' `hasContent` covers every
 * other way a content grant can arrive — an individual purchase, an admin
 * grant — and is the same map the server's paywall consults. Asking only the
 * first would re-charge for access the viewer already holds.
 */
function useTokensAccountState() {
  const auth = useAuthOptional();
  const entitlements = useOptionalEntitlements();
  const identityResolved = !auth || (!auth.loading && !auth.authUnavailable);
  const signedIn =
    identityResolved &&
    !!auth?.configured &&
    !!auth.profile?.id &&
    !auth.isAnonymous &&
    !auth.profile.is_anonymous;
  // A failed billing read fail-closes a missing payload to Free. Putting that
  // Free in the key throws away a wallet that already loaded. A payload that
  // is still here keeps the key; otherwise the profile does.
  const planUnconfirmed = entitlements?.meError === true;
  const planStillUnread = planPayloadUnread(entitlements);
  const profilePlan = effectivePlanId(
    auth?.profile?.plan_id,
    auth?.profile?.subscription_status,
    auth?.profile?.current_period_end,
  );
  // The first paint fail-closes to Free the same way a failed read does. Either
  // one in the key drops a wallet that already belongs to the profile plan.
  const walletUnread = planUnconfirmed || planStillUnread;
  const walletPlan = planHeldDuringOutage(walletUnread, entitlements?.effectivePlanId, profilePlan);
  const rawWalletStatus =
    walletUnread && walletPlan === profilePlan
      ? auth?.profile?.subscription_status
      : entitlements?.subscriptionStatus;
  const walletStatus = rawWalletStatus?.trim() || 'none';
  const accountKey = signedIn
    ? JSON.stringify([
        auth.profile?.id,
        auth.identityEpoch,
        walletPlan,
        walletStatus,
        entitlements?.isAdmin,
      ])
    : null;
  return {
    auth,
    entitlements,
    identityResolved,
    signedIn,
    planUnconfirmed,
    planStillUnread,
    accountKey,
  };
}

/** Narrow subscription returning only whether the current wallet has unlimited tokens. */
export function useTokensUnlimited(): boolean {
  const runtime = useAppRuntime();
  const { accountKey } = useTokensAccountState();
  useEffect(() => {
    ensureTokens(accountKey, runtime);
  }, [accountKey, runtime]);
  return useTokensUnlimitedStore(accountKey);
}

export function useTokens(): TokensApi {
  const runtime = useAppRuntime();
  const {
    auth,
    entitlements,
    identityResolved,
    signedIn,
    planUnconfirmed,
    planStillUnread,
    accountKey,
  } = useTokensAccountState();
  const profileId = auth?.profile?.id;
  const { status, state } = useTokensStore(accountKey);

  useEffect(() => {
    ensureTokens(accountKey, runtime);
  }, [accountKey, runtime]);

  const entitlementsRefresh = entitlements?.refresh;
  const hasContent = entitlements?.hasContent;
  const refreshProfile = auth?.refreshProfile;

  const spend = useCallback(
    async (action: TokenUnlockActionKey, targetId: string): Promise<TokenSpendOutcome> => {
      // A failed plan read looks like Free. The debit is the one request every
      // spend button shares, so it has to refuse here and not only at each button.
      if (planUnconfirmed) {
        return {
          ok: false,
          reason: 'error',
          error: 'We could not confirm your plan just now. Nothing was spent.',
        };
      }
      if (planStillUnread) {
        return {
          ok: false,
          reason: 'pending',
          error: 'Checking your plan. Nothing was spent.',
        };
      }
      const outcome = await spendTokensFor(action, targetId, profileId, runtime);
      // Neither follow-up read may turn a settled debit into a rejection: the
      // callers (auto-unlock, the locked-access prompt) would sit on "spending"
      // or never call onUnlocked for tokens that were already taken.
      if (!outcome.ok && outcome.accountChanged) await refreshProfile?.()?.catch(() => undefined);
      if (outcome.ok) {
        // A replayed unlock and an unlimited plan both answer ok without a
        // debit, and neither is somebody spending a token.
        if (!outcome.alreadyUnlocked && !outcome.unlimited) {
          track('token_spend', { token_action: action });
        }
        // The unlock lands as a content grant, and every paywall gate in the
        // app reads that grant through /api/billing/me. Without this the viewer
        // would pay and still see the lock until the next natural refresh.
        await entitlementsRefresh?.()?.catch(() => false);
      }
      return outcome;
    },
    [entitlementsRefresh, planStillUnread, planUnconfirmed, profileId, refreshProfile, runtime],
  );

  return useMemo(() => {
    const unlimited = !!state?.unlimited;
    const balance = state?.balance ?? 0;
    const periodEnd = state?.period_end ? new Date(state.period_end) : null;

    const costOf = (action: TokenActionKey) => tokenCostOf(action, state);
    return {
      identityResolved,
      ready: status === 'ready',
      loading: status === 'loading',
      errored: status === 'error',
      signedIn,
      // `state`, not `status`. A refresh after a charged run sets status to
      // 'loading' with the previous balance RETAINED, and reading that window as
      // "no wallet" made the header chip vanish and every gate fall back to the
      // out-of-tokens pitch for a learner who had just spent one of nine
      // hundred. `state` is null on error and null across an account change, so
      // nothing stale can leak past a sign-out.
      available: signedIn && state !== null && status !== 'error',
      unlimited,
      balance,
      allowance: state?.allowance ?? 0,
      cap: state?.cap ?? 0,
      periodEnd: periodEnd && !Number.isNaN(periodEnd.getTime()) ? periodEnd : null,
      costOf,
      canAfford: (action: TokenActionKey) => {
        if (unlimited) return true;
        const cost = costOf(action);
        return cost !== null && balance >= cost;
      },
      isUnlocked: (kind: TokenUnlockTargetKind, targetId: string) => {
        if (!signedIn) return false;
        if (unlimited) return true;
        if (isTokenUnlockedLocally(kind, targetId, state)) return true;
        return !!hasContent?.(kind, targetId);
      },
      spend,
      refresh: () => refreshTokens(undefined, runtime),
      noteCharged: (balance?: number) => noteTokensCharged(balance, accountKey, runtime),
    };
  }, [accountKey, identityResolved, signedIn, hasContent, runtime, spend, state, status]);
}
