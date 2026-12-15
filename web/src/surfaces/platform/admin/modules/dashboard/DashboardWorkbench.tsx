import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  BadgeCheck,
  Ban,
  BookOpen,
  Bug,
  CalendarCheck,
  CreditCard,
  ExternalLink,
  FileText,
  Filter,
  GraduationCap,
  HeartPulse,
  Layers,
  LifeBuoy,
  Loader2,
  Play,
  Puzzle,
  Repeat,
  ScrollText,
  Shield,
  ShoppingCart,
  TrendingUp,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { type SiteConfig } from '@linearbits/shared/api/usersApi';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import {
  AdminConsoleCanvas,
  consoleChrome,
  type AdminChannelDef,
  type AdminLayoutPreset,
} from '@admin/shell/console';
import { ADMIN_OVERVIEW_TITLE, visibleAdminModules } from '@admin/shell/adminRegistry';
import { useAuth } from '@admin/shell/adminAuth';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { useAdminDetail } from '@admin/shell/detail/adminDetailContext';
import { btnCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { InfoButton } from '@admin/shell/InfoPopover';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { StatCard } from '@admin/shell/StatCard';
import { cn } from '@admin/lib/cn';
import { stampedTime } from '@admin/lib/format';
import { useLatestRequest } from '@admin/lib/latestRequest';
import {
  fetchAdminFeatureFlags,
  flagStoreHealth,
  type AdminFeatureFlagSnapshot,
} from '@admin/modules/flags/featureFlagsApi';
import { readAdminMetrics, readAdminSiteConfig, readResourceCatalog } from './useDashboardStats';
import { actionColor, actionLabel } from './dashboardAuditActions';
import { ClientErrorsPanel } from './ClientErrorsPanel';
import { CustomerOpsPanel } from './CustomerOpsPanel';
import {
  FunnelRibbon,
  HealthGauge,
  MetricSection,
  SeriesChart,
  type HealthCheck,
} from './DashboardVisuals';
import { fetchAuditFeed, migrationStatus, type AdminMetrics, type AuditRow } from './metricsApi';

export const DASHBOARD_CHANNELS: AdminChannelDef[] = [
  { kind: 'metrics', label: 'Metrics', icon: TrendingUp, accent: '#34d399', weight: 1.2 },
  {
    kind: 'customerops',
    label: 'Customer ops',
    icon: LifeBuoy,
    accent: '#f472b6',
    weight: 1.25,
    fill: true,
  },
  { kind: 'learning', label: 'Learning', icon: BookOpen, accent: '#2dd4bf', weight: 0.95 },
  {
    kind: 'activity',
    label: 'Activity',
    icon: ScrollText,
    accent: '#818cf8',
    weight: 1.1,
    fill: true,
  },
  { kind: 'health', label: 'Health', icon: Shield, accent: '#38bdf8', weight: 0.9 },
  {
    kind: 'errors',
    label: 'Client errors',
    icon: Bug,
    accent: '#f87171',
    weight: 1.0,
    fill: true,
  },
];

/** Where every overview number comes from, said once and reused by the cards. */
const POLL_NOTE =
  'The overview polls /api/admin/metrics every 30 seconds while this tab is visible. A failed poll keeps the previous figures under a "Last refresh failed" notice instead of showing zeros.';
const COUNTS_NOTE =
  'Counted by the API and cached for 1 minute (dashboardCountsTTL), so this card can trail the database by up to a minute.';
const FUNNEL_NOTE =
  'Server facts only, cached by the API for 2 minutes (analyticsMetricsTTL). Test and anonymous accounts are excluded.';

export const DASHBOARD_PRESETS: AdminLayoutPreset[] = [
  {
    id: 'overview',
    label: 'Overview',
    columns: [
      { kinds: ['metrics', 'learning'], weight: 0.34 },
      { kinds: ['customerops'], weight: 0.36 },
      { kinds: ['errors', 'activity', 'health'], weight: 0.3 },
    ],
    info: {
      summary:
        'The whole operation on one screen: growth and learning on the left, the customer duty roster in the middle, and what can be on fire — client errors, admin activity and health — on the right.',
      points: [
        'Click a metric card to open the module behind it; its eye button says where the number comes from and how old it can be.',
        'Click an activity row or a client error group to read it in the details sidebar; J and K walk the list.',
        'Resolve, mute or reopen a client error group from its details (Site Config manage, audited).',
      ],
      note: `${POLL_NOTE} Platform admins only.`,
    },
  },
  {
    id: 'ops',
    label: 'Ops',
    columns: [
      { kinds: ['customerops', 'metrics'], weight: 0.45 },
      { kinds: ['errors', 'activity', 'health', 'learning'], weight: 0.55 },
    ],
    info: {
      summary:
        'Triage first: who is waiting on us and what money is moving on the left, everything that can break on the right.',
      points: [
        'Red cards have crossed a threshold — a customer waiting, a payment failing, a webhook backlog — and link to the queue that fixes them where one exists.',
        'Client errors and the Health gauge sit next to each other so a bad release shows up in both at once.',
        'The refresh chip in the header reads degraded, with the age of the figures, while any read is failing.',
      ],
      note: `${POLL_NOTE} Customer ops is cached 20 seconds, counts 1 minute, funnels 2 minutes.`,
    },
  },
];

// The 30s poll returns fresh objects even when nothing changed; keeping the old
// reference lets the deck's memoized panels skip the identical re-render.
function sameMetrics(prev: AdminMetrics | null, next: AdminMetrics): boolean {
  return prev !== null && prev.generatedAt === next.generatedAt;
}

function sameAuditRows(prev: AuditRow[], next: AuditRow[]): boolean {
  return (
    prev.length === next.length &&
    prev.every((row, i) => row.id === next[i]?.id && row.created_at === next[i]?.created_at)
  );
}

function sameSiteConfig(prev: SiteConfig | null, next: SiteConfig): boolean {
  return prev !== null && JSON.stringify(prev) === JSON.stringify(next);
}

// The etag digests every flag state; the store markers ride beside it.
function sameFlagSnapshot(
  prev: AdminFeatureFlagSnapshot | null,
  next: AdminFeatureFlagSnapshot,
): boolean {
  return (
    prev !== null &&
    prev.etag === next.etag &&
    prev.storeAvailable === next.storeAvailable &&
    prev.storeDegraded === next.storeDegraded
  );
}

export function DashboardWorkbench() {
  const { profile } = useAuth();
  const visible = useMemo(() => visibleAdminModules(profile), [profile]);
  const greeting = profile?.display_name?.trim() || profile?.email?.split('@')[0] || 'operator';

  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [metricsError, setMetricsError] = useState('');
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [auditError, setAuditError] = useState('');
  const [siteConfig, setSiteConfig] = useState<SiteConfig | null>(null);
  const [siteConfigError, setSiteConfigError] = useState('');
  const [flags, setFlags] = useState<AdminFeatureFlagSnapshot | null>(null);
  const [flagsError, setFlagsError] = useState('');
  const [refreshing, setRefreshing] = useState(true);
  const [browsable, setBrowsable] = useState<ReadonlySet<string>>(() => new Set());
  const deckRequest = useLatestRequest();

  const load = useCallback(
    (manual = false) => {
      // The 30s poll and the refresh chip both land here, so without a sequence
      // an older payload could resolve last and overwrite a newer one.
      const id = deckRequest.begin();
      // Only an operator-initiated refresh takes over the chip. The poll used to
      // grey the console's one manual control out every 30s unprompted, which
      // destroyed the spinner as an acknowledgement of the click.
      if (manual) setRefreshing(true);
      // Each request lands on its own — one slow endpoint must not hold the deck —
      // and only the chip's spinner waits for all three.
      void Promise.allSettled([
        readAdminMetrics()
          .then((res) => {
            if (!deckRequest.isLatest(id)) return;
            if (res.ok) {
              setMetrics((prev) => (sameMetrics(prev, res.data) ? prev : res.data));
              setMetricsError('');
            } else {
              setMetricsError(res.error);
            }
          })
          .catch((error: unknown) => {
            if (!deckRequest.isLatest(id)) return;
            setMetricsError(
              error instanceof Error ? error.message : 'Metrics could not be loaded.',
            );
          }),
        fetchAuditFeed()
          .then((res) => {
            if (!deckRequest.isLatest(id)) return;
            if (res.ok) {
              setAudit((prev) => (sameAuditRows(prev, res.data) ? prev : res.data));
              setAuditError('');
            } else {
              setAuditError(res.error);
            }
          })
          .catch((error: unknown) => {
            if (!deckRequest.isLatest(id)) return;
            setAuditError(error instanceof Error ? error.message : 'Activity could not be loaded.');
          }),
        // Maintenance mode is flipped from /config in this same console, so the
        // health chips have to ride the refresh instead of a mount-only fetch.
        readAdminSiteConfig()
          .then((cfg) => {
            if (!deckRequest.isLatest(id)) return;
            if (cfg) {
              setSiteConfig((prev) => (sameSiteConfig(prev, cfg) ? prev : cfg));
              setSiteConfigError('');
            } else {
              setSiteConfigError('Site config could not be loaded.');
            }
          })
          .catch((error: unknown) => {
            if (!deckRequest.isLatest(id)) return;
            setSiteConfigError(
              error instanceof Error ? error.message : 'Site config could not be loaded.',
            );
          }),
        // The flag API, not the site config: the chip reports what the API
        // enforces, including a degraded store, the same way the Flags teaser does.
        fetchAdminFeatureFlags()
          .then((res) => {
            if (!deckRequest.isLatest(id)) return;
            if (res.ok) {
              setFlags((prev) => (sameFlagSnapshot(prev, res.data) ? prev : res.data));
              setFlagsError('');
            } else {
              setFlagsError(res.error);
            }
          })
          .catch((error: unknown) => {
            if (!deckRequest.isLatest(id)) return;
            setFlagsError(error instanceof Error ? error.message : 'Flags could not be loaded.');
          }),
      ]).then(() => {
        if (deckRequest.isLatest(id)) setRefreshing(false);
      });
    },
    [deckRequest],
  );

  const refreshNow = useCallback(() => load(true), [load]);

  useEffect(() => {
    load();
    // Auto-refresh while the tab is visible.
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 30000);
    return () => {
      clearInterval(t);
      // Bumping the sequence drops whatever is still in flight after unmount.
      deckRequest.begin();
    };
  }, [deckRequest, load]);

  useEffect(() => {
    // Audit rows name resources like `site_config` that are audited but have no
    // browsable table, so only the ones the explorer actually serves get a link.
    if (!visible.some((module) => module.id === 'database')) return;
    void readResourceCatalog()
      .then((list) => setBrowsable(new Set(list.map((resource) => resource.name))))
      .catch(() => undefined);
  }, [visible]);

  const renderPanel = useCallback(
    (kind: string): ReactNode => {
      switch (kind) {
        case 'metrics':
          return <MetricsPanel metrics={metrics} error={metricsError} />;
        case 'customerops':
          return (
            <CustomerOpsPanel
              metrics={metrics}
              {...(metricsError ? { error: metricsError } : {})}
            />
          );
        case 'learning':
          return <LearningEngagementPanel metrics={metrics} error={metricsError} />;
        case 'activity':
          return (
            <ActivityPanel
              rows={audit}
              error={auditError}
              browsable={browsable}
              canOpenAudit={visible.some((module) => module.id === 'audit')}
            />
          );
        case 'health':
          return (
            <HealthPanel
              metrics={metrics}
              metricsError={metricsError}
              config={siteConfig}
              error={siteConfigError}
              flags={flags}
              flagsError={flagsError}
              onRetry={refreshNow}
            />
          );
        case 'errors':
          return <ClientErrorsPanel />;
        default:
          return null;
      }
    },
    [
      audit,
      auditError,
      browsable,
      metrics,
      flags,
      flagsError,
      metricsError,
      refreshNow,
      siteConfig,
      siteConfigError,
      visible,
    ],
  );

  return (
    <AdminConsoleCanvas
      moduleId="dashboard"
      title={ADMIN_OVERVIEW_TITLE}
      subtitle={`Welcome back, ${greeting}`}
      channels={DASHBOARD_CHANNELS}
      presets={DASHBOARD_PRESETS}
      defaultPresetId="overview"
      renderPanel={renderPanel}
      barExtra={
        // The deck refreshes itself every 30s and used to say neither when the
        // numbers were taken nor how to take them again. On a fresh payload the
        // age reads "just now" before and after a click, so the spinner is the
        // only proof the click did anything.
        <button
          type="button"
          onClick={refreshNow}
          disabled={refreshing}
          aria-busy={refreshing}
          title="Refresh metrics, activity and health"
          className={cn(
            consoleChrome.badge,
            'gap-1 transition hover:border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] hover:text-ink disabled:opacity-60',
          )}
        >
          {refreshing ? (
            <Loader2 className="h-2.5 w-2.5 animate-spin" />
          ) : (
            <Activity className="h-2.5 w-2.5" />
          )}
          {refreshing
            ? 'refreshing'
            : metricsError || siteConfigError || auditError || flagsError
              ? 'degraded'
              : metrics
                ? 'live'
                : '…'}
          {metrics && !refreshing ? ` · ${relativeTime(metrics.generatedAt)}` : ''}
        </button>
      }
    />
  );
}

