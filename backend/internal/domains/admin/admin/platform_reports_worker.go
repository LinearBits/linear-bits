package admin

import (
	"context"
	"fmt"
	"log/slog"
	"sort"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/opsalert"
)

func renderPlatformReport(snapshot platformReportSnapshot) (string, string) {
	location, err := time.LoadLocation(snapshot.Timezone)
	if err != nil {
		location = time.UTC
	}
	periodLabel := snapshot.PeriodStart.In(location).Format("Mon, 02 Jan 2006")
	subject := "LinearBits daily platform report — " + periodLabel
	status := platformReportOverallStatus(snapshot)
	var b strings.Builder
	if environment, production := platformReportEnvironment(); !production {
		marker := "[NON-PRODUCTION: " + environment + "]"
		subject = marker + " " + subject
		b.WriteString(marker)
		b.WriteString("\n\n")
	}
	fmt.Fprintf(&b, "Reporting period: %s to %s (%s)\n", snapshot.PeriodStart.In(location).Format("02 Jan 2006 15:04"), snapshot.PeriodEnd.In(location).Format("02 Jan 2006 15:04"), snapshot.Timezone)
	fmt.Fprintf(&b, "Generated: %s\nOverall status: %s\n\n", snapshot.GeneratedAt.In(location).Format("02 Jan 2006 15:04 MST"), status)

	b.WriteString("— Executive summary —\n")
	if snapshot.Daily.Available {
		fmt.Fprintf(&b, "New signups: %d (%s vs prior day)\n", snapshot.Daily.Signups, signedPercentChange(snapshot.Daily.Signups, snapshot.Daily.PreviousSignups))
		fmt.Fprintf(&b, "Active learners: %d\nLearner-reported accepted code runs: %d of %d\n", snapshot.Daily.ActiveLearners, snapshot.Daily.LearnerReportedAcceptedSubmissions, snapshot.Daily.Submissions)
	} else {
		b.WriteString("Daily growth and engagement: Unavailable; the aggregate query did not complete.\n")
	}
	if snapshot.OpsAvailable && snapshot.Ops != nil {
		fmt.Fprintf(&b, "Paying active accounts: %d\nMRR: %s\nOpen support requests: %d (%d awaiting us)\n", snapshot.Ops.Revenue.PayingActive, formatUSDCents(snapshot.Ops.Revenue.MRRCents), snapshot.Ops.Support.Open, snapshot.Ops.Support.AwaitingUs)
	} else {
		b.WriteString("Revenue and customer operations: Unavailable; the aggregate query did not complete.\n")
	}
	b.WriteString("\n")

	b.WriteString("— Growth & accounts —\n")
	if snapshot.Daily.Available {
		fmt.Fprintf(&b, "Closed-day signups: %d\nPrior closed-day signups: %d\nDay-over-day change: %s\nNew trials: %d\nTrial-to-paid conversions: %d\nCancellations: %d\n", snapshot.Daily.Signups, snapshot.Daily.PreviousSignups, signedPercentChange(snapshot.Daily.Signups, snapshot.Daily.PreviousSignups), snapshot.Daily.NewTrials, snapshot.Daily.TrialConversions, snapshot.Daily.Cancellations)
	} else {
		b.WriteString("Unavailable; no zero values have been inferred.\n")
	}
	if snapshot.Dashboard.Available {
		fmt.Fprintf(&b, "Total real user accounts: %d\nCurrent Starter accounts: %d\nCurrent Pro accounts: %d\nPlatform admins: %d\nAdmin audit events (estimated): approximately %d\n", snapshot.Dashboard.UsersTotal, snapshot.Dashboard.Starter, snapshot.Dashboard.Pro, snapshot.Dashboard.Admins, snapshot.Dashboard.AuditEstimated)
	} else {
		b.WriteString("Current account totals: Unavailable; no zero values have been inferred.\n")
	}
	b.WriteString("\n")

	b.WriteString("— Learning engagement —\n")
	if snapshot.Daily.Available {
		fmt.Fprintf(&b, "Distinct active learners: %d\nCode submissions: %d\nLearner-reported accepted submissions: %d (%s)\nPractice and recall attempts: %d\nCorrect practice attempts: %d (%s)\n", snapshot.Daily.ActiveLearners, snapshot.Daily.Submissions, snapshot.Daily.LearnerReportedAcceptedSubmissions, ratioPercent(snapshot.Daily.LearnerReportedAcceptedSubmissions, snapshot.Daily.Submissions), snapshot.Daily.PracticeAttempts, snapshot.Daily.CorrectAttempts, ratioPercent(snapshot.Daily.CorrectAttempts, snapshot.Daily.PracticeAttempts))
	} else {
		b.WriteString("Unavailable; no zero values have been inferred.\n")
	}
	if snapshot.Dashboard.Available {
		fmt.Fprintf(&b, "Published learning catalog: %d courses, %d problems, %d items\n", snapshot.Dashboard.Courses, snapshot.Dashboard.Problems, snapshot.Dashboard.Items)
	}
	b.WriteString("\n")

	b.WriteString("— Revenue & subscriptions —\n")
	if snapshot.OpsAvailable && snapshot.Ops != nil {
		r := snapshot.Ops.Revenue
		fmt.Fprintf(&b, "Monthly recurring revenue: %s\nPaying active: %d\nTrialing: %d\nComped: %d\nPast due: %d\nTrials ending within 3 days: %d\nCanceled within 30 days: %d\nSettled trial conversion: %d of %d (%s)\n", formatUSDCents(r.MRRCents), r.PayingActive, r.Trialing, r.Comped, r.PastDue, r.TrialEndingIn3d, r.Canceled30d, r.TrialsConverted, r.TrialsSettled, optionalRatePercent(r.TrialConversionRate))
		if r.MRRUnpriced > 0 {
			fmt.Fprintf(&b, "MRR warning: %d active subscriptions could not be priced and are excluded.\n", r.MRRUnpriced)
		}
	} else {
		b.WriteString("Unavailable; no zero revenue or subscription values have been inferred.\n")
	}
	if snapshot.Daily.Available {
		fmt.Fprintf(&b, "Closed-day USD refunds: %d totaling %s\n", snapshot.Daily.RefundCount, formatUSDCents(snapshot.Daily.RefundAmountCents))
		if snapshot.Daily.NonUSDRefundCount > 0 {
			fmt.Fprintf(&b, "Closed-day refunds in other currencies (not in that total): %d\n", snapshot.Daily.NonUSDRefundCount)
		}
	}
	b.WriteString("\n")

	b.WriteString("— Customer operations —\n")
	if snapshot.OpsAvailable && snapshot.Ops != nil {
		s := snapshot.Ops.Support
		fmt.Fprintf(&b, "Open support requests: %d\nAwaiting LinearBits: %d\nNever answered: %d\nHigh/urgent awaiting us: %d\nNew in last 24 hours: %d\nMedian first response: %s\nOldest unanswered: %s\n", s.Open, s.AwaitingUs, s.NeverAnswered, s.PriorityWaiting, s.New24h, optionalHours(s.MedianFirstReplyH), optionalDays(s.OldestWaitingDays))
	} else {
		b.WriteString("Unavailable; no zero support values have been inferred.\n")
	}
	if snapshot.Daily.Available {
		fmt.Fprintf(&b, "New requests in reporting period: %d\n", snapshot.Daily.NewSupportRequests)
	}
	b.WriteString("\n")

	b.WriteString("— Acquisition & retention —\n")
	if snapshot.AcquisitionAvailable && snapshot.Acquisition != nil {
		a := snapshot.Acquisition
		fmt.Fprintf(&b, "Activated users (90-day window): %d\nD1 retention: %d of %d (%s)\nD7 retention: %d of %d (%s)\nD30 retention: %d of %d (%s)\nFree-to-Pro conversion: %d of %d (%s)\nPaid D30 retention: %d of %d (%s)\n", a.Activated, a.D1.Retained, a.D1.Eligible, ratioPercent(a.D1.Retained, a.D1.Eligible), a.D7.Retained, a.D7.Eligible, ratioPercent(a.D7.Retained, a.D7.Eligible), a.D30.Retained, a.D30.Eligible, ratioPercent(a.D30.Retained, a.D30.Eligible), a.FreeToPro.Converted, a.FreeToPro.Eligible, ratioPercent(a.FreeToPro.Converted, a.FreeToPro.Eligible), a.PaidD30.Retained, a.PaidD30.Eligible, ratioPercent(a.PaidD30.Retained, a.PaidD30.Eligible))
		fmt.Fprintf(&b, "Active days per member (90-day window): 1 day %d · 2 days %d · 3-5 days %d · 6-10 days %d · 11+ days %d\n",
			a.ActivityDays.One, a.ActivityDays.Two, a.ActivityDays.ThreeToFive, a.ActivityDays.SixToTen, a.ActivityDays.ElevenPlus)
	} else {
		b.WriteString("Unavailable; no zero acquisition or retention values have been inferred.\n")
	}
	b.WriteString("\n")

	b.WriteString("— Platform health —\n")
	if snapshot.Daily.Available {
		fmt.Fprintf(&b, "Client errors in reporting period: %d across %d signed-in users\n", snapshot.Daily.ClientErrors, snapshot.Daily.AffectedUsers)
	}
	if snapshot.OpsAvailable && snapshot.Ops != nil {
		rel := snapshot.Ops.Reliability
		fmt.Fprintf(&b, "Client errors in last 24 hours: %d across %d signed-in users\nUnprocessed Stripe webhooks: %d\nStripe webhooks stuck past %s: %d\nTime since last processed Stripe webhook: %s\n", rel.ClientErrors24h, rel.ClientErrorUsers24h, rel.WebhookUnprocessed, opsalert.DefaultThresholds().WebhookBacklog, rel.WebhookBacklog, optionalSeconds(rel.WebhookLagSeconds))
	}
	if snapshot.Health.Available {
		fmt.Fprintf(&b, "Database probe latency: %d ms\nSchema: %s (latest %s)\nMigration issues: %d pending, %d drifted, %d unverified\nDatabase pool: %d acquired, %d idle, %d total, %d max\n", snapshot.Health.DBLatencyMS, snapshot.Health.SchemaVersion, snapshot.Health.LatestVersion, snapshot.Health.PendingMigrations, snapshot.Health.DriftedMigrations, snapshot.Health.UnverifiedMigrations, snapshot.Health.PoolAcquired, snapshot.Health.PoolIdle, snapshot.Health.PoolTotal, snapshot.Health.PoolMax)
		if snapshot.Health.DatabaseBytes > 0 {
			fmt.Fprintf(&b, "Database size: %s\n", formatBytes(snapshot.Health.DatabaseBytes))
			for i, table := range snapshot.Health.TopTables {
				fmt.Fprintf(&b, "  %d. %s — %s\n", i+1, table.Name, formatBytes(table.Bytes))
			}
		}
	} else {
		b.WriteString("Database migration health: Unavailable; no healthy state has been inferred.\n")
	}
	if snapshot.Dashboard.Available && snapshot.Dashboard.JobsAvailable {
		fmt.Fprintf(&b, "Optional Jobs footprint: %d companies, %d active roles, %d applications\nPublished pages: %d\n", snapshot.Dashboard.Companies, snapshot.Dashboard.ActiveJobs, snapshot.Dashboard.Applications, snapshot.Dashboard.PagesPublished)
	} else if snapshot.Dashboard.Available {
		fmt.Fprintf(&b, "Optional Jobs footprint: Unavailable; no zero values have been inferred.\nPublished pages: %d\n", snapshot.Dashboard.PagesPublished)
	}
	b.WriteString("\nThis automated report contains aggregate operational data only. Review the platform admin console for record-level investigation.\n")
	return subject, b.String()
}

