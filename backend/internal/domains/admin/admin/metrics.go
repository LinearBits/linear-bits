package admin

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"golang.org/x/sync/errgroup"
	"golang.org/x/sync/singleflight"
)

func (h *Handler) registerMetricsRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/metrics", h.handleMetrics)
}

// dashCounts is every scalar the dashboard shows. They are read in one round
// trip: as separate statements they were ~18 sequential counts over the largest
// tables, which is what pushed the dashboard into its request deadline.
type dashCounts struct {
	usersTotal, usersNew7d, usersPrev7d, admins int
	starter, pro                                int
	courses, problems, items                    int
	companies, activeJobs, applications         int
	pagesTotal, pagesPublished                  int
	achievements                                int
	auditRows                                   int64
	pollStaleMinutes, webhookLagSeconds         *float64
}

const dashCountsQuery = `
select
  pc.users_total, pc.users_new7d, pc.users_prev7d, pc.admins, pc.starter, pc.pro,
  (select count(*) from public.courses where archived_at is null) as courses,
  (select count(*) from public.problems where archived_at is null) as problems,
  (select count(*) from public.items where archived_at is null) as items,
  0::int as companies,
  0::int as active_jobs,
  0::int as applications,
  pg.pages_total, pg.pages_published,
  -- Estimated, not counted. admin_audit_log is append-only and grows forever
  -- (every admin action, every refund, every config change), so an exact
  -- count(*) here is a sequential scan of the largest write-only table in the
  -- database on every dashboard poll. The dashboard shows this as an order of
  -- magnitude, not an audited figure. The audit LIST endpoint is what anyone
  -- reads for truth, and it is indexed and paginated.
  -- reltuples is -1 when the table has NEVER been analyzed, which is a
  -- different fact from "empty" — clamping it to 0 would report an audit log
  -- with rows in it as having none. A never-analyzed table is by definition
  -- new or tiny (autovacuum analyzes at ~50 rows), so counting that case
  -- exactly is cheap; the estimate takes over exactly when counting stops
  -- being cheap. CASE is lazy, so the count only runs on the -1 branch.
  (select case
     when c.reltuples < 0 then (select count(*) from kernel.audit_logs)
     else c.reltuples::bigint
   end from pg_class c where c.oid = 'kernel.audit_logs'::regclass) as audit_rows,
  (select count(*) from public.achievements) as achievements,
  null::float8 as poll_stale_minutes,
  (select extract(epoch from (now()-max(processed_at))) from billing.stripe_webhook_events) as webhook_lag_seconds
from (select
    count(*) filter (where is_anonymous=false and not is_test) as users_total,
    count(*) filter (where is_anonymous=false and not is_test and created_at > now()-interval '7 days') as users_new7d,
    count(*) filter (where is_anonymous=false and not is_test and created_at > now()-interval '14 days' and created_at <= now()-interval '7 days') as users_prev7d,
    count(*) filter (where is_admin=true or admin_role='admin') as admins,
    count(*) filter (where plan_id='starter' and subscription_status in ('active','trialing','comp')
      and (subscription_status <> 'comp' or (current_period_end is null or current_period_end > now())) and not is_test) as starter,
    count(*) filter (where plan_id='pro' and subscription_status in ('active','trialing','comp')
      and (subscription_status <> 'comp' or (current_period_end is null or current_period_end > now())) and not is_test) as pro
  from public.profiles) pc
cross join (select
    count(*) as pages_total,
    count(*) filter (where published=true) as pages_published
  from public.pages) pg`

// signupSeriesQuery is the 14-day signup sparkline. It counts the same
// population as users_new7d (members, not anonymous or seeded is_test
// accounts), so the trend under the "New 7d" tile cannot spike on QA signups
// the tile itself does not count. Days are UTC like every other dashboard
// chart, whatever the session TimeZone is.
const signupSeriesQuery = `
select to_char(d::date, 'YYYY-MM-DD') as day, coalesce(s.c, 0) as count
from generate_series((now() at time zone 'utc')::date - interval '13 days', (now() at time zone 'utc')::date, interval '1 day') d
left join (
  select (created_at at time zone 'utc')::date cd, count(*) c
  from public.profiles
  where is_anonymous = false and not is_test and created_at > now() - interval '14 days'
  group by cd
) s on s.cd = d::date
order by d`

