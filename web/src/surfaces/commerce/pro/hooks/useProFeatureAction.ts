import { useCallback } from 'react';
import {
  proEntryHref,
  proFeaturePath,
  type ProFeature,
  type ProFeatureId,
} from '@/lib/billing/proFeatures';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { useWorkspaceNavigation } from '@/store/workspace';
import { canOpenProFeature, type ProAccess } from './proAccess';

export type ProFeatureAction =
  | { readonly kind: 'open'; readonly label: string; readonly href: string }
  | { readonly kind: 'ask'; readonly label: string; readonly run: () => void };

/** Asks for the free account, or for the session that lapsed. */
export function signInAction(source: string, expired: boolean): ProFeatureAction {
  return {
    kind: 'ask',
    label: expired ? 'Sign in again' : 'Sign in free',
    run: () => openAuthDialog({ tab: expired ? 'login' : 'signup', source }),
  };
}

/** The one next step a viewer can take on a feature, or null when there is none yet. */
export function useProFeatureAction(
  planName: string,
): (feature: ProFeature<ProFeatureId>, access: ProAccess) => ProFeatureAction | null {
  const upgrade = useOptionalPremiumUpgrade();
  const { enterPricing } = useWorkspaceNavigation();

  return useCallback(
    (feature, access) => {
      if (canOpenProFeature(access)) {
        return { kind: 'open', label: feature.open.label, href: proEntryHref(feature.open) };
      }
      const source = `pro:${feature.id}`;
      if (access === 'signed-out' || access === 'session-expired') {
        return signInAction(source, access === 'session-expired');
      }
      if (access !== 'locked') return null;
      return {
        kind: 'ask',
        label: `Upgrade to ${planName}`,
        run: () => {
          if (!upgrade) {
            enterPricing();
            return;
          }
          upgrade.open({
            source,
            planId: 'pro',
            title: `Get ${feature.title} with ${planName}`,
            lede: feature.tagline,
            returnPath: proFeaturePath(feature.id),
          });
        },
      };
    },
    [enterPricing, planName, upgrade],
  );
}