func platformReportOverallStatus(snapshot platformReportSnapshot) string {
	if !snapshot.Daily.Available || !snapshot.Dashboard.Available || !snapshot.OpsAvailable ||
		!snapshot.AcquisitionAvailable || !snapshot.Health.Available {
		return "DATA ATTENTION — one or more metric blocks are unavailable"
	}
	if snapshot.Ops != nil && (snapshot.Ops.Revenue.PastDue > 0 || snapshot.Ops.Support.PriorityWaiting > 0 ||
		snapshot.Ops.Reliability.WebhookUnprocessed > 0 ||
		opsalert.DefaultThresholds().WebhookBacklogExceeded(snapshot.Ops.Reliability.WebhookBacklog)) {
		return "ACTION NEEDED — customer or billing exceptions require review"
	}
	if snapshot.Daily.ClientErrors > 0 || snapshot.Health.PendingMigrations > 0 ||
		snapshot.Health.DriftedMigrations > 0 || snapshot.Health.UnverifiedMigrations > 0 ||
		(snapshot.Ops != nil && snapshot.Ops.Revenue.MRRUnpriced > 0) {
		return "WATCH — platform exceptions were detected"
	}
	return "HEALTHY — no immediate aggregate exceptions detected"
}

func signedPercentChange(current, previous int) string {
	if previous == 0 {
		if current == 0 {
			return "0.0%"
		}
		return "new activity; prior day was zero"
	}
	change := (float64(current-previous) / float64(previous)) * 100
	return fmt.Sprintf("%+.1f%%", change)
}

