import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as billingApi from './api';
import { fetchBillingPurchases, removeBillingAddon, type BillingUsageResponse } from './api';
import { ConfirmationModal } from '@linearbits/design/ui/ConfirmationModal';
import { planDisplayName, planPayloadUnread, safeExternalBillingUrl } from './helpers';
import { AddonPurchase, QuotaBar } from './components';
import {
  billingAmount,
  billingBorder,
  billingButton,
  billingCard as sectionStyle,
  billingHeading,
} from './billingStyles';
import { useEntitlementsContext } from './EntitlementsProvider';
import { useUpgrade } from './hooks';
import type { BillingOffer, EntitlementDef } from './types';
import { quotedCsvCell as escapeCsvCell } from '../csv';
import { currencyExponent, formatMinorAmount, minorToMajor } from './money';

function purchaseAmount(row: Record<string, unknown>): number | null {
  const raw = row.amount_cents ?? row.amountCents;
  const value = typeof raw === 'string' && /^-?\d+$/.test(raw.trim()) ? Number(raw) : raw;
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : null;
}

function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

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
  const purchaseRequestRef = useRef(0);
  const [purchaseHistory, setPurchaseHistory] = useState<{
    accountKey: string;
    rows: Array<Record<string, unknown>>;
    loading: boolean;
    error: boolean;
  }>(() => ({ accountKey, rows: [], loading: true, error: false }));
  const purchases = useMemo(
    () => (purchaseHistory.accountKey === accountKey ? purchaseHistory.rows : []),
    [purchaseHistory.accountKey, purchaseHistory.rows, accountKey],
  );
  const loadingPurchases = purchaseHistory.accountKey !== accountKey || purchaseHistory.loading;
  const purchasesError = purchaseHistory.accountKey === accountKey && purchaseHistory.error;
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
  const entitlementsByKey = useMemo(() => {
    const map = new Map<string, EntitlementDef>();
    for (const e of fullCatalog?.entitlements ?? []) map.set(e.key, e);
    return map;
  }, [fullCatalog?.entitlements]);

  const meterKeys = useMemo(() => {
    const keys = Object.keys(me?.limits ?? {});
    if (!includeMeter) return keys;
    return keys.filter((key) => includeMeter(key, entitlementsByKey.get(key)));
  }, [me?.limits, includeMeter, entitlementsByKey]);

  const [ledgerChoice, setSelectedLedgerMeter] = useState<string>(
    surface === 'learn' ? 'sandbox_runs' : 'job_applies',
  );
  const selectedLedgerMeter = meterKeys.includes(ledgerChoice) ? ledgerChoice : meterKeys[0];
  const meterLabel = selectedLedgerMeter
    ? (entitlementsByKey.get(selectedLedgerMeter)?.display_name ?? selectedLedgerMeter)
    : '';
  const [ledgerAttempt, setLedgerAttempt] = useState(0);
  const [expandedLedger, setExpandedLedger] = useState<string | null>(null);
  const hasPlan = Boolean(me);
  // Keyed like purchase history: a failed fetch for another account or meter
  // used to leave the previous ledger (and its CSV export) under the new label.
  const usageKey = `${accountKey}\n${selectedLedgerMeter}\n${surface ?? ''}`;
  const [usage, setUsage] = useState<{ key: string; data: BillingUsageResponse | null }>({
    key: '',
    data: null,
  });
  const usageData = usage.key === usageKey ? usage.data : null;
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [purchaseFilter, setPurchaseFilter] = useState<'all' | 'paid' | 'refunded'>('all');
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

  const loadPurchases = useCallback(() => {
    const request = ++purchaseRequestRef.current;
    setPurchaseHistory({ accountKey, rows: [], loading: true, error: false });
    return fetchBillingPurchases()
      .then((rows) => {
        if (purchaseRequestRef.current === request) {
          setPurchaseHistory({ accountKey, rows, loading: false, error: false });
        }
      })
      .catch(() => {
        if (purchaseRequestRef.current === request) {
          setPurchaseHistory({ accountKey, rows: [], loading: false, error: true });
        }
      });
  }, [accountKey]);

  useEffect(() => {
    setPurchaseFilter('all');
    void loadPurchases();
    return () => {
      purchaseRequestRef.current += 1;
    };
  }, [loadPurchases]);

  useEffect(() => {
    if (!hasPlan) return;
    let loadUsage: typeof billingApi.fetchBillingUsage | undefined;
    try {
      loadUsage = Object.prototype.hasOwnProperty.call(billingApi, 'fetchBillingUsage')
        ? billingApi.fetchBillingUsage
        : undefined;
    } catch {
      loadUsage = undefined;
    }
    if (typeof loadUsage !== 'function') return undefined;
    let alive = true;
    setLoadingLedger(true);
    void loadUsage(selectedLedgerMeter, surface)
      .then((res) => {
        if (alive) setUsage({ key: usageKey, data: res });
      })
      .catch(() => {
        if (alive) setUsage({ key: usageKey, data: null });
      })
      .finally(() => {
        if (alive) setLoadingLedger(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedLedgerMeter, surface, accountKey, usageKey, ledgerAttempt, hasPlan]);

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

  const ledgerUnavailable =
    !usageData || (usageData.ledger_meter && usageData.ledger_meter !== selectedLedgerMeter);
  const ledgerRows = ledgerUnavailable ? [] : (usageData?.ledger ?? []);
  const ledgerExpanded = expandedLedger === usageKey;
  const filteredPurchases = useMemo(() => {
    if (purchaseFilter === 'all') return purchases;
    return purchases.filter((row) => {
      const status = String(row.status ?? '')
        .trim()
        .toLowerCase();
      return purchaseFilter === 'refunded'
        ? ['refunded', 'partially_refunded', 'fully_refunded'].includes(status)
        : ['completed', 'paid', 'succeeded'].includes(status);
    });
  }, [purchases, purchaseFilter]);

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
                  {planDisplayName(shownPlanId, ctx.catalog)}
                </span>
              </p>
              <p style={{ margin: '4px 0 0', fontSize: 12, opacity: 0.75 }}>
                Status: {onTrial ? 'free trial' : subscriptionStatus}
                {periodDate ? ` · ${periodLabel} ${periodDate}` : null}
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

      {usageSummary}

      {meterKeys.length ? (
        <section>
          {usageSummary ? null : (
            <>
              <h3 style={billingHeading}>Usage</h3>
              <div
                style={{
                  display: 'grid',
                  gap: 12,
                  gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 210px),1fr))',
                }}
              >
                {meterKeys.map((key) => {
                  const def = fullCatalog?.entitlements.find((e) => e.key === key);
                  return (
                    <div key={key} style={sectionStyle}>
                      <QuotaBar meter={key} label={def?.display_name ?? key} />
                    </div>
                  );
                })}
              </div>
            </>
          )}

          <section
            aria-label="Usage ledger"
            data-testid="usage-ledger-explorer"
            style={{ ...sectionStyle, marginTop: usageSummary ? 0 : 12 }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 10,
              }}
            >
              <strong style={{ fontSize: 13 }}>Usage ledger history</strong>
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  minWidth: 0,
                }}
              >
                <select
                  aria-label="Select usage meter ledger"
                  value={selectedLedgerMeter}
                  onChange={(e) => setSelectedLedgerMeter(e.target.value)}
                  style={{ ...billingButton(), minWidth: 0, maxWidth: '100%' }}
                >
                  {meterKeys.map((key) => {
                    const def = fullCatalog?.entitlements.find((e) => e.key === key);
                    return (
                      <option key={key} value={key}>
                        Ledger: {def?.display_name ?? key}
                      </option>
                    );
                  })}
                </select>
                {ledgerRows.length > 0 ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() =>
                      downloadCsvFile(
                        `usage-ledger-${selectedLedgerMeter}.csv`,
                        ['Created At', 'Reason', 'Delta', 'Period Ref', 'Ref ID'],
                        ledgerRows.map((row) => [
                          row.created_at ?? row.createdAt ?? '',
                          row.reason ?? '',
                          row.delta ?? '',
                          row.period_ref ?? row.periodRef ?? '',
                          row.ref_id ?? row.refId ?? '',
                        ]),
                      )
                    }
                    style={billingButton()}
                  >
                    Export CSV
                  </button>
                ) : null}
              </div>
            </div>
            {loadingLedger ? (
              <p role="status" style={{ margin: 0, fontSize: 12, opacity: 0.75 }}>
                Loading meter ledger…
              </p>
            ) : ledgerUnavailable ? (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  borderTop: billingBorder,
                  paddingTop: 12,
                }}
              >
                <p role="status" style={{ margin: 0, fontSize: 13 }}>
                  Usage history is unavailable for {meterLabel}.
                </p>
                <button
                  tabIndex={0}
                  type="button"
                  style={billingButton()}
                  onClick={() => setLedgerAttempt((attempt) => attempt + 1)}
                >
                  Retry ledger
                </button>
              </div>
            ) : ledgerRows.length === 0 ? (
              <p style={{ margin: 0, fontSize: 12, opacity: 0.75 }}>
                No ledger activity recorded yet for {meterLabel}.
              </p>
            ) : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
                {ledgerRows.slice(0, ledgerExpanded ? undefined : 15).map((row, i) => {
                  const delta = Number(row.delta ?? 0);
                  const created = String(row.created_at ?? row.createdAt ?? '');
                  return (
                    <li
                      key={String(row.id ?? i)}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: 12,
                        borderBottom: '1px solid rgba(148,163,184,0.16)',
                        paddingBottom: 6,
                      }}
                    >
                      <span>
                        <strong>{String(row.reason ?? 'usage')}</strong>
                        {created ? ` · ${formatDate(created) ?? created}` : ''}
                      </span>
                      <span
                        style={{
                          fontFamily: 'monospace',
                          color: delta > 0 ? 'var(--good,#168c5a)' : 'var(--text-2,inherit)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {!loadingLedger && ledgerRows.length > 15 ? (
              <button
                tabIndex={0}
                type="button"
                style={{ ...billingButton(), marginTop: 10 }}
                aria-expanded={ledgerExpanded}
                onClick={() => setExpandedLedger(ledgerExpanded ? null : usageKey)}
              >
                {ledgerExpanded ? 'Show first 15 entries' : `Show all ${ledgerRows.length} entries`}
              </button>
            ) : null}
          </section>
        </section>
      ) : null}

      {!usageSummary &&
      usageData?.standing_limits &&
      Object.keys(usageData.standing_limits).length > 0 ? (
        <section data-testid="usage-standing-limits">
          <h3 style={billingHeading}>Plan capacities</h3>
          <div
            style={{
              ...sectionStyle,
              display: 'grid',
              gap: 12,
              gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 160px),1fr))',
            }}
          >
            {Object.entries(usageData.standing_limits).map(([key, limit]) => (
              <div key={key}>
                <div style={{ fontSize: 12, opacity: 0.75 }}>
                  {entitlementsByKey.get(key)?.display_name ?? key.replace(/_/g, ' ')}
                </div>
                <div style={{ ...billingAmount, marginTop: 2 }}>
                  {limit < 0 ? 'Unlimited' : limit}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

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

      {billingEnabled && packOffers.length ? (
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

      <section aria-label="Purchase history" style={sectionStyle}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            marginBottom: 8,
          }}
        >
          <h3 style={{ ...billingHeading, margin: 0 }}>Purchase history</h3>
          {purchases.length > 0 ? (
            <div
              role="group"
              aria-label="Purchase filters and export"
              style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}
            >
              {(['all', 'paid', 'refunded'] as const).map((statusFilter) => (
                <button
                  tabIndex={0}
                  key={statusFilter}
                  type="button"
                  aria-pressed={purchaseFilter === statusFilter}
                  onClick={() => setPurchaseFilter(statusFilter)}
                  style={{
                    ...billingButton(),
                    padding: '5px 10px',
                    fontSize: 12,
                    background:
                      purchaseFilter === statusFilter
                        ? 'var(--surface-2,rgba(148,163,184,0.16))'
                        : 'transparent',
                    borderColor:
                      purchaseFilter === statusFilter
                        ? 'var(--border,rgba(148,163,184,0.4))'
                        : 'transparent',
                    fontWeight: purchaseFilter === statusFilter ? 600 : 400,
                  }}
                >
                  {statusFilter === 'all' ? 'All' : statusFilter === 'paid' ? 'Paid' : 'Refunded'}
                </button>
              ))}
              <button
                tabIndex={0}
                type="button"
                data-testid="export-purchases-csv"
                disabled={filteredPurchases.length === 0}
                onClick={() =>
                  downloadCsvFile(
                    'linearbits-purchases.csv',
                    ['Date', 'Offer', 'Amount', 'Currency', 'Status', 'Receipt URL'],
                    filteredPurchases.map((row) => {
                      const offerId = String(row.offer_id ?? row.offerId ?? '');
                      const offer = offersById.get(offerId);
                      const cents = purchaseAmount(row);
                      const currency = String(row.currency || row.currencyCode || 'usd');
                      return [
                        row.created_at ?? row.createdAt ?? '',
                        offer?.title ?? (offerId || 'Purchase'),
                        cents === null
                          ? ''
                          : minorToMajor(cents, currency).toFixed(currencyExponent(currency)),
                        currency.toUpperCase(),
                        row.status ?? '',
                        row.receipt_url ?? row.receiptUrl ?? row.hosted_invoice_url ?? '',
                      ];
                    }),
                  )
                }
                style={billingButton(filteredPurchases.length === 0)}
              >
                Export CSV
              </button>
            </div>
          ) : null}
        </div>
        {loadingPurchases ? (
          <p role="status" style={{ margin: 0, fontSize: 13, opacity: 0.75 }}>
            Loading purchases…
          </p>
        ) : purchasesError ? (
          <p role="alert" style={{ opacity: 0.85 }}>
            Couldn’t load purchase history.{' '}
            <button
              tabIndex={0}
              type="button"
              style={billingButton()}
              onClick={() => void loadPurchases()}
            >
              Try again
            </button>
          </p>
        ) : filteredPurchases.length === 0 ? (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 10,
              paddingTop: 12,
              borderTop: billingBorder,
            }}
          >
            <p role="status" style={{ margin: 0, fontSize: 13, color: 'var(--text-2,inherit)' }}>
              {purchases.length === 0 ? 'No purchases yet.' : `No ${purchaseFilter} purchases.`}
            </p>
            {purchases.length > 0 ? (
              <button
                tabIndex={0}
                type="button"
                style={billingButton()}
                onClick={() => setPurchaseFilter('all')}
              >
                Show all purchases
              </button>
            ) : null}
          </div>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {filteredPurchases.map((row, i) => {
              const offerId = String(row.offer_id ?? row.offerId ?? '');
              const offer = offersById.get(offerId);
              const cents = purchaseAmount(row);
              // `||` (not `??`) so an empty-string / falsy currency still falls
              // back — an unknown code would throw RangeError in Intl.NumberFormat.
              const currency = String(row.currency || row.currencyCode || 'usd');
              const created = String(row.created_at ?? row.createdAt ?? '');
              const receiptUrl = safeExternalBillingUrl(
                row.receipt_url ?? row.receiptUrl ?? row.hosted_invoice_url ?? '',
              );
              return (
                <li
                  key={String(row.id ?? i)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                    padding: '12px 0',
                    borderTop: billingBorder,
                  }}
                >
                  <div style={{ flex: '1 1 12rem', minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>
                      {offer?.title ?? (offerId || 'Purchase')}
                    </div>
                    <div
                      style={{
                        marginTop: 5,
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                        fontSize: 12,
                      }}
                    >
                      <span
                        style={{
                          border: billingBorder,
                          borderRadius: 5,
                          padding: '2px 6px',
                          color: 'var(--text-2,inherit)',
                        }}
                      >
                        {String(row.status ?? 'unknown')}
                      </span>
                      {created ? (
                        <span style={{ color: 'var(--text-2,inherit)' }}>
                          {formatDate(created) ?? created}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                    <span
                      translate="no"
                      style={{ fontWeight: 500, fontSize: 14, fontVariantNumeric: 'tabular-nums' }}
                    >
                      {cents === null ? 'Amount unavailable' : formatMinorAmount(cents, currency)}
                    </span>
                    {receiptUrl ? (
                      <a
                        style={{
                          ...billingButton(),
                          boxSizing: 'border-box',
                          textDecoration: 'none',
                        }}
                        href={receiptUrl}
                        aria-label={`Receipt for ${offer?.title || offerId || 'purchase'}${created ? ' on ' + (formatDate(created) ?? created) : ''}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Receipt
                      </a>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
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
