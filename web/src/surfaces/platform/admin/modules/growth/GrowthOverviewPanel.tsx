import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheckIcon,
  CalendarClockIcon,
  CircleDollarSignIcon,
  FilterIcon,
  MousePointerClickIcon,
  SparklesIcon,
  TicketPercentIcon,
  UserPlusIcon,
} from 'lucide-react';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { InfoButton } from '@admin/shell/InfoPopover';
import { BarStrip, StatCard, StatGrid, TrendLine } from '@admin/shell/StatCard';
import { ErrorRetry } from '@admin/shell/forms/adminFormUi';
import {
  getReferralOverview,
  growthUnavailable,
  getPromoOverview,
  listPromoCodes,
  type PromoCode,
  type ReferralFunnel,
  type ReferralOverview,
  type ReferralSeriesPoint,
  type PromoOverview,
} from './growthApi';
import {
  GrowthUnavailable,
  PeriodSwitch,
  ratioLabel,
  utcDayLabel,
  type GrowthPeriod,
} from './growthUi';

type Load<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'unavailable'; code: number }
  | { status: 'error'; error: string };

export type PromoSummary = {
  live: number;
  codes: number;
  started: number;
  redeemed: number;
  abandoned: number;
  converted: number;
  ended: number;
};

/** All-time promo numbers, summed over every code the list returns. */
function summarizePromoCodes(codes: readonly PromoCode[]): PromoSummary {
  const summary: PromoSummary = {
    live: 0,
    codes: codes.length,
    started: 0,
    redeemed: 0,
    abandoned: 0,
    converted: 0,
    ended: 0,
  };
  for (const code of codes) {
    if (code.status === 'live') summary.live += 1;
    summary.started += code.stats.started;
    summary.redeemed += code.stats.redeemed;
    summary.abandoned += code.stats.expired;
    summary.converted += code.stats.converted;
    summary.ended += code.stats.converted + code.stats.canceled;
  }
  return summary;
}

