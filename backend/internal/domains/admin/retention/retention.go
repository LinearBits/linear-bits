// Package retention deletes rows that have outlived their purpose from tables
// nothing else cleans: spent or expired sign-in capabilities, stale
// daily-challenge attempt tickets, delivered notification mail, finished
// booking notices, and guest profiles nobody can sign back into.
//
// Each of those tables is append-only in practice. A password-reset or
// activation row keeps a token hash after the token can no longer be used, and
// an outbox row keeps the recipient address and up to 100 KB of body after the
// mail has gone. Neither is read again, and both are personal data.
package retention

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

const (
	defaultAuthTokenDays   = 30
	defaultOutboxDays      = 180
	defaultEngagementDays  = 90
	defaultGuestDays       = 90
	defaultContactLeadDays = 365
	// problemCanvasRetentionDays matches problemcanvas.VersionRetentionDays (90d):
	// the owner is promised a version stays readable for that long.
	problemCanvasRetentionDays = 90
	defaultMCPAuditDays        = 90
	defaultMCPClientDays       = 180
	// A guest session ends 30 days after it is issued; a shorter window could
	// remove a guest whose cookie still works.
	minGuestDays    = 31
	defaultInterval = 6 * time.Hour
	batchSize       = 1_000
	// Each guest runs the whole erasure plan in its own transaction, so a batch
	// is far smaller than a plain delete's.
	guestBatchSize = 10
	// A pass stops after this many batches per target; the next pass resumes.
	maxBatchesPerPass = 50
	// GUEST_PURGE_MAX_PER_PASS bounds the guests one pass purges; the default
	// keeps the old cap of 50 batches of 10.
	defaultGuestsPerPass = guestBatchSize * maxBatchesPerPass
	guestTargetName      = "abandoned_guest_profiles"
	// A target that hits its cap this many passes running has a backlog the
	// sweeper is not catching up on (a day at the default interval).
	backlogAlertPasses = 4
	batchPause         = 250 * time.Millisecond
	batchTimeout       = 30 * time.Second
)

// Target is one table to trim. Where selects the rows that are finished and
// older than $1 (the cutoff); it is static SQL, never built from input.
type Target struct {
	Name   string
	Table  string
	Where  string
	Window time.Duration
	// Limit is the rows per batch; zero means batchSize.
	Limit int
	// MaxBatches is the batches one pass runs; zero means maxBatchesPerPass.
	MaxBatches int
	// Purge, when set, removes a batch instead of the ctid delete, for rows
	// that take more than one statement to remove.
	Purge PurgeFunc
}

// PurgeFunc removes up to limit rows older than cutoff and reports how many.
type PurgeFunc func(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error)

func (t Target) limit() int {
	if t.Limit > 0 {
		return t.Limit
	}
	return batchSize
}

func (t Target) maxBatches() int {
	if t.MaxBatches > 0 {
		return t.MaxBatches
	}
	return maxBatchesPerPass
}

// Targets returns the tables swept, with windows read from the environment:
// AUTH_TOKEN_RETENTION_DAYS (default 30, at least 7),
// NOTIFICATION_OUTBOX_RETENTION_DAYS (default 180, at least 30) and
// GUEST_PROFILE_RETENTION_DAYS (default 90, at least 31) and
// CONTACT_LEAD_RETENTION_DAYS (default 365, at least 90), and the guests one
// pass purges from GUEST_PURGE_MAX_PER_PASS (default 500, 10 to 100,000). A missing,
// unparseable or out-of-range value falls back to the default rather than
// disabling retention.
//
// purgeGuests erases abandoned guest profiles through the account erasure
// plan, which the identity domain owns; internal/app passes it in. Nil leaves
// guests unswept.
func Targets(purgeGuests PurgeFunc) []Target {
	return append(coreTargets(purgeGuests), jobsTargets()...)
}

// AuthTokenTarget sweeps another domain's expired credentials on the sign-in
// token window. purge is the owner's own delete; internal/app passes it in.
func AuthTokenTarget(name string, purge PurgeFunc) Target {
	return Target{Name: name, Window: authTokenWindow(), Purge: purge}
}

