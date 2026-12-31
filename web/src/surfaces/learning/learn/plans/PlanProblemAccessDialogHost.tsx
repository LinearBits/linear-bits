import { createPortal } from 'react-dom';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { lazy, Suspense, useCallback, useEffect, useMemo } from 'react';
import { useCatalog } from '@/content/catalogLive';
import { isProOnlyProblem } from '@/content/catalogLock';
import { useLiveCatalog } from '@/content/catalogStore';
import { planItemFallbackTitle } from './planItemLabel';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { dismissPlanProblemAccess, usePlanProblemAccessRequest } from './planProblemAccessRequest';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  tokenCount,
  useUnlockOffer,
  type UnlockAsk,
} from '@/surfaces/learning/learn/premium/unlockOutcome';
import {
  TOKEN_ACTION_PROBLEM_UNLOCK,
  TOKEN_TARGET_PROBLEM,
} from '@/surfaces/learning/learn/tokens/tokenActions';
import { useProblemTokenAccess } from '@/surfaces/learning/learn/tokens/useProblemTokenAccess';
import { useWorkspaceNavigation } from '@/store/workspace';

const PlanProblemAccessDialog = lazy(() =>
  import('./PlanProblemAccessDialog').then((module) => ({
    default: module.PlanProblemAccessDialog,
  })),
);

export function PlanProblemAccessDialogHost() {
  const runtime = useAppRuntime();
  const request = usePlanProblemAccessRequest();
  const { catalog } = useCatalog();
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const staff = useStaffAccess();
  const verdictFor = useCatalogItemVerdict();
  const { openProblem } = useWorkspaceNavigation();
  const verdict = request ? verdictFor(request.itemId) : null;
  const reason = verdict?.reason;
  const item = useMemo(
    () =>
      request
        ? (catalog.getItem(request.itemId) ?? {
            id: request.itemId,
            title: planItemFallbackTitle(request.itemId),
          })
        : null,
    [catalog, request],
  );

  // Every plan surface funnels its locked clicks through this host, so the
  // ladder is resolved once here rather than at each caller: the request's own
  // `reason` is only what the clicking surface guessed.
  const tokenAccess = useProblemTokenAccess();
  const liveCatalog = useLiveCatalog();
  // A Pro-library problem (its own row or a Pro course) is not for sale for
  // tokens: the spend answers 402, so offering it is a dead end.
  const proOnly = request ? isProOnlyProblem(liveCatalog.getItem(request.itemId)) : false;
  const tokenTargetId = request && !proOnly ? tokenAccess.targetIdFor(request.itemId) : null;
  const offer = useUnlockOffer(
    tokenTargetId
      ? {
          action: TOKEN_ACTION_PROBLEM_UNLOCK,
          targetKind: TOKEN_TARGET_PROBLEM,
          targetId: tokenTargetId,
        }
      : null,
  );
  // Pro-library problems require Pro even for guests — signing in as Free will
  // not unlock them. Other locks still prompt guests to sign in first.
  const ask: UnlockAsk = proOnly ? 'plan' : !offer.signedIn ? 'sign-in' : offer.ask;
  const entitlements = useOptionalEntitlements();
  // A failed plan read forces the wallet to look unknown. That is not a spent
  // allowance and it is not a failed token read, so checkout stays closed.
  const planUnread = entitlements?.meError === true && offer.signedIn;
  const planStillUnread = planPayloadUnread(entitlements) && offer.signedIn;
  // Only Pro is the plan this host sells; a legacy `starter` ranks below it
  // (catalogLock PLAN_RANK), so a Pro-walled step still gets the Pro ask.
  const alreadyHoldsPlan = !planStillUnread && entitlements?.effectivePlanId === 'pro';
  const balanceUnread = offer.signedIn && offer.walletKnown === false && !planUnread && !proOnly;
  // A held paid plan that still reads this step as walled is never pitched
  // the plan again — but rendering nothing left the request standing, so the
  // runner's keys stayed disabled and the step's own lock deduped every click.
  const heldPlanStillLocked = alreadyHoldsPlan && ask === 'plan';

  useEffect(() => {
    if (!request || !verdict || verdict.locked || reason) return;
    dismissPlanProblemAccess(runtime);
    openProblem(request.itemId);
  }, [openProblem, reason, request, runtime, verdict]);

  useEffect(() => {
    if (!request || !staff) return;
    dismissPlanProblemAccess(runtime);
    openProblem(request.itemId);
  }, [openProblem, request, runtime, staff]);

  useEffect(() => {
    if (!request || staff) return;
    // A loading wallet answers 'plan' because the balance still reads as zero.
    // Opening checkout then dismisses the request, so a learner who actually
    // has tokens never gets the spend.
    if (offer.walletPending || planUnread || balanceUnread || planStillUnread) return;
    if (alreadyHoldsPlan) return;
    if (!reason || ask !== 'plan' || !premiumUpgrade || !item) return;
    premiumUpgrade.open({
      source: 'locked-problem',
      planId: 'pro',
      title: `Unlock ${item.title || 'this content'}`,
      lede:
        offer.balance > 0 && typeof offer.cost === 'number' && offer.cost > offer.balance
          ? `${tokenCount(offer.cost)} open this problem whole, and ${tokenCount(offer.balance)} left cannot cover it. Choose weekly, monthly, or yearly Pro access and continue to checkout without losing your place in the session.`
          : typeof offer.cost === 'number' && offer.cost > 1
            ? `${tokenCount(offer.cost)} open this problem whole, and your allowance is spent. Choose weekly, monthly, or yearly Pro access and continue to checkout without losing your place in the session.`
            : 'Choose weekly, monthly, or yearly Pro access and continue to checkout without losing your place in the session.',
      featureLabel: item.title || 'this content',
      intent: { kind: 'open-problem', itemId: request.itemId },
    });
    dismissPlanProblemAccess(runtime);
  }, [
    alreadyHoldsPlan,
    ask,
    balanceUnread,
    item,
    offer.balance,
    offer.cost,
    offer.walletPending,
    planStillUnread,
    planUnread,
    premiumUpgrade,
    reason,
    request,
    runtime,
    staff,
  ]);

  useEffect(() => () => dismissPlanProblemAccess(runtime), [runtime]);

  const itemId = request?.itemId;
  const onUnlocked = useCallback(() => {
    if (!itemId) return;
    dismissPlanProblemAccess(runtime);
    openProblem(itemId);
  }, [itemId, openProblem, runtime]);

  if (!request || !reason) return null;
  if (offer.walletPending || planStillUnread) return null;
  if (!planUnread && !heldPlanStillLocked && ask === 'plan' && premiumUpgrade && !balanceUnread) {
    return null;
  }

  return createPortal(
    <Suspense fallback={null}>
      <PlanProblemAccessDialog
        key={request.itemId}
        item={item}
        reason={planUnread || heldPlanStillLocked ? 'plan-hold' : balanceUnread ? 'unread' : ask}
        proOnly={proOnly}
        onClose={() => dismissPlanProblemAccess(runtime)}
        onUnlocked={onUnlocked}
        {...(ask === 'token' && offer.target ? { token: offer.target } : {})}
      />
    </Suspense>,
    document.getElementById('root') ?? document.body,
  );
}