func ratioPercent(value, total int) string {
	if total == 0 {
		return "n/a"
	}
	return fmt.Sprintf("%.1f%%", float64(value)*100/float64(total))
}

func optionalRatePercent(value *float64) string {
	if value == nil {
		return "n/a"
	}
	return fmt.Sprintf("%.1f%%", *value*100)
}

func formatUSDCents(cents int64) string {
	return fmt.Sprintf("$%d.%02d", cents/100, cents%100)
}

func optionalHours(value *float64) string {
	if value == nil {
		return "n/a"
	}
	return fmt.Sprintf("%.1f hours", *value)
}

func optionalDays(value *float64) string {
	if value == nil {
		return "n/a"
	}
	return fmt.Sprintf("%.1f days", *value)
}

func optionalSeconds(value *float64) string {
	if value == nil {
		return "n/a"
	}
	return fmt.Sprintf("%.0f seconds", *value)
}

const terminalizeIneligiblePlatformReportDeliveriesQuery = `
update platform.admin_platform_report_deliveries d
set status='failed', attempts=$1,
    last_error=case
      when d.status='sending' and d.attempts >= $1
        then 'delivery attempts exhausted after its lease expired'
      else 'delivery is no longer allowed by the current report policy'
    end,
    lease_token='', lease_expires_at=null, updated_at=now()
from platform.admin_platform_report_runs r, platform.admin_platform_report_settings s
where d.run_id=r.id and s.singleton=true
  and (
    d.status in ('pending', 'failed')
    or (d.status='sending' and coalesce(d.lease_expires_at, '-infinity'::timestamptz) <= now())
  )
  and (
    (
      d.attempts < $1 and (
        not (d.recipient=any(s.recipients))
        or (s.updated_by is null and not $3)
        or (r.kind='scheduled' and (not s.enabled or not $2))
      )
    )
    or (
      d.status='sending' and d.attempts >= $1
      and coalesce(d.lease_expires_at, '-infinity'::timestamptz) <= now()
    )
  )
returning d.run_id`

