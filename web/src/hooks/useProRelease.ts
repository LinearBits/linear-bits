import { useMemo } from 'react';
import { isAdminTier } from '@linearbits/shared/permissions';
import type { ProFeature, ProFeatureEntry } from '@/lib/billing/proFeatures';
import { ROUTE_FLAG_GATES, type AppPage, type RouteFlagGate } from '@/lib/navigation/routeDefs';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { useAuthOptional } from '@/platform/session/authContext';

const PAGE_GATES: Readonly<Partial<Record<AppPage, RouteFlagGate>>> = ROUTE_FLAG_GATES;

export interface ProRelease {
  /** False until the site config answers. Nothing reads as switched off before then. */
  readonly settled: boolean;
  /** Whether the Pro pages themselves are on. */
  readonly pagesOpen: boolean;
  readonly entryOpen: (entry: ProFeatureEntry) => boolean;
  readonly featureOpen: (feature: ProFeature) => boolean;
}

/** Which Pro features, and which pages they open, release flags leave on for this viewer. */
export function useProRelease(): ProRelease {
  const { settled } = useSiteConfig();
  const gate = useFeatureGate();
  const auth = useAuthOptional();
  const previewsRollouts = !auth?.impersonating && isAdminTier(auth?.profile);

  return useMemo(() => {
    const entryOpen = (entry: ProFeatureEntry) =>
      !settled || gate(PAGE_GATES[entry.page]?.keys ?? []);
    return {
      settled,
      pagesOpen: !settled || gate(PAGE_GATES.pro?.keys ?? []),
      entryOpen,
      featureOpen: ({ open, release = [], rollout }) =>
        entryOpen(open) &&
        (!settled || (gate(release) && (!rollout || previewsRollouts || gate([rollout])))),
    };
  }, [gate, previewsRollouts, settled]);
}
