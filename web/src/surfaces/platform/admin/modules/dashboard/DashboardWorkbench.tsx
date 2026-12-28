import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIcon,
  BookOpenIcon,
  BugIcon,
  LifeBuoyIcon,
  Loader2Icon,
  ScrollTextIcon,
  ShieldIcon,
  TrendingUpIcon,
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
import { cn } from '@linearbits/shared/ui/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import {
  fetchAdminFeatureFlags,
  type AdminFeatureFlagSnapshot,
} from '@admin/modules/flags/featureFlagsApi';
import { readAdminMetrics, readAdminSiteConfig, readResourceCatalog } from './useDashboardStats';
import { ClientErrorsPanel } from './ClientErrorsPanel';
import { CustomerOpsPanel } from './CustomerOpsPanel';
import { MetricsPanel } from './DashboardMetricsPanel';
import { ActivityPanel } from './DashboardActivityPanel';
import { HealthPanel } from './DashboardHealthPanel';
import { LearningEngagementPanel } from './DashboardLearningPanel';
import { fetchAuditFeed, type AdminMetrics, type AuditRow } from './metricsApi';

export const DASHBOARD_CHANNELS: AdminChannelDef[] = [
  { kind: 'metrics', label: 'Metrics', icon: TrendingUpIcon, accent: '#34d399', weight: 1.2 },
  {
    kind: 'customerops',
    label: 'Customer ops',
    icon: LifeBuoyIcon,
    accent: '#f472b6',
    weight: 1.25,
    fill: true,
  },
  { kind: 'learning', label: 'Learning', icon: BookOpenIcon, accent: '#2dd4bf', weight: 0.95 },
  {
    kind: 'activity',
    label: 'Activity',
    icon: ScrollTextIcon,
    accent: '#818cf8',
    weight: 1.1,
    fill: true,
  },
  { kind: 'health', label: 'Health', icon: ShieldIcon, accent: '#38bdf8', weight: 0.9 },
  {
    kind: 'errors',
    label: 'Client errors',
    icon: BugIcon,
    accent: '#f87171',
    weight: 1.0,
    fill: true,
  },
];

/** Where every overview number comes from, said once and reused by the cards. */
const POLL_NOTE =
  'The overview polls /api/admin/metrics every 30 seconds while this tab is visible. A failed poll keeps the previous figures under a "Last refresh failed" notice instead of showing zeros.';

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
          tabIndex={refreshing ? -1 : 0}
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
            <Loader2Icon className="h-2.5 w-2.5 animate-spin" />
          ) : (
            <ActivityIcon className="h-2.5 w-2.5" />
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
