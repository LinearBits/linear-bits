package admin

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// topTablesQuery lists the five largest relations by total size (heap, TOAST
// and indexes) across user schemas.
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

// formatBytes renders a size the way an operator reads a bill: MB and GB.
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
	err = h.db.Pool().QueryRow(ctx, `
with account_created as (
  select p.id as profile_id,
    coalesce(p.registered_at, min(ai.created_at), p.created_at) as created_at
  from public.profiles p
  left join public.auth_identities ai on ai.profile_id=p.id
  where not p.is_anonymous and not p.is_test
  group by p.id, p.registered_at, p.created_at
), active_learners as (
  select profile_id from public.problem_submissions where ingested_at >= $1 and ingested_at < $2
  union
  select profile_id from public.problem_attempts where created_at >= $1 and created_at < $2
)
select
  (select count(*) from account_created where created_at >= $1 and created_at < $2),
  (select count(*) from account_created where created_at >= $3 and created_at < $1),
  (select count(*) from active_learners a join public.profiles p on p.id=a.profile_id where not p.is_test),
  (select count(*) from public.problem_submissions s join public.profiles p on p.id=s.profile_id
    where not p.is_test and s.ingested_at >= $1 and s.ingested_at < $2),
  (select count(*) from public.problem_submissions s join public.profiles p on p.id=s.profile_id
    where not p.is_test and s.ingested_at >= $1 and s.ingested_at < $2 and s.verdict='accepted'),
  (select count(*) from public.problem_attempts a join public.profiles p on p.id=a.profile_id
    where not p.is_test and a.created_at >= $1 and a.created_at < $2),
  (select count(*) from public.problem_attempts a join public.profiles p on p.id=a.profile_id
    where not p.is_test and a.created_at >= $1 and a.created_at < $2 and a.correct),
  (select count(*) from billing.subscription_events e join public.profiles p on p.id=e.profile_id
    where not p.is_test and e.created_at >= $1 and e.created_at < $2 and e.status='trialing'),
  (select count(*) from billing.subscription_events e join public.profiles p on p.id=e.profile_id
    where not p.is_test and e.created_at >= $1 and e.created_at < $2 and e.status='active' and e.previous_status='trialing'),
  (select count(*) from billing.subscription_events e join public.profiles p on p.id=e.profile_id
    where not p.is_test and e.created_at >= $1 and e.created_at < $2 and e.status='canceled'),
  (select count(*) from billing.refunds r left join public.profiles p on p.id=r.profile_id
    where (p.id is null or not p.is_test) and r.currency = 'usd'
      and r.created_at >= $1 and r.created_at < $2),
  coalesce((select sum(r.amount_cents) from billing.refunds r left join public.profiles p on p.id=r.profile_id
    where (p.id is null or not p.is_test) and r.currency = 'usd'
      and r.created_at >= $1 and r.created_at < $2), 0)::bigint,
  (select count(*) from billing.refunds r left join public.profiles p on p.id=r.profile_id
    where (p.id is null or not p.is_test) and r.currency <> 'usd'
      and r.created_at >= $1 and r.created_at < $2),
  (select count(*) from crm_ops.tickets f left join public.profiles p on p.id=f.reporter_profile_id
    where f.ticket_origin = 'product_feedback' and not f.is_internal and (p.id is null or not p.is_test)
      and f.created_at >= $1 and f.created_at < $2),
  (select count(*) from public.client_error_reports e left join public.profiles p on p.id=e.profile_id
    where (p.id is null or not p.is_test) and e.received_at >= $1 and e.received_at < $2),
  (select count(distinct e.profile_id) from public.client_error_reports e join public.profiles p on p.id=e.profile_id
    where not p.is_anonymous and not p.is_test and e.received_at >= $1 and e.received_at < $2)`, start, end, previousStart).Scan(
		&out.Signups, &out.PreviousSignups, &out.ActiveLearners,
		&out.Submissions, &out.LearnerReportedAcceptedSubmissions, &out.PracticeAttempts, &out.CorrectAttempts,
		&out.NewTrials, &out.TrialConversions, &out.Cancellations,
		&out.RefundCount, &out.RefundAmountCents, &out.NonUSDRefundCount, &out.NewSupportRequests,
		&out.ClientErrors, &out.AffectedUsers,
	)
	return out, err
}