/** Cards reflow to the panel's width, not the viewport's: panels are columns. */
const CARD_GRID = 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-2';

function signedPercent(value: number): string {
  return `${value > 0 ? '+' : ''}${value}%`;
}

/** "of signups · 44%" — every funnel share is against the step before it. */
function shareOf(part: number, whole: number): string {
  return whole > 0 ? ` · ${Math.round((part / whole) * 100)}%` : '';
}

function ratio(value: number, max: number, label: string) {
  return max > 0 ? { ring: { value, max, label } } : {};
}

function SignupTrend({ metrics, className }: { metrics: AdminMetrics; className?: string }) {
  if (!metrics.signupsAvailable) {
    return (
      <p role="status" className="text-xs text-warn">
        Signup trend unavailable
      </p>
    );
  }
  return (
    <SeriesChart
      series={metrics.signups}
      label="Daily signup counts"
      tone="good"
      {...(className ? { className } : {})}
    />
  );
}

function MetricsPanel({ metrics, error }: { metrics: AdminMetrics | null; error?: string }) {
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
          icon={Users}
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
          icon={CreditCard}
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
          icon={Puzzle}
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
          icon={FileText}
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
          icon={UserPlus}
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
      icon={Filter}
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
          icon={UserPlus}
        />
        <StatCard
          label="Activated"
          value={funnel.activated.toLocaleString()}
          sub={`of signups${shareOf(funnel.activated, funnel.signups)}`}
          icon={Zap}
          tone="info"
          {...ratio(funnel.activated, funnel.signups, 'Activated of signups')}
        />
        <StatCard
          label="Hit the limit"
          value={funnel.hitLimit.toLocaleString()}
          sub={`of activated${shareOf(funnel.hitLimit, funnel.activated)}`}
          icon={Ban}
          tone="warn"
          {...ratio(funnel.hitLimit, funnel.activated, 'Hit the limit of activated')}
        />
        <StatCard
          label="Reached checkout"
          value={funnel.checkoutStarted.toLocaleString()}
          sub={`of signups${shareOf(funnel.checkoutStarted, funnel.signups)}`}
          icon={ShoppingCart}
          tone="accent"
          {...ratio(funnel.checkoutStarted, funnel.signups, 'Reached checkout of signups')}
        />
        <StatCard
          label="Paid"
          value={funnel.purchased.toLocaleString()}
          sub={`of checkouts${shareOf(funnel.purchased, funnel.checkoutStarted)}`}
          icon={BadgeCheck}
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
      icon={Play}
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
          icon={Play}
          tone="accent"
          {...ratio(quota.ranToday, quota.members, 'Members who ran code today')}
        />
        <StatCard
          label="Hit the limit"
          value={quota.hitLimit.toLocaleString()}
          sub={`of today's runners${shareOf(quota.hitLimit, quota.ranToday)}`}
          icon={Ban}
          tone="warn"
          {...ratio(quota.hitLimit, quota.ranToday, "Today's runners at the limit")}
        />
        <StatCard
          label="Ran this week"
          value={quota.ran7d.toLocaleString()}
          sub={`of ${quota.members.toLocaleString()} members${shareOf(quota.ran7d, quota.members)}`}
          icon={CalendarCheck}
          tone="info"
          {...ratio(quota.ran7d, quota.members, 'Members who ran this week')}
        />
        <StatCard
          label="Runners → paid"
          value={quota.converted7d.toLocaleString()}
          sub={`of this week's runners${shareOf(quota.converted7d, quota.ran7d)}`}
          icon={BadgeCheck}
          tone="good"
          {...ratio(quota.converted7d, quota.ran7d, "This week's runners who paid")}
        />
      </div>
    </MetricSection>
  );
}

