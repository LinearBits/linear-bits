import { useCallback, useEffect, useState } from 'react';
import { CoinsIcon, PackageIcon } from 'lucide-react';
import { fetchBillingCatalog } from '@linearbits/shared/api/billingApi';
import { type BillingPlan, type CreditPack } from '@linearbits/shared/billing/types';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { fetchCreditPacksResult } from './billingCatalogApi';
import { cn } from '@admin/lib/cn';
import { formatMoney } from '@admin/lib/format';
import { CopyTextButton } from '@admin/shell/CopyTextButton';
import { recordCardClass, useDetailRows } from '@admin/shell/detail/useDetailRows';
import { RefreshButton } from './BillingWorkbenchControls';

/**
 * Read-only mirror of what the public catalog serves. Editing lives one route
 * away, so the panel says so instead of looking inert.
 */
export function CatalogMirrorPanel() {
  // Billing Catalog has its own grant; a Revenue grant alone cannot open it.
  const canOpenCatalog = useAdminPermission('billing-catalog', 'list');
  return (
    <div className="space-y-2.5">
      {canOpenCatalog ? (
        // Guarded: the Override panel one column over holds unsaved plan edits,
        // and a plain Link would change route without prompting for them.
        <GuardedLink to="/admin/billing-catalog" className={btnCls}>
          Edit in Billing Catalog
        </GuardedLink>
      ) : (
        <p className="text-[11px] text-ink3">
          Plans and offers are edited in Billing Catalog, which needs its own grant.
        </p>
      )}
      <PlansPanel />
      <div className="border-t border-edge pt-2.5">
        <CreditsPanel />
      </div>
    </div>
  );
}

function PlansPanel() {
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const sidebar = useDetailRows({
    rows: plans,
    keyOf: (p) => p.id,
    build: (p) => ({
      icon: PackageIcon,
      title: p.name,
      subtitle: `${formatMoney(p.price_cents, { currency: p.currency || 'usd' })}/${p.interval} · public catalog`,
      badges: p.highlight ? <span className={consoleChrome.badge}>highlighted</span> : undefined,
      body: (
        <>
          <AdminDetailSection
            title="Plan"
            fields={[
              { label: 'Plan ID', value: <span className="font-mono">{p.id}</span> },
              ...(p.description
                ? [{ label: 'Description', value: p.description, wide: true }]
                : []),
              ...(p.trial_days ? [{ label: 'Trial', value: `${p.trial_days} days` }] : []),
            ]}
          />
          <AdminDetailSection
            title="Cycles sold"
            fields={
              p.prices && p.prices.length > 0
                ? p.prices.map((price) => ({
                    label: `${price.interval}${price.price_book && price.price_book !== 'standard' ? ` · ${price.price_book}` : ''}`,
                    value: `${formatMoney(price.price_cents, { currency: price.currency || p.currency || 'usd' })}${price.stripe_configured === false ? ' · checkout not configured' : ''}`,
                  }))
                : [
                    {
                      label: p.interval,
                      value: formatMoney(p.price_cents, { currency: p.currency || 'usd' }),
                    },
                  ]
            }
          />
          <AdminDetailSection
            title="Features"
            fields={[
              {
                label: `${p.features.length} included`,
                value: p.features.length ? p.features.join(', ') : null,
                wide: true,
              },
            ]}
          />
        </>
      ),
      actions: <CopyTextButton label="Copy ID" text={p.id} />,
    }),
  });
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchBillingCatalog();
    setLoading(false);
    if (res) {
      setPlans(res.plans);
      setEnabled(res.enabled);
      setError('');
    } else {
      setPlans([]);
      setError('Could not load plans.');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={consoleChrome.metaLabel}>
          {loading || error ? 'Plans' : `Billing ${enabled ? 'enabled' : 'disabled'}`}
        </p>
        <RefreshButton label="Refresh plans" busy={loading} onClick={() => void load()} />
      </div>
      {loading ? (
        <LoadingLine>Loading plans…</LoadingLine>
      ) : error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : !plans.length ? (
        <p className={consoleChrome.empty}>No plans configured.</p>
      ) : (
        plans.map((p, index) => (
          <div
            key={p.id}
            {...sidebar.cardProps(index)}
            className={cn(
              'rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2.5 py-1.5',
              recordCardClass(sidebar.enabled, sidebar.openKey === p.id),
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 flex-1 break-words text-xs font-bold text-ink">{p.name}</p>
              <p className="shrink-0 text-xs tabular-nums text-ink2">
                {formatMoney(p.price_cents, { currency: p.currency || 'usd' })}/{p.interval}
              </p>
            </div>
            <p className="mt-0.5 text-[11px] text-ink3">{p.description}</p>
            <p className="mt-1 text-[10px] text-ink3">{p.features.join(' · ')}</p>
          </div>
        ))
      )}
    </div>
  );
}

function CreditsPanel() {
  const [packs, setPacks] = useState<CreditPack[]>([]);
  const sidebar = useDetailRows({
    rows: packs,
    keyOf: (p) => p.id,
    build: (p) => ({
      icon: CoinsIcon,
      title: p.title || p.id,
      subtitle: `${formatMoney(p.price_cents, { currency: 'usd' })} · credit pack`,
      body: (
        <AdminDetailSection
          title="Pack"
          fields={[
            { label: 'Pack ID', value: <span className="font-mono">{p.id}</span> },
            { label: 'Price', value: formatMoney(p.price_cents, { currency: 'usd' }) },
            // The packs endpoint does not always report a count.
            { label: 'Credits', value: p.credits ? p.credits.toLocaleString() : null },
          ]}
        />
      ),
      actions: <CopyTextButton label="Copy ID" text={p.id} />,
    }),
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    // Status-carrying on purpose: a failed read used to render as the same
    // "No credit packs configured." an empty catalog does.
    const res = await fetchCreditPacksResult();
    setLoading(false);
    if (res.ok) {
      setPacks(res.data);
      setError('');
    } else {
      setPacks([]);
      // Three outcomes, not two: a 403 is a wall, a 5xx is a broken server, and
      // an empty `data` is a catalog with no packs in it. Collapsing the first
      // into the second sends an operator to look for an outage they cannot find.
      setError(
        res.status === 403
          ? 'Credit packs unavailable: your role may not read them.'
          : res.error || 'Could not load credit packs.',
      );
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={consoleChrome.metaLabel}>Credit packs</p>
        <RefreshButton label="Refresh credit packs" busy={loading} onClick={() => void load()} />
      </div>
      {loading ? (
        <LoadingLine>Loading packs…</LoadingLine>
      ) : error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : !packs.length ? (
        <p className={consoleChrome.empty}>No credit packs configured.</p>
      ) : (
        <ul className="space-y-1.5">
          {packs.map((p, index) => (
            <li
              key={p.id}
              {...sidebar.cardProps(index)}
              className={cn(
                'flex flex-wrap items-center justify-between gap-1 rounded-lg border border-edge px-2 py-1.5 text-xs',
                recordCardClass(sidebar.enabled, sidebar.openKey === p.id),
              )}
            >
              <span className="min-w-0 flex-1 break-words font-semibold text-ink">
                {p.title || p.id}
              </span>
              <span className="shrink-0 tabular-nums text-ink2">
                {/* The packs endpoint prices packs but does not report a credit
                    count, so the count only renders when it is actually sent. */}
                {p.credits ? `${p.credits} credits · ` : ''}
                {formatMoney(p.price_cents, { currency: 'usd' })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
