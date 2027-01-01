import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { removeBillingAddon } from './api';
import { BillingPurchaseHistory } from './BillingPurchaseHistory';
import { BillingUsageMeters } from './BillingUsageMeters';
import { formatBillingDate as formatDate } from './billingHistoryDisplay';
import { ConfirmationModal } from '@linearbits/design/ui/ConfirmationModal';
import { planDisplayName, planPayloadUnread } from './helpers';
import { AddonPurchase } from './components';
import {
  billingBorder,
  billingButton,
  billingCard as sectionStyle,
  billingHeading,
} from './billingStyles';
import { useEntitlementsContext } from './EntitlementsProvider';
import { useUpgrade } from './hooks';
import type { BillingOffer, EntitlementDef } from './types';

/** Default pack shelf for the Jobs product (apply credits / apply add-ons). */
function isDefaultJobPackOffer(offer: BillingOffer): boolean {
  return (
    (offer.kind === 'addon_recurring' || offer.kind === 'pack_one_time') &&
    (offer.grant_key === 'job_applies' ||
      offer.id.includes('applies') ||
      offer.id.startsWith('pack_'))
  );
}

export type BillingUsagePageProps = {
  onBack?: () => void;
  /** Hide the built-in heading when a host (e.g. the profile shell) already shows one. */
  hideHeading?: boolean;
  /**
   * Product surfaces share one catalog. Hosts (Learn vs Job) pass a predicate
   * so only their meters appear. Default: show every limit key.
   */
  includeMeter?: (key: string, def?: EntitlementDef) => boolean;
  /**
   * Packs / recurring add-ons listed for purchase. Default: job-apply packs
   * (Jobs usage page). Learn passes a non-job filter instead.
   */
  includePackOffer?: (offer: BillingOffer) => boolean;
  /**
   * Already-subscribed add-ons to list. Default: show all. Learn hides
   * job/resume add-ons that may still appear on a shared account.
   */
  includeAddonOffer?: (offer: BillingOffer) => boolean;
  /** Heading above purchasable packs. Default matches the Jobs shelf. */
  packsSectionTitle?: string;
  /** The host's own allowance panels, shown in place of the meter cards and plan capacities. */
  usageSummary?: ReactNode;
  /** Product surface for scoped usage & ledger queries ('learn' or 'jobs'). */
  surface?: 'learn' | 'jobs';
  /** Optional analytics callback for pack/add-on checkout & purchase steps. */
  onOfferCheckoutEvent?: (
    offer: BillingOffer,
    quantity: number,
    stage: 'begin_checkout' | 'purchase',
  ) => void;
  /**
   * Plan to show when `/api/billing/me` failed. The context plan fail-closes
   * to Free so access stays shut; this page would otherwise tell a subscriber
   * they are on Free.
   */
  fallbackPlan?: {
    planId: string;
    status?: string | null;
    periodEnd?: string | null;
  };
};