function ActivityPanel({
  rows,
  error,
  browsable,
  canOpenAudit,
}: {
  rows: AuditRow[];
  error?: string;
  browsable: ReadonlySet<string>;
  /** The Audit log module rides the Database grant; without it the link would bounce. */
  canOpenAudit: boolean;
}) {
  const detail = useAdminDetail();
  const owner = useId();
  const openKey = detail?.spec?.owner === owner ? detail.spec.key : null;

  const recordLink = (row: AuditRow) =>
    row.record_id && browsable.has(row.resource)
      ? `/admin/data?resource=${row.resource}&open=${encodeURIComponent(row.record_id)}`
      : null;

  const openRow = (index: number) => {
    const row = rows[index];
    if (!row || !detail) return;
    const target = row.resource ? `${row.resource}${row.record_id ? `#${row.record_id}` : ''}` : '';
    const record = recordLink(row);
    detail.open({
      key: String(row.id),
      owner,
      title: row.summary ?? `${actionLabel(row.action)} ${row.resource}`,
      subtitle: `${row.actor_email ?? 'system'} · ${stampedTime(row.created_at)}`,
      icon: ScrollText,
      badges: (
        <span className={cn(consoleChrome.badge, actionColor(row.action))}>
          {actionLabel(row.action)}
        </span>
      ),
      body: (
        <AdminDetailSection
          title="Audit entry"
          fields={[
            { label: 'Entry', value: <span className="font-mono">#{row.id}</span> },
            { label: 'Action', value: <span className="font-mono">{row.action}</span> },
            { label: 'Actor', value: row.actor_email ?? 'system' },
            { label: 'Role', value: row.actor_role },
            { label: 'Resource', value: target ? <span className="font-mono">{target}</span> : '' },
            { label: 'When', value: stampedTime(row.created_at) },
            { label: 'IP', value: row.ip },
            {
              label: 'Request',
              value: row.request_id ? (
                <span className="break-all font-mono">{row.request_id}</span>
              ) : (
                ''
              ),
            },
            { label: 'Summary', value: row.summary, wide: true },
          ]}
        />
      ),
      actions: (
        <>
          {record ? (
            <GuardedLink to={record} className={btnCls}>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open record
            </GuardedLink>
          ) : null}
          {canOpenAudit ? (
            <GuardedLink to={`/admin/audit?open=${row.id}`} className={cn(btnCls, 'text-accent')}>
              <ScrollText className="h-3.5 w-3.5" aria-hidden="true" /> Open in Audit log
            </GuardedLink>
          ) : null}
        </>
      ),
      position: `${index + 1} of ${rows.length}`,
      onPrevious: index > 0 ? () => openRowRef.current(index - 1) : undefined,
      onNext: index < rows.length - 1 ? () => openRowRef.current(index + 1) : undefined,
    });
  };
  const openRowRef = useRef(openRow);
  openRowRef.current = openRow;

  const detailRef = useRef(detail);
  detailRef.current = detail;

  // A poll that brings the open entry back re-renders it with the fresh row;
  // one that has scrolled out of the feed closes.
  useEffect(() => {
    if (!openKey) return;
    const index = rows.findIndex((row) => String(row.id) === openKey);
    if (index >= 0) openRowRef.current(index);
    else detailRef.current?.close();
  }, [openKey, rows]);
  useEffect(
    () => () => {
      const current = detailRef.current;
      if (current?.spec?.owner === owner) current.close();
    },
    [owner],
  );

  // Same precedence as MetricsPanel: a failed 30s poll leaves the rows intact,
  // so blanking a feed the operator was reading is the wrong trade.
  if (error && rows.length === 0) {
    return (
      <p className={consoleChrome.empty} role="alert">
        Activity unavailable: {error}
      </p>
    );
  }
  if (rows.length === 0) return <p className={consoleChrome.empty}>No admin activity yet.</p>;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1">
      {error ? (
        <p className="text-[11px] text-warn">Last refresh failed — showing the previous feed.</p>
      ) : null}
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {rows.map((r, index) => {
          const target = r.resource ? `${r.resource}${r.record_id ? `#${r.record_id}` : ''}` : '';
          const record = recordLink(r);
          const active = openKey === String(r.id);
          const heading = (
            <>
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={cn('size-1.5 shrink-0 rounded-full bg-current', actionColor(r.action))}
                />
                <span className={cn('text-[10px] font-bold uppercase', actionColor(r.action))}>
                  {actionLabel(r.action)}
                </span>
                <span className="ml-auto text-[10px] text-ink3">{stampedTime(r.created_at)}</span>
              </span>
              <span
                className="block line-clamp-2 whitespace-normal text-xs text-ink2 [overflow-wrap:anywhere]"
                title={r.summary ?? ''}
              >
                {r.summary ?? `${r.action} ${r.resource}`}
              </span>
            </>
          );
          return (
            <li
              key={r.id}
              className={cn(
                'rounded-md border px-2 py-1 transition-colors',
                active
                  ? 'border-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_8%,transparent)]'
                  : 'border-[color:color-mix(in_srgb,var(--border)_50%,transparent)]',
              )}
            >
              {detail ? (
                <button
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => openRow(index)}
                  className="block w-full rounded text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
                >
                  {heading}
                </button>
              ) : (
                <div>{heading}</div>
              )}
              <p className="truncate text-[10px] text-ink3">
                {r.actor_email ?? 'system'}
                {target ? ' · ' : ''}
                {target && record ? (
                  <GuardedLink to={record} className="text-accent hover:underline">
                    {target}
                  </GuardedLink>
                ) : (
                  target
                )}
              </p>
            </li>
          );
        })}
      </ul>
      {canOpenAudit ? (
        <GuardedLink to="/admin/audit" className={cn(btnCls, 'mt-1 text-accent')}>
          <ScrollText className="h-3 w-3" /> View all operation history
        </GuardedLink>
      ) : null}
    </div>
  );
}

