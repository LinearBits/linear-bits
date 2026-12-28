import { LockIcon, LogInIcon, SparklesIcon } from 'lucide-react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { FEATURE_LABELS, planDisplayName, type FeatureKey } from '@/platform';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { scrollToBillingAnchor } from '@/lib/navigation/scrollToBillingAnchor';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useProFeatureLink } from '@/hooks/useProFeatureLink';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { SessionExpiredNotice } from '@/surfaces/commerce/billing/checkout/SessionExpiredNotice';
import { useSessionIntegrity } from '@/surfaces/commerce/billing/checkout/sessionIntegrity';
import { useWorkspaceNavigation } from '@/store/workspace';
import { cn } from '@/lib/utils/cn';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { TokenUnlockButton } from '@/surfaces/learning/learn/tokens/TokenUnlockButton';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { refreshTokens } from '@/store/billing/tokensStore';
import type { PremiumActionIntent } from '@/store/billing/premiumActionIntent';
import { nextAllowanceOn, tokenCount, useUnlockOffer, type UnlockTarget } from './unlockOutcome';

/**
 * Compact in-place upsell for feature-level gates (video popover, debug mode)
 * where the full-bleed ProductPlanGate would swallow the surface.
 *
 * Pass `token` wherever the surface has something a token would actually buy —
 * then the spend becomes the button and the subscription drops to a quiet line
 * under it, because nobody holding the price should be sold a plan instead.
 * Without it this stays what it was: the plan pitch, for features an allowance
 * cannot open. Guests still get the free step first — an account — not a
 * checkout. Signed-in users go to profile #billing.
 */
