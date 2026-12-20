import { useEffect, useRef, useState } from 'react';
import { pullAdminContentCatalogSummary } from '@linearbits/shared/api/contentApi';
import {
  getAdminSiteConfig,
  listAdminPages,
  listAdminUsers,
} from '@linearbits/shared/api/adminUsersApi';
import { fetchAdminFeedbackStats } from '@linearbits/shared/feedback/adminFeedbackApi';
import { fetchResourceCatalog, listResource } from '@admin/modules/data/resourceApi';
import {
  fetchAdminFeatureFlags,
  flagStoreHealth,
  hasOverride,
} from '@admin/modules/flags/featureFlagsApi';
import { fetchAccessPolicy } from '@admin/modules/access/accessApi';
import { fetchCompanies } from '@admin/modules/companies/companiesApi';
import { listComps } from '@admin/modules/comps/compsApi';
import { fetchCommunityOverview } from '@admin/modules/community/communityApi';
import { fetchEngagementReport } from '@admin/modules/analytics/engagementApi';
import { readSharedAdminBillingCatalog } from '@admin/modules/billing/billingCatalogApi';
import { fetchMailRegistry } from '@admin/modules/templates/templatesApi';
import { listPromoCodes } from '@admin/modules/growth/growthApi';
import { fetchJobsKpis } from '@/lib/jobsPlatform/kpisApi';
import { fetchAdminExtensions } from '@admin/modules/extensions/extensionsAdminApi';
import { DOC_PAGES, SYSTEM_COMPONENTS } from '@admin/modules/docs/docsContent';
import {
  fetchAdminMetrics,
  fetchAuditTotal,
  migrationStatus,
  type AdminMetrics,
} from './metricsApi';
import { fetchClientErrors } from '@admin/modules/dashboard/clientErrorsApi';
import { currentAccountSession, registerAccountSessionReset } from '@/lib/session/accountSession';
import { countLabel } from '@/lib/utils/plural';

export type DashboardStat = {
  label: string;
  loading: boolean;
  /**
   * The teaser fetch failed. Consumers must not read this as module health: the
   * four metrics-backed teasers share one round-trip, so a single hiccup on
   * `/api/admin/metrics` degrades four cards at once while every module opens
   * and works normally.
   */
  error?: boolean;
};

export type DashboardStatsMap = Record<string, DashboardStat>;

const LOADING: DashboardStat = { label: 'Loading…', loading: true };

/** A teaser that could not be fetched; the message is operator-facing copy. */
class StatUnavailableError extends Error {}

function emptyStats(): DashboardStatsMap {
  return Object.fromEntries(Object.keys(FETCHERS).map((id) => [id, { ...LOADING }]));
}

/**
 * Callers that overlap share one request; the first call after it settles starts
 * a fresh one, so nothing is cached past the round-trip.
 */
function shareInFlight<T>(read: () => Promise<T>): () => Promise<T> {
  let inFlight: Promise<T> | null = null;
  registerAccountSessionReset(() => {
    inFlight = null;
  });
  return () => {
    if (!inFlight) {
      const pending = read().finally(() => {
        if (inFlight === pending) inFlight = null;
      });
      inFlight = pending;
    }
    return inFlight;
  };
}

/** The Operations overview deck and its module teasers read these on the same mount. */
export const readAdminMetrics = shareInFlight(() => fetchAdminMetrics());
export const readAdminSiteConfig = shareInFlight(() => getAdminSiteConfig());
export const readResourceCatalog = shareInFlight(() => fetchResourceCatalog());

/** One round-trip for all four count-style teasers. */
function loadMetrics(): Promise<AdminMetrics | null> {
  return readAdminMetrics().then((res) => (res.ok ? res.data : null));
}

async function contentStat(): Promise<string> {
  const m = await loadMetrics();
  if (!m) throw new StatUnavailableError('Catalog unavailable');
  return `${countLabel(m.content.problems, 'active problem')} · ${countLabel(m.content.courses, 'active course')}`;
}

async function usersStat(): Promise<string> {
  const m = await loadMetrics();
  if (!m) throw new StatUnavailableError('Stats unavailable');
  return countLabel(m.users.total, 'registered user');
}

async function billingStat(): Promise<string> {
  const m = await loadMetrics();
  if (!m?.ops?.revenue) throw new StatUnavailableError('Stats unavailable');
  return countLabel(m.ops.revenue.payingActive, 'paying account');
}