const duePlatformReportRunsQuery = `
select distinct d.run_id
from platform.admin_platform_report_deliveries d
join platform.admin_platform_report_runs r on r.id=d.run_id
cross join platform.admin_platform_report_settings s
where s.singleton=true
  and d.attempts < $1 and d.next_attempt_at <= now()
  and (d.status in ('pending', 'failed') or (d.status='sending' and d.lease_expires_at <= now()))
  and (s.updated_by is not null or $3)
  and d.recipient=any(s.recipients)
  and (r.kind='manual' or (s.enabled and $2))
order by d.run_id limit 10`

const reconcilePlatformReportRunsQuery = `
select r.id
from platform.admin_platform_report_runs r
where r.status in ('queued', 'sending', 'retrying')
  and not exists (
    select 1 from platform.admin_platform_report_deliveries d
    where d.run_id=r.id and (
      (d.status in ('pending', 'failed') and d.attempts < $1)
      or (d.status='sending' and (
        d.attempts < $1 or coalesce(d.lease_expires_at > now(), false)
      ))
    )
  )
order by r.id limit 50`

func (h *Handler) terminalizeIneligiblePlatformReportDeliveries(ctx context.Context, automatic bool) ([]int64, error) {
	rows, err := h.db.Pool().Query(ctx, terminalizeIneligiblePlatformReportDeliveriesQuery,
		platformReportMaxAttempts, automatic, allowLegacyPlatformReportSettings())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	seen := make(map[int64]struct{})
	var runIDs []int64
	for rows.Next() {
		var runID int64
		if err := rows.Scan(&runID); err != nil {
			return nil, err
		}
		if _, ok := seen[runID]; ok {
			continue
		}
		seen[runID] = struct{}{}
		runIDs = append(runIDs, runID)
	}
	return runIDs, rows.Err()
}

