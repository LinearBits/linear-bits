import { useCallback, useEffect, useState } from 'react';
import { PackageIcon } from 'lucide-react';
import { fetchBillingCatalog } from '@linearbits/shared/api/billingApi';
import { type BillingPlan } from '@linearbits/shared/billing/types';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { useAdminPermission } from '@admin/shell/useAdminPermission';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { cn } from '@linearbits/shared/ui/cn';
import { formatMoney } from '@admin/lib/format';
import { CopyTextButton } from '@admin/shell/CopyTextButton';
import { recordCardClass, useDetailRows } from '@admin/shell/detail/useDetailRows';
import { RefreshButton } from './BillingWorkbenchControls';

function formatFeatureLabel(key: string): string {
  const words = key.replace(/[_-]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : key;
}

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
                value: p.features.length ? p.features.map(formatFeatureLabel).join(', ') : null,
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
            <p className="mt-0.5 text-xs text-ink3">{p.description}</p>
            <p className="mt-1 text-xs text-ink3">
              {p.features.map(formatFeatureLabel).join(' · ')}
            </p>
          </div>
        ))
      )}
    </div>
  );
}