func (h *Handler) platformReportDashboard(ctx context.Context) (reportDashboard, error) {
	var out reportDashboard
	err := h.db.Pool().QueryRow(ctx, `
select
  (select count(*) from public.profiles where not is_anonymous and not is_test),
  (select count(*) from public.profiles
    where not is_test and (admin_role in ('owner', 'admin') or (is_admin and coalesce(admin_role, '')=''))),
  (select count(*) from public.profiles
    where not is_test and plan_id='starter' and subscription_status in ('active','trialing','comp')
      and (subscription_status <> 'comp' or (current_period_end is null or current_period_end > now()))),
  (select count(*) from public.profiles
    where not is_test and plan_id='pro' and subscription_status in ('active','trialing','comp')
      and (subscription_status <> 'comp' or (current_period_end is null or current_period_end > now()))),
  (select count(*) from public.courses where archived_at is null),
  (select count(*) from public.problems where archived_at is null),
  (select count(*) from public.items where archived_at is null),
  (select count(*) from public.pages where published),
  coalesce((select case
    when c.reltuples < 0 then (select count(*) from kernel.audit_logs)
    else c.reltuples::bigint
  end from pg_class c where c.oid='kernel.audit_logs'::regclass), 0)`).Scan(
		&out.UsersTotal, &out.Admins, &out.Starter, &out.Pro,
		&out.Courses, &out.Problems, &out.Items, &out.PagesPublished, &out.AuditEstimated,
	)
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

var platformReportOpsMetricsQuery = `
with cycle_price as (
  select plan_id, interval, price_book,
         case interval
           when 'year' then round(price_cents / 12.0)::integer
           when 'week' then round(price_cents * 52.0 / 12.0)::integer
           else price_cents
         end as monthly_cents
  from billing.plan_prices where active=true
),
subs as (
  select p.plan_id, p.subscription_status, p.current_period_end,
         p.billing_interval, p.billing_price_book
  from public.profiles p
  where not p.is_anonymous and not p.is_test and p.plan_id <> 'free'
),
settled_trials as (
  select e.profile_id, min(e.created_at) as started_at
  from billing.subscription_events e
  join public.profiles p on p.id=e.profile_id
  where not p.is_test and e.status='trialing'
    and e.created_at between now()-interval '37 days' and now()-interval '7 days'
  group by e.profile_id
),
customer_feedback as (
  select f.*
  from crm_ops.tickets f
  left join public.profiles p on p.id=f.reporter_profile_id
  where f.ticket_origin = 'product_feedback' and not f.is_internal and (p.id is null or not p.is_test)
),
open_feedback as (
  select created_at, first_response_at, last_reply_role, priority
  from customer_feedback
  where status not in ('resolved', 'declined', 'duplicate')
)
select
  coalesce((select sum(coalesce(cp.monthly_cents, 0)) from subs s
    join cycle_price cp on cp.plan_id=s.plan_id
      and cp.interval=s.billing_interval and cp.price_book=s.billing_price_book
    where s.subscription_status='active'), 0)::bigint,
  (select count(*) from subs s left join cycle_price cp on cp.plan_id=s.plan_id
    and cp.interval=s.billing_interval and cp.price_book=s.billing_price_book
    where s.subscription_status='active' and cp.plan_id is null),
  (select count(*) from subs where subscription_status='active'),
  (select count(*) from subs where subscription_status='trialing'),
  (select count(*) from subs where subscription_status='comp' and (current_period_end is null or current_period_end > now())),
  (select count(*) from subs where subscription_status='past_due'),
  ` + canceled30dSQL + `,
  (select count(*) from subs where subscription_status='trialing'
    and current_period_end is not null
    and current_period_end between now() and now()+interval '3 days'),
  (select count(*) from settled_trials),
  (select count(*) from settled_trials t where exists (
    select 1 from billing.subscription_events e
    where e.profile_id=t.profile_id and e.status='active' and e.created_at>t.started_at)),
  (select count(*) from open_feedback),
  (select count(*) from open_feedback where last_reply_role in ('', 'reporter')),
  (select count(*) from open_feedback where first_response_at is null),
  (select extract(epoch from (now()-min(created_at)))/86400.0
    from open_feedback where first_response_at is null),
  (select percentile_cont(0.5) within group (
    order by extract(epoch from (first_response_at-created_at))/3600.0)
    from customer_feedback where first_response_at is not null
      and created_at > now()-interval '30 days'),
  (select count(*) from customer_feedback where created_at > now()-interval '24 hours'),
  (select count(*) from open_feedback
    where last_reply_role in ('', 'reporter') and priority in ('high','urgent')),
  (select count(*) from public.client_error_reports e
    left join public.profiles p on p.id=e.profile_id
    where (p.id is null or not p.is_test) and e.received_at > now()-interval '24 hours'),
  (select count(distinct e.profile_id) from public.client_error_reports e
    join public.profiles p on p.id=e.profile_id
    where not p.is_anonymous and not p.is_test and e.received_at > now()-interval '24 hours'),
  (select count(*) from billing.stripe_webhook_events where processed_at is null),
  (select count(*) from billing.stripe_webhook_events
    where status in ('processing', 'failed') and dismissed_at is null
      and processed_at < now() - interval '` + webhookBacklogMinutes + ` minutes'),
  (select extract(epoch from (now()-max(processed_at))) from billing.stripe_webhook_events)`

func (h *Handler) platformReportOpsMetrics(ctx context.Context) (*opsSnapshot, error) {
	var out opsSnapshot
	err := h.db.Pool().QueryRow(ctx, platformReportOpsMetricsQuery).Scan(
		&out.Revenue.MRRCents, &out.Revenue.MRRUnpriced, &out.Revenue.PayingActive,
		&out.Revenue.Trialing, &out.Revenue.Comped, &out.Revenue.PastDue,
		&out.Revenue.Canceled30d, &out.Revenue.TrialEndingIn3d,
		&out.Revenue.TrialsSettled, &out.Revenue.TrialsConverted,
		&out.Support.Open, &out.Support.AwaitingUs, &out.Support.NeverAnswered,
		&out.Support.OldestWaitingDays, &out.Support.MedianFirstReplyH,
		&out.Support.New24h, &out.Support.PriorityWaiting,
		&out.Reliability.ClientErrors24h, &out.Reliability.ClientErrorUsers24h,
		&out.Reliability.WebhookUnprocessed, &out.Reliability.WebhookBacklog, &out.Reliability.WebhookLagSeconds,
	)
	if err != nil {
		return nil, err
	}
	if out.Revenue.TrialsSettled > 0 {
		rate := float64(out.Revenue.TrialsConverted) / float64(out.Revenue.TrialsSettled)
		out.Revenue.TrialConversionRate = &rate
	}
	return &out, nil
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