// MCPAuditTarget sweeps the MCP call log after MCP_AUDIT_RETENTION_DAYS
// (default 90, at least 7).
func MCPAuditTarget(purge PurgeFunc) Target {
	return Target{Name: "mcp_audit_logs", Window: days("MCP_AUDIT_RETENTION_DAYS", defaultMCPAuditDays, 7, 3_650), Purge: purge}
}

// MCPClientTarget sweeps registered MCP apps nobody is signed in to after
// MCP_CLIENT_RETENTION_DAYS (default 180, at least 30). An app registers before
// its user consents, so a short window could remove one mid-setup.
func MCPClientTarget(purge PurgeFunc) Target {
	return Target{Name: "mcp_oauth_clients", Window: days("MCP_CLIENT_RETENTION_DAYS", defaultMCPClientDays, 30, 3_650), Purge: purge}
}

func authTokenWindow() time.Duration {
	return days("AUTH_TOKEN_RETENTION_DAYS", defaultAuthTokenDays, 7, 3_650)
}

func coreTargets(purgeGuests PurgeFunc) []Target {
	tokenWindow := authTokenWindow()
	outboxWindow := days("NOTIFICATION_OUTBOX_RETENTION_DAYS", defaultOutboxDays, 30, 3_650)
	engagementWindow := days("PRODUCT_ENGAGEMENT_RETENTION_DAYS", defaultEngagementDays, 30, 365)
	guestWindow := days("GUEST_PROFILE_RETENTION_DAYS", defaultGuestDays, minGuestDays, 3_650)
	leadWindow := days("CONTACT_LEAD_RETENTION_DAYS", defaultContactLeadDays, 90, 3_650)
	targets := []Target{
		{
			Name:   "password_reset_tokens",
			Table:  "public.password_reset_tokens",
			Where:  "(used_at is not null or expires_at < $1) and created_at < $1",
			Window: tokenWindow,
		},
		{
			Name:   "email_activation_tokens",
			Table:  "public.email_activation_tokens",
			Where:  "(used_at is not null or expires_at < $1) and created_at < $1",
			Window: tokenWindow,
		},
		{
			// A ticket is minted per play (a reload gets the unplayed one back)
			// and is read again only to score it; the rest accumulate forever.
			// Scores live in daily_challenge_scores, so deleting consumed tickets
			// changes nothing a learner or achievement rule can see.
			Name:   "daily_challenge_attempts",
			Table:  "public.daily_challenge_attempts",
			Where:  "created_at < $1",
			Window: tokenWindow,
		},
		{
			Name:  "notification_email_outbox",
			Table: "kernel.notification_email_outbox",
			// Delivered, dead-lettered and suppressed rows are finished. A row still
			// queued or retrying is never touched, whatever its age.
			Where:  "coalesce(delivered_at, dead_lettered_at, suppressed_at) < $1",
			Window: outboxWindow,
		},
		{
			// Booking notices copy the invitee's address and phone, which the
			// recipient cap reads for a day. A row still queued or retrying is
			// never touched, whatever its age.
			Name:   "calendly_booking_outbox",
			Table:  "crm_ops.calendly_booking_outbox",
			Where:  "coalesce(delivered_at, dead_lettered_at) < $1",
			Window: outboxWindow,
		},
		{
			Name:   "product_engagement_events",
			Table:  "public.product_engagement_events",
			Where:  "created_at < $1",
			Window: engagementWindow,
		},
		{
			Name:   "learning_email_preference_changes",
			Table:  "public.learning_email_preference_changes",
			Where:  "created_at < $1",
			Window: outboxWindow,
		},
		{
			Name:   "admin_feedback_digest_deliveries",
			Table:  "crm_ops.admin_feedback_digest_deliveries",
			Where:  "status in ('sent','failed','suppressed') and created_at < $1",
			Window: outboxWindow,
		},
		{
			Name:   "admin_product_update_campaigns",
			Table:  "public.admin_product_update_campaigns",
			Where:  "status in ('prepared','failed') and created_at < $1",
			Window: outboxWindow,
		},
		{
			// A contact-form lead keeps a visitor's name, address and message
			// and links to no profile, so account erasure never reaches it.
			Name:   "company_contact_leads",
			Table:  "public.company_contact_leads",
			Where:  "created_at < $1",
			Window: leadWindow,
		},
		{
			Name:   "problem_canvas_versions",
			Table:  "public.problem_canvas_versions",
			Where:  "captured_at < $1",
			Window: problemCanvasRetentionDays * 24 * time.Hour,
		},
	}
	if purgeGuests != nil {
		// Every first visit creates a guest profile and nothing removed one,
		// so profiles grew without bound. The purge decides which guests are
		// abandoned and erases each through the account erasure plan.
		perPass := envInt("GUEST_PURGE_MAX_PER_PASS", defaultGuestsPerPass, guestBatchSize, 100_000)
		targets = append(targets, Target{
			Name:       guestTargetName,
			Table:      "public.profiles",
			Window:     guestWindow,
			Limit:      guestBatchSize,
			MaxBatches: (perPass + guestBatchSize - 1) / guestBatchSize,
			Purge:      purgeGuests,
		})
	}
	return targets
}