/**
 * Health rows share one neutral chrome, so "Maintenance ON" and "3 drifted" —
 * the two states here that need someone to act now — read exactly like "off"
 * and "up to date". The tone paints the value, which is where the reading is.
 */
function StatusChip({
  label,
  value,
  tone,
}: {
  label: string;
  value: ReactNode;
  tone?: 'bad' | 'warn';
}) {
  return (
    <div
      className={cn(
        consoleChrome.statusChip,
        tone === 'bad' && 'border-[color:color-mix(in_srgb,var(--bad)_40%,transparent)]',
        tone === 'warn' && 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)]',
      )}
    >
      <span className={consoleChrome.statusChipLabel}>{label}</span>
      <span
        className={cn(
          consoleChrome.statusChipValue,
          tone === 'bad' && 'bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad',
          tone === 'warn' && 'bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
        )}
      >
        {value}
      </span>
    </div>
  );
}

function HealthPanel({
  metrics,
  metricsError,
  config,
  error,
  flags,
  flagsError,
  onRetry,
}: {
  metrics: AdminMetrics | null;
  metricsError: string;
  config: SiteConfig | null;
  error?: string;
  flags: AdminFeatureFlagSnapshot | null;
  flagsError: string;
  onRetry: () => void;
}) {
  // The site config and the metrics are separate reads, and each section below
  // reports its own state. A failed config read used to replace the whole
  // panel, so schema drift and a dead database went unreported for exactly as
  // long as Site Config was down.
  if (!config && !metrics && !error && !metricsError) return <LoadingLine>Loading…</LoadingLine>;
  const flagsOn = flags ? flags.flags.filter((flag) => flag.effective).length : 0;
  const flagsHealth = flags ? flagStoreHealth(flags) : null;
  const flagsChip: { value: string; tone?: 'bad' | 'warn' } = !flags
    ? flagsError
      ? { value: 'unavailable', tone: 'bad' }
      : { value: '…' }
    : flagsHealth === 'unavailable'
      ? { value: `${flagsOn}/${flags.flags.length} on · storage unavailable`, tone: 'bad' }
      : flagsHealth === 'degraded'
        ? { value: `${flagsOn}/${flags.flags.length} on · storage degraded`, tone: 'warn' }
        : { value: `${flagsOn}/${flags.flags.length} on` };
  const migration = metrics?.health.migration;
  const seeds = metrics?.health.seeds;
  const seedStatus = metrics?.health.seedStatus;
  const dbLatencyMs = metrics?.health.dbLatencyMs;
  // Learn only cares about its own seeds — jobtrace belongs to the Jobs product,
  // so `seeds.jobSources` stays out of both the total and the fallback count.
  const learnSeedTotal = 2;
  const currentSeeds = seedStatus?.available
    ? [seedStatus.achievements, seedStatus.content].filter(
        (seed) => seed.rowCount > 0 && seed.checksumCurrent,
      ).length
    : seeds
      ? [seeds.achievements, seeds.contentCourses].filter((count) => count > 0).length
      : 0;
  const { label: migrationLabel, tone: migrationTone } = migrationStatus(migration);
  // The gauge reads the same facts as the chips below it, one segment each.
  const checks: HealthCheck[] = [
    {
      label: 'Maintenance',
      state: config ? (config.maintenance?.enabled ? 'bad' : 'good') : error ? 'bad' : 'unknown',
    },
    {
      label: 'Flags',
      state: flagsChip.tone ?? (flags ? 'good' : 'unknown'),
    },
    {
      label: 'Database',
      state: !metrics
        ? metricsError
          ? 'bad'
          : 'unknown'
        : metricsError
          ? 'warn'
          : dbLatencyMs == null
            ? 'bad'
            : 'good',
    },
    { label: 'Migrations', state: metrics ? (migrationTone ?? 'good') : 'unknown' },
    {
      label: 'Seeds',
      state: metrics ? (currentSeeds === learnSeedTotal ? 'good' : 'warn') : 'unknown',
    },
  ];
  return (
    <div className="space-y-1.5 text-xs">
      <div className="flex items-start justify-between gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)] px-2.5 py-2">
        <HealthGauge checks={checks} />
        <InfoButton
          label="About the health checks"
          icon={HeartPulse}
          align="end"
          info={{
            title: 'Health checks',
            summary:
              'Five checks, one segment each: green is fine, amber needs a look, red needs someone now, grey has not been read yet.',
            points: [
              'Maintenance: the learner-facing maintenance notice (red while it is on). Flip it in Site Config.',
              'Flags: the flag store the API enforces, including a degraded or unavailable store.',
              'Database: a live latency probe on every poll; a failed probe is unreachable, never a latency.',
              'Migrations and Seeds: the applied schema and bootstrap seed checksums against this binary.',
            ],
            note: 'If a whole metrics poll fails, the database reads unknown rather than its last latency, and the chips keep the previous schema state under a notice.',
          }}
        />
      </div>
      {config ? (
        <>
          {/* The maintenance notice is flipped from /config in this same console, so a
              config read that failed after the first one leaves these chips
              describing a site that may already have changed. */}
          {error ? (
            <p className="text-[11px] text-warn">
              Last refresh failed — showing the previous health state.
            </p>
          ) : null}
          <StatusChip
            label="Maintenance notice"
            value={config.maintenance?.enabled ? 'ON' : 'off'}
            {...(config.maintenance?.enabled ? { tone: 'bad' as const } : {})}
          />
        </>
      ) : error ? (
        <div className="flex flex-wrap items-center gap-2 text-bad" role="alert">
          <span>{error}</span>
          <button type="button" className={btnCls} onClick={onRetry}>
            Retry
          </button>
        </div>
      ) : (
        // Still in flight: the metrics read often lands first, and this used to
        // flash "could not be loaded" with a Retry for a read nobody had lost.
        <StatusChip label="Maintenance notice" value="…" />
      )}
      <StatusChip
        label="Flags"
        value={flagsChip.value}
        {...(flagsChip.tone ? { tone: flagsChip.tone } : {})}
      />
      {metrics?.health ? (
        <div className="space-y-1.5 border-t border-edge pt-1.5">
          {/* A whole metrics read fails exactly when the database is down (the
              count tiles stop being served from cache), and the chips below
              kept the last healthy latency with nothing saying it was old. */}
          {metricsError ? (
            <p role="status" className="text-[11px] text-warn">
              Last metrics refresh failed — schema and seed chips are from the previous read.
            </p>
          ) : null}
          {/* A probe that failed has no latency; the time it took to fail read
              as a healthy database while the counts came from cache. */}
          <StatusChip
            label="DB"
            value={
              metricsError ? 'unknown' : dbLatencyMs == null ? 'unreachable' : `${dbLatencyMs}ms`
            }
            {...(metricsError
              ? { tone: 'warn' as const }
              : dbLatencyMs == null
                ? { tone: 'bad' as const }
                : {})}
          />
          <StatusChip
            label="Schema"
            value={(() => {
              const applied = migration?.appliedVersion || metrics.health.schemaVersion || '—';
              const latest = migration?.latestVersion || '—';
              // Migration names are long enough that "x / x" wrapped onto two
              // lines to say the schema is current. Show the pair only when it
              // is actually a pair.
              return applied === latest ? applied : `${applied} / ${latest}`;
            })()}
          />
          <StatusChip
            label="Migrations"
            value={migrationLabel}
            {...(migrationTone ? { tone: migrationTone } : {})}
          />
          <StatusChip
            label="Seeds"
            value={`${currentSeeds}/${learnSeedTotal} ${seedStatus?.available ? 'current' : 'ready'}`}
          />
        </div>
      ) : metricsError ? (
        <p className="border-t border-edge pt-1.5 text-bad" role="alert">
          Database and schema status unavailable: {metricsError}
        </p>
      ) : null}
      {config ? (
        <p className="text-[11px] text-ink3">Hero slug: {config.homeHeroPageSlug || '—'}</p>
      ) : null}
    </div>
  );
}

