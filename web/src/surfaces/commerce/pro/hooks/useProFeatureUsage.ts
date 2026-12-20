import { useMemo } from 'react';
import type { MeterKey } from '@/lib/billing/planAllowances';
import type { ProFeature } from '@/lib/billing/proFeatures';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useStreakFreezeSummary } from '@/platform/api/queries/streakFreezeQueries';
import { useAuthOptional } from '@/platform/session/authContext';
import { useAllAllowances } from '@/surfaces/commerce/billing/usage/useAllAllowances';

export interface ProUsageRow {
  readonly key: string;
  readonly label: string;
  /** Singular noun. */
  readonly unit: string;
  /** Null for a standing limit, which is a capacity and not a running count. */
  readonly remaining: number | null;
  /** Negative is unlimited. */
  readonly limit: number;
  readonly resetsAt: string | null;
  readonly low: boolean;
}

const FREEZE_METER: MeterKey = 'streak_freezes';

function metersOf(feature: ProFeature): readonly MeterKey[] {
  if (feature.meters) return feature.meters;
  return feature.entitlement.kind === 'allowance' ? [feature.entitlement.meter] : [];
}

/** Live balances for the Usage limits a feature spends. Empty for a guest. */
export function useProFeatureUsage(): (feature: ProFeature) => readonly ProUsageRow[] {
  const auth = useAuthOptional();
  const signedIn = Boolean(auth?.profile && !auth.isAnonymous);
  const { meters, standingLimits } = useAllAllowances();
  const freezes = useStreakFreezeSummary(signedIn);
  const freezeLimit = useOptionalEntitlements()?.me?.limits?.[FREEZE_METER];

  return useMemo(() => {
    const rows = new Map<string, ProUsageRow>();
    if (signedIn) {
      for (const meter of meters) {
        rows.set(meter.key, {
          key: meter.key,
          label: meter.label,
          unit: meter.unit,
          remaining: meter.unlimited ? -1 : meter.remaining,
          limit: meter.limit,
          resetsAt: meter.resetsAt,
          low: meter.nearCap || meter.exhausted,
        });
      }
      for (const standing of standingLimits) {
        rows.set(standing.key, {
          key: standing.key,
          label: standing.label,
          unit: standing.unit,
          remaining: null,
          limit: standing.currentLimit,
          resetsAt: null,
          low: false,
        });
      }
      if (freezes) {
        // The summary counts an unlimited plan as one freeze for each day of the month.
        const unlimited = freezeLimit !== undefined && freezeLimit < 0;
        rows.set(FREEZE_METER, {
          key: FREEZE_METER,
          label: 'Streak freezes',
          unit: 'freeze',
          remaining: unlimited ? -1 : freezes.tokensAvailable,
          limit: unlimited ? -1 : freezes.monthlyAllowance,
          resetsAt: null,
          low: !unlimited && freezes.tokensAvailable <= 0,
        });
      }
    }
    return (feature) =>
      metersOf(feature).flatMap((key) => {
        const row = rows.get(key);
        return row ? [row] : [];
      });
  }, [freezeLimit, freezes, meters, signedIn, standingLimits]);
}
