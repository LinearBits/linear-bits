import { useCallback, useContext, useMemo } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { planDisplayName, type PlanId } from '@/platform';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuthOptional } from '@/platform/session/authContext';
import { scrollToBillingAnchor } from '@/lib/navigation/scrollToBillingAnchor';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useToast } from '@/shell/ToastProvider';
import { useTokens } from '@/hooks/useTokens';
import type { PremiumActionIntent } from '@/store/billing/premiumActionIntent';
import { WorkspaceNavigationContext } from '@/store/workspace/workspaceContextStore';
import { PERSONALIZATION, usePremiumFeature } from './premiumFeatures';
import {
  unlockOfferFor,
  withoutTokenSpend,
  type UnlockAsk,
  type UnlockOffer,
  type UnlockTarget,
} from './unlockOutcome';

type LockedAccessPromptRequest = Readonly<{
  /** Why the item is withheld — see {@link UnlockAsk} for the precedence. */
  reason: UnlockAsk;
  /** What is being withheld, e.g. "Recall Dojo", "the Run stage". */
  feature: string;
  /** Telemetry source for the upgrade dialog, e.g. 'locked-recall-dojo'. */
  source: string;
  title?: string;
  lede?: string;
  intent?: PremiumActionIntent;
  /**
   * What a `'token'` ask buys. Required for that flavor to do anything: with no
   * target there is nothing to charge, so the ask falls through to the plan
   * path rather than opening a dialog that cannot complete.
   */
  token?: UnlockTarget;
  /** Called once a token spend lands, to open what was just paid for. */
  onUnlocked?: () => void;
  /**
   * Called when the SIGN-IN dialog closes while the viewer is still
   * anonymous — the hook for releasing state (a held URL, a latch) that was
   * waiting on the sign-in. Never called for the 'plan' flavor: the upgrade
   * dialog exposes no dismissal signal, so callers must not hold state on it.
   */
  onDismiss?: () => void;
}>;

export interface LockedAccessPromptApi {
  /** Open the standard access dialog for one locked target. */
  promptLockedAccess: (request: LockedAccessPromptRequest) => void;
  /** Display name of the plan that clears a `'plan'` ask. */
  planLabel: string;
  /** Cheapest plan that clears it — what the upgrade dialog is opened on. */
  minPlan: PlanId;
  /**
   * The viewer pays but the session lapsed. Hosts show a sign-in notice instead
   * of a pitch — telling a subscriber to buy what they own is the worst version.
   */
  sessionExpired: boolean;
  /**
   * The wallet's answer for the `offerTarget` the hook was given (or for
   * nothing priced, when it was not). Read off the same subscription the spend
   * uses, so a host owes the wallet one subscription rather than two.
   */
  offer: UnlockOffer;
  /** Re-read the wallet after a failed balance check. */
  reloadWallet: () => Promise<void>;
}

/**
 * Imperative flavor of {@link PracticeLockedNotice} for click-driven surfaces.
 *
 * A control that targets ONE locked item — a chip, a deep link, a start
 * button — has nowhere to mount the inline notice, and disabling it leaves the
 * viewer a dead control whose tooltip asks them to sign in with no way to do
 * it. This resolves the same three asks instead: `'sign-in'` opens the app's
 * centered sign-in dialog (signup tab), `'token'` spends the tokens the
 * viewer already holds, `'plan'` opens the upgrade dialog — with the
 * identical pricing-page fallbacks the notice uses when no upgrade host or
 * workspace navigation is mounted.
 */