// dashboardCounts returns one indivisible snapshot. A failed aggregate must not
// be serialized as an authoritative set of zeros.
func (h *Handler) dashboardCounts(ctx context.Context) (dashCounts, error) {
	var c dashCounts
	err := h.db.Pool().QueryRow(ctx, dashCountsQuery).Scan(
		&c.usersTotal, &c.usersNew7d, &c.usersPrev7d, &c.admins,
		&c.starter, &c.pro,
		&c.courses, &c.problems, &c.items,
		&c.companies, &c.activeJobs, &c.applications,
		&c.pagesTotal, &c.pagesPublished,
		&c.auditRows, &c.achievements,
		&c.pollStaleMinutes, &c.webhookLagSeconds,
	)
	return c, err
}

// handleMetrics returns one aggregate payload driving the dashboard: KPIs with
// 7-day trend deltas, a signup sparkline series, MRR, and live system health.
func (h *Handler) handleMetrics(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "metrics unavailable")
		return
	}
	ctx := r.Context()
	// Counts and the Jobs overlay ride a short TTL: every open dashboard tab
	// polls every 30s, and the overlay is a cross-service call that would
	// otherwise hold each poll for up to its 5s timeout while Jobs is slow.
	counts, err := h.dashCountsCache.get("", dashboardCountsTTL, func() (dashCounts, error) {
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
		defer cancel()
		return h.dashboardCounts(loadCtx)
	})
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "metrics unavailable")
		return
	}
	// Run independent dashboard blocks concurrently and memoize the previously
	// uncached signup series, migration status, and seed status queries.
	var (
		overlay          jobsDashboardOverlay
		overlayOK        bool
		signups          = []map[string]any{}
		signupsAvailable bool
		dbLatencyMs      *int64
		migrationStatus  database.MigrationStatus
		migrationErr     error
		seedStates       map[string]database.SeedState
		seedErr          error
		ops              *opsSnapshot
		opsErr           error
		acquisition      *acquisitionMetrics
		acquisitionErr   error
		wallet           *walletMetrics
		walletErr        error
		runQuota         *runQuotaMetrics
		runQuotaErr      error
		funnel           *funnelMetrics
		funnelErr        error
		costs            costMetrics
	)
	var eg errgroup.Group
	eg.SetLimit(6)
	eg.Go(func() error {
		overlay, overlayOK = h.cachedJobsDashboardMetrics(ctx)
		return nil
	})
	eg.Go(func() error {
		loaded, sparkErr := h.extraCaches.signupSeries.get("", dashboardCountsTTL, func() ([]map[string]any, error) {
			loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
			defer cancel()
			rows, err := h.db.Pool().Query(loadCtx, signupSeriesQuery)
			if err != nil {
				return nil, err
			}
			defer rows.Close()
			series := make([]map[string]any, 0, 14)
			for rows.Next() {
				var day string
				var c int
				if err := rows.Scan(&day, &c); err != nil {
					return nil, err
				}
				series = append(series, map[string]any{"date": day, "count": c})
			}
			if err := rows.Err(); err != nil {
				return nil, err
			}
			return series, nil
		})
		if sparkErr != nil {
			slog.Warn("admin: signup sparkline query failed", "error", sparkErr)
			return nil
		}
		signups = loaded
		signupsAvailable = true
		return nil
	})
	eg.Go(func() error {
		t0 := time.Now()
		if _, err := h.db.Pool().Exec(ctx, `select 1`); err != nil {
			slog.Warn("admin: metrics db latency probe failed", "error", err)
			return nil
		}
		elapsed := time.Since(t0).Milliseconds()
		dbLatencyMs = &elapsed
		return nil
	})
	eg.Go(func() error {
		migrationStatus, migrationErr = h.extraCaches.migrationStatus.get("", analyticsMetricsTTL, func() (database.MigrationStatus, error) {
			loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
			defer cancel()
			return database.InspectMigrations(loadCtx, h.db.Pool())
		})
		if migrationErr != nil {
			migrationStatus.LatestVersion = database.LatestMigration()
		}
		return nil
	})
	eg.Go(func() error {
		seedStates, seedErr = h.extraCaches.seedStates.get("", analyticsMetricsTTL, func() (map[string]database.SeedState, error) {
			loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
			defer cancel()
			return database.InspectSeeds(loadCtx, h.db.Pool())
		})
		return nil
	})
	eg.Go(func() error {
		ops, opsErr = h.opsMetrics(ctx)
		// The cost side of MRR — see cost_metrics.go.
		costs = h.costMetrics(ctx, ops)
		return nil
	})
	eg.Go(func() error {
		acquisition, acquisitionErr = h.acquisitionMetrics(ctx)
		return nil
	})
	eg.Go(func() error {
		wallet, walletErr = h.walletMetrics(ctx)
		return nil
	})
	eg.Go(func() error {
		runQuota, runQuotaErr = h.runQuotaMetrics(ctx)
		return nil
	})
	eg.Go(func() error {
		funnel, funnelErr = h.funnelMetrics(ctx)
		return nil
	})
	_ = eg.Wait()
	if overlayOK {
		overlay.apply(&counts)
	}
	seedState := func(name string) map[string]any {
		state := seedStates[name]
		var lastRunAt any
		if !state.LastRunAt.IsZero() {
			lastRunAt = state.LastRunAt.UTC()
		}
		return map[string]any{
			"status":          state.Status,
			"rowCount":        state.RowCount,
			"checksumCurrent": state.ChecksumCurrent,
			"lastRunAt":       lastRunAt,
		}
	}
	payload := map[string]any{
		"generatedAt": time.Now().UTC(),
		"users": map[string]any{
			"total":  counts.usersTotal,
			"new7d":  counts.usersNew7d,
			"prev7d": counts.usersPrev7d,
			"admins": counts.admins,
		},
		// Plan-population counts only. mrrCents used to live here as
		// `starter*200 + counts.pro*500` — $2 and $5 a month, prices the product
		// has not charged since migration 179 put Pro at $17 — and it ignored
		// the billing cycle entirely. It is removed rather than repaired: the
		// ops block already computes revenue from the live catalog and the cycle
		// each subscriber bought, and two fields named mrrCents that disagree is
		// worse than one.
		//
		// `paid` counts profiles on a paid plan_id, which includes trialing and
		// comped accounts. ops.revenue.payingActive is the billed population.
		"billing": map[string]any{
			"starter": counts.starter,
			"pro":     counts.pro,
			"paid":    counts.starter + counts.pro,
		},
		"content": map[string]any{
			"courses":  counts.courses,
			"problems": counts.problems,
			"items":    counts.items,
		},
		"jobs": map[string]any{
			"companies":    counts.companies,
			"activeJobs":   counts.activeJobs,
			"applications": counts.applications,
		},
		"pages": map[string]any{
			"total":     counts.pagesTotal,
			"published": counts.pagesPublished,
		},
		// ops is the customer-serving view: revenue actually being billed,
		// refunds issued, support SLA, and reliability. Separate from the
		// legacy `billing` block, which counts trialing and comped accounts as
		// paid and prices them from hardcoded constants.
		"ops":                  ops,
		"opsAvailable":         opsErr == nil,
		"acquisition":          acquisition,
		"acquisitionAvailable": acquisitionErr == nil,
		// The token meter between signup and subscription — see wallet_metrics.go.
		"wallet":          wallet,
		"walletAvailable": walletErr == nil,
		// The daily run allowance between signup and subscription (migration
		// 279) — see run_quota_metrics.go.
		"runQuota":          runQuota,
		"runQuotaAvailable": runQuotaErr == nil,
		// The paid funnel and churn from server facts — see funnel_metrics.go.
		"funnel":          funnel,
		"funnelAvailable": funnelErr == nil,
		// The cost side of MRR — see cost_metrics.go.
		"costs":            costs,
		"auditCount":       counts.auditRows,
		"signups":          signups,
		"signupsAvailable": signupsAvailable,
		"health": map[string]any{
			"dbLatencyMs":       dbLatencyMs,
			"pollStaleMinutes":  counts.pollStaleMinutes,
			"webhookLagSeconds": counts.webhookLagSeconds,
			"schemaVersion":     migrationStatus.AppliedVersion,
			"migration": map[string]any{
				"appliedVersion":   migrationStatus.AppliedVersion,
				"latestVersion":    migrationStatus.LatestVersion,
				"appliedCount":     migrationStatus.AppliedCount,
				"totalCount":       migrationStatus.TotalCount,
				"pendingCount":     len(migrationStatus.Pending),
				"driftedCount":     len(migrationStatus.Drifted),
				"unverifiedCount":  len(migrationStatus.Unverified),
				"checksumTracking": migrationStatus.ChecksumTracking,
				"available":        migrationErr == nil,
			},
			"seeds": map[string]any{
				"achievements":   counts.achievements,
				"contentCourses": counts.courses,
				"jobSources":     counts.companies,
			},
			"seedStatus": map[string]any{
				"available":    seedErr == nil,
				"achievements": seedState(database.SeedAchievementsName),
				"content":      seedState(database.SeedContentName),
				"jobtrace":     seedState(database.SeedJobtraceName),
			},
		},
	}
	httputil.WriteJSON(w, http.StatusOK, payload)
}

