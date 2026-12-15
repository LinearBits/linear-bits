import { useCallback } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { resolvePlanAllowance } from '@/lib/billing/planAllowances';

/**
 * Resolves whether upgrading to Pro lifts the viewer's `interview_boards` cap,
 * and opens the upgrade dialog when a board creation or launch is refused by
 * that cap. A Pro account that hit its own standing limit is not offered an
 * upgrade.
 */
export function useInterviewBoardLimitPrompt(source: string): {
  canUpgrade: boolean;
  planName: string;
  promptUpgrade: (message: string) => void;
} {
  const entitlements = useOptionalEntitlements();
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const boardMeter = entitlements?.meter?.('interview_boards');
  const boardLimit =
    boardMeter && !boardMeter.unlimited && boardMeter.limit > 0 ? boardMeter.limit : null;
  const catalogPlans = entitlements?.fullCatalog?.plans;
  const soldBoards = resolvePlanAllowance(catalogPlans, 'pro', 'interview_boards');
  const soldUncapped =
    soldBoards === null && Boolean(catalogPlans?.find((plan) => plan.id === 'pro')?.allowances);
  const meterSaysUpgradeLifts =
    boardLimit !== null &&
    (soldUncapped ||
      (soldBoards !== null && (soldBoards.limit < 0 || soldBoards.limit > boardLimit)));
  const alreadyPro =
    entitlements?.effectivePlanId === 'pro' || (boardLimit !== null && !meterSaysUpgradeLifts);
  const canUpgrade = !alreadyPro;
  const planName = catalogPlans?.find((plan) => plan.id === 'pro')?.name?.trim() || 'Pro';

  const promptUpgrade = useCallback(
    (message: string) => {
      if (!canUpgrade || !premiumUpgrade) return;
      premiumUpgrade.open({
        source,
        planId: 'pro',
        title: `Upgrade to ${planName} for more boards`,
        lede: message,
      });
    },
    [canUpgrade, planName, premiumUpgrade, source],
  );

  return { canUpgrade, planName, promptUpgrade };
}