async function pagesStat(): Promise<string> {
  const m = await loadMetrics();
  if (!m) throw new StatUnavailableError('Stats unavailable');
  return `${countLabel(m.pages.total, 'page')} · ${m.pages.published} live`;
}

async function configStat(): Promise<string> {
  const cfg = await readAdminSiteConfig();
  if (!cfg) throw new StatUnavailableError('Config unavailable');
  const hero = cfg.homeHeroPageSlug ? `hero: ${cfg.homeHeroPageSlug}` : 'default hero';
  if (cfg.maintenance?.enabled) return `${hero} · Maintenance notice on`;
  return `${hero} · no maintenance notice`;
}

/**
 * Read from the flag API, not from the site config.
 *
 * The teaser used to evaluate the learner's config document with this build's
 * registry, which reports what the console *believes* rather than what the API
 * enforces — the two disagreeing is exactly the condition worth surfacing.
 */
async function flagsStat(): Promise<string> {
  const snapshot = await fetchAdminFeatureFlags();
  if (!snapshot.ok) throw new StatUnavailableError(snapshot.error);
  const on = snapshot.data.flags.filter((flag) => flag.effective).length;
  const overrides = snapshot.data.flags.filter(hasOverride).length;
  const base = `${on}/${snapshot.data.flags.length} on · ${countLabel(overrides, 'override')}`;
  // Three states, matching the Flags workbench and the Site Config summary. A
  // degraded read means these counts are last-known values, not fresh ones, and
  // reporting that as healthy hid a live outage behind a green teaser.
  switch (flagStoreHealth(snapshot.data)) {
    case 'unavailable':
      return `${base} · storage unavailable`;
    case 'degraded':
      return `${base} · storage degraded (stale reads)`;
    default:
      return base;
  }
}

async function templatesStat(): Promise<string> {
  const res = await fetchMailRegistry();
  if (!res.ok) throw new StatUnavailableError('Mail registry unavailable');
  const count = res.data.templates.length + res.data.messages.length;
  const delivery = res.data.delivery.configured
    ? `delivery via ${res.data.delivery.provider}`
    : 'delivery not configured';
  return `${count} mail template${count === 1 ? '' : 's'} · ${delivery}`;
}

async function databaseStat(): Promise<string> {
  // Catalog is schema metadata (not row lists). No count-only endpoint exists;
  // billing/users/content teasers use /api/admin/metrics instead of full lists.
  const list = await readResourceCatalog();
  const editable = list.filter((r) => !r.readOnly).length;
  return `${countLabel(list.length, 'table')} · ${editable} editable`;
}

async function interviewStat(): Promise<string> {
  const { total } = await listResource('interview_sessions', {
    start: 0,
    end: 1,
    sort: 'updated_at',
    order: 'desc',
  });
  return countLabel(total, 'interview session');
}

async function feedbackStat(): Promise<string> {
  const stats = await fetchAdminFeedbackStats();
  if (!stats) throw new StatUnavailableError('Feedback unavailable');
  return `${stats.open} open · ${stats.total} total`;
}

// Reads the module's own overview, gated on the Community grant like the card.
async function communityStat(): Promise<string> {
  const res = await fetchCommunityOverview();
  if (!res.ok) throw new StatUnavailableError('Community unavailable');
  if (!res.data.available) return 'Not installed on this environment';
  const live = res.data.comments.live;
  return `${countLabel(live, 'live comment')} · ${res.data.comments.last7d} this week`;
}

// The Jobs KPI read is Site Config manage, the same grant that opens the card.
async function jobsStat(): Promise<string> {
  const res = await fetchJobsKpis();
  if (!res.ok) throw new StatUnavailableError('Jobs unavailable');
  const { candidates, outbox, employers } = res.data;
  const waiting =
    outbox.notificationDead +
    outbox.forwardStuck +
    outbox.emailApplyNeedsReview +
    employers.manualPending;
  const apps = `${candidates.applications.toLocaleString()} tracked ${candidates.applications === 1 ? 'application' : 'applications'}`;
  return `${apps} · ${waiting > 0 ? `${waiting} need attention` : 'all clear'}`;
}

async function analyticsStat(): Promise<string> {
  const res = await fetchEngagementReport(new URLSearchParams({ period: 'weekly' }));
  if (!res.ok) throw new StatUnavailableError('Analytics unavailable');
  return `${countLabel(res.data.overview.activeUsers, 'active user')} this week`;
}

