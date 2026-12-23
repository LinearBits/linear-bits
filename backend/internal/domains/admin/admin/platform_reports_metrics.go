package admin

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

const topTablesQuery = `select n.nspname || '.' || c.relname, pg_total_relation_size(c.oid)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'm', 'p') and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast')
order by 2 desc limit 5`

func (h *Handler) platformReportStorage(ctx context.Context, health *reportHealth) {
	if err := h.db.Pool().QueryRow(ctx, `select pg_database_size(current_database())`).Scan(&health.DatabaseBytes); err != nil {
		slog.Warn("admin: database size probe failed", "error", err)
		return
	}
	rows, err := h.db.Pool().Query(ctx, topTablesQuery)
	if err != nil {
		slog.Warn("admin: top tables probe failed", "error", err)
		return
	}
	defer rows.Close()
	for rows.Next() {
		var size reportTableSize
		if err := rows.Scan(&size.Name, &size.Bytes); err != nil {
			slog.Warn("admin: top tables scan failed", "error", err)
			return
		}
		health.TopTables = append(health.TopTables, size)
	}
	if err := rows.Err(); err != nil {
		slog.Warn("admin: top tables probe failed", "error", err)
	}
}

func formatBytes(n int64) string {
	switch {
	case n >= 1<<30:
		return fmt.Sprintf("%.2f GB", float64(n)/float64(1<<30))
	case n >= 1<<20:
		return fmt.Sprintf("%.1f MB", float64(n)/float64(1<<20))
	case n >= 1<<10:
		return fmt.Sprintf("%.0f KB", float64(n)/float64(1<<10))
	}
	return fmt.Sprintf("%d B", n)
}

func (h *Handler) collectPlatformReportSnapshot(ctx context.Context, start, end time.Time, timezone string) platformReportSnapshot {
	snapshot := platformReportSnapshot{
		GeneratedAt: time.Now().UTC(), PeriodStart: start.UTC(), PeriodEnd: end.UTC(), Timezone: timezone,
	}
	daily, err := h.dailyPlatformReportActivity(ctx, start, end, timezone)
	if err != nil {
		slog.Warn("admin: daily platform report activity unavailable", "error", err)
	} else {
		daily.Available = true
		snapshot.Daily = daily
	}
	dashboard, err := h.platformReportDashboard(ctx)
	if err != nil {
		slog.Warn("admin: daily platform report dashboard metrics unavailable", "error", err)
	} else {
		snapshot.Dashboard = dashboard
	}
	if ops, err := h.platformReportOpsMetrics(ctx); err != nil {
		slog.Warn("admin: daily platform report operations metrics unavailable", "error", err)
	} else {
		snapshot.Ops, snapshot.OpsAvailable = ops, true
	}
	if acquisition, err := h.acquisitionMetrics(ctx); err != nil {
		slog.Warn("admin: daily platform report acquisition metrics unavailable", "error", err)
	} else {
		snapshot.Acquisition, snapshot.AcquisitionAvailable = acquisition, true
	}
	snapshot.Health = h.platformReportHealth(ctx)
	return snapshot
}

