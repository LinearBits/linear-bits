import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Building2Icon, CircleDollarSignIcon, FilePlus2Icon, RefreshCwIcon } from 'lucide-react';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { AdminJsonDisclosure } from '@admin/shell/InfoPopover';
import {
  AdminConsoleCanvas,
  consoleChrome,
  type AdminChannelDef,
  type AdminLayoutPreset,
} from '@admin/shell/console';
import { btnCls, ErrorRetry, Field, inputCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime } from '@admin/lib/format';
import { useLatestRequest } from '@admin/lib/latestRequest';
import {
  fetchCompanies,
  fetchSeatPricing,
  type StaffCompany,
  type StaffPricing,
} from './companiesApi';
import { CompanyOwnerForm } from './CompanyOwnerForm';
import { AddInvoicedCompany, EditInvoicedCompany } from './InvoicedCompanyForm';
import { SeatPricePanel } from './SeatPricePanel';
import { money } from './seatPriceDraft';

const CHANNELS: AdminChannelDef[] = [
  {
    kind: 'companies',
    label: 'Companies',
    icon: Building2Icon,
    accent: '#60a5fa',
    weight: 1.3,
    fill: true,
  },
  {
    kind: 'prices',
    label: 'Seat prices',
    icon: CircleDollarSignIcon,
    accent: '#34d399',
    weight: 1,
  },
  {
    kind: 'invoice',
    label: 'Billed by invoice',
    icon: FilePlus2Icon,
    accent: '#f97316',
    weight: 0.8,
  },
];

const PRESETS: AdminLayoutPreset[] = [
  {
    id: 'companies',
    label: 'Companies',
    columns: [
      { kinds: ['companies'], weight: 0.62 },
      { kinds: ['prices', 'invoice'], weight: 0.38 },
    ],
    info: {
      summary: 'Every company plan beside what new companies pay for a seat.',
      points: [
        'A company pays per person until the price stops rising; after that it adds people for free.',
        'Everyone with a seat has Pro while the company pays, and loses it when the plan ends.',
        'A new price applies to new companies only.',
      ],
      note: 'Owner only. Price and invoice changes are written to the audit log.',
    },
  },
  {
    id: 'pricing',
    label: 'Pricing',
    columns: [
      { kinds: ['prices'], weight: 0.5 },
      { kinds: ['invoice', 'companies'], weight: 0.5 },
    ],
    info: {
      summary: 'Seat prices first, for setting or changing what companies pay.',
      points: [
        'Putting a price on sale creates the matching Stripe price.',
        'Taking both prices off sale turns the Enterprise page into a contact page.',
      ],
    },
  },
];

const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };

function day(iso: string | null): string {
  return iso ? formatDateTime(iso, DATE) : '—';
}

function statusOf(company: StaffCompany): { label: string; tone: string } {
  if (['none', 'incomplete', 'incomplete_expired'].includes(company.status)) {
    return { label: 'Not paid yet', tone: 'border-edge text-ink3' };
  }
  if (company.status === 'past_due' || company.status === 'unpaid') {
    return { label: 'Payment failed', tone: 'border-edge text-warn' };
  }
  if (!company.active) {
    return company.billing_mode === 'stripe' &&
      ['active', 'trialing', 'paused'].includes(company.status)
      ? { label: 'Paused', tone: 'border-edge text-warn' }
      : { label: 'Ended', tone: 'border-edge text-ink3' };
  }
  return company.cancel_at_period_end && company.billing_mode === 'stripe'
    ? { label: 'Ending', tone: 'border-edge text-warn' }
    : { label: 'Active', tone: 'border-edge text-good' };
}

function seatsOf(company: StaffCompany): string {
  return company.unlimited
    ? `${company.seats_used.toLocaleString()}, no limit`
    : `${company.seats_used.toLocaleString()} of ${company.seats.toLocaleString()}`;
}

const COLUMNS: AdminColumn<StaffCompany>[] = [
  {
    id: 'company',
    header: 'Company',
    cell: (company) => (
      <div className="max-w-[18rem]">
        <span className="block truncate font-semibold text-ink" title={company.name}>
          {company.name}
        </span>
        <span className="block truncate text-[10px] text-ink3" title={company.owner_email}>
          {company.has_owner
            ? company.owner_email
            : company.owner_email
              ? `${company.owner_email} (invited)`
              : 'No owner'}
        </span>
      </div>
    ),
  },
  {
    id: 'status',
    header: 'Status',
    cell: (company) => {
      const status = statusOf(company);
      return <span className={cn(consoleChrome.badge, status.tone)}>{status.label}</span>;
    },
  },
  { id: 'seats', header: 'Seats used', cell: seatsOf },
  {
    id: 'monthly',
    header: 'Per month',
    cell: (company) =>
      company.billing_mode === 'invoice'
        ? 'By invoice'
        : company.monthly_cents > 0
          ? money(company.monthly_cents, company.currency)
          : '—',
  },
  {
    id: 'until',
    header: 'Paid until',
    hideBelow: 'md',
    cell: (company) => day(company.current_period_end),
  },
];