// Owner-only, like the module it teases. A non-owner never sees the card, so
// the 403 this would return for them is unreachable rather than swallowed.
async function accessStat(): Promise<string> {
  const res = await fetchAccessPolicy();
  if (!res.ok) throw new StatUnavailableError('Access policy unavailable');
  const admins = res.data.admins;
  const owners = admins.filter((row) => row.admin_role === 'owner').length;
  return `${admins.length} with console access · ${countLabel(owners, 'owner')}`;
}

// Owner-only, like the module it teases. Counts what is live rather than the
// full history: a card reading "40 gifts" when 38 have expired says nothing.
// The ledger is paged (50 by default), so the counts are the server's filtered
// totals — counting the rows of an unpaged read only ever saw the newest page.
async function compsStat(): Promise<string> {
  const [active, pending] = await Promise.all([
    listComps({ status: 'active', start: 0, end: 1 }),
    listComps({ status: 'pending', start: 0, end: 1 }),
  ]);
  if (!active.ok || !pending.ok) throw new StatUnavailableError('Gift ledger unavailable');
  return `${active.data.total} active · ${pending.data.total} awaiting claim`;
}

// Owner-only. Companies whose people have Pro now, not every checkout ever started.
async function companiesStat(): Promise<string> {
  const res = await fetchCompanies();
  if (!res.ok) throw new StatUnavailableError('Companies unavailable');
  const live = res.data.companies.filter((company) => company.active);
  const seats = live.reduce((sum, company) => sum + company.seats_used, 0);
  return `${countLabel(live.length, 'active company', 'active companies')} · ${countLabel(seats, 'seat')} used`;
}

async function billingCatalogStat(): Promise<string> {
  const catalog = await readSharedAdminBillingCatalog();
  if (!catalog) throw new StatUnavailableError('Catalog unavailable');
  // Both sides filter on `active`: the admin catalog route reads `CatalogAll`, so
  // it returns deactivated rows too, and a launcher tile counting those would
  // overstate what is actually on sale.
  const activePlans = catalog.plans.filter((plan) => plan.active !== false).length;
  const activeOffers = catalog.offers.filter((offer) => offer.active !== false).length;
  const planLabel = activePlans === 1 ? 'plan' : 'plans';
  const offerLabel = activeOffers === 1 ? 'offer' : 'offers';
  return `${activePlans} ${planLabel} · ${activeOffers} ${offerLabel}`;
}

// Rides the Database grant server-side, exactly like the module.
async function auditStat(): Promise<string> {
  const res = await fetchAuditTotal();
  if (!res.ok) throw new StatUnavailableError('Audit log unavailable');
  return `${res.total.toLocaleString()} audited ${res.total === 1 ? 'action' : 'actions'}`;
}

// Site Config manage, like the module: open error groups over the last day.
async function errorsStat(): Promise<string> {
  const res = await fetchClientErrors('24h', 1, 0, 'open');
  if (!res.ok) throw new StatUnavailableError('Error inbox unavailable');
  return `${countLabel(res.total, 'open error group')} · 24 h`;
}

// Owner-only, like the module; reads the health block the overview already loads.
async function systemStat(): Promise<string> {
  const m = await loadMetrics();
  if (!m?.health) throw new StatUnavailableError('Health unavailable');
  const db = m.health.dbLatencyMs === null ? 'DB not answering' : `DB ${m.health.dbLatencyMs}ms`;
  return `${db} · migrations ${migrationStatus(m.health.migration).label}`;
}

// Owner-only, like the module: mounted /api/ext modules and how many ext_* flags are on.
async function extensionsStat(): Promise<string> {
  const res = await fetchAdminExtensions();
  if (!res.ok) throw new StatUnavailableError('Extensions unavailable');
  const on = res.data.flags.filter((flag) => flag.effective).length;
  return `${countLabel(res.data.modules.length, 'API module')} · ${on} of ${res.data.flags.length} flags on`;
}

/** A pack-contributed console has no stats contract, so its teaser says what it is. */
async function extensionModuleStat(): Promise<string> {
  return 'Installed extension';
}

async function growthStat(): Promise<string> {
  const res = await listPromoCodes({ status: 'live' });
  if (!res.ok) throw new StatUnavailableError('Promo codes unavailable');
  const converted = res.data.items.reduce((sum, code) => sum + code.stats.converted, 0);
  return `${countLabel(res.data.total, 'live promo code')} · ${converted} converted`;
}