// jobsDashboardOverlay is the Jobs share of the dashboard KPIs.
type jobsDashboardOverlay struct {
	Companies        int      `json:"companies"`
	ActiveJobs       int      `json:"activeJobs"`
	Applications     int      `json:"applications"`
	PollStaleMinutes *float64 `json:"pollStaleMinutes"`
}

func (o jobsDashboardOverlay) apply(counts *dashCounts) {
	counts.companies = o.Companies
	counts.activeJobs = o.ActiveJobs
	counts.applications = o.Applications
	counts.pollStaleMinutes = o.PollStaleMinutes
}

// dashboardCountsTTL bounds how far the dashboard KPI tiles and the Jobs
// overlay may trail the database.
const dashboardCountsTTL = time.Minute

// jobsOverlayCache memoizes the Jobs overlay, including a miss: an unreachable
// Jobs service is retried once per TTL rather than on every poll.
type jobsOverlayCache struct {
	// source is the Jobs module's KPIs (SetJobsMetrics); nil without Jobs.
	source  JobsMetricsSource
	mu      sync.Mutex
	loads   singleflight.Group
	at      time.Time
	overlay jobsDashboardOverlay
	ok      bool
}

type jobsOverlayResult struct {
	overlay jobsDashboardOverlay
	ok      bool
}

