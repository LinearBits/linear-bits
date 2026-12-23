import { useEffect, useMemo } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { usagePeriodNoun, type UsagePeriod } from '@/platform/api/usageLimitApi';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useAuthOptional } from '@/platform/session/authContext';
import { resolvePlanAllowance } from '@/surfaces/commerce/billing/catalog/planAllowances';
import {
  ensureRunQuota,
  noteRunQuota,
  refreshRunQuota,
  useRunQuotaStore,
} from '@/store/billing/runQuotaStore';

/** The daily sandbox-run allowance, as the Run controls need to see it. */
export interface RunQuotaView {
  /** Signed-in member; guests hold no allowance. */
  signedIn: boolean;
  /** Signed in and the allowance has not answered yet. */
  loading: boolean;
  /** A verdict is in: unlimited, a count, or no allowance for this plan. */
  ready: boolean;
  /** Paid plan, staff, or runs are not gated: nothing to count. */
  unlimited: boolean;
  /** Signed in, and the catalog grants this plan no allowance at all. */
  none: boolean;
  limit: number;
  remaining: number;
  /** The allowance's period, as the admin set it: day, week, month or never. */
  period: UsagePeriod;
  resetsAt: Date | null;
  /** A metered viewer with nothing left this period. */
  exhausted: boolean;
  /** The server says a debug trace may start (a Free taster with traces left). */
  debugAllowed: boolean;
  /** Optional debug-trace allowance details when debug_traces is metered. */
  debug?: {
    unlimited: boolean;
    limit: number;
    remaining: number;
    period: UsagePeriod;
    resetsAt: Date | null;
    exhausted: boolean;
  };
  /** The server offers this Free member an AI coach taster with replies left. */
  aiAllowed: boolean;
  /** The plan includes AI replies and this period's are used up: wait, not upgrade. */
  aiSpent?: { resetsAt: Date | null };
  /**
   * The viewer already holds the top run allowance on sale, so a spent
   * allowance is a limit notice, not an upgrade pitch. Read from the server's
   * answer once it is in (comped and admin-granted accounts included), from
   * the plan before that.
   */
  isPro?: boolean;
  /**
   * The allowance read failed (not a 402 "no allowance"). Unknown, not zero:
   * reading it as "nothing left" showed members with runs left the Pro wall.
   */
  errored: boolean;
  refresh: () => Promise<void>;
  noteRun: (quota: { limit: number; remaining: number; resetsAt: string; period?: string }) => void;
}

type CatalogPlans = Parameters<typeof resolvePlanAllowance>[0];

/**
 * Whether a run allowance is already the top tier: unlimited, or at least what
 * the sold plan grants. Plan ids misjudge comped and admin-granted accounts, so
 * the server's limit is compared with the catalog's sandbox-runs allowances.
 */
export function runAllowanceIsTopTier(
  quota: { unlimited: boolean; limit: number },
  plans: CatalogPlans,
  planSaysPaid: boolean,
): boolean {
  if (quota.unlimited) return true;
  const paid = resolvePlanAllowance(plans, 'pro', 'sandbox_runs');
  if (paid) return paid.limit >= 0 && quota.limit >= paid.limit;
  const free = resolvePlanAllowance(plans, 'free', 'sandbox_runs');
  if (free) return free.limit >= 0 && quota.limit > free.limit;
  return planSaysPaid;
}

const EMPTY: Omit<RunQuotaView, 'signedIn' | 'loading' | 'ready' | 'refresh' | 'noteRun'> = {
  unlimited: false,
  none: false,
  limit: 0,
  remaining: 0,
  period: 'day',
  resetsAt: null,
  exhausted: false,
  debugAllowed: false,
  aiAllowed: false,
  errored: false,
  isPro: false,
};

/**
 * "N of M runs left today" for the current account.
 *
 * Keyed like the token wallet: the allowance is per profile and per plan, so a
 * plan change or a sign-out drops it rather than carrying a stale count.
 */