func (h *Handler) dailyPlatformReportActivity(ctx context.Context, start, end time.Time, timezone string) (reportDailyActivity, error) {
	var out reportDailyActivity
	location, err := time.LoadLocation(timezone)
	if err != nil {
		return out, err
	}
	previousStart := start.In(location).AddDate(0, 0, -1).UTC()

	profiles, err := h.h1.Profiles.ListProfilesForMetrics(ctx)
	if err != nil {
		return out, err
	}
	earliestID, err := h.h1.Auth.EarliestIdentityCreatedAtMap(ctx)
	if err != nil {
		return out, err
	}
	var testIDs, realIDs []string
	testSet := map[string]struct{}{}
	for _, p := range profiles {
		if p.IsTest {
			testIDs = append(testIDs, p.ID)
			testSet[p.ID] = struct{}{}
			continue
		}
		if p.IsAnonymous {
			continue
		}
		realIDs = append(realIDs, p.ID)
		created := p.CreatedAt
		if p.RegisteredAt != nil {
			created = *p.RegisteredAt
		} else if idAt, ok := earliestID[p.ID]; ok {
			created = idAt
		}
		if !created.Before(start) && created.Before(end) {
			out.Signups++
		} else if !created.Before(previousStart) && created.Before(start) {
			out.PreviousSignups++
		}
	}
	// Learning activity counts stay on admin/admin for Wave 4C-7h2.
	if err := h.db.Pool().QueryRow(ctx, `
with active_learners as (
  select profile_id from public.problem_submissions where ingested_at >= $1 and ingested_at < $2
  union
  select profile_id from public.problem_attempts where created_at >= $1 and created_at < $2
)
select
  (select count(*)::int from active_learners a where not (a.profile_id::text = any($3::text[]))),
  (select count(*)::int from public.problem_submissions s where not (s.profile_id::text = any($3::text[])) and s.ingested_at >= $1 and s.ingested_at < $2),
  (select count(*)::int from public.problem_submissions s where not (s.profile_id::text = any($3::text[])) and s.ingested_at >= $1 and s.ingested_at < $2 and s.verdict='accepted'),
  (select count(*)::int from public.problem_attempts a where not (a.profile_id::text = any($3::text[])) and a.created_at >= $1 and a.created_at < $2),
  (select count(*)::int from public.problem_attempts a where not (a.profile_id::text = any($3::text[])) and a.created_at >= $1 and a.created_at < $2 and a.correct)`,
		start, end, testIDs).Scan(
		&out.ActiveLearners, &out.Submissions, &out.LearnerReportedAcceptedSubmissions,
		&out.PracticeAttempts, &out.CorrectAttempts,
	); err != nil {
		return out, err
	}
	ba, err := h.h1.Billing.QueryDailyBillingActivity(ctx, start, end, testIDs)
	if err != nil {
		return out, err
	}
	out.NewTrials = ba.NewTrials
	out.TrialConversions = ba.TrialConversions
	out.Cancellations = ba.Cancellations
	out.RefundCount = ba.RefundCount
	out.RefundAmountCents = ba.RefundAmountCents
	out.NonUSDRefundCount = ba.NonUSDRefundCount
	out.NewSupportRequests, err = h.h1.Feedback.CountProductFeedbackBetween(ctx, start, end, testIDs)
	if err != nil {
		return out, err
	}
	out.ClientErrors, out.AffectedUsers, err = h.h1.ClientErrors.RecentErrorCounts(ctx, start, end, testIDs, realIDs)
	_ = testSet
	return out, err
}

func (h *Handler) platformReportDashboard(ctx context.Context) (reportDashboard, error) {
	var out reportDashboard
	pc, err := h.h1.Profiles.QueryDashboardProfileCounts(ctx)
	if err != nil {
		return reportDashboard{}, err
	}
	out.UsersTotal = pc.UsersTotal
	out.Admins = pc.ReportAdmins
	out.Starter = pc.Starter
	out.Pro = pc.Pro
	if err := h.db.Pool().QueryRow(ctx, `
select
  (select count(*)::int from public.courses where archived_at is null),
  (select count(*)::int from public.problems where archived_at is null),
  (select count(*)::int from public.items where archived_at is null),
  (select count(*)::int from public.pages where published)`).Scan(
		&out.Courses, &out.Problems, &out.Items, &out.PagesPublished,
	); err != nil {
		return reportDashboard{}, err
	}
	out.AuditEstimated, err = audit.EstimatedRowCount(ctx, h.db.Pool())
	if err != nil {
		return reportDashboard{}, err
	}
	out.Available = true
	out.JobsAvailable = h.loadPlatformReportJobsMetrics(ctx, &out)
	return out, nil
}

func (h *Handler) loadPlatformReportJobsMetrics(ctx context.Context, out *reportDashboard) bool {
	if out == nil {
		return false
	}
	metrics, ok := h.nativeJobsDashboardMetrics(ctx)
	if !ok {
		return false
	}
	out.Companies = metrics.Companies
	out.ActiveJobs = metrics.ActiveJobs
	out.Applications = metrics.Applications
	return true
}

func (h *Handler) platformReportOpsMetrics(ctx context.Context) (*opsSnapshot, error) {
	return h.collectOpsSnapshotCore(ctx)
}

func (h *Handler) platformReportHealth(ctx context.Context) reportHealth {
	health := reportHealth{LatestVersion: database.LatestMigration()}
	t0 := time.Now()
	if _, err := h.db.Pool().Exec(ctx, `select 1`); err != nil {
		return health
	}
	health.DBLatencyMS = time.Since(t0).Milliseconds()
	status, err := database.InspectMigrations(ctx, h.db.Pool())
	if err != nil {
		return health
	}
	health.Available = true
	health.SchemaVersion = status.AppliedVersion
	health.LatestVersion = status.LatestVersion
	health.PendingMigrations = len(status.Pending)
	health.DriftedMigrations = len(status.Drifted)
	health.UnverifiedMigrations = len(status.Unverified)
	pool := h.db.Pool().Stat()
	health.PoolAcquired = pool.AcquiredConns()
	health.PoolIdle = pool.IdleConns()
	health.PoolTotal = pool.TotalConns()
	health.PoolMax = pool.MaxConns()
	h.platformReportStorage(ctx, &health)
	return health
}
