import { useRef, useState, type ReactNode } from 'react';
import type { BillingOffer, EntitlementKey, FeatureKey, MeterSnapshot } from './types';
import { useEntitlementsContext, useOptionalEntitlements } from './EntitlementsProvider';
import { planPayloadUnread } from './helpers';
import { formatMinorAmount } from './money';
import { useUpgrade } from './hooks';
import { billingAmount, billingButton, billingCard } from './billingStyles';

export function Paywall({
  entitlement,
  title = 'Upgrade to unlock',
  children,
}: {
  entitlement: EntitlementKey | FeatureKey;
  title?: string;
  children?: ReactNode;
}) {
  const { can, minPlan, planName } = useEntitlementsContext();
  const { startPlanCheckout, billingEnabled } = useUpgrade();
  const entitlements = useOptionalEntitlements();
  const planStillUnread = planPayloadUnread(entitlements);
  const billingUnreadable = entitlements?.meError === true;
  if (can(entitlement)) return <>{children}</>;
  const plan = minPlan(entitlement);
  const checkoutHeld = planStillUnread || billingUnreadable;
  return (
    <div style={billingCard} data-testid="paywall">
      <strong>{title}</strong>
      <p style={{ margin: '8px 0 12px', opacity: 0.8 }}>
        Available on {planName(plan)}. Your current plan does not include this feature.
      </p>
      {billingEnabled ? (
        <button
          tabIndex={checkoutHeld ? -1 : 0}
          type="button"
          disabled={checkoutHeld}
          style={billingButton(checkoutHeld, true)}
          onClick={() => {
            if (checkoutHeld) return;
            void startPlanCheckout(plan);
          }}
        >
          Upgrade to {planName(plan)}
        </button>
      ) : null}
      {planStillUnread ? (
        <p role="status">Checking your plan…</p>
      ) : billingUnreadable ? (
        <p>We could not confirm your plan just now. Nothing was charged.</p>
      ) : null}
    </div>
  );
}

export function QuotaBar({ meter, label }: { meter: MeterSnapshot | string; label?: string }) {
  const ctx = useEntitlementsContext();
  const snap = typeof meter === 'string' ? ctx.meter(meter) : meter;
  // Show consumption (snap.used = limit − balance, already computed), not the
  // remaining balance — a "Usage" meter must read as how much has been used.
  const pct = snap.unlimited
    ? 0
    : snap.limit <= 0
      ? 0
      : Math.max(0, Math.min(100, Math.round((snap.used / snap.limit) * 100)));
  const name = label ?? snap.displayName ?? snap.key;
  return (
    <div style={{ minWidth: 0, overflowWrap: 'anywhere' }} data-testid="quota-bar">
      <div style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
        <span style={{ fontSize: 12, color: 'var(--text-2,inherit)' }}>{name}</span>
        <span style={billingAmount}>
          {snap.unknown
            ? 'Usage unavailable'
            : snap.unlimited
              ? 'Unlimited'
              : `${snap.used} / ${snap.limit}`}
        </span>
      </div>
      {!snap.unknown && !snap.unlimited && snap.limit > 0 ? (
        <div
          role="meter"
          aria-label={name}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-valuetext={`${snap.used} of ${snap.limit} used`}
          style={{
            height: 6,
            borderRadius: 999,
            background: 'var(--border,rgba(148,163,184,0.25))',
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: '100%',
              borderRadius: 999,
              background: snap.exhausted ? 'var(--bad,#b91c1c)' : 'var(--accent,#168c5a)',
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

export function AddonPurchase({
  offer,
  quantity = 1,
  onCheckoutEvent,
}: {
  offer: BillingOffer;
  quantity?: number;
  onCheckoutEvent?: (
    offer: BillingOffer,
    quantity: number,
    stage: 'begin_checkout' | 'purchase',
  ) => void;
}) {
  const { startOfferCheckout, addAddon } = useUpgrade();
  const entitlements = useOptionalEntitlements();
  const isStaff = entitlements?.isAdmin === true;
  const billingUnreadable = entitlements?.meError === true;
  const planStillUnread = planPayloadUnread(entitlements);
  const checkoutInFlightRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (isStaff) return null;
  const onBuy = async () => {
    if (checkoutInFlightRef.current) return;
    if (billingUnreadable || planStillUnread) return;
    checkoutInFlightRef.current = true;
    setError(null);
    setBusy(true);
    try {
      if (offer.kind === 'addon_recurring') {
        const ok = await addAddon(offer.id, quantity);
        if (!ok) setError('Could not update this add-on. Try again.');
        else onCheckoutEvent?.(offer, quantity, 'purchase');
        return;
      }
      onCheckoutEvent?.(offer, quantity, 'begin_checkout');
      const ok = await startOfferCheckout(offer.id, quantity);
      if (!ok) setError('Could not start checkout. Try again.');
    } finally {
      checkoutInFlightRef.current = false;
      setBusy(false);
    }
  };
  return (
    <div
      style={{ ...billingCard, display: 'flex', flexDirection: 'column', gap: 10 }}
      data-testid="addon-purchase"
    >
      <div style={{ fontWeight: 600 }}>{offer.title}</div>
      <p style={{ fontSize: 13, opacity: 0.8, margin: 0, flex: 1 }}>{offer.description}</p>
      <div translate="no" style={billingAmount}>
        {formatMinorAmount(offer.price_cents ?? 0, offer.currency)}
        {offer.kind === 'addon_recurring' ? ' / mo' : ''}
      </div>
      <button
        tabIndex={busy || billingUnreadable || planStillUnread ? -1 : 0}
        type="button"
        disabled={busy || billingUnreadable || planStillUnread}
        style={billingButton(busy || billingUnreadable || planStillUnread, true)}
        onClick={() => void onBuy()}
      >
        {busy ? 'Starting…' : offer.kind === 'addon_recurring' ? 'Add to subscription' : 'Buy'}
      </button>
      {planStillUnread ? (
        <p role="status">Checking your plan…</p>
      ) : billingUnreadable ? (
        <p>We could not confirm your plan just now. Nothing was charged.</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : null}
    </div>
  );
}