/**
 * Learning engagement — catalog, new learners and retention from admin metrics.
 *
 * Reads the workbench's copy of `/api/admin/metrics` rather than fetching its
 * own: the dashboard was making the same request twice on every mount, and this
 * panel had no share of the 30s refresh.
 */
function LearningEngagementPanel({
  metrics,
  error,
}: {
  metrics: AdminMetrics | null;
  error?: string;
}) {
  if (!metrics) {
    if (error)
      return (
        <p className={cn(consoleChrome.empty, 'text-bad')} role="alert">
          {error}
        </p>
      );
    return <LoadingLine>Loading…</LoadingLine>;
  }
  const { content, users } = metrics;
  return (
    <div className="space-y-3 text-xs">
      {error ? (
        <p role="status" className="text-[11px] text-warn">
          Last refresh failed — showing the previous engagement metrics.
        </p>
      ) : null}
      <div className={CARD_GRID}>
        <StatCard
          label="Active problems"
          value={content.problems.toLocaleString()}
          icon={Puzzle}
          tone="info"
          info={{ summary: 'Problems live in the learner catalog.', note: COUNTS_NOTE }}
        />
        <StatCard
          label="Active courses"
          value={content.courses.toLocaleString()}
          icon={GraduationCap}
          tone="accent"
          info={{ summary: 'Courses live in the learner catalog.', note: COUNTS_NOTE }}
        />
        <StatCard
          label="Active items"
          value={content.items.toLocaleString()}
          icon={Layers}
          tone="neutral"
          info={{
            summary: 'Lessons, readings, quizzes and problems inside live courses.',
            note: COUNTS_NOTE,
          }}
        />
        <StatCard
          wrapperClassName="col-span-full"
          label="New learners · 7d"
          value={users.new7d.toLocaleString()}
          sub={`${users.prev7d.toLocaleString()} the week before · ${users.total.toLocaleString()} in all`}
          icon={UserPlus}
          tone="good"
          delta={{ value: users.new7d - users.prev7d, label: 'vs prev 7d', goodWhen: 'up' }}
          info={{
            summary:
              'Accounts created in the last seven days against the seven before, with the 14-day daily series.',
            note: `${COUNTS_NOTE} The daily series is read fresh on every poll.`,
          }}
        >
          <SignupTrend metrics={metrics} className="h-10" />
        </StatCard>
      </div>
      <RetentionSection metrics={metrics} />
    </div>
  );
}