// jobsTable is a table in the Jobs schema; DeleteBatch writes the name into
// its statement, so nothing else is accepted.
var jobsTable = regexp.MustCompile(`^` + jobcontract.JobsSchema + `\.[a-z_][a-z0-9_]*$`)

// jobsTargets are the Jobs module's own retention rules (jobcontract), swept
// only when Jobs is compiled in. A rule outside the Jobs schema, or one whose
// Where is not bounded by the $1 cutoff, is skipped with a warning.
func jobsTargets() []Target {
	plan, ok := jobcontract.RegisteredPrivacyPlan()
	if !ok {
		return nil
	}
	out := make([]Target, 0, len(plan.Retention))
	for _, r := range plan.Retention {
		if r.Name == "" || !jobsTable.MatchString(r.Table) || !strings.Contains(r.Where, "$1") || r.Window <= 0 {
			slog.Warn("retention: skipping invalid Jobs rule", "name", r.Name, "table", r.Table)
			continue
		}
		out = append(out, Target{Name: r.Name, Table: r.Table, Where: r.Where, Window: r.Window})
	}
	return out
}

// Executor runs one batched delete and reports the rows removed.
type Executor interface {
	DeleteBatch(ctx context.Context, t Target, cutoff time.Time, limit int) (int64, error)
}

type postgres struct{ db *database.DB }

func (p postgres) DeleteBatch(ctx context.Context, t Target, cutoff time.Time, limit int) (int64, error) {
	if t.Purge != nil {
		return t.Purge(ctx, p.db, cutoff, limit)
	}
	pool, err := p.db.BypassPool(ctx)
	if err != nil {
		return 0, err
	}
	// ctid keeps each batch small and locks only the rows it removes.
	tag, err := pool.Exec(ctx,
		"delete from "+t.Table+" where ctid in (select ctid from "+t.Table+
			" where "+t.Where+" limit $2)", cutoff, limit)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// Alerter pages an operator; internal/app adapts the opsalert notifier.
type Alerter interface {
	Alert(ctx context.Context, key, severity, title, message string)
}

// Sweeper trims the targets on an interval.
type Sweeper struct {
	exec     Executor
	targets  []Target
	interval time.Duration
	now      func() time.Time
	pause    func(context.Context, time.Duration)
	alert    Alerter
	// capped counts, per target, the passes in a row that ended at the cap.
	capped map[string]int
}

func NewSweeper(db *database.DB, purgeGuests PurgeFunc) *Sweeper {
	return NewSweeperWithAlerts(db, purgeGuests, nil)
}

// NewSweeperWithAlerts is NewSweeper paging through alert when a target's
// backlog outgrows its cap. With a nil alert the backlog is only logged. owned
// are targets whose tables belong to other domains.
func NewSweeperWithAlerts(db *database.DB, purgeGuests PurgeFunc, alert Alerter, owned ...Target) *Sweeper {
	if db == nil {
		return nil
	}
	return &Sweeper{
		exec:     postgres{db: db},
		targets:  append(Targets(purgeGuests), owned...),
		interval: time.Duration(envInt("RETENTION_SWEEP_INTERVAL_MINUTES", int(defaultInterval/time.Minute), 5, 10_080)) * time.Minute,
		now:      time.Now,
		pause:    sleep,
		alert:    alert,
	}
}

func (s *Sweeper) Run(ctx context.Context) {
	if s == nil || s.exec == nil {
		return
	}
	slog.Info("retention: sweeper started", "targets", len(s.targets), "intervalMinutes", int(s.interval/time.Minute))
	s.Pass(ctx)
	ticker := time.NewTicker(s.interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			s.Pass(ctx)
		}
	}
}