/** The handbook is bundled with the console, so its teaser needs no request. */
async function docsStat(): Promise<string> {
  return `${countLabel(DOC_PAGES.length, 'guide')} · ${countLabel(SYSTEM_COMPONENTS.length, 'system component')}`;
}

async function erpPlatformStat(): Promise<string> {
  try {
    const { fetchErpRuntimeState } = await import('@/lib/erpPlatform/runtimeStatus');
    if ((await fetchErpRuntimeState()).state === 'offline') return 'ERP runtime offline';
    const { fetchPlatformTenantSummaries } = await import('@erp-platform/api/platformApi');
    const tenants = await fetchPlatformTenantSummaries();
    const active = tenants.filter(
      (t) => t.is_active !== false && String(t.status ?? '').toLowerCase() !== 'suspended',
    ).length;
    return `${countLabel(tenants.length, 'ERP tenant')} · ${active} active`;
  } catch {
    return 'Multi-tenant ERP ops';
  }
}

/**
 * Scoped fetchers for operators below the owner. `/api/admin/metrics` is gated
 * on Revenue view, which only some of them hold, so the teasers of the other
 * modules read their own module's endpoints instead.
 */
async function scopedUsersStat(): Promise<string> {
  const { total } = await listAdminUsers({ start: 0, end: 1 });
  return countLabel(total, 'registered user');
}

async function scopedContentStat(): Promise<string> {
  const summary = await pullAdminContentCatalogSummary();
  if (!summary) throw new StatUnavailableError('Catalog unavailable');
  return `${countLabel(summary.problems, 'problem item')} · ${countLabel(summary.courses, 'course')} (incl. archived)`;
}

async function scopedPagesStat(): Promise<string> {
  const pages = await listAdminPages();
  const live = pages.filter((p) => p.published).length;
  return `${countLabel(pages.length, 'page')} · ${live} live`;
}

const FETCHERS: Record<string, () => Promise<string>> = {
  content: contentStat,
  users: usersStat,
  // People lists the same accounts, read on the same Accounts grant.
  people: usersStat,
  billing: billingStat,
  'billing-catalog': billingCatalogStat,
  pages: pagesStat,
  database: databaseStat,
  config: configStat,
  flags: flagsStat,
  templates: templatesStat,
  interview: interviewStat,
  feedback: feedbackStat,
  access: accessStat,
  comps: compsStat,
  companies: companiesStat,
  audit: auditStat,
  errors: errorsStat,
  system: systemStat,
  extensions: extensionsStat,
  community: communityStat,
  analytics: analyticsStat,
  growth: growthStat,
  ml: async () => 'Rule-based tools and anomalies',
  docs: docsStat,
  jobs: jobsStat,
  'erp-platform': erpPlatformStat,
};

/** Role-safe alternatives that avoid the admin-only metrics endpoint. */
const SCOPED_FETCHERS: Readonly<Record<string, () => Promise<string>>> = {
  content: scopedContentStat,
  users: scopedUsersStat,
  people: scopedUsersStat,
  // The Revenue card is shown only with Revenue view, which is exactly what
  // `/api/admin/metrics` checks. Counting paid plans through `/api/admin/users`
  // needed the Accounts grant instead, so an admin holding Revenue alone got a
  // permanently failed teaser.
  billing: billingStat,
  pages: scopedPagesStat,
  // Feedback + billing catalog already expose role-gated list endpoints.
  feedback: feedbackStat,
  'billing-catalog': billingCatalogStat,
  community: communityStat,
  jobs: jobsStat,
  'erp-platform': erpPlatformStat,
};

/**
 * Settled teaser labels, kept across mounts so returning to the launcher or the
 * overview paints the last labels at once instead of a grid of "Loading…" and
 * a fresh ~12-request fan-out. Keyed by viewer and fetcher scope, because the
 * scoped and metrics-backed fetchers word the same card differently.
 */
const TEASER_TTL_MS = 60_000;
const MAX_CACHED_TEASERS = 64;
const teaserCache = new Map<string, { stat: DashboardStat; at: number }>();
const teaserInFlight = new Map<string, Promise<string>>();

/** Test seam; also safe to call when the signed-in operator changes. */
export function clearDashboardStatsCache(): void {
  teaserCache.clear();
  teaserInFlight.clear();
}

registerAccountSessionReset(clearDashboardStatsCache);

function teaserKey(viewerId: string, allowGlobalMetrics: boolean, id: string): string {
  const epoch = currentAccountSession().identityEpoch;
  return `${epoch}|${viewerId}|${allowGlobalMetrics ? 'global' : 'scoped'}|${id}`;
}