export function GrowthOverviewPanel({
  days,
  onDaysChange,
  reload,
}: {
  days: GrowthPeriod;
  onDaysChange: (days: GrowthPeriod) => void;
  reload: number;
}) {
  const [overview, setOverview] = useState<Load<ReferralOverview>>({ status: 'loading' });
  const [promo, setPromo] = useState<Load<PromoSummary>>({ status: 'loading' });
  const [promoWindow, setPromoWindow] = useState<Load<PromoOverview>>({ status: 'loading' });
  const overviewRequest = useLatestRequest();
  const promoRequest = useLatestRequest();
  const promoWindowRequest = useLatestRequest();
  const [retry, setRetry] = useState(0);
  const again = useCallback(() => setRetry((n) => n + 1), []);

  useEffect(() => {
    const mine = overviewRequest.begin();
    setOverview((current) => (current.status === 'ready' ? current : { status: 'loading' }));
    void getReferralOverview(days).then((res) => {
      if (!overviewRequest.isLatest(mine)) return;
      if (res.ok) setOverview({ status: 'ready', data: res.data });
      else if (growthUnavailable(res)) setOverview({ status: 'unavailable', code: res.status });
      else setOverview({ status: 'error', error: res.error });
    });
  }, [days, overviewRequest, reload, retry]);

  useEffect(() => {
    const mine = promoRequest.begin();
    void listPromoCodes({ status: 'all' }).then((res) => {
      if (!promoRequest.isLatest(mine)) return;
      if (res.ok) setPromo({ status: 'ready', data: summarizePromoCodes(res.data.items) });
      else if (growthUnavailable(res)) setPromo({ status: 'unavailable', code: res.status });
      else setPromo({ status: 'error', error: res.error });
    });
  }, [promoRequest, reload, retry]);

  // Trials and conversion follow the period switch; a server without the
  // overview route falls back to the all-time sums from the code list.
  useEffect(() => {
    const mine = promoWindowRequest.begin();
    setPromoWindow((current) => (current.status === 'ready' ? current : { status: 'loading' }));
    void getPromoOverview(days).then((res) => {
      if (!promoWindowRequest.isLatest(mine)) return;
      if (res.ok) setPromoWindow({ status: 'ready', data: res.data });
      else if (growthUnavailable(res)) setPromoWindow({ status: 'unavailable', code: res.status });
      else setPromoWindow({ status: 'error', error: res.error });
    });
  }, [days, promoWindowRequest, reload, retry]);

  if (overview.status === 'unavailable' && promo.status === 'unavailable') {
    return (
      <div className="p-3">
        <GrowthUnavailable
          what="Growth API"
          detail={`Both /api/admin/growth routes answered ${overview.code}. Deploy the backend with migrations 336 (promo codes) and 337 (referral program), then check again.`}
          onRetry={again}
        />
      </div>
    );
  }

  const ref = overview.status === 'ready' ? overview.data : null;
  const promoData = promo.status === 'ready' ? promo.data : null;
  const windowed = promoWindow.status === 'ready' ? promoWindow.data : null;
  // The period's redemptions when the server can say; all-time sums otherwise.
  const promoFlow = windowed
    ? {
        redeemed: windowed.stats.redeemed,
        started: windowed.stats.started,
        abandoned: windowed.stats.expired,
        converted: windowed.stats.converted,
        ended: windowed.stats.converted + windowed.stats.canceled,
      }
    : promoData;
  const promoFlowLoading = windowed
    ? false
    : promoWindow.status === 'loading' || promo.status === 'loading';
  const series = ref?.series ?? [];
  const funnel = ref?.funnel;
  const referralLoading = overview.status === 'loading';
  const promoLoading = promo.status === 'loading';
  const promoMissing = promo.status === 'unavailable' ? 'Not installed yet' : undefined;
  const referralMissing = overview.status === 'unavailable' ? 'Not installed yet' : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] text-ink3">
          {windowed
            ? `Numbers cover the last ${days} days (UTC); live codes are as of now.`
            : `Referral numbers cover the last ${days} days (UTC). Promo numbers are all time.`}
        </p>
        <PeriodSwitch value={days} onChange={onDaysChange} disabled={referralLoading} />
      </div>
      {overview.status === 'error' ? (
        <ErrorRetry layout="banner" message={overview.error} onRetry={again} />
      ) : null}
      {promo.status === 'error' ? (
        <ErrorRetry layout="banner" message={promo.error} onRetry={again} />
      ) : null}
      <StatGrid className="grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
        <StatCard
          label="Live promo codes"
          icon={TicketPercentIcon}
          value={promoData ? promoData.live.toLocaleString() : '—'}
          sub={
            promoMissing ?? (promoData ? `${promoData.codes.toLocaleString()} codes in all` : '')
          }
          loading={promoLoading}
          to="/admin/growth?tab=promo&status=live"
          info={{
            summary:
              'Codes a customer can redeem right now: active, inside their window, not used up.',
            note: 'Scheduled, expired, used-up, inactive and archived codes are not counted.',
          }}
        />
        <StatCard
          label="Promo trials started"
          icon={CalendarClockIcon}
          tone="info"
          value={promoFlow ? promoFlow.redeemed.toLocaleString() : '—'}
          sub={
            promoMissing ??
            (promoFlow
              ? `${promoFlow.started.toLocaleString()} checkouts open · ${promoFlow.abandoned.toLocaleString()} abandoned`
              : '')
          }
          loading={promoFlowLoading}
          {...(windowed ? { trend: windowed.series.map((point) => point.trialing) } : {})}
          info={{
            summary:
              'Customers who finished Checkout with a promo code and entered a card: trialing, converted or canceled.',
            note: 'A checkout left unfinished for 24 hours counts as abandoned and does not use up a code.',
          }}
        />
        <StatCard
          label="Promo trial → paid"
          icon={BadgeCheckIcon}
          tone="good"
          value={
            promoFlow
              ? ratioLabel(promoFlow.ended ? promoFlow.converted / promoFlow.ended : null)
              : '—'
          }
          sub={
            promoMissing ??
            (promoFlow
              ? `${promoFlow.converted.toLocaleString()} paid of ${promoFlow.ended.toLocaleString()} ended trials`
              : '')
          }
          {...(promoFlow && promoFlow.ended > 0
            ? {
                ring: {
                  value: promoFlow.converted,
                  max: promoFlow.ended,
                  label: 'Promo conversion',
                },
              }
            : {})}
          loading={promoFlowLoading}
          info={{
            summary:
              'Of the promo trials that have ended, the share whose subscription became active and paid.',
            note: 'Trials still running are left out until they convert or cancel.',
          }}
        />
        <StatCard
          label="Referral link visits"
          icon={MousePointerClickIcon}
          value={funnel ? funnel.visits.toLocaleString() : '—'}
          sub={referralMissing ?? `Unique visitors per link per day`}
          trend={series.map((point) => point.visits)}
          loading={referralLoading}
          info={{
            summary: 'Distinct visitors who opened a member’s referral link in the period.',
            note: 'A visitor is a salted hash of IP, browser and day — the raw IP is never stored, and one person counts once per link per day.',
          }}
        />
        <StatCard
          label="Friends joined"
          icon={UserPlusIcon}
          value={funnel ? funnel.claims.toLocaleString() : '—'}
          sub={
            referralMissing ??
            (funnel
              ? `${ratioLabel(funnel.visits ? funnel.claims / funnel.visits : null)} of visits`
              : '')
          }
          bars={series.map((point) => point.claims)}
          loading={referralLoading}
          to="/admin/growth?tab=referrals"
          info={{
            summary:
              'Friends who signed up and claimed a referral code, getting the referee reward.',
          }}
        />
        <StatCard
          label="Activated"
          icon={SparklesIcon}
          tone="good"
          value={funnel ? funnel.activated.toLocaleString() : '—'}
          sub={
            referralMissing ??
            (funnel
              ? `${ratioLabel(funnel.claims ? funnel.activated / funnel.claims : null)} of joined`
              : '')
          }
          bars={series.map((point) => point.rewards)}
          loading={referralLoading}
          info={{
            summary:
              'Joined friends who walked their first memory room, which pays the referrer their reward.',
            note: 'The bars are referrer rewards paid per day.',
          }}
        />
        <StatCard
          label="Referral → paid"
          icon={CircleDollarSignIcon}
          tone="good"
          value={funnel ? ratioLabel(funnel.claims ? funnel.converted / funnel.claims : null) : '—'}
          sub={
            referralMissing ??
            (funnel
              ? `${funnel.converted.toLocaleString()} of ${funnel.claims.toLocaleString()} joined now pay`
              : '')
          }
          {...(funnel && funnel.claims > 0
            ? {
                ring: { value: funnel.converted, max: funnel.claims, label: 'Referral conversion' },
              }
            : {})}
          loading={referralLoading}
          info={{
            summary:
              'Joined friends who later held an active paid subscription — the referral program’s revenue outcome.',
          }}
        />
      </StatGrid>
      {referralMissing ? (
        <GrowthUnavailable
          what="Referral program API"
          detail={`/api/admin/growth/referrals/overview answered ${overview.status === 'unavailable' ? overview.code : ''}. Deploy the backend with migration 337, then check again.`}
          onRetry={again}
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          <section className="rounded-xl border border-edge bg-panel p-3">
            <header className="mb-2 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <FilterIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> Referral
                funnel
              </h2>
              <InfoButton
                label="About the referral funnel"
                align="end"
                info={{
                  title: 'Referral funnel',
                  summary:
                    'Each step as a share of the step before it, for the selected period: visits to a link, friends who joined, friends who activated, and friends who now pay.',
                  note: 'A friend can join without a tracked visit (a code typed by hand), so a later step can exceed an earlier one.',
                }}
              />
            </header>
            {funnel ? (
              <ReferralFunnelChart funnel={funnel} />
            ) : (
              <p className="py-6 text-center text-xs text-ink3">Loading the funnel…</p>
            )}
          </section>
          <section className="rounded-xl border border-edge bg-panel p-3">
            <header className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-ink">Daily activity</h2>
              <InfoButton
                label="About daily activity"
                align="end"
                info={{
                  title: 'Daily activity',
                  summary:
                    'One point per UTC day: link visits, friends who joined, and referrer rewards paid.',
                  note: 'Days with nothing are zero-filled by the server, so gaps are real quiet days.',
                }}
              />
            </header>
            <DailySeries series={series} loading={referralLoading} />
          </section>
        </div>
      )}
      {ref ? <ProgramTotals totals={ref.totals} /> : null}
    </div>
  );
}

