import { useCallback, useEffect, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { resolvePlanAllowance } from '@/surfaces/commerce/billing/catalog/planAllowances';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useWorkspaceNavigation } from '@/store/workspace';
import { requestStudyBoard } from './studyBoardHandoff';

type Entitlements = ReturnType<typeof useOptionalEntitlements>;

/** The standing `interview_boards` cap, and whether buying Pro lifts it. */
function boardCapFromEntitlements(entitlements: Entitlements): {
  boardLimit: number | null;
  upgradeLiftsCap: boolean;
  soldPlanName: string;
} {
  const boardMeter = entitlements?.meter?.('interview_boards');
  const boardLimit =
    boardMeter && !boardMeter.unlimited && boardMeter.limit > 0 ? boardMeter.limit : null;
  const catalogPlans = entitlements?.fullCatalog?.plans;
  const soldBoards = resolvePlanAllowance(catalogPlans, 'pro', 'interview_boards');
  const soldUncapped =
    soldBoards === null && Boolean(catalogPlans?.find((plan) => plan.id === 'pro')?.allowances);
  const upgradeLiftsCap =
    boardLimit !== null &&
    (soldUncapped ||
      (soldBoards !== null && (soldBoards.limit < 0 || soldBoards.limit > boardLimit)));
  const soldPlanName = catalogPlans?.find((plan) => plan.id === 'pro')?.name?.trim() || 'Pro';
  return { boardLimit, upgradeLiftsCap, soldPlanName };
}

/**
 * Create a study board the same way the Collaboration hub does: sign-in, the
 * standing cap, then the canvas handoff. Returns false when the board was not
 * queued, so a prompt can stay open.
 */
export function useStudyBoardCreator(activeBoardCount: number) {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const authLoading = auth?.loading ?? false;
  const isAnonymous = auth ? (auth.isAnonymous ?? !auth.userId) : true;
  const { enterCanvas } = useWorkspaceNavigation();
  const entitlements = useOptionalEntitlements();
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const { boardLimit, upgradeLiftsCap, soldPlanName } = boardCapFromEntitlements(entitlements);
  const isFree = upgradeLiftsCap;
  const isPro = boardLimit !== null && !upgradeLiftsCap;
  const [quotaError, setQuotaError] = useState<string | null>(null);

  useEffect(() => {
    if (boardLimit !== null && activeBoardCount < boardLimit) setQuotaError(null);
  }, [activeBoardCount, boardLimit]);

  const createStudyBoard = useCallback(
    (title: string) => {
      if (authLoading) return false;
      if (isAnonymous) {
        openAuthDialog({ tab: 'signup', source: 'my-interviews' });
        return false;
      }
      if (isFree && boardLimit !== null && activeBoardCount >= boardLimit) {
        setQuotaError(null);
        premiumUpgrade?.open({
          source: 'collaboration-boards-limit',
          planId: 'pro',
          title: `Upgrade to ${soldPlanName} for more boards`,
          lede: `Free accounts include ${boardLimit} active collaboration ${boardLimit === 1 ? 'board' : 'boards'}. End or delete an existing board to free the slot, or upgrade to ${soldPlanName} for more active boards.`,
        });
        return false;
      }
      if (isPro && boardLimit !== null && activeBoardCount >= boardLimit) {
        setQuotaError(
          `You have reached the limit of ${boardLimit} active collaboration boards. End or delete an older board to create a new one.`,
        );
        return false;
      }
      requestStudyBoard(title, runtime);
      enterCanvas();
      return true;
    },
    [
      activeBoardCount,
      authLoading,
      boardLimit,
      enterCanvas,
      isAnonymous,
      isFree,
      isPro,
      premiumUpgrade,
      runtime,
      soldPlanName,
    ],
  );

  return {
    createStudyBoard,
    quotaError,
    boardLimit,
    isFree,
    isPro,
    soldPlanName,
  };
}