/**
 * The acquisition block the API has always returned beside the funnel: does an
 * activated learner come back, and does a free one become Pro. Hidden on an
 * API that predates it; "unavailable" — never zeros — when its read failed.
 */
function RetentionSection({ metrics }: { metrics: AdminMetrics }) {
  const acquisition = metrics.acquisition;
  if (metrics.acquisitionAvailable === false) {
    return (
      <p role="status" className="text-[11px] text-warn">
        Retention metrics unavailable.
      </p>
    );
  }
  if (!acquisition) return null;
  const { d1, d7, d30, freeToPro, paidD30, activityDays } = acquisition;
  const habit = [
    activityDays.one,
    activityDays.two,
    activityDays.threeToFive,
    activityDays.sixToTen,
    activityDays.elevenPlus,
  ];
  const active = habit.reduce((sum, count) => sum + count, 0);
  const cohort = (label: string, day: number, metric: typeof d1) => (
    <StatCard
      label={label}
      value={metric.eligible > 0 ? metric.retained.toLocaleString() : '—'}
      sub={`of ${metric.eligible.toLocaleString()} back on day ${day}`}
      icon={Repeat}
      tone="info"
      {...ratio(metric.retained, metric.eligible, `${label} retention`)}
    />
  );
  return (
    <MetricSection
      title={`Retention · activated in ${acquisition.windowDays}d`}
      icon={Repeat}
      data-testid="retention"
      aria-label="Retention"
      meta={`${acquisition.activated.toLocaleString()} activated`}
      info={{
        summary: `Members who did something within 24 hours of signing up in the last ${acquisition.windowDays} days, and whether they came back.`,
        points: [
          'D1, D7 and D30 count activity on exactly that day after activation, over members activated long enough ago to be measured.',
          'Free → Pro: activated while free, then started Pro (trial, paid or comp).',
          'Paid D30: first paid 30–90 days ago and active again on day 30.',
          'Active days: how many distinct days each active member did anything in the window — one day is a bounce, eleven or more is a habit.',
        ],
        note: FUNNEL_NOTE,
      }}
    >
      <div className={CARD_GRID}>
        {cohort('Day 1', 1, d1)}
        {cohort('Day 7', 7, d7)}
        {cohort('Day 30', 30, d30)}
        <StatCard
          label="Free → Pro"
          value={freeToPro.converted.toLocaleString()}
          sub={`of ${freeToPro.eligible.toLocaleString()} activated while free`}
          icon={TrendingUp}
          tone="good"
          {...ratio(freeToPro.converted, freeToPro.eligible, 'Free to Pro conversion')}
        />
        <StatCard
          label="Paid D30"
          value={paidD30.retained.toLocaleString()}
          sub={`of ${paidD30.eligible.toLocaleString()} paid 30–90 days ago`}
          icon={BadgeCheck}
          tone="good"
          {...ratio(paidD30.retained, paidD30.eligible, 'Paid members back on day 30')}
        />
        <StatCard
          label={`Active days · ${acquisition.windowDays}d`}
          value={active.toLocaleString()}
          sub={`1 day ${activityDays.one} · 2 ${activityDays.two} · 3–5 ${activityDays.threeToFive} · 6–10 ${activityDays.sixToTen} · 11+ ${activityDays.elevenPlus}`}
          icon={CalendarCheck}
          tone="accent"
          bars={habit}
        />
      </div>
    </MetricSection>
  );
}
