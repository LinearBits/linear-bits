import { useEffect, useRef, useState } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useAuthOptional } from '@/platform/session/authContext';
import { effectivePlanId, planHeldDuringOutage } from '@/platform/api/billingApi';
import { refreshTokens } from '@/store/billing/tokensStore';
import {
  clearPendingPremiumAction,
  currentPremiumReturnPath,
  readPendingPremiumAction,
} from './pendingPremiumAction';
import { premiumActionIntentDestination, queuePremiumActionIntent } from './premiumActionResume';

/** Refreshes of profile, billing and wallet tried before a `?billing=success` return is given up on. */
const PREMIUM_RETURN_POLL_LIMIT = 5;

export function BillingReturnWatcher({
  isStaff,
  impersonating,
}: {
  isStaff: boolean;
  impersonating: boolean;
}) {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const entitlements = useOptionalEntitlements();
  const refreshEntitlementsRef = useRef(entitlements?.refresh);
  refreshEntitlementsRef.current = entitlements?.refresh;
  const billingPlan = entitlements?.effectivePlanId;
  const hasEntitlements = entitlements != null;
  const [premiumReturnAttempt, setPremiumReturnAttempt] = useState(0);

  useEffect(() => {
    const pending = readPendingPremiumAction();
    if (!pending || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const billing = url.searchParams.get('billing');
    if (billing === 'cancel') {
      clearPendingPremiumAction();
      url.searchParams.delete('billing');
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
      return;
    }
    if (isStaff || impersonating) {
      clearPendingPremiumAction();
      if (billing) {
        url.searchParams.delete('billing');
        window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
      }
      return;
    }
    if (billing !== 'success') return;
    // Plan checkout now lands on `/subscribed`. That page confirms the purchase
    // and replays this action when the learner continues — consuming it here
    // would skip the thank-you page and drop in-page intents, because the
    // success URL is no longer the locked route.
    // Literal path, not `appRoute`: this watcher is triggered from the app root.
    if (url.pathname === '/subscribed' || url.pathname === '/subscribed/') return;
    // Locks and the token wallet read `/api/billing/me`, and that cache wins
    // over a fresher plan on the auth profile. Confirming from the profile
    // alone resumed a paid action while every gate still said Free.
    // A failed billing read is the exception: the gates already follow the
    // profile then, so the saved action has to as well.
    const profilePlan = effectivePlanId(
      auth?.profile?.plan_id,
      auth?.profile?.subscription_status,
      auth?.profile?.current_period_end,
    );
    const currentPlan = planHeldDuringOutage(
      hasEntitlements ? entitlements?.meError : undefined,
      hasEntitlements ? billingPlan : undefined,
      profilePlan,
    );
    const confirmed =
      pending.planId === 'pro' ? currentPlan === 'pro' : currentPlan !== 'free' && !!currentPlan;
    if (confirmed) {
      const destination = pending.intent ? premiumActionIntentDestination(pending.intent) : null;
      clearPendingPremiumAction();
      if (destination) {
        window.location.replace(destination);
        return;
      }
      if (pending.intent && currentPremiumReturnPath() === pending.returnPath) {
        window.history.replaceState(null, '', pending.returnPath);
        const intent = pending.intent;
        const returnPath = pending.returnPath;
        // The saved action can spend or run in this same page. A full reload
        // would re-read the wallet on boot; staying here has to do it first.
        void refreshTokens(undefined, runtime).finally(() => {
          queuePremiumActionIntent(intent, returnPath, runtime);
        });
        return;
      }
      window.location.replace(pending.returnPath);
      return;
    }
    if (!auth || auth.loading) return;
    if (premiumReturnAttempt >= PREMIUM_RETURN_POLL_LIMIT) {
      // Billing never confirmed the plan. Leaving `?billing=success` and the
      // saved action behind would re-run this poll on every load from here on.
      clearPendingPremiumAction();
      url.searchParams.delete('billing');
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
      return;
    }
    const timer = window.setTimeout(
      () => {
        void Promise.allSettled([
          auth.refreshProfile(),
          refreshEntitlementsRef.current?.(),
          refreshTokens(undefined, runtime),
        ]).then(() => setPremiumReturnAttempt((attempt) => attempt + 1));
      },
      premiumReturnAttempt === 0 ? 0 : 2000,
    );
    return () => window.clearTimeout(timer);
  }, [
    auth,
    billingPlan,
    entitlements?.meError,
    hasEntitlements,
    impersonating,
    isStaff,
    premiumReturnAttempt,
    runtime,
  ]);

  return null;
}
