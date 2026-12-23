import { useState } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { AlertTriangleIcon } from 'lucide-react';
import { effectivePlanId, planHeldDuringOutage } from '@/platform';
import { useAuthOptional } from '@/platform/session/authContext';
import { scrollToBillingAnchor } from '@/lib/navigation/scrollToBillingAnchor';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { useWorkspaceNavigation } from '@/store/workspace';
import { billingProblemMessage, refundedPeriodEnd } from './billingStatus';

/**
 * Payment problems used to live only inside the profile billing section, so a
 * learner whose card failed kept using the app until the period ended and the
 * plan dropped. This row is the same sentence, in the chrome, with a way to
 * the portal.
 */
export function BillingProblemBanner() {
  const { subscriptionStatus, effectivePlanId: billedPlan } = useEntitlements();
  const shared = useOptionalEntitlements();
  const profile = useAuthOptional()?.profile;
  const staff = useStaffAccess();
  const { enterProfile } = useWorkspaceNavigation();
  const [checking, setChecking] = useState(false);
  const planUnconfirmed = shared?.meError === true;
  const planStillUnread = planPayloadUnread(shared);
  // A failed or still-missing billing read reports status "none", which hides a
  // card failure the profile already knows about. The chrome is the place that
  // warning has to stay.
  const profilePlan = effectivePlanId(
    profile?.plan_id,
    profile?.subscription_status,
    profile?.current_period_end,
  );
  const billingUnread = planUnconfirmed || planStillUnread;
  const heldPlan = planHeldDuringOutage(billingUnread, billedPlan, profilePlan);
  // 'none' is a real status, so it must not hide a card failure still on the
  // last billing payload. The profile status is only the fallback when that
  // payload fail-closed to Free or has not arrived.
  const status =
    billingUnread && (billedPlan === 'free' || billedPlan == null)
      ? profile?.subscription_status || subscriptionStatus
      : subscriptionStatus;
  const accessStillOpen = heldPlan !== 'free';
  // A refunded period reads past_due too; it is not a failed card.
  const refundEnd = refundedPeriodEnd(shared?.me);
  const refund = refundEnd
    ? {
        periodEnd: refundEnd,
        cancelled: shared?.me?.cancel_at_period_end === true || Boolean(shared?.me?.cancel_at),
      }
    : null;
  const message = billingProblemMessage(status, accessStillOpen, refund);
  if (staff) return null;
  // Withheld on purpose while an admin views as this account: not an outage.
  if (shared?.meHidden) return null;
  // The API refuses every signed-in read, billing included, until the address is
  // confirmed, and the activation banner already says so. "Could not load your
  // plan" on a minutes-old account reads like an outage.
  const awaitingActivation = Boolean(profile?.email?.trim() && !profile.email_verified_at);
  if (!message && planUnconfirmed && !awaitingActivation) {
    return (
      <div
        role="status"
        data-testid="billing-plan-unconfirmed"
        className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-edge/80 bg-[var(--surface-glass,var(--panel))] px-4 py-1.5 text-center text-sm text-ink2 [-webkit-backdrop-filter:blur(12px)] backdrop-blur-md"
      >
        <span className="min-w-0">
          We could not load your plan just now. A subscription you already have stays open. Check
          again if something still looks locked.
        </span>
        <button
          tabIndex={checking ? -1 : 0}
          type="button"
          className="font-semibold text-ink underline transition hover:text-accent active:scale-95 disabled:opacity-60 touch-manipulation"
          disabled={checking}
          onClick={() => {
            const refresh = shared?.refresh;
            if (!refresh) return;
            setChecking(true);
            void Promise.resolve(refresh()).finally(() => setChecking(false));
          }}
        >
          {checking ? 'Checking…' : 'Check again'}
        </button>
      </div>
    );
  }
  if (!message) return null;

  return (
    <div
      role="alert"
      data-testid="billing-problem-banner"
      className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-warn/40 bg-warn/10 px-4 py-1.5 text-center text-sm text-warn [-webkit-backdrop-filter:blur(12px)] backdrop-blur-md"
    >
      <AlertTriangleIcon className="h-4 w-4 shrink-0 text-warn" aria-hidden />
      <span className="min-w-0">{message}</span>
      <button
        tabIndex={0}
        type="button"
        className="font-semibold underline transition hover:text-ink active:scale-95 touch-manipulation"
        onClick={() => {
          enterProfile();
          scrollToBillingAnchor();
        }}
      >
        Manage billing
      </button>
    </div>
  );
}
