import { useCallback, useEffect } from 'react';
import { analyticsOriginOf } from '@/lib/analytics/origin';
import { track } from '@/lib/analytics/track';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { minPlanForFeature, planDisplayName } from '@/platform';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { FREE_PROBLEM_COUNT_FALLBACK } from '@/shell/config/siteStats';
import { periodPossessive } from '@/lib/run/runToken';
import { PROGRAMMING_LANGUAGES } from '@/lib/programmingLanguage';
import { DEFAULT_FREE_SOLUTION_LANGUAGES } from '@/lib/siteConfig';
import {
  describeAllowance,
  paidRunLimitsPhrase,
  useRunAllowances,
  type PlanAllowance,
  type RunAllowances,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import { runQuotaResetLabel, useRunQuota, type RunQuotaView } from './useRunQuota';
import { usePremiumFeature } from './premiumFeatures';

const CODE_EXECUTION = 'code_execution' as const;
const DEBUG_TRACE = 'debug_trace' as const;
export const LOCAL_CODE_RUN_COPY = 'You can copy your code and run it locally for free.';

export function codeRunUpgradeTitle(planName: string): string {
  return `Run code on LinearBits with ${planName}`;
}

/**
 * Lede of the plan prompt for a viewer without runs. The run allowance comes
 * from the catalog; with no allowance on record the sentence names no number.
 */
export function codeRunUpgradeLede(
  planName: string,
  _freeCount = FREE_PROBLEM_COUNT_FALLBACK,
  _freeLanguages: readonly string[] = DEFAULT_FREE_SOLUTION_LANGUAGES,
  paidRuns: PlanAllowance | null = null,
): string {
  const runs = paidRuns
    ? describeAllowance(paidRuns, ['hosted run', 'hosted runs'])
    : 'hosted code execution';
  return `${planName} includes ${runs}, including verified submissions. ${LOCAL_CODE_RUN_COPY}`;
}

/** Title of the upgrade prompt once the period's allowance is spent. */
function runQuotaExhaustedTitle(planName: string): string {
  return `Keep running with ${planName}`;
}

/** Title of the upgrade prompt once the period's debug-trace allowance is spent. */
function debugQuotaExhaustedTitle(planName: string): string {
  return `Keep debugging with ${planName}`;
}

/**
 * Solution languages the paid plan adds: every language solutions ship in,
 * minus the ones site config keeps free (`freeSolutionLanguages`).
 */
export function paidSolutionLanguages(freeLanguages: readonly string[]): string[] {
  const free = new Set(freeLanguages.map((language) => language.trim().toLowerCase()));
  return PROGRAMMING_LANGUAGES.filter((language) => !free.has(language));
}

/** Lede of the upgrade prompt once the period's allowance is spent. */
export function runQuotaExhaustedLede(
  planName: string,
  quota: Pick<RunQuotaView, 'limit' | 'resetsAt'> & Partial<Pick<RunQuotaView, 'period'>>,
  allowances: Pick<RunAllowances, 'paidRuns' | 'paidTraces'> = { paidRuns: null, paidTraces: null },
): string {
  const refill = runQuotaResetLabel(quota.resetsAt);
  const whose = periodPossessive(quota.period);
  const count =
    quota.limit > 0
      ? `${whose} ${quota.limit} sandbox ${quota.limit === 1 ? 'run' : 'runs'}`
      : `${whose} sandbox runs`;
  return `You have used ${count}${refill ? `; they refill ${refill}` : ''}. ${planName} includes ${paidRunLimitsPhrase(allowances)}.`;
}

/** Lede of the upgrade prompt once the period's debug-trace allowance is spent. */
function debugQuotaExhaustedLede(
  planName: string,
  debugQuota: Pick<RunQuotaView, 'limit' | 'resetsAt'> & Partial<Pick<RunQuotaView, 'period'>>,
  allowances: Pick<RunAllowances, 'paidRuns' | 'paidTraces'> = { paidRuns: null, paidTraces: null },
): string {
  const refill = runQuotaResetLabel(debugQuota.resetsAt);
  const whose = periodPossessive(debugQuota.period);
  const count =
    debugQuota.limit > 0
      ? `${whose} ${debugQuota.limit} debug ${debugQuota.limit === 1 ? 'trace' : 'traces'}`
      : `${whose} debug traces`;
  return `You have used ${count}${refill ? `; they refill ${refill}` : ''}. ${planName} includes ${paidRunLimitsPhrase(allowances)}.`;
}

export interface CodeRunAccess {
  executionPolicyInactive: boolean;
  /**
   * The viewer may execute code: a paid plan, staff, an unconfigured
   * deployment, a disabled code-execution policy, or a Free member with runs
   * left in today's allowance.
   */
  allowed: boolean;
  /**
   * A debug trace may start: paid plan or staff, or a Free member with traces
   * left in the Free plan's debug-trace allowance (Billing catalog → Usage limits).
   */
  debugAllowed: boolean;
  /** Anonymous: hosted execution requires an authenticated account. */
  needsSignIn: boolean;
  /** A signed-in member without the paid grant, running on the allowance while metering is active. */
  allowanceMetered: boolean;
  /** Auth, billing, or the allowance has not settled; do not show a lock yet. */
  pending: boolean;
  /** Id of the plan that sells runs, from the live catalog. */
  planId: string;
  /** Display name of the plan that sells runs, from the live catalog. */
  planName: string;
  /**
   * The plan pitch for running code, with the live free-problem count, the
   * free solution languages from site config and the paid run allowance.
   */
  upgradeLede: string;
  /** Today's allowance, for "N of M runs left today" and the refill time. */
  quota: RunQuotaView;
  /**
   * Pre-flight for a Run click. True when the run may go ahead; otherwise it
   * raises the sign-in dialog (guest), the plan chooser (Free), or the
   * "runs used today" chooser (Free, allowance spent) and returns false.
   */
  requestRun: () => boolean;
  /** Pre-flight for a debug trace: use the allowance or prompt when it is spent. */
  requestDebug: () => boolean;
}

/**
 * Signed-in Free accounts have a code-run allowance; the paid plan holds a
 * larger one. Both, and their periods, are catalog rows (Billing catalog →
 * Usage limits), so copy reads them via planAllowances. Reading the editor, the tests, and the free-language solutions stays open; only
 * execution — browser or sandbox — is withheld once the allowance is spent,
 * so the Run page stays fully browsable and the Run button guides the user
 * when exhausted.
 */
export function useCodeRunAccess(source = 'code-run'): CodeRunAccess {
  const { catalog } = useEntitlements();
  const planId = minPlanForFeature(CODE_EXECUTION, catalog);
  const planName = planDisplayName(planId, catalog);
  const allowances = useRunAllowances(planId);
  const upgradeLede = codeRunUpgradeLede(planName, undefined, undefined, allowances.paidRuns);

  const access = usePersonalizationAccess({
    feature: CODE_EXECUTION,
    source,
    title: codeRunUpgradeTitle(planName),
    lede: upgradeLede,
  });
  const quota = useRunQuota();
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const billing = useOptionalEntitlements();
  const fullCatalog = billing?.fullCatalog;
  const ensureCatalog = billing?.ensureCatalog;
  useEffect(() => {
    if (access.needsSignIn && !fullCatalog) ensureCatalog?.();
  }, [access.needsSignIn, ensureCatalog, fullCatalog]);
  // Public catalogs contain active rows only; a loaded catalog without this row
  // mirrors the server's deactivated-policy switch for guests and Free members.
  const activeEntitlements = fullCatalog?.entitlements;
  const executionInactive =
    Array.isArray(activeEntitlements) &&
    !activeEntitlements.some((entitlement) => entitlement.key === CODE_EXECUTION);

  const metered = !executionInactive && !access.canMark && !access.needsSignIn;
  // An account that holds the feature but runs on a finite allowance (Pro at
  // its daily cap, legacy Starter, a comp with a custom amount). Its spent
  // allowance locks the Run button whatever tier it is; `quota.isPro` only
  // decides whether a higher plan is left to offer.
  const paidMetered =
    !executionInactive && access.canMark && quota.ready && !quota.unlimited && quota.limit > 0;
  const topTier = paidMetered && Boolean(quota.isPro);
  const isExhausted = quota.ready && !quota.unlimited && quota.limit > 0 && quota.exhausted;

  // An allowance that could not be read is unknown, not spent: let the run go
  // and the server's run-token check decide (its 402 still raises the quota
  // prompt), as runMeter already does for an unreadable token wallet.
  const quotaAllowed =
    metered && ((quota.ready && (quota.unlimited || quota.remaining > 0)) || quota.errored);
  const allowed =
    executionInactive || (paidMetered ? !isExhausted : access.canMark || quotaAllowed);
  const pending =
    !executionInactive && (access.pending || (metered && !access.pending && quota.loading));
  const exhausted = paidMetered ? isExhausted : metered && isExhausted;

  const requestRun = useCallback(() => {
    if (allowed) return true;
    if (pending) return false;
    if (exhausted) {
      track('run_quota_exhausted', { origin: analyticsOriginOf(source) });
      if (!topTier && premiumUpgrade) {
        premiumUpgrade.open({
          source: `${source}-quota`,
          planId,
          title: runQuotaExhaustedTitle(planName),
          lede: runQuotaExhaustedLede(planName, quota, allowances),
        });
        return false;
      }
      return false;
    }
    return access.requireAccount();
  }, [
    access,
    allowances,
    allowed,
    exhausted,
    pending,
    planId,
    planName,
    premiumUpgrade,
    quota,
    source,
    topTier,
  ]);

  const debugPlan = usePremiumFeature(DEBUG_TRACE);
  const debugFeatureAllowed = executionInactive || debugPlan.allowed;
  const paidDebugMetered =
    !executionInactive &&
    access.canMark &&
    quota.ready &&
    Boolean(quota.debug && !quota.debug.unlimited && quota.debug.limit > 0);
  const debugTopTier = paidDebugMetered && Boolean(quota.isPro);
  const isDebugExhausted = Boolean(
    quota.ready &&
    quota.debug &&
    !quota.debug.unlimited &&
    quota.debug.limit > 0 &&
    (quota.debug.exhausted || !quota.debugAllowed),
  );
  const debugExhausted = paidDebugMetered ? isDebugExhausted : metered && isDebugExhausted;

  const debugAllowed =
    executionInactive ||
    (debugFeatureAllowed &&
      (paidDebugMetered
        ? !isDebugExhausted && quota.debugAllowed
        : access.canMark || (metered && ((quota.ready && quota.debugAllowed) || quota.errored))));
  const requestDebug = useCallback(() => {
    if (debugAllowed) return true;
    if (pending) return false;
    if (!debugFeatureAllowed) {
      if (debugPlan.resolved && premiumUpgrade) {
        const debugPlanName = planDisplayName(debugPlan.minPlan, catalog);
        track('lock_view', { reason: 'plan', feature: DEBUG_TRACE });
        premiumUpgrade.open({
          source: `${source}-debug`,
          planId: debugPlan.minPlan,
          featureLabel: 'Debug tracing',
          title: `Debug tracing comes with ${debugPlanName}`,
          lede: `Step-through debugging (hosted and browser-local) is included in the ${debugPlanName} plan.`,
        });
        return false;
      }
      return access.requireAccount();
    }
    if (debugExhausted && quota.debug) {
      track('run_quota_exhausted', { origin: analyticsOriginOf(source) });
      if (!debugTopTier && premiumUpgrade) {
        premiumUpgrade.open({
          source: `${source}-debug-quota`,
          planId,
          title: debugQuotaExhaustedTitle(planName),
          lede: debugQuotaExhaustedLede(planName, quota.debug, allowances),
        });
        return false;
      }
      return false;
    }
    return access.requireAccount();
  }, [
    access,
    allowances,
    catalog,
    debugAllowed,
    debugExhausted,
    debugFeatureAllowed,
    debugPlan.minPlan,
    debugPlan.resolved,
    debugTopTier,
    pending,
    planId,
    planName,
    premiumUpgrade,
    quota.debug,
    source,
  ]);

  return {
    allowed,
    executionPolicyInactive: executionInactive,
    debugAllowed,
    needsSignIn: !executionInactive && access.needsSignIn,
    allowanceMetered: metered,
    pending,
    planId,
    planName,
    upgradeLede,
    quota,
    requestRun,
    requestDebug,
  };
}