func (h *Handler) reconcileTerminalPlatformReportRuns(ctx context.Context) error {
	rows, err := h.db.Pool().Query(ctx, reconcilePlatformReportRunsQuery, platformReportMaxAttempts)
	if err != nil {
		return err
	}
	var runIDs []int64
	for rows.Next() {
		var runID int64
		if err := rows.Scan(&runID); err != nil {
			rows.Close()
			return err
		}
		runIDs = append(runIDs, runID)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return err
	}
	rows.Close()
	for _, runID := range runIDs {
		if _, err := h.finalizePlatformReportRun(ctx, runID); err != nil {
			return err
		}
	}
	return nil
}

// RunPlatformReportWorker schedules one durable run per local day and retries
// unfinished per-recipient deliveries. A database unique index arbitrates
// multiple API replicas.
func (h *Handler) RunPlatformReportWorker(ctx context.Context) {
	if h == nil || !h.configured {
		return
	}
	ticker := time.NewTicker(20 * time.Second)
	defer ticker.Stop()
	for {
		cycleCtx, cancel := context.WithTimeout(ctx, platformReportCycleTimeout)
		h.runPlatformReportWorkerCycle(cycleCtx, time.Now().UTC())
		cancel()
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (h *Handler) runPlatformReportWorkerCycle(ctx context.Context, now time.Time) {
	if h.platformReportMail == nil || !h.platformReportMail.Available() {
		return
	}
	if _, err := h.loadPlatformReportConfig(ctx); err != nil {
		slog.WarnContext(ctx, "admin: daily platform report settings unavailable", "error", err)
		return
	}
	automatic := PlatformReportAutomaticDeliveryEnabled()
	if automatic {
		if _, err := h.ensureScheduledPlatformReport(ctx, now); err != nil {
			slog.WarnContext(ctx, "admin: daily platform report scheduling failed", "error", err)
			return
		}
	}
	terminalizedRunIDs, err := h.terminalizeIneligiblePlatformReportDeliveries(ctx, automatic)
	if err != nil {
		slog.WarnContext(ctx, "admin: daily platform report policy sweep failed", "error", err)
		return
	}
	for _, runID := range terminalizedRunIDs {
		if _, err := h.finalizePlatformReportRun(ctx, runID); err != nil {
			slog.WarnContext(ctx, "admin: daily platform report policy finalization failed", "error", err, "run_id", runID)
		}
	}
	if err := h.reconcileTerminalPlatformReportRuns(ctx); err != nil {
		slog.WarnContext(ctx, "admin: daily platform report reconciliation failed", "error", err)
		return
	}
	rows, err := h.db.Pool().Query(ctx, duePlatformReportRunsQuery,
		platformReportMaxAttempts, automatic, allowLegacyPlatformReportSettings())
	if err != nil {
		slog.WarnContext(ctx, "admin: daily platform report retry query failed", "error", err)
		return
	}
	var runIDs []int64
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			slog.WarnContext(ctx, "admin: daily platform report retry scan failed", "error", err)
			continue
		}
		runIDs = append(runIDs, id)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		slog.WarnContext(ctx, "admin: daily platform report retry query interrupted", "error", err)
	}
	sort.Slice(runIDs, func(i, j int) bool { return runIDs[i] < runIDs[j] })
	for _, runID := range runIDs {
		runCtx, cancel := context.WithTimeout(ctx, platformReportRunTimeout)
		err := h.processPlatformReportRun(runCtx, runID)
		cancel()
		if err != nil {
			slog.WarnContext(ctx, "admin: daily platform report delivery incomplete", "error", err, "run_id", runID)
		}
	}
}