export function CompaniesWorkbench() {
  const request = useLatestRequest();
  const [pricing, setPricing] = useState<StaffPricing | null>(null);
  const [companies, setCompanies] = useState<StaffCompany[] | null>(null);
  const [errors, setErrors] = useState<{ pricing?: string; companies?: string }>({});
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');

  const load = useCallback(() => {
    const mine = request.begin();
    setLoading(true);
    void Promise.all([fetchSeatPricing(), fetchCompanies()])
      .then(([prices, list]) => {
        if (!request.isLatest(mine)) return;
        if (prices.ok) setPricing(prices.data);
        if (list.ok) setCompanies(list.data.companies);
        setErrors({
          ...(prices.ok ? {} : { pricing: prices.error }),
          ...(list.ok ? {} : { companies: list.error }),
        });
      })
      .catch((err: unknown) => {
        if (!request.isLatest(mine)) return;
        const message = err instanceof Error ? err.message : 'Could not load companies';
        setErrors({ pricing: message, companies: message });
      })
      .finally(() => {
        if (request.isLatest(mine)) setLoading(false);
      });
  }, [request]);

  useEffect(load, [load]);

  const visible = useMemo(() => {
    const query = filter.trim().toLowerCase();
    return (companies ?? []).filter(
      (company) =>
        !query ||
        company.name.toLowerCase().includes(query) ||
        company.owner_email.toLowerCase().includes(query),
    );
  }, [companies, filter]);

  const totals = useMemo(() => {
    const live = (companies ?? []).filter((company) => company.active);
    const currencies = new Set(live.filter((c) => c.monthly_cents > 0).map((c) => c.currency));
    const monthly = live.reduce((sum, company) => sum + company.monthly_cents, 0);
    return {
      live: live.length,
      people: live.reduce((sum, company) => sum + company.seats_used, 0),
      monthly:
        currencies.size > 1 ? 'Mixed currencies' : money(monthly, [...currencies][0] ?? 'usd'),
    };
  }, [companies]);

  const detail = useMemo<AdminTableDetail<StaffCompany>>(
    () => ({
      icon: Building2Icon,
      title: (company) => company.name,
      subtitle: (company) => company.owner_email,
      render: (company) => (
        <>
          <AdminDetailSection
            title="Plan"
            fields={[
              { label: 'Status', value: statusOf(company).label },
              { label: 'Seats used', value: seatsOf(company) },
              { label: 'Members', value: company.members.toLocaleString() },
              {
                label: 'Price',
                value:
                  company.billing_mode === 'invoice'
                    ? 'By invoice'
                    : company.unit_cents > 0
                      ? `${money(company.unit_cents, company.currency)} per person per ${company.interval}, up to ${company.price_cap_seats.toLocaleString()} people`
                      : null,
              },
              { label: 'Paid until', value: day(company.current_period_end) },
              { label: 'Access until', value: day(company.access_until) },
              {
                label: 'Join by email domain',
                value: company.auto_join_domain ? `@${company.auto_join_domain}` : 'Off',
              },
              { label: 'Added', value: day(company.created_at) },
            ]}
          />
          {!company.has_owner && company.active ? (
            <CompanyOwnerForm key={company.id} company={company} onSaved={load} />
          ) : null}
          {company.billing_mode === 'invoice' ? (
            <EditInvoicedCompany
              key={`${company.id}:${company.current_period_end}:${company.seats}`}
              company={company}
              onSaved={load}
            />
          ) : null}
          <AdminJsonDisclosure value={company} />
        </>
      ),
    }),
    [load],
  );

  const renderPanel = useCallback(
    (kind: string): ReactNode => {
      switch (kind) {
        case 'prices':
          if (!pricing) {
            return errors.pricing ? (
              <ErrorRetry message={errors.pricing} onRetry={load} />
            ) : (
              <LoadingLine>Loading seat prices…</LoadingLine>
            );
          }
          return <SeatPricePanel pricing={pricing} onSaved={load} />;
        case 'invoice':
          return <AddInvoicedCompany onAdded={load} />;
        case 'companies':
          if (!companies) {
            return errors.companies ? (
              <ErrorRetry message={errors.companies} onRetry={load} />
            ) : (
              <LoadingLine>Loading companies…</LoadingLine>
            );
          }
          if (companies.length === 0) {
            return <p className={consoleChrome.empty}>No company has a plan yet.</p>;
          }
          return (
            <div className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto">
              {errors.companies ? (
                <ErrorRetry layout="banner" message={errors.companies} onRetry={load} />
              ) : null}
              <p className="text-xs text-ink2 tabular-nums">
                {`${totals.live.toLocaleString()} active ${totals.live === 1 ? 'company' : 'companies'} · ${totals.people.toLocaleString()} ${totals.people === 1 ? 'seat' : 'seats'} used · ${totals.monthly} a month through Stripe`}
              </p>
              <Field label="Find a company">
                <input
                  className={inputCls}
                  type="search"
                  value={filter}
                  placeholder="Name or owner email"
                  onChange={(event) => setFilter(event.target.value)}
                />
              </Field>
              <AdminTable
                label="Company plans"
                rows={visible}
                columns={COLUMNS}
                rowKey={(company) => company.id}
                detail={detail}
                loading={loading}
                minWidth="40rem"
                className="min-h-40 rounded-xl border border-edge"
                empty="No company matches."
              />
            </div>
          );
        default:
          return null;
      }
    },
    [companies, detail, errors, filter, load, loading, pricing, totals, visible],
  );

  return (
    <AdminConsoleCanvas
      moduleId="companies"
      title="Company plans"
      subtitle="Pro for whole companies, by seat"
      channels={CHANNELS}
      presets={PRESETS}
      defaultPresetId="companies"
      renderPanel={renderPanel}
      compactPanelOrder={['companies', 'prices', 'invoice']}
      barExtra={
        <button
          tabIndex={loading ? -1 : 0}
          type="button"
          className={btnCls}
          disabled={loading}
          onClick={load}
        >
          <RefreshCwIcon className={cn('h-3 w-3', loading && 'animate-spin')} /> Refresh
        </button>
      }
    />
  );
}