export function PremiumFeatureUpsell({
  feature,
  title,
  lede,
  className,
  intent,
  compact = false,
  token,
  onFollowDetails,
  tokenLabel = 'this',
}: {
  feature: FeatureKey;
  onFollowDetails?: (() => void) | undefined;
  title: string;
  lede: string;
  className?: string;
  intent?: PremiumActionIntent;
  compact?: boolean;
  /** What a token would buy here, when anything would. */
  token?: UnlockTarget;
  /** What the spend button says it buys, e.g. "this problem". */
  tokenLabel?: string;
}) {
  const { enterProfile } = useWorkspaceNavigation();
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const { minPlan, catalog } = useEntitlements();
  const auth = useAuthOptional();
  const { sessionExpired } = useSessionIntegrity();
  // `/api/billing/me` failed: `allowed` fell back to the auth profile, which is
  // right for an ordinary subscriber but blanks a comped / grandfathered plan.
  const runtime = useAppRuntime();
  const entitlements = useOptionalEntitlements();
  const entitlementsUnavailable = !!entitlements?.meError;
  const signedIn = !!auth?.profile && !auth.isAnonymous;
  const planStillUnread = planPayloadUnread(entitlements) && signedIn;
  const planName = planDisplayName(minPlan(feature), catalog);
  const offer = useUnlockOffer(token ?? null);
  const staff = useStaffAccess();
  const detailsLink = useProFeatureLink(feature, onFollowDetails);
  const guest = offer.ask === 'sign-in';
  const spendable = offer.outcome === 'token' && offer.target && offer.cost !== null;
  // Priced here, and the wallet is KNOWN not to cover it. Without this the
  // "You have N left" sentence simply vanished at the bottom of the wallet and
  // the viewer met a bare plan pitch — no diagnosis, no refill date — for a
  // thing they had been buying with tokens the week before. `walletKnown` for
  // the same reason as CatalogItemGate: a balance still loading reads as 0.
  const walletShort =
    !guest &&
    !spendable &&
    offer.walletKnown &&
    !offer.unlimited &&
    offer.cost !== null &&
    offer.cost > 0 &&
    offer.balance < offer.cost;
  const refillOn = nextAllowanceOn(offer.periodEnd);
  const shortNote =
    walletShort && offer.cost !== null
      ? offer.balance > 0 && offer.cost > offer.balance
        ? ` ${tokenCount(offer.balance)} left cannot cover the ${tokenCount(offer.cost)} it costs${
            refillOn ? ` until ${refillOn}` : ''
          }.`
        : ` It costs ${tokenCount(offer.cost)} and you have ${tokenCount(offer.balance)} left${
            refillOn ? ` until ${refillOn}` : ''
          }.`
      : '';

  // A lapsed subscriber's gate must say "sign back in", not pitch them the
  // plan they already pay for — same branching CatalogItemGate uses. The same
  // goes for a viewer whose entitlements simply failed to load: we do not know
  // what they hold, so we must not assert they hold nothing.
  if (sessionExpired || entitlementsUnavailable) {
    return <SessionExpiredNotice {...(className != null ? { className } : {})} />;
  }
  if (staff) return null;
  if (planStillUnread) {
    return (
      <p
        role="status"
        data-testid={`premium-feature-upsell-${feature}-plan`}
        className={cn('text-[length:var(--fs-xs)] text-ink3', className)}
      >
        Checking your plan…
      </p>
    );
  }
  // A balance still on its way reads as zero, which is the same shape as an
  // empty wallet. Pitching Pro in that window sells a subscription to someone
  // who may already be able to spend a token.
  if (offer.walletPending) {
    return (
      <p
        role="status"
        data-testid={`premium-feature-upsell-${feature}-pending`}
        className={cn('text-[length:var(--fs-xs)] text-ink3', className)}
      >
        Checking your tokens…
      </p>
    );
  }
  // An outage is not an empty allowance. A token-priced surface must not sell
  // Pro for a balance it could not read; a feature no token buys still can.
  if (token && offer.signedIn && !offer.walletKnown) {
    return (
      <div
        role="status"
        data-testid={`premium-feature-upsell-${feature}-unread`}
        className={cn(
          'flex flex-col items-start gap-2 text-[length:var(--fs-xs)] text-ink3',
          className,
        )}
      >
        <p>Your token balance could not be read just now. Nothing was spent.</p>
        <button
          tabIndex={0}
          type="button"
          className="rounded-lg border border-edge px-2.5 py-1 text-[length:var(--fs-xs)] font-semibold text-ink"
          onClick={() => void refreshTokens(undefined, runtime)}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'premium-feature-upsell flex flex-col items-start gap-2',
        !compact && 'rounded-xl border border-edge bg-panel2/70 px-3.5 py-3',
        className,
      )}
      data-testid={`premium-feature-upsell-${feature}`}
    >
      {!compact && (
        <>
          <p className="flex items-center gap-1.5 text-[length:var(--fs-sm)] font-semibold text-ink">
            <LockIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden />
            {spendable && offer.cost !== null ? `${title} — ${tokenCount(offer.cost)}` : title}
          </p>
          <p className="text-[length:var(--fs-xs)] text-ink3">
            {spendable
              ? `${lede} You have ${tokenCount(offer.balance)} left.`
              : `${lede}${shortNote}`}
          </p>
        </>
      )}
      {spendable && offer.target ? (
        <TokenUnlockButton
          action={offer.target.action}
          targetKind={offer.target.targetKind}
          targetId={offer.target.targetId}
          label={tokenLabel}
          {...(compact ? { compact: true } : {})}
        />
      ) : null}
      <button
        tabIndex={0}
        type="button"
        aria-label={
          guest
            ? 'Sign in free'
            : spendable
              ? `Go unlimited with ${planName}`
              : `Unlock ${FEATURE_LABELS[feature]} with ${planName}`
        }
        onClick={() => {
          if (guest) {
            openAuthDialog({ tab: 'signup', source: `feature:${feature}` });
            return;
          }
          if (premiumUpgrade) {
            premiumUpgrade.open({
              source: `feature:${feature}`,
              planId: minPlan(feature),
              eyebrow: `${planName} plan`,
              title,
              lede: `${lede}${shortNote}`,
              featureLabel: FEATURE_LABELS[feature],
              ...(intent ? { intent } : {}),
            });
            return;
          }
          if (!signedIn) {
            openAuthDialog({ tab: 'signup', source: `feature:${feature}` });
            return;
          }
          enterProfile();
          scrollToBillingAnchor();
        }}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[length:var(--fs-xs)] font-semibold transition',
          spendable
            ? 'border border-edge text-ink2 hover:bg-panel2 hover:text-ink'
            : 'bg-accent text-[var(--accent-contrast)] hover:opacity-90',
        )}
      >
        {guest ? (
          <LogInIcon className="h-3.5 w-3.5" aria-hidden />
        ) : spendable ? null : (
          <SparklesIcon className="h-3.5 w-3.5" aria-hidden />
        )}
        {guest
          ? 'Sign in free'
          : spendable
            ? `Go unlimited with ${planName}`
            : compact
              ? `Unlock with ${planName}`
              : `Unlock ${FEATURE_LABELS[feature]} with ${planName}`}
      </button>
      {!compact && detailsLink ? (
        <a
          {...detailsLink}
          className="inline-flex items-center rounded-sm text-xs font-medium text-accent-text underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11"
        >
          See how it works
        </a>
      ) : null}
    </div>
  );
}