// Pass sweeps every target once and returns the rows removed per target. A
// failing target is reported and skipped; it never stops the others or spins.
func (s *Sweeper) Pass(ctx context.Context) map[string]int64 {
	removed := map[string]int64{}
	for _, t := range s.targets {
		cutoff := s.now().UTC().Add(-t.Window)
		capped := false
		for batch := 0; batch < t.maxBatches(); batch++ {
			if ctx.Err() != nil {
				return removed
			}
			// Bounded per batch: one stuck statement must not wedge the
			// sweeper (and every later target) until the process restarts.
			batchCtx, cancel := context.WithTimeout(ctx, batchTimeout)
			n, err := s.exec.DeleteBatch(batchCtx, t, cutoff, t.limit())
			cancel()
			if err != nil {
				telemetry.Failure(ctx, "retention.sweep", err, "target", t.Name)
				break
			}
			removed[t.Name] += n
			// A purge skips rows it cannot remove, so only an empty batch
			// means it has caught up.
			if n == 0 || (t.Purge == nil && n < int64(t.limit())) {
				break
			}
			if batch == t.maxBatches()-1 {
				capped = true
				break
			}
			s.pause(ctx, batchPause)
		}
		if removed[t.Name] > 0 {
			telemetry.Event(ctx, "retention.sweep", "target", t.Name, "removed", removed[t.Name])
		}
		s.noteBacklog(ctx, t, capped, removed[t.Name])
	}
	return removed
}

// noteBacklog logs a pass that ended at its cap with rows left over, and
// pages once per backlogAlertPasses such passes in a row.
func (s *Sweeper) noteBacklog(ctx context.Context, t Target, capped bool, removed int64) {
	if !capped {
		delete(s.capped, t.Name)
		return
	}
	if s.capped == nil {
		s.capped = map[string]int{}
	}
	s.capped[t.Name]++
	passes := s.capped[t.Name]
	slog.WarnContext(ctx, "retention: pass stopped at its cap with rows left",
		"target", t.Name, "removed", removed, "passesInARow", passes)
	if s.alert == nil || passes%backlogAlertPasses != 0 {
		return
	}
	hint := "raise its batch cap"
	if t.Name == guestTargetName {
		hint = "raise GUEST_PURGE_MAX_PER_PASS"
	}
	s.alert.Alert(ctx, "retention.backlog."+t.Name, "warning", "Retention backlog: "+t.Name,
		fmt.Sprintf("The last %d retention passes each stopped at the cap of %d rows for %s with more left. "+
			"The backlog is growing: %s or shorten RETENTION_SWEEP_INTERVAL_MINUTES.",
			passes, t.maxBatches()*t.limit(), t.Name, hint))
}

func sleep(ctx context.Context, d time.Duration) {
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-ctx.Done():
	case <-timer.C:
	}
}

func days(key string, fallback, min, max int) time.Duration {
	return time.Duration(envInt(key, fallback, min, max)) * 24 * time.Hour
}

func envInt(key string, fallback, min, max int) int {
	parsed, err := strconv.Atoi(strings.TrimSpace(os.Getenv(key)))
	if err != nil || parsed < min || parsed > max {
		return fallback
	}
	return parsed
}