export function useRunQuota(): RunQuotaView {
  const auth = useAuthOptional();
  const profileId = auth?.profile?.id ?? null;
  const entitlements = useOptionalEntitlements();
  const identityResolved = !auth || (!auth.loading && !auth.authUnavailable);
  const signedIn =
    identityResolved &&
    !!auth?.configured &&
    !!auth.profile?.id &&
    !auth.isAnonymous &&
    !auth.profile.is_anonymous;
  const effectivePlan = entitlements?.effectivePlanId ?? auth?.profile?.plan_id;
  // Only the fallback until the allowance answers: see runAllowanceIsTopTier.
  const planSaysPaid = effectivePlan === 'pro' || effectivePlan === 'starter';
  const catalogPlans = entitlements?.fullCatalog?.plans;
  const accountKey = signedIn
    ? JSON.stringify([
        auth.profile?.id,
        auth.identityEpoch,
        effectivePlan,
        entitlements?.subscriptionStatus ?? auth.profile?.subscription_status,
        entitlements?.isAdmin,
      ])
    : null;
  const runtime = useAppRuntime();
  const { status, state, accountMismatch } = useRunQuotaStore(accountKey, profileId);
  const refreshProfile = auth?.refreshProfile;

  useEffect(() => {
    ensureRunQuota(accountKey, profileId, runtime);
  }, [accountKey, profileId, runtime]);

  useEffect(() => {
    if (accountMismatch) void refreshProfile?.();
  }, [accountMismatch, refreshProfile]);

  return useMemo(() => {
    const base = {
      signedIn,
      refresh: () => refreshRunQuota(runtime),
      noteRun: (quota: { limit: number; remaining: number; resetsAt: string; period?: string }) =>
        noteRunQuota(quota, accountKey, runtime),
      isPro: planSaysPaid,
    };
    if (!signedIn) return { ...base, ...EMPTY, loading: false, ready: false };
    if (status === 'none') {
      return { ...base, ...EMPTY, none: true, loading: false, ready: true };
    }
    if (status !== 'ready' || !state) {
      return {
        ...base,
        ...EMPTY,
        loading: status === 'loading' || status === 'idle',
        ready: false,
        errored: status === 'error',
      };
    }
    const debug = state.debug
      ? (() => {
          const debugLimit = state.debug.limit ?? 0;
          const debugRemaining = Math.max(state.debug.remaining ?? 0, 0);
          const debugResetsAt = state.debug.resets_at ? new Date(state.debug.resets_at) : null;
          return {
            unlimited: state.debug.unlimited,
            limit: debugLimit,
            remaining: debugRemaining,
            period: state.debug.period ?? 'day',
            resetsAt:
              debugResetsAt && !Number.isNaN(debugResetsAt.getTime()) ? debugResetsAt : null,
            exhausted: !state.debug.unlimited && debugRemaining <= 0,
          };
        })()
      : undefined;
    const aiRefill = state.ai?.resets_at ? new Date(state.ai.resets_at) : null;
    const aiSpent =
      state.ai && !state.ai.unlimited && (state.ai.limit ?? 0) > 0 && state.ai_allowed !== true
        ? { resetsAt: aiRefill && !Number.isNaN(aiRefill.getTime()) ? aiRefill : null }
        : undefined;
    if (state.unlimited) {
      return {
        ...base,
        ...EMPTY,
        unlimited: true,
        debugAllowed: state.debug_allowed,
        ...(debug ? { debug } : {}),
        aiAllowed: state.ai_allowed === true,
        ...(aiSpent ? { aiSpent } : {}),
        loading: false,
        ready: true,
        // Unmetered says nothing about the debug meter, which still upsells Free.
        isPro: planSaysPaid,
      };
    }
    const limit = state.limit ?? 0;
    const remaining = Math.max(state.remaining ?? 0, 0);
    const resetsAt = state.resets_at ? new Date(state.resets_at) : null;
    return {
      ...base,
      unlimited: false,
      none: false,
      limit,
      remaining,
      period: state.period ?? 'day',
      resetsAt: resetsAt && !Number.isNaN(resetsAt.getTime()) ? resetsAt : null,
      exhausted: remaining <= 0,
      debugAllowed: state.debug_allowed === true,
      ...(debug ? { debug } : {}),
      aiAllowed: state.ai_allowed === true,
      ...(aiSpent ? { aiSpent } : {}),
      errored: false,
      loading: false,
      ready: true,
      isPro: runAllowanceIsTopTier({ unlimited: false, limit }, catalogPlans, planSaysPaid),
    };
  }, [accountKey, catalogPlans, planSaysPaid, runtime, signedIn, state, status]);
}

/** "7 of 10 runs left today" / "… this week", or null when there is nothing to count. */
export function runQuotaLabel(
  quota: Pick<RunQuotaView, 'ready' | 'unlimited' | 'none' | 'limit' | 'remaining'> &
    Partial<Pick<RunQuotaView, 'period' | 'isPro'>>,
  options?: { isPro?: boolean },
): string | null {
  if (!quota.ready || quota.unlimited || quota.none || quota.limit <= 0) return null;
  const isPro = options?.isPro ?? quota.isPro ?? false;
  // Subtlety rule for Pro: suppress the counter when plenty of quota remains
  // (used < 80%, meaning remaining > 20% of limit). Only surface badge when approaching cap.
  if (isPro && quota.remaining > Math.ceil(quota.limit * 0.2)) {
    return null;
  }
  const left = Math.min(quota.remaining, quota.limit);
  const when = usagePeriodNoun(quota.period);
  return `${left} of ${quota.limit} ${quota.limit === 1 ? 'run' : 'runs'} left${when ? ` ${when}` : ''}`;
}

/** "in 5 hours" / "in 20 minutes" / "in 3 days" until the allowance refills, or null. */
export function runQuotaResetLabel(resetsAt: Date | null, now = new Date()): string | null {
  if (!resetsAt) return null;
  const minutes = Math.max(Math.round((resetsAt.getTime() - now.getTime()) / 60_000), 1);
  if (minutes < 60) return `in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `in ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  const days = Math.round(hours / 24);
  return `in ${days} days`;
}
