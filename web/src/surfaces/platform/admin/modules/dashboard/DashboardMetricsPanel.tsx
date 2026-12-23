import {
  BadgeCheckIcon,
  BanIcon,
  CalendarCheckIcon,
  CreditCardIcon,
  FileTextIcon,
  FilterIcon,
  PlayIcon,
  PuzzleIcon,
  ShoppingCartIcon,
  UserPlusIcon,
  UsersIcon,
  ZapIcon,
} from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { LoadingLine } from '@admin/shell/forms/adminFormUi';
import { StatCard } from '@admin/shell/StatCard';
import { cn } from '@admin/lib/cn';
import { FunnelRibbon, MetricSection } from './DashboardVisuals';
import { type AdminMetrics } from './metricsApi';
import {
  CARD_GRID,
  COUNTS_NOTE,
  FUNNEL_NOTE,
  ratio,
  shareOf,
  SignupTrend,
} from './dashboardPanelPrimitives';

function signedPercent(value: number): string {
  return `${value > 0 ? '+' : ''}${value}%`;
}

export function MetricsPanel({ metrics, error }: { metrics: AdminMetrics | null; error?: string }) {
  if (!metrics) {
    if (error)
      return (
        <p className={cn(consoleChrome.empty, 'text-bad')} role="alert">
          Metrics unavailable: {error}
        </p>
      );
    return <LoadingLine>Loading metrics…</LoadingLine>;
  }
  const { users, content, pages } = metrics;
  const revenue = metrics.ops?.revenue;
  const delta = users.new7d - users.prev7d;
  const pct = users.prev7d > 0 ? Math.round((delta / users.prev7d) * 100) : null;
  const signupTotal = metrics.signups.reduce((sum, row) => sum + row.count, 0);
  return (
    <div className="space-y-3">
      {error ? (
        <p role="status" className="text-[11px] text-warn">
          Last refresh failed — showing the previous metrics.
        </p>
      ) : null}
      <div className={CARD_GRID}>
        <StatCard
          label="Users"
          value={users.total.toLocaleString()}
          sub={`+${users.new7d} this week`}
          icon={UsersIcon}
          tone="accent"
          to="/admin/users"
          info={{
            summary:
              'Member accounts (not anonymous guests or test accounts), with those created in the last seven days.',
            points: [
              'Opens Accounts, where any of them can be searched, exported or opened.',
              'The Signups card below draws the same growth one day at a time.',
            ],
            note: COUNTS_NOTE,
          }}
        />
        <StatCard
          label="Paying accounts"
          value={revenue ? revenue.payingActive.toLocaleString() : '—'}
          sub={
            revenue
              ? `${revenue.trialing} trialing · ${revenue.comped} comped`
              : 'Customer ops unavailable'
          }
          icon={CreditCardIcon}
          tone="good"
          to="/admin/billing"
          {...(revenue ? ratio(revenue.payingActive, users.total, 'Share of users paying') : {})}
          info={{
            summary:
              'Subscriptions being billed right now. Trialing and comped accounts are counted beside it, never in it.',
            points: [
              'The ring is paying accounts as a share of every user.',
              'Opens Revenue for subscribers, refunds and the dunning queue.',
            ],
            note: 'From the customer-operations block, cached by the API for 20 seconds (opsMetricsTTL). Plan access (billing.paid) is not revenue and is not shown.',
          }}
        />
        <StatCard
          label="Active problems"
          value={content.problems.toLocaleString()}
          sub={`${content.courses} active courses`}
          icon={PuzzleIcon}
          tone="info"
          to="/admin/content"
          info={{
            summary: 'Problems and courses that are live in the catalog learners browse.',
            points: ['Opens Content Studio to edit, publish or archive them.'],
            note: COUNTS_NOTE,
          }}
        />
        <StatCard
          label="Pages"
          value={pages.total.toLocaleString()}
          sub={`${pages.published} published`}
          icon={FileTextIcon}
          tone="neutral"
          to="/admin/pages"
          {...ratio(pages.published, pages.total, 'Pages published')}
          info={{
            summary: 'Help, legal and marketing pages; the ring is the share that is published.',
            points: ['Opens Pages & Docs, where drafts are edited and published.'],
            note: COUNTS_NOTE,
          }}
        />
        <StatCard
          wrapperClassName="col-span-full"
          label="Signups · 14d"
          value={metrics.signupsAvailable ? signupTotal.toLocaleString() : '—'}
          sub={`${users.new7d} this week · ${users.prev7d} the week before`}
          icon={UserPlusIcon}
          tone="good"
          {...(pct != null
            ? {
                delta: {
                  value: pct,
                  format: signedPercent,
                  label: 'vs last week',
                  goodWhen: 'up' as const,
                },
              }
            : {})}
          info={{
            summary:
              'New accounts per day over the last 14 days, and this week against the week before.',
            points: [
              'The first day, the peak and the last day are written under the chart.',
              'Counts the same population as Users, so QA signups never spike it.',
            ],
            note: 'Read fresh on every poll (not cached). A failed read says "Signup trend unavailable" rather than drawing an empty line that would read as no signups.',
          }}
        >
          <SignupTrend metrics={metrics} />
        </StatCard>
      </div>
      <RunQuotaFunnelPanel metrics={metrics} />
      <PaidFunnelPanel metrics={metrics} />
    </div>
  );
}