function cachedTeaser(key: string): { stat: DashboardStat; at: number } | undefined {
  const entry = teaserCache.get(key);
  if (entry) {
    teaserCache.delete(key);
    teaserCache.set(key, entry);
  }
  return entry;
}

function storeTeaser(key: string, label: string): void {
  teaserCache.delete(key);
  teaserCache.set(key, { stat: { label, loading: false }, at: Date.now() });
  while (teaserCache.size > MAX_CACHED_TEASERS) {
    teaserCache.delete(teaserCache.keys().next().value!);
  }
}

function seedStats(
  viewerId: string,
  allowGlobalMetrics: boolean,
  ids: readonly string[],
): DashboardStatsMap {
  const stats = emptyStats();
  for (const id of ids) {
    const hit = cachedTeaser(teaserKey(viewerId, allowGlobalMetrics, id));
    if (hit) stats[id] = hit.stat;
  }
  return stats;
}

function readTeaser(key: string, fetchStat: () => Promise<string>): Promise<string> {
  let pending = teaserInFlight.get(key);
  if (!pending) {
    const startedEpoch = currentAccountSession().identityEpoch;
    const request = fetchStat().then(
      (label) => {
        if (currentAccountSession().identityEpoch === startedEpoch) {
          storeTeaser(key, label);
        }
        return label;
      },
      (reason: unknown) => {
        // Failures are not cached: the next mount retries instead of repeating them.
        teaserCache.delete(key);
        throw reason;
      },
    );
    pending = request.finally(() => {
      if (teaserInFlight.get(key) === pending) teaserInFlight.delete(key);
    });
    teaserInFlight.set(key, pending);
  }
  return pending;
}

/**
 * Parallel per-module teaser stats for the admin dashboard deck. Labels younger
 * than the TTL are reused without a request; older ones render immediately and
 * refresh in the background.
 *
 * Every teaser reads a route its module's view grant may call (the Site Config
 * read included), so a view-only operator gets the same live labels as a manager.
 */
export function useDashboardStats(
  moduleIds: readonly string[] = Object.keys(FETCHERS),
  allowGlobalMetrics = false,
  viewerId = '',
): DashboardStatsMap {
  const requestKey = Array.from(new Set(moduleIds)).sort().join('|');
  const seedKey = `${viewerId}#${allowGlobalMetrics}#${requestKey}`;
  const [stats, setStats] = useState<DashboardStatsMap>(() =>
    seedStats(viewerId, allowGlobalMetrics, requestKey.split('|').filter(Boolean)),
  );
  const seededFor = useRef(seedKey);

  useEffect(() => {
    let cancelled = false;
    const ids = requestKey.split('|').filter(Boolean);
    const entries = ids
      .map((id) => {
        const fallback = id.startsWith('ext-') ? extensionModuleStat : undefined;
        if (allowGlobalMetrics) return [id, FETCHERS[id] ?? fallback] as const;
        return [id, SCOPED_FETCHERS[id] ?? FETCHERS[id] ?? fallback] as const;
      })
      .filter((entry): entry is readonly [string, () => Promise<string>] => Boolean(entry[1]));

    if (seededFor.current !== seedKey) {
      seededFor.current = seedKey;
      setStats(seedStats(viewerId, allowGlobalMetrics, ids));
    }
    const now = Date.now();
    // Started in one tick so `loadMetrics()`'s single-flight dedupe still
    // collapses the four metrics-backed teasers into one request — but each
    // result lands on its own, so one slow roster no longer holds the other
    // cards on "Loading…".
    for (const [id, fetchStat] of entries) {
      const key = teaserKey(viewerId, allowGlobalMetrics, id);
      const hit = cachedTeaser(key);
      if (hit && now - hit.at < TEASER_TTL_MS) continue;
      void readTeaser(key, fetchStat).then(
        (label) => {
          if (!cancelled) setStats((prev) => ({ ...prev, [id]: { label, loading: false } }));
        },
        (reason: unknown) => {
          if (cancelled) return;
          const label =
            reason instanceof StatUnavailableError ? reason.message : 'Stats unavailable';
          setStats((prev) => ({ ...prev, [id]: { label, loading: false, error: true } }));
        },
      );
    }

    return () => {
      cancelled = true;
    };
  }, [allowGlobalMetrics, requestKey, seedKey, viewerId]);

  return stats;
}
