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
	"github.com/LinearBits/linear-bits/shared/safe"
	"golang.org/x/sync/singleflight"
)

func (h *Handler) registerMetricsRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/metrics", h.handleMetrics)
}

// handleMetrics returns one aggregate payload driving the dashboard: KPIs with
// 7-day trend deltas, a signup sparkline series, MRR, and live system health.
func (h *Handler) handleMetrics(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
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
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "metrics unavailable")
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
	eg, _ := safe.NewErrGroup(ctx)
	eg.SetLimit(6)
	eg.Go("admin.metrics.jobs_overlay", func(gctx context.Context) error {
		overlay, overlayOK = h.cachedJobsDashboardMetrics(gctx)
		return nil
	})
	eg.Go("admin.metrics.signups", func(gctx context.Context) error {
		loaded, sparkErr := h.extraCaches.signupSeries.get("", dashboardCountsTTL, func() ([]map[string]any, error) {
			loadCtx, cancel := context.WithTimeout(context.WithoutCancel(gctx), 10*time.Second)
			defer cancel()
			return h.querySignupSeries(loadCtx)
		})
		if sparkErr != nil {
			slog.WarnContext(gctx, "admin: signup sparkline query failed", "error", sparkErr)
			return nil
		}
		signups = loaded
		signupsAvailable = true
		return nil
	})
	eg.Go("admin.metrics.db_latency", func(gctx context.Context) error {
		elapsed, err := h.measureDBLatencyMs(gctx)
		if err != nil {
			slog.WarnContext(gctx, "admin: metrics db latency probe failed", "error", err)
			return nil
		}
		dbLatencyMs = &elapsed
		return nil
	})
	eg.Go("admin.metrics.migrations", func(gctx context.Context) error {
		migrationStatus, migrationErr = h.extraCaches.migrationStatus.get("", analyticsMetricsTTL, func() (database.MigrationStatus, error) {
			loadCtx, cancel := context.WithTimeout(context.WithoutCancel(gctx), 10*time.Second)
			defer cancel()
			return database.InspectMigrations(loadCtx, h.db.Pool())
		})
		if migrationErr != nil {
			migrationStatus.LatestVersion = database.LatestMigration()
		}
		return nil
	})
	eg.Go("admin.metrics.seeds", func(gctx context.Context) error {
		seedStates, seedErr = h.extraCaches.seedStates.get("", analyticsMetricsTTL, func() (map[string]database.SeedState, error) {
			loadCtx, cancel := context.WithTimeout(context.WithoutCancel(gctx), 10*time.Second)
			defer cancel()
			return h.db.InspectSeeds(loadCtx)
		})
		return nil
	})
	eg.Go("admin.metrics.ops", func(gctx context.Context) error {
		ops, opsErr = h.opsMetrics(gctx)
		// The cost side of MRR — see cost_metrics.go.
		costs = h.costMetrics(gctx, ops)
		return nil
	})
	eg.Go("admin.metrics.acquisition", func(gctx context.Context) error {
		acquisition, acquisitionErr = h.acquisitionMetrics(gctx)
		return nil
	})
	eg.Go("admin.metrics.wallet", func(gctx context.Context) error {
		wallet, walletErr = h.walletMetrics(gctx)
		return nil
	})
	eg.Go("admin.metrics.run_quota", func(gctx context.Context) error {
		runQuota, runQuotaErr = h.runQuotaMetrics(gctx)
		return nil
	})
	eg.Go("admin.metrics.funnel", func(gctx context.Context) error {
		funnel, funnelErr = h.funnelMetrics(gctx)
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
