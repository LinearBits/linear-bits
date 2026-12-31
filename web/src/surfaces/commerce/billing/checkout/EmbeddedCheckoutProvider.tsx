import { DialogChunkFallback } from '@linearbits/design/components';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useAuthOptional } from '@/platform/session/authContext';
import { effectivePlanId, planHeldDuringOutage } from '@/platform/api/billingApi';
import { refreshTokens } from '@/store/billing/tokensStore';
import { useToast } from '@/shell/ToastProvider';
import { STAFF_VIEW_UPGRADE_NOTICE, useStaffAccess } from '@/store/billing/staffAccess';
import {
  EmbeddedCheckoutContext,
  type CheckoutPresentation,
  type EmbeddedCheckoutApi,
} from './embeddedCheckoutContext';
import {
  PremiumUpgradeContext,
  type PremiumUpgradeRequest,
} from '@/store/billing/premiumUpgradeContext';
import {
  clearPendingPremiumAction,
  currentPremiumReturnPath,
  readPendingPremiumAction,
  storePendingPremiumAction,
} from './pendingPremiumAction';
import { premiumActionIntentDestination, queuePremiumActionIntent } from './premiumActionResume';

// Checkout opens from a click; mounting it statically put @stripe/stripe-js +
// react-stripe-js in the entry chunk for every visitor. Mount on first open
// (and keep it mounted after, so closing the dialog stays instant).
const EmbeddedCheckoutDialog = lazy(() =>
  import('./EmbeddedCheckoutDialog').then((m) => ({ default: m.EmbeddedCheckoutDialog })),
);

const PremiumUpgradeDialog = lazy(() =>
  import('./PremiumUpgradeDialog').then((m) => ({ default: m.PremiumUpgradeDialog })),
);

type UpgradeDialogState = {
  kind: 'upgrade';
  ownerKey: string;
  request: PremiumUpgradeRequest;
  requestId: number;
  trigger: HTMLElement | null;
};

type BillingDialogState =
  | UpgradeDialogState
  | {
      kind: 'checkout';
      ownerKey: string;
      clientSecret: string;
      presentation: CheckoutPresentation | null;
      returnTo: UpgradeDialogState | null;
      trigger: HTMLElement | null;
    }
  | null;

function focusedElement(): HTMLElement | null {
  return typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
    ? document.activeElement
    : null;
}

function billingOwnerKey(auth: ReturnType<typeof useAuthOptional>): string {
  if (!auth) return 'providerless';
  const profileId = auth.profile?.id?.trim();
  return auth.configured !== false && profileId && auth.isAnonymous !== true
    ? `account:${profileId}`
    : 'anonymous';
}

function carriesGuestUpgrade(dialog: NonNullable<BillingDialogState>, ownerKey: string): boolean {
  return (
    dialog.kind === 'upgrade' &&
    !dialog.ownerKey.startsWith('account:') &&
    ownerKey.startsWith('account:')
  );
}

/** Mount once near the app root so any Learn surface can open Embedded Checkout. */
/** Refreshes of profile, billing and wallet tried before a `?billing=success` return is given up on. */
const PREMIUM_RETURN_POLL_LIMIT = 5;

