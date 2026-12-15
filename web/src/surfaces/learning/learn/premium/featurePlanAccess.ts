import { useCallback, useMemo } from 'react';
import { FEATURE_LABELS, planDisplayName, type FeatureKey } from '@/platform';
import { useAuthOptional } from '@/platform/session/authContext';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useFeaturePlanAccess } from './featurePlanLock';
import { useLockedAccessPrompt } from './useLockedAccessPrompt';

export { useFeaturePlanAccess } from './featurePlanLock';

/**
 * Click-driven flavor for a control that starts a plan-held action (the runner's
 * Debug button): `locked` says the action must not start, `prompt()` opens the
 * standard sign-in or upgrade dialog naming the plan that includes it, and
 * `planName` is that plan's display name for the control's own tooltip.
 */
export function useFeaturePlanPrompt(
  feature: FeatureKey,
  source: string,
): { locked: boolean; prompt: () => void; planName: string } {
  const access = useFeaturePlanAccess(feature);
  const { promptLockedAccess } = useLockedAccessPrompt();
  const auth = useAuthOptional();
  const { catalog } = useEntitlements();
  const signedIn = !!auth?.profile && !auth.isAnonymous;
  const planName = planDisplayName(access.minPlan, catalog);
  const label = FEATURE_LABELS[feature];
  const prompt = useCallback(() => {
    promptLockedAccess({
      // An account is the free step in front of any plan.
      reason: signedIn ? 'plan' : 'sign-in',
      feature: label,
      source: `${source}-plan`,
      title: `${label} comes with ${planName}`,
      lede: `${label} is included in the ${planName} plan.`,
    });
  }, [label, planName, promptLockedAccess, signedIn, source]);
  return useMemo(
    () => ({ locked: access.locked, prompt, planName }),
    [access.locked, prompt, planName],
  );
}