func (h *Handler) cachedJobsDashboardMetrics(ctx context.Context) (jobsDashboardOverlay, bool) {
	c := &h.jobsOverlay
	c.mu.Lock()
	if !c.at.IsZero() && time.Since(c.at) < dashboardCountsTTL {
		overlay, ok := c.overlay, c.ok
		c.mu.Unlock()
		return overlay, ok
	}
	c.mu.Unlock()

	flight := c.loads.DoChan("jobs_overlay", func() (res any, err error) {
		defer func() {
			if p := recover(); p != nil {
				res, err = nil, fmt.Errorf("jobs dashboard overlay load panicked: %v", p)
			}
		}()
		c.mu.Lock()
		if !c.at.IsZero() && time.Since(c.at) < dashboardCountsTTL {
			out := jobsOverlayResult{overlay: c.overlay, ok: c.ok}
			c.mu.Unlock()
			return out, nil
		}
		c.mu.Unlock()
		// Detached and bounded: a closed tab must not be remembered as "Jobs unreachable".
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
		defer cancel()
		overlay, ok := h.nativeJobsDashboardMetrics(loadCtx)
		c.mu.Lock()
		c.overlay, c.ok = overlay, ok
		c.at = time.Now()
		c.mu.Unlock()
		return jobsOverlayResult{overlay: overlay, ok: ok}, nil
	})
	select {
	case <-ctx.Done():
		return jobsDashboardOverlay{}, false
	case res := <-flight:
		if res.Err != nil {
			return jobsDashboardOverlay{}, false
		}
		out := res.Val.(jobsOverlayResult)
		return out.overlay, out.ok
	}
}