export function useLockedAccessPrompt(
  offerTarget: UnlockTarget | null = null,
): LockedAccessPromptApi {
  const practiceGate = usePremiumFeature(PERSONALIZATION);
  const { minPlan, sessionExpired } = practiceGate;
  const planLabel = planDisplayName(minPlan);
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const nav = useContext(WorkspaceNavigationContext);
  const auth = useAuthOptional();
  const staff = useStaffAccess();
  const tokens = useTokens();
  const spend = tokens.spend;
  const spendingOn = useFeatureFlag('token_unlocks');
  const toast = useToast();
  const walletUnreadable = tokens.signedIn && !tokens.unlimited && !tokens.available;
  const entitlements = useOptionalEntitlements();
  const planUnconfirmed = entitlements?.meError === true;
  const planStillUnread = planPayloadUnread(entitlements);
  const offer = useMemo(() => {
    // Staff hold every surface without a paid plan. Their stored plan stays
    // free, so the wallet looks metered — this offer is what animation and
    // practice controls spend against, and it must not debit an admin.
    const priced = unlockOfferFor(staff ? { ...tokens, unlimited: true } : tokens, offerTarget);
    const next = spendingOn ? priced : withoutTokenSpend(priced);
    // Same hold as useUnlockOffer. This hook's offer is what practice notices
    // render, so a failed plan read must not look like a token they can spend.
    if (staff || next.unlimited || !planUnconfirmed || !next.signedIn) return next;
    return {
      ...next,
      outcome: 'plan' as const,
      ask: 'plan' as const,
      walletKnown: false,
      walletPending: false,
    };
  }, [offerTarget, planUnconfirmed, spendingOn, staff, tokens]);

  const promptLockedAccess = useCallback(
    (request: LockedAccessPromptRequest) => {
      if (request.reason === 'sign-in') {
        const onDismiss = request.onDismiss;
        openAuthDialog({
          tab: 'signup',
          source: request.source,
          onClose: ({ signedIn: nowSignedIn }) => {
            // Closed by a successful sign-in: the caller's pending state
            // resolves through entitlements, not the dismissal path.
            if (!nowSignedIn) onDismiss?.();
          },
        });
        return;
      }

      // Staff never buy a plan and never spend an allowance. A caller that
      // still passes 'token' must not reach the debit.
      if (staff) return;

      // A failed plan read looks like Free, and it also makes the wallet look
      // unread. Say that first: a click while both reads failed used to return
      // here with no notice at all.
      if (planUnconfirmed && (request.reason === 'plan' || request.reason === 'token')) {
        toast.push('We could not confirm your plan just now. Nothing was spent.', 'bad');
        return;
      }
      // Billing has not answered yet. A plan pitch or a token spend would treat
      // that silence as Free. Guests still get sign-in: they have no plan to wait on.
      const signedIn = !!auth?.profile && !auth.isAnonymous;
      if (
        planStillUnread &&
        signedIn &&
        (request.reason === 'plan' || request.reason === 'token')
      ) {
        toast.push('Checking your plan. Nothing was spent.', 'bad');
        return;
      }
      // A loading or failed wallet looks like an empty one. Selling a plan for
      // a balance that has not answered yet charges the wrong question.
      if (request.reason === 'plan' && walletUnreadable) {
        toast.push(
          tokens.errored
            ? 'Your token balance could not be read just now. Nothing was spent. Try again.'
            : 'Checking your token balance. Nothing was spent.',
          'bad',
        );
        return;
      }

      // A lapsed session, mid-spend. Signing back in is the fix, and the tab is
      // 'login' rather than 'signup' because this viewer demonstrably had an
      // account a moment ago.
      const openSignIn = () => {
        openAuthDialog({
          tab: 'login',
          source: `${request.source}-session-expired`,
        });
      };

      const openUpgrade = () => {
        if (staff) return;
        const signedIn = !!auth?.profile && !auth.isAnonymous;
        // A caller can pass `'plan'` for a guest (a hard wall, a stale verdict).
        if (!signedIn) {
          const onDismiss = request.onDismiss;
          openAuthDialog({
            tab: 'signup',
            source: request.source,
            onClose: ({ signedIn: nowSignedIn }) => {
              if (!nowSignedIn) onDismiss?.();
            },
          });
          return;
        }
        if (premiumUpgrade) {
          premiumUpgrade.open({
            source: request.source,
            planId: minPlan,
            title: request.title ?? `Unlock ${request.feature} with ${planLabel}`,
            lede:
              request.lede ??
              `Every problem, lesson, Python reference solution, and Memory Room is free with an account. ${planLabel} saves your progress, notes, and plans to your account on every device, and adds hosted runs, verified submissions, and AI coaching.`,
            featureLabel: request.feature,
            ...(request.intent ? { intent: request.intent } : {}),
          });
          return;
        }
        if (!nav) {
          // Provider-less embeds still need a working upgrade path. A full
          // navigation is intentional: there is no workspace router context
          // available to perform an in-app transition.
          if (typeof location !== 'undefined') {
            location.assign('/profile#billing');
          }
          return;
        }
        nav.enterProfile();
        scrollToBillingAnchor();
      };

      // A caller's own guess of 'token' cannot outlive the kill switch.
      if (request.reason === 'token' && request.token && spendingOn) {
        const { action, targetId } = request.token;
        const onUnlocked = request.onUnlocked;
        void spend(action, targetId).then((outcome) => {
          if (outcome.ok) {
            onUnlocked?.();
            return;
          }
          // A refusal sells a plan only when tokens were never the route, or the
          // balance ran out under the click.
          //
          //   insufficient — the balance moved under the viewer between the
          //                  render that offered the spend and the click that
          //                  took it. The upgrade is now the honest ask.
          //   unavailable  — nothing here is priced, so tokens were never the
          //                  route in; the plan is all that is left.
          //   signed-out   — the session lapsed. Selling a subscription to
          //                  someone who may already hold one, instead of
          //                  offering the sign-in that would fix it, is the
          //                  worst version of this prompt.
          //   pending      — the plan has not answered yet. Selling now would
          //                  pitch Pro to someone who may already hold it.
          //   error        — our fault. A learner with a full wallet must not
          //                  be told to buy their way past our 5xx.
          if (outcome.reason === 'signed-out') {
            openSignIn();
            return;
          }
          if (outcome.reason === 'pending') {
            toast.push('Checking your plan. Nothing was spent.', 'bad');
            return;
          }
          if (outcome.reason === 'error') {
            // A 5xx is our fault. Checkout would tell a learner with tokens
            // left to buy their way past a failure that spent nothing.
            toast.push('Could not spend tokens just now. Nothing was spent.', 'bad');
            return;
          }
          openUpgrade();
        });
        return;
      }

      openUpgrade();
    },
    [
      auth,
      nav,
      planLabel,
      minPlan,
      planStillUnread,
      planUnconfirmed,
      premiumUpgrade,
      spend,
      spendingOn,
      staff,
      toast,
      tokens,
      walletUnreadable,
    ],
  );

  return useMemo(
    () => ({
      promptLockedAccess,
      planLabel,
      minPlan,
      sessionExpired,
      offer,
      reloadWallet: tokens.refresh,
    }),
    [promptLockedAccess, planLabel, minPlan, sessionExpired, offer, tokens.refresh],
  );
}
