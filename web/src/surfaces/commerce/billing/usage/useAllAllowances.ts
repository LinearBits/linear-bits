import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchBillingUsage, type BillingUsageResponse } from '@linearbits/shared/billing/api';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { effectivePlanId } from '@/platform';
import { accountStandingKey } from '@/platform/session/accountStanding';
import { useAuthOptional } from '@/platform/session/authContext';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useStaffAccess } from '@/store/billing/staffAccess';
import {
  resolvePlanAllowance,
  type PlanAllowance,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import { isLearnUsageMeter } from '@/surfaces/commerce/billing/catalog/pricingCatalog';

export type AllowanceRow = {
  key: string;
  label: string;
  /** Singular noun, as the catalog stores it. */
  unit: string;
  used: number;
  limit: number;
  remaining: number;
  unlimited: boolean;
  percentUsed: number;
  nearCap: boolean;
  exhausted: boolean;
  period: string;
  resetsAt: string | null;
  proAllowance: PlanAllowance | null;
};

export type StandingLimitRow = {
  key: 'interview_boards' | 'board_guests';
  label: string;
  /** Singular noun. */
  unit: string;
  currentLimit: number;
  proLimit: number | null;
  unlimited: boolean;
};

const LEARN_METER_KEYS = [
  'sandbox_runs',
  'debug_traces',
  'ai_requests',
  'printable_pack_exports',
  'timed_assessment_starts',
  'certificate_claims',
] as const;

// Standing counts and meters backed by their own domain tables (`streak_freezes`
// reads `/api/learning/streak-freezes` in the learner's local timezone) have no
// billing ledger row, so keep them out of the generic ledger meter HUD.
const HIDDEN_METER_KEYS = new Set([
  'booking_links',
  'interview_boards',
  'board_guests',
  'streak_freezes',
]);

const METER_META_DEFAULTS: Record<string, { label: string; unit: string }> = {
  sandbox_runs: { label: 'Code runs', unit: 'run' },
  debug_traces: { label: 'Debug traces', unit: 'trace' },
  ai_requests: { label: 'AI Coach', unit: 'request' },
  printable_pack_exports: { label: 'Printable study packs', unit: 'pack' },
  timed_assessment_starts: { label: 'Timed assessments', unit: 'assessment' },
  certificate_claims: { label: 'Certificate claims', unit: 'claim' },
};

const STANDING_LIMIT_LABELS: Array<{
  key: StandingLimitRow['key'];
  label: string;
  unit: string;
}> = [
  { key: 'interview_boards', label: 'Interview boards', unit: 'board' },
  { key: 'board_guests', label: 'Board guest seats', unit: 'guest' },
];

export function useAllAllowances(): {
  loading: boolean;
  planId: string;
  isPro: boolean;
  isStaff: boolean;
  meters: AllowanceRow[];
  nearCapMeters: AllowanceRow[];
  standingLimits: StandingLimitRow[];
  refresh: () => void;
} {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const signedIn = Boolean(!auth?.isAnonymous && auth?.profile);
  const accountKey = signedIn
    ? JSON.stringify([
        auth?.profile?.id ?? auth?.userId ?? null,
        auth?.identityEpoch ?? null,
        accountStandingKey(auth?.profile ?? null),
      ])
    : null;
  const { catalog } = useEntitlements();
  const shared = useOptionalEntitlements();
  const isStaff = useStaffAccess();

  const planId = effectivePlanId(
    shared?.me?.plan_id ?? auth?.profile?.plan_id,
    shared?.me?.subscription_status ?? auth?.profile?.subscription_status,
    shared?.me?.current_period_end ?? auth?.profile?.current_period_end,
  );
  const isPro = isStaff || planId !== 'free';

  const usageQuery = useQuery(
    {
      queryKey: ['account', 'learn-billing-usage', accountKey, planId],
      enabled: Boolean(accountKey),
      staleTime: 0,
      // A failed refresh answers null: the counts already read stay up.
      queryFn: async ({ client, queryKey }): Promise<BillingUsageResponse | null> =>
        (await fetchBillingUsage(undefined, 'learn')) ??
        client.getQueryData<BillingUsageResponse>(queryKey) ??
        null,
    },
    runtime.queryClient,
  );
  const usage = accountKey ? (usageQuery.data ?? null) : null;
  const loading = Boolean(accountKey && usageQuery.isFetching);
  const refetch = usageQuery.refetch;

  const refresh = useCallback(() => {
    void refetch();
  }, [refetch]);

  return useMemo(() => {
    const defMap = new Map((shared?.fullCatalog?.entitlements ?? []).map((e) => [e.key, e]));
    const serverMeters = usage?.meters ?? {};
    const meLimits = shared?.me?.limits ?? {};
    const meBalances = shared?.me?.balances ?? {};

    const keys = new Set<string>(
      [...LEARN_METER_KEYS, ...Object.keys(serverMeters), ...Object.keys(meLimits)].filter(
        (key) =>
          !key.startsWith('job_') &&
          !HIDDEN_METER_KEYS.has(key) &&
          isLearnUsageMeter(key, defMap.get(key)?.service_id),
      ),
    );

    const plans = shared?.fullCatalog?.plans ?? catalog ?? [];
    const meters: AllowanceRow[] = [];
    for (const key of keys) {
      const def = defMap.get(key);
      const sm = serverMeters[key];
      const limit = sm?.limit ?? meLimits[key];
      if (limit === undefined) continue;
      const unlimited = limit < 0;
      const remaining = sm?.balance ?? meBalances[key] ?? Math.max(0, limit);
      const used = sm?.used ?? (unlimited ? 0 : Math.max(0, limit - remaining));
      const percentUsed =
        unlimited || limit <= 0 ? 0 : Math.min(100, Math.round((used / limit) * 100));
      const nearCap = !unlimited && limit > 0 && percentUsed >= 80 && remaining > 0;
      const exhausted = !unlimited && limit > 0 && remaining <= 0;
      const meta = usage?.meter_meta?.[key];
      meters.push({
        key,
        label: def?.display_name ?? METER_META_DEFAULTS[key]?.label ?? key.replace(/_/g, ' '),
        unit: def?.unit ?? METER_META_DEFAULTS[key]?.unit ?? 'unit',
        used,
        limit,
        remaining: unlimited ? -1 : Math.max(0, remaining),
        unlimited,
        percentUsed,
        nearCap,
        exhausted,
        period: meta?.period ?? def?.reset_period ?? 'month',
        resetsAt: meta?.resets_at ?? null,
        proAllowance: resolvePlanAllowance(plans, 'pro', key),
      });
    }

    const standingLimits: StandingLimitRow[] = STANDING_LIMIT_LABELS.map((item) => {
      const currentLimit =
        usage?.standing_limits?.[item.key] ??
        meLimits[item.key] ??
        resolvePlanAllowance(plans, planId, item.key)?.limit ??
        1;
      const proRaw = resolvePlanAllowance(plans, 'pro', item.key)?.limit ?? null;
      return {
        key: item.key,
        label: item.label,
        unit: item.unit,
        currentLimit,
        proLimit: proRaw,
        unlimited: currentLimit < 0,
      };
    });

    return {
      loading,
      planId,
      isPro,
      isStaff,
      meters,
      nearCapMeters: meters.filter((m) => m.nearCap),
      standingLimits,
      refresh,
    };
  }, [catalog, isPro, isStaff, loading, planId, refresh, shared?.fullCatalog, shared?.me, usage]);
}