/** Signed-in billing dashboard: plan, meters, add-ons, purchases, credit packs. */
export function BillingUsagePage({
  onBack,
  hideHeading = false,
  includeMeter,
  includePackOffer = isDefaultJobPackOffer,
  includeAddonOffer,
  packsSectionTitle = 'Buy more applies',
  usageSummary,
  surface,
  onOfferCheckoutEvent,
  fallbackPlan,
}: BillingUsagePageProps) {
  const ctx = useEntitlementsContext();
  const accountKey = ctx.accountKey;
  const { openPortal, billingEnabled } = useUpgrade();
  const audienceRef = useRef({ key: accountKey });
  if (audienceRef.current.key !== accountKey) audienceRef.current = { key: accountKey };
  const audience = audienceRef.current;
  const [portalBusyFor, setPortalBusyFor] = useState<typeof audience | null>(null);
  const [addonRemoval, setAddonRemoval] = useState<{
    readonly audience: typeof audience;
    readonly offerId: string;
  } | null>(null);
  const addonToRemove = addonRemoval?.audience === audience ? addonRemoval.offerId : null;
  const [removingAddonFor, setRemovingAddonFor] = useState<typeof audience | null>(null);
  const [actionError, setActionError] = useState<{
    audience: typeof audience;
    message: string;
  } | null>(null);
  const { ensureCatalog, refresh, me, fullCatalog, meError, loading } = ctx;
  const portalBusy = portalBusyFor === audience;
  const removingCurrent = removingAddonFor === audience;
  const error = actionError?.audience === audience ? actionError.message : null;

  // The first paint has no payload and fail-closes to Free. A host that already
  // knows the account plan passes it so this page does not rename a subscriber.
  const holdPlan = Boolean((meError || planPayloadUnread(ctx)) && fallbackPlan);
  const subscriptionStatus =
    holdPlan && fallbackPlan?.status
      ? fallbackPlan.status
      : ctx.subscriptionStatus || me?.subscription_status || 'none';
  const shownPlanId = holdPlan && fallbackPlan ? fallbackPlan.planId : ctx.effectivePlanId;
  const shownPeriodEnd = me?.current_period_end ?? (holdPlan ? fallbackPlan?.periodEnd : undefined);
  // A trial subscriber has not renewed anything yet — "Renews <date>" would
  // mislabel the day their card is first charged.
  const onTrial = subscriptionStatus === 'trialing';
  const scheduledEnd = Boolean(me?.cancel_at || me?.cancel_at_period_end);
  const periodDate = formatDate(me?.cancel_at) ?? formatDate(shownPeriodEnd);
  const periodLabel = scheduledEnd
    ? 'Access ends'
    : onTrial
      ? 'First charge'
      : subscriptionStatus === 'active'
        ? 'Renews'
        : 'Period ends';

  // Depend on stable callbacks only — `ctx` is a new object whenever `loading`
  // flips inside refresh(), which would otherwise storm the billing catalog.
  useEffect(() => {
    ensureCatalog();
    void refresh();
  }, [ensureCatalog, refresh]);

  const offersById = useMemo(() => {
    const map = new Map<string, BillingOffer>();
    for (const o of fullCatalog?.offers ?? []) map.set(o.id, o);
    return map;
  }, [fullCatalog?.offers]);

  const packOffers = useMemo(
    () =>
      (fullCatalog?.offers ?? []).filter(
        (o) => o.visible !== false && o.active !== false && includePackOffer(o),
      ),
    [fullCatalog?.offers, includePackOffer],
  );

  const visibleAddons = useMemo(() => {
    const addons = me?.addons ?? [];
    if (!includeAddonOffer) return addons;
    return addons.filter((addon) => {
      const offer = offersById.get(addon.offer_id);
      // Unknown catalog rows stay visible so a stale offer id is still removable.
      if (!offer) return true;
      return includeAddonOffer(offer);
    });
  }, [me?.addons, offersById, includeAddonOffer]);

  const handlePortal = useCallback(async () => {
    setActionError(null);
    setPortalBusyFor(audience);
    const ok = await openPortal();
    if (audienceRef.current !== audience) return;
    setPortalBusyFor(null);
    if (!ok) setActionError({ audience, message: 'Could not open the Stripe billing portal.' });
  }, [audience, openPortal]);

  const handleRemoveAddon = useCallback(
    async (offerId: string) => {
      if (meError) {
        setActionError({
          audience,
          message: 'Billing could not be read just now. Nothing was changed.',
        });
        return;
      }
      setActionError(null);
      setRemovingAddonFor(audience);
      // The call resolves to a result object, which is always truthy: testing
      // the object itself reported every failed cancellation as a success.
      const res = await removeBillingAddon(offerId);
      if (audienceRef.current !== audience) return;
      setRemovingAddonFor(null);
      if (!res.ok) {
        setActionError({ audience, message: res.error || 'Could not remove add-on.' });
        return;
      }
      await refresh();
    },
    [audience, meError, refresh],
  );

  return (
    <div
      data-surface="billing-usage"
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0,1fr)',
        gap: 20,
        overflowWrap: 'anywhere',
      }}
    >
      {!hideHeading || onBack ? (
        <div
          style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}
        >
          {!hideHeading ? (
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Billing &amp; usage</h2>
              <p style={{ margin: '4px 0 0', opacity: 0.75, fontSize: 14 }}>
                Plan, meters, add-ons, and purchase history.
              </p>
            </div>
          ) : (
            <div />
          )}
          {onBack ? (
            <button tabIndex={0} type="button" style={billingButton()} onClick={onBack}>
              Back to profile
            </button>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" style={{ margin: 0, color: '#ef4444', fontWeight: 500 }}>
          {error}
        </p>
      ) : null}

      {meError ? (
        <div
          role="alert"
          style={{
            ...sectionStyle,
            borderColor: 'rgba(239,68,68,0.5)',
            background: 'rgba(239,68,68,0.08)',
          }}
        >
          <p style={{ margin: 0, fontWeight: 600 }}>Couldn’t load your billing details</p>
          <p style={{ margin: '4px 0 8px', fontSize: 13, opacity: 0.85 }}>
            Your plan and usage may be out of date. Please try again.
          </p>
          <button tabIndex={0} type="button" style={billingButton()} onClick={() => void refresh()}>
            Try again
          </button>
        </div>
      ) : null}

      <section style={sectionStyle} aria-label="Subscription details">
        {loading && !me && !meError && !holdPlan ? (
          <p role="status" style={{ margin: 0, opacity: 0.75 }}>
            Loading your plan…
          </p>
        ) : (
          <div
            style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}
          >
            <div>
              <p style={{ margin: 0, fontWeight: 600 }}>
                Current plan:{' '}
                <span
                  style={{
                    display: 'inline-block',
                    fontSize: 13,
                    border: billingBorder,
                    padding: '2px 8px',
                    borderRadius: 6,
                    background: 'var(--surface-2,transparent)',
                  }}
                >
                  {ctx.isAdmin ? 'Admin access' : planDisplayName(shownPlanId, ctx.catalog)}
                </span>
              </p>
              <p style={{ margin: '4px 0 0', fontSize: 12, opacity: 0.75 }}>
                {ctx.isAdmin ? (
                  'Full platform staff access · No subscription required'
                ) : (
                  <>
                    Status: {onTrial ? 'free trial' : subscriptionStatus}
                    {periodDate ? ` · ${periodLabel} ${periodDate}` : null}
                  </>
                )}
              </p>
            </div>
            {me?.portal_available ? (
              <button
                tabIndex={portalBusy || !billingEnabled ? -1 : 0}
                type="button"
                disabled={portalBusy || !billingEnabled}
                style={billingButton(portalBusy || !billingEnabled)}
                onClick={() => void handlePortal()}
              >
                {portalBusy ? 'Opening…' : 'Stripe portal'}
              </button>
            ) : null}
          </div>
        )}
      </section>

      <BillingUsageMeters
        includeMeter={includeMeter}
        surface={surface}
        usageSummary={usageSummary}
      />

      {visibleAddons.length ? (
        <section>
          <h3 style={billingHeading}>Add-ons</h3>
          <ul style={{ ...sectionStyle, listStyle: 'none', margin: 0, padding: 0 }}>
            {visibleAddons.map((addon) => {
              const offer = offersById.get(addon.offer_id);
              return (
                <li
                  key={addon.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '12px 14px',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    borderBottom: '1px solid rgba(148,163,184,0.2)',
                  }}
                >
                  <span>
                    {offer?.title ?? addon.offer_id} ×{addon.quantity}
                  </span>
                  <button
                    tabIndex={removingCurrent ? -1 : 0}
                    type="button"
                    disabled={removingCurrent}
                    style={billingButton(removingCurrent)}
                    onClick={() => setAddonRemoval({ audience, offerId: addon.offer_id })}
                  >
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {billingEnabled && !ctx.isAdmin && packOffers.length ? (
        <section>
          <h3 style={billingHeading}>{packsSectionTitle}</h3>
          <div
            style={{
              display: 'grid',
              gap: 12,
              gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 210px),1fr))',
            }}
          >
            {packOffers.map((offer) => (
              <AddonPurchase
                key={offer.id}
                offer={offer}
                {...(onOfferCheckoutEvent ? { onCheckoutEvent: onOfferCheckoutEvent } : {})}
              />
            ))}
          </div>
        </section>
      ) : null}

      <BillingPurchaseHistory key={accountKey} offersById={offersById} />
      <ConfirmationModal
        open={addonToRemove !== null}
        variant="destructive"
        title="Remove add-on?"
        description="It is removed from your subscription."
        confirmLabel="Remove add-on"
        cancelLabel="Keep it"
        onCancel={() => setAddonRemoval(null)}
        onConfirm={() => {
          if (addonToRemove) void handleRemoveAddon(addonToRemove);
          setAddonRemoval(null);
        }}
      />
    </div>
  );
}