const FUNNEL_STEPS: readonly {
  key: keyof ReferralFunnel;
  label: string;
  of: string;
}[] = [
  { key: 'visits', label: 'Visited a link', of: '' },
  { key: 'claims', label: 'Joined', of: 'of visits' },
  { key: 'activated', label: 'Activated', of: 'of joined' },
  { key: 'converted', label: 'Now paying', of: 'of activated' },
];

/**
 * A tapered funnel: one centred bar per step, joined by soft trapezoids, with
 * the count and the step-to-step rate in the left column.
 */
function ReferralFunnelChart({ funnel }: { funnel: ReferralFunnel }) {
  const values = FUNNEL_STEPS.map((step) => funnel[step.key]);
  const total = values.reduce((sum, v) => sum + v, 0);
  if (total === 0) {
    return (
      <div
        data-testid="referral-funnel"
        className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)] px-4 py-8 text-center"
      >
        <p className="text-xs font-semibold text-ink2">No referral activity in this period</p>
        <p className="text-[12px] text-ink3">
          Visits, joins, activations, and paid conversions will appear here as links are used.
        </p>
      </div>
    );
  }
  const max = Math.max(...values, 1);
  const width = 480;
  const labelWidth = 150;
  const barArea = width - labelWidth;
  const barH = 24;
  const rowH = 40;
  const height = rowH * (FUNNEL_STEPS.length - 1) + barH;
  const bars = values.map((value, index) => {
    const w = Math.max(4, (value / max) * barArea);
    return { x: labelWidth + (barArea - w) / 2, y: index * rowH, w };
  });
  const rate = (index: number) => {
    if (index === 0) return null;
    const previous = values[index - 1]!;
    return previous > 0 ? values[index]! / previous : null;
  };
  const summary = FUNNEL_STEPS.map((step, index) => {
    const r = rate(index);
    return `${step.label} ${values[index]!.toLocaleString()}${r === null ? '' : ` (${ratioLabel(r)} ${step.of})`}`;
  }).join(', ');
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full"
      role="img"
      aria-label={`Referral funnel: ${summary}`}
      data-testid="referral-funnel"
    >
      {bars.slice(0, -1).map((bar, index) => {
        const next = bars[index + 1]!;
        return (
          <polygon
            key={`join-${index}`}
            points={`${bar.x},${bar.y + barH} ${bar.x + bar.w},${bar.y + barH} ${next.x + next.w},${next.y} ${next.x},${next.y}`}
            fill="var(--accent)"
            fillOpacity="0.1"
          />
        );
      })}
      {bars.map((bar, index) => {
        const step = FUNNEL_STEPS[index]!;
        const r = rate(index);
        const last = index === FUNNEL_STEPS.length - 1;
        return (
          <g key={step.key}>
            <rect
              x={bar.x}
              y={bar.y}
              width={bar.w}
              height={barH}
              rx="5"
              fill={last ? 'var(--good)' : 'var(--accent)'}
              fillOpacity={last ? 0.85 : 0.9 - index * 0.15}
            />
            <text
              x="0"
              y={bar.y + 10}
              className="text-[12px] font-semibold"
              style={{ fill: 'var(--text)' }}
            >
              {step.label}
            </text>
            <text
              x="0"
              y={bar.y + 23}
              className="text-[12px] tabular-nums"
              style={{ fill: 'var(--text-3)' }}
            >
              <tspan className="font-bold" style={{ fill: 'var(--text-2)' }}>
                {values[index]!.toLocaleString()}
              </tspan>
              {r === null ? null : ` · ${ratioLabel(r)} ${step.of}`}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function DailySeries({
  series,
  loading,
}: {
  series: readonly ReferralSeriesPoint[];
  loading: boolean;
}) {
  if (loading && series.length === 0) {
    return <p className="py-6 text-center text-xs text-ink3">Loading daily activity…</p>;
  }
  if (series.length === 0) {
    return <p className="py-6 text-center text-xs text-ink3">No days in this period yet.</p>;
  }
  const first = series[0]!.date;
  const last = series[series.length - 1]!.date;
  const rows = [
    { label: 'Link visits', data: series.map((p) => p.visits), kind: 'line' as const },
    { label: 'Friends joined', data: series.map((p) => p.claims), kind: 'bars' as const },
    { label: 'Rewards paid', data: series.map((p) => p.rewards), kind: 'bars' as const },
  ];
  return (
    <div className="space-y-2">
      {rows.map((row) => {
        const total = row.data.reduce((sum, value) => sum + value, 0);
        return (
          <div key={row.label} className="grid grid-cols-[7rem_1fr] items-center gap-2">
            <div className="min-w-0">
              <p className="truncate text-[12px] font-semibold text-ink3">{row.label}</p>
              <p className="text-sm font-bold tabular-nums text-ink">{total.toLocaleString()}</p>
            </div>
            {row.kind === 'line' ? (
              <TrendLine data={row.data} className="h-10 w-full" label={row.label} />
            ) : (
              <BarStrip
                data={row.data}
                tone={row.label === 'Rewards paid' ? 'good' : 'accent'}
                className="h-10 w-full"
                label={row.label}
              />
            )}
          </div>
        );
      })}
      <p className="flex justify-between ps-[7.5rem] text-[12px] text-ink3">
        <span>{utcDayLabel(first)}</span>
        <span>{utcDayLabel(last)}</span>
      </p>
    </div>
  );
}

function ProgramTotals({ totals }: { totals: ReferralOverview['totals'] }) {
  const items = useMemo(
    () => [
      { label: 'Referral codes', value: totals.codes },
      { label: 'Active referrers', value: totals.active_referrers },
      { label: 'Weeks given to friends', value: totals.weeks_granted_referee },
      { label: 'Weeks earned by referrers', value: totals.weeks_granted_referrer },
      { label: 'Milestones awarded', value: totals.milestones_awarded },
    ],
    [totals],
  );
  return (
    <section
      aria-label="Program totals"
      className="rounded-xl border border-edge bg-panel px-3 py-2"
    >
      <dl className="flex flex-wrap gap-x-5 gap-y-1.5">
        {items.map((item) => (
          <div key={item.label} className="flex items-baseline gap-1.5">
            <dt className="text-[12px] text-ink3">{item.label}</dt>
            <dd className="text-xs font-bold tabular-nums text-ink">
              {item.value.toLocaleString()}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