export function EmbeddedCheckoutProvider({ children }: { children: ReactNode }) {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const entitlements = useOptionalEntitlements();
  const refreshEntitlementsRef = useRef(entitlements?.refresh);
  refreshEntitlementsRef.current = entitlements?.refresh;
  const billingPlan = entitlements?.effectivePlanId;
  const hasEntitlements = entitlements != null;
  const isStaff = useStaffAccess();
  // While staff view as a learner, the profile (and so `isStaff`) is the
  // learner's. Their locks stay visible, but they must never open a sale.
  const impersonating = auth?.impersonating === true;
  const toast = useToast();
  const ownerKey = billingOwnerKey(auth);
  const [dialog, setDialog] = useState<BillingDialogState>(null);
  const [checkoutEverOpened, setCheckoutEverOpened] = useState(false);
  const [premiumReturnAttempt, setPremiumReturnAttempt] = useState(0);
  const upgradeSequence = useRef(0);
  const liveOwnerKeyRef = useRef(ownerKey);
  liveOwnerKeyRef.current = ownerKey;
  const open = useCallback(
    (secret: string, presentation?: CheckoutPresentation): boolean => {
      if (liveOwnerKeyRef.current !== ownerKey) return false;
      if (isStaff) return false;
      if (impersonating) {
        toast.push(STAFF_VIEW_UPGRADE_NOTICE, 'info');
        return false;
      }
      if (entitlements?.meError === true) {
        toast.push('We could not confirm your plan just now. Nothing was charged.', 'bad');
        return false;
      }
      const trimmed = secret.trim();
      if (!trimmed) return false;
      const trigger = focusedElement();
      setDialog((current) => ({
        kind: 'checkout',
        ownerKey,
        clientSecret: trimmed,
        presentation: presentation ?? null,
        returnTo: current?.ownerKey === ownerKey && current.kind === 'upgrade' ? current : null,
        trigger: current?.ownerKey === ownerKey ? current.trigger : trigger,
      }));
      setCheckoutEverOpened(true);
      return true;
    },
    [entitlements?.meError, impersonating, isStaff, ownerKey, toast],
  );
  const close = useCallback(() => {
    clearPendingPremiumAction();
    setDialog((current) => (current?.ownerKey === ownerKey ? null : current));
  }, [ownerKey]);
  const heldUpgradeRef = useRef<{ ownerKey: string; request: PremiumUpgradeRequest } | null>(null);
  // Guests never receive an account billing payload, even after auth settles.
  const guest = auth && !auth.loading && (auth.isAnonymous || (!auth.userId && !auth.profile));
  const planStillUnread = !guest && planPayloadUnread(entitlements);
  const openUpgrade = useCallback(
    (request: PremiumUpgradeRequest) => {
      if (liveOwnerKeyRef.current !== ownerKey) return;
      if (isStaff) return;
      if (impersonating) {
        toast.push(STAFF_VIEW_UPGRADE_NOTICE, 'info');
        return;
      }
      if (entitlements?.meError === true) {
        toast.push('We could not confirm your plan just now. Nothing was charged.', 'bad');
        return;
      }
      if (planStillUnread) {
        heldUpgradeRef.current = { ownerKey, request };
        return;
      }
      const settled = entitlements?.effectivePlanId;
      const target = request.planId ?? 'pro';
      if (
        entitlements != null &&
        'me' in entitlements &&
        entitlements.me != null &&
        settled &&
        settled !== 'free' &&
        settled === target
      ) {
        return;
      }
      const returnPath = request.returnPath ?? currentPremiumReturnPath() ?? undefined;
      const normalized = { ...request, ...(returnPath ? { returnPath } : {}) };
      if (returnPath) storePendingPremiumAction(request.planId, returnPath, request.intent);
      setDialog({
        kind: 'upgrade',
        ownerKey,
        request: normalized,
        requestId: ++upgradeSequence.current,
        trigger: focusedElement(),
      });
    },
    [entitlements, impersonating, isStaff, ownerKey, planStillUnread, toast],
  );

  useEffect(() => {
    if (planStillUnread) return;
    const held = heldUpgradeRef.current;
    if (!held) return;
    heldUpgradeRef.current = null;
    if (held.ownerKey !== ownerKey) return;
    openUpgrade(held.request);
  }, [openUpgrade, ownerKey, planStillUnread]);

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
    // Literal path, not `appRoute`: this provider sits on the app root, and
    // pulling the navigation module in pushes WorkspaceRoot over its deferred-file budget.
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
  const backToUpgrade = useCallback(() => {
    setDialog((current) =>
      current?.ownerKey === ownerKey && current.kind === 'checkout' && current.returnTo
        ? current.returnTo
        : current,
    );
  }, [ownerKey]);
  const checkoutApi = useMemo(() => ({ open, close }), [open, close]);
  const upgradeApi = useMemo(() => ({ open: openUpgrade, close }), [openUpgrade, close]);
  const visibleDialog =
    dialog && (dialog.ownerKey === ownerKey || carriesGuestUpgrade(dialog, ownerKey))
      ? dialog
      : null;
  const upgrade = visibleDialog?.kind === 'upgrade' ? visibleDialog : null;
  const checkout = visibleDialog?.kind === 'checkout' ? visibleDialog : null;

  useLayoutEffect(() => {
    if (heldUpgradeRef.current && heldUpgradeRef.current.ownerKey !== ownerKey) {
      heldUpgradeRef.current = null;
    }
    setDialog((current) => {
      if (!current || current.ownerKey === ownerKey) return current;
      if (carriesGuestUpgrade(current, ownerKey)) return { ...current, ownerKey };
      return null;
    });
  }, [ownerKey]);
  useLayoutEffect(() => {
    if (!isStaff && !impersonating) return;
    heldUpgradeRef.current = null;
    clearPendingPremiumAction();
    setDialog(null);
  }, [impersonating, isStaff]);
  const upgradeCheckoutApi = useMemo<EmbeddedCheckoutApi>(() => {
    const requestId = upgrade?.requestId;
    return {
      open: (secret, presentation) => {
        if (isStaff) return false;
        if (impersonating) {
          toast.push(STAFF_VIEW_UPGRADE_NOTICE, 'info');
          return false;
        }
        if (entitlements?.meError === true) {
          toast.push('We could not confirm your plan just now. Nothing was charged.', 'bad');
          return false;
        }
        const trimmed = secret.trim();
        if (!trimmed || requestId === undefined || liveOwnerKeyRef.current !== ownerKey) {
          return false;
        }
        setDialog((current) => {
          if (
            current?.ownerKey !== ownerKey ||
            current.kind !== 'upgrade' ||
            current.requestId !== requestId
          ) {
            return current;
          }
          return {
            kind: 'checkout',
            ownerKey,
            clientSecret: trimmed,
            presentation: presentation ?? null,
            returnTo: presentation
              ? {
                  ...current,
                  request: { ...current.request, initialCycle: presentation.interval },
                }
              : current,
            trigger: current.trigger,
          };
        });
        setCheckoutEverOpened(true);
        return true;
      },
      close: () => {
        // A dismissed upgrade is a declined action. Left stored, any later
        // purchase in its 30-minute window (Pro from /pricing) replayed it.
        if (requestId !== undefined && requestId === upgradeSequence.current) {
          clearPendingPremiumAction();
        }
        setDialog((current) =>
          current?.ownerKey === ownerKey &&
          current.kind === 'upgrade' &&
          current.requestId === requestId
            ? null
            : current,
        );
      },
    };
  }, [entitlements?.meError, impersonating, isStaff, ownerKey, toast, upgrade?.requestId]);

  return (
    <EmbeddedCheckoutContext.Provider value={checkoutApi}>
      <PremiumUpgradeContext.Provider value={upgradeApi}>
        {children}
        {upgrade ? (
          <Suspense fallback={<DialogChunkFallback label="Opening Pro options…" />}>
            <EmbeddedCheckoutContext.Provider value={upgradeCheckoutApi}>
              <PremiumUpgradeDialog
                key={upgrade.requestId}
                request={upgrade.request}
                restoreFocusTo={upgrade.trigger}
                onClose={upgradeCheckoutApi.close}
              />
            </EmbeddedCheckoutContext.Provider>
          </Suspense>
        ) : null}
        {checkoutEverOpened ? (
          <Suspense fallback={null}>
            <EmbeddedCheckoutDialog
              clientSecret={checkout?.clientSecret ?? null}
              presentation={checkout?.presentation ?? null}
              {...(checkout?.returnTo ? { onBack: backToUpgrade } : {})}
              restoreFocusTo={checkout?.trigger ?? null}
              onClose={close}
            />
          </Suspense>
        ) : null}
      </PremiumUpgradeContext.Provider>
    </EmbeddedCheckoutContext.Provider>
  );
}