/**
 * Signup → activated → hit the limit → reached checkout → paid, over the
 * last 30 days of signups, from server rows only, with churn beside it. Every
 * share is against the previous step so the drop is visible where it happens.
 */
function PaidFunnelPanel({ metrics }: { metrics: AdminMetrics }) {
  const funnel = metrics.funnel;
  if (metrics.funnelAvailable === false || !funnel) {
    return (
      <p role="status" className="text-[11px] text-warn">
        Paid funnel metrics unavailable.
      </p>
    );
  }
  const reasons = Object.entries(funnel.cancelReasons).sort((a, b) => b[1] - a[1]);
  const reasonMax = Math.max(1, ...reasons.map(([, count]) => count));
  return (
    <MetricSection
      title={`Paid funnel · ${funnel.windowDays}d`}
      icon={FilterIcon}
      data-testid="paid-funnel"
      aria-label="Paid funnel"
      info={{
        summary: `Accounts created in the last ${funnel.windowDays} days, followed from signup to a paid plan. Each share is against the step before it, so the biggest drop is where the funnel leaks.`,
        points: [
          'Activated: did anything within 24 hours of signing up.',
          'Hit the limit: ran out of the daily run allowance at least once.',
          'Reached checkout: the API created a plan checkout session for them.',
          'Churn: subscriptions that ended in the window, over those paying when it began.',
        ],
        note: FUNNEL_NOTE,
      }}
      meta={
        <p className="text-[11px] text-ink3">
          Churn {funnel.payingAtStart > 0 ? `${Math.round(funnel.churnRate * 100)}%` : '—'} ·{' '}
          {funnel.canceled} of {funnel.payingAtStart} paying at window start
        </p>
      }
    >
      <FunnelRibbon
        label="Paid funnel"
        steps={[
          { label: 'Signups', value: funnel.signups },
          { label: 'Activated', value: funnel.activated },
          { label: 'Hit the limit', value: funnel.hitLimit },
          { label: 'Reached checkout', value: funnel.checkoutStarted },
          { label: 'Paid', value: funnel.purchased },
        ]}
      />
      <div className={CARD_GRID}>
        <StatCard
          label="Signups"
          value={funnel.signups.toLocaleString()}
          sub={`last ${funnel.windowDays} days`}
          icon={UserPlusIcon}
        />
        <StatCard
          label="Activated"
          value={funnel.activated.toLocaleString()}
          sub={`of signups${shareOf(funnel.activated, funnel.signups)}`}
          icon={ZapIcon}
          tone="info"
          {...ratio(funnel.activated, funnel.signups, 'Activated of signups')}
        />
        <StatCard
          label="Hit the limit"
          value={funnel.hitLimit.toLocaleString()}
          sub={`of activated${shareOf(funnel.hitLimit, funnel.activated)}`}
          icon={BanIcon}
          tone="warn"
          {...ratio(funnel.hitLimit, funnel.activated, 'Hit the limit of activated')}
        />
        <StatCard
          label="Reached checkout"
          value={funnel.checkoutStarted.toLocaleString()}
          sub={`of signups${shareOf(funnel.checkoutStarted, funnel.signups)}`}
          icon={ShoppingCartIcon}
          tone="accent"
          {...ratio(funnel.checkoutStarted, funnel.signups, 'Reached checkout of signups')}
        />
        <StatCard
          label="Paid"
          value={funnel.purchased.toLocaleString()}
          sub={`of checkouts${shareOf(funnel.purchased, funnel.checkoutStarted)}`}
          icon={BadgeCheckIcon}
          tone="good"
          {...ratio(funnel.purchased, funnel.checkoutStarted, 'Paid of checkouts')}
        />
      </div>
      {reasons.length ? (
        <ul className="space-y-1 text-[11px] text-ink3" aria-label="Cancel reasons">
          {reasons.map(([reason, count]) => (
            <li key={reason} className="flex items-center gap-2">
              <span className="min-w-0 truncate">
                <span className="font-semibold text-ink2">{reason}</span> {count}
              </span>
              <span
                aria-hidden="true"
                className="h-1.5 min-w-1 flex-1 overflow-hidden rounded-full bg-[color:color-mix(in_srgb,var(--surface-2)_80%,transparent)]"
              >
                <span
                  className="block h-full rounded-full bg-[color:color-mix(in_srgb,var(--bad)_55%,transparent)]"
                  style={{ width: `${Math.round((count / reasonMax) * 100)}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[11px] text-ink3">No cancel reasons recorded this window.</p>
      )}
    </MetricSection>
  );
}

/**
 * The meter between a signup and a subscription. Every "today" card is the
 * current UTC day, and the four read left to right as the funnel: members →
 * ran code today → hit today's limit → ran this week and paid. A limit nobody
 * reaches is not a paywall, so the allowance is shown beside the counts it is
 * measured against.
 */
function RunQuotaFunnelPanel({ metrics }: { metrics: AdminMetrics }) {
  const quota = metrics.runQuota;
  if (metrics.runQuotaAvailable === false || !quota) {
    return (
      <p role="status" className="text-[11px] text-warn">
        Daily run metrics unavailable.
      </p>
    );
  }
  return (
    <MetricSection
      title={`Daily runs · ${quota.dayRef}`}
      icon={PlayIcon}
      data-testid="run-quota-funnel"
      aria-label="Daily runs"
      info={{
        summary:
          'The free daily run allowance, read as a funnel: members who ran code today, who used it all, who ran this week, and how many of those started a paid plan.',
        points: [
          '"Today" is the current UTC day, so the numbers reset at midnight UTC, not local time.',
          'A limit nobody reaches is not a paywall: compare Hit the limit with the allowance on the right.',
        ],
        note: `From the sandbox_runs ledger. ${FUNNEL_NOTE}`,
      }}
      meta={
        <p className="text-[11px] text-ink3">
          {quota.limit > 0
            ? `Free allowance ${quota.limit.toLocaleString()} a day`
            : 'Free allowance not configured'}
        </p>
      }
    >
      <div className={CARD_GRID}>
        <StatCard
          label="Ran code today"
          value={quota.ranToday.toLocaleString()}
          sub={`of ${quota.members.toLocaleString()} members${shareOf(quota.ranToday, quota.members)} · ${quota.runsToday.toLocaleString()} runs`}
          icon={PlayIcon}
          tone="accent"
          {...ratio(quota.ranToday, quota.members, 'Members who ran code today')}
        />
        <StatCard
          label="Hit the limit"
          value={quota.hitLimit.toLocaleString()}
          sub={`of today's runners${shareOf(quota.hitLimit, quota.ranToday)}`}
          icon={BanIcon}
          tone="warn"
          {...ratio(quota.hitLimit, quota.ranToday, "Today's runners at the limit")}
        />
        <StatCard
          label="Ran this week"
          value={quota.ran7d.toLocaleString()}
          sub={`of ${quota.members.toLocaleString()} members${shareOf(quota.ran7d, quota.members)}`}
          icon={CalendarCheckIcon}
          tone="info"
          {...ratio(quota.ran7d, quota.members, 'Members who ran this week')}
        />
        <StatCard
          label="Runners → paid"
          value={quota.converted7d.toLocaleString()}
          sub={`of this week's runners${shareOf(quota.converted7d, quota.ran7d)}`}
          icon={BadgeCheckIcon}
          tone="good"
          {...ratio(quota.converted7d, quota.ran7d, "This week's runners who paid")}
        />
      </div>
    </MetricSection>
  );
}
