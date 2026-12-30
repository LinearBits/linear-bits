package engagement

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

var (
	errFeedbackDigestConflict    = errors.New("feedback digest settings changed")
	errFeedbackDigestUnavailable = errors.New("feedback digest unavailable")
	errFeedbackDigestAudit       = errors.New("feedback digest audit failed")
	errFeedbackDigestEmpty       = errors.New("no feedback digest available")
)

type feedbackDigestUpdateError struct {
	kind error
	err  error
}

func (e feedbackDigestUpdateError) Error() string { return e.err.Error() }
func (e feedbackDigestUpdateError) Unwrap() error { return e.err }
func (e feedbackDigestUpdateError) Is(target error) bool {
	return target == e.kind
}

type feedbackDigestDelivery struct {
	ID         int64
	Period     string
	PeriodEnd  time.Time
	Recipient  string
	Subject    string
	Body       string
	LeaseToken string
	Attempts   int
}

func (h *Handler) feedbackDigestSettings(ctx context.Context) (feedbackDigestSettings, error) {
	var out feedbackDigestSettings
	if h == nil {
		return out, fmt.Errorf("feedback digest store unavailable")
	}
	err := h.db.Pool().QueryRow(ctx, `
select weekly_enabled, monthly_enabled, updated_at
from platform.admin_feedback_digest_settings where singleton=true`).Scan(
		&out.WeeklyEnabled, &out.MonthlyEnabled, &out.UpdatedAt,
	)
	if err != nil {
		return out, err
	}
	platform, err := h.loadPlatformReportConfig(ctx)
	if err != nil {
		return out, err
	}
	out.Recipients, out.SendTime, out.Timezone = platform.Recipients, platform.SendTime, platform.Timezone
	out.MailAvailable = h.platformReportMail != nil && h.platformReportMail.Available() && h.automaticDeliveryEnabled() && feedbackDigestAppURL() != ""
	out.LastStatus = "never"
	err = h.db.Pool().QueryRow(ctx, `
select status, sent_at from platform.admin_feedback_digest_deliveries
order by created_at desc, id desc limit 1`).Scan(&out.LastStatus, &out.LastSentAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	return out, err
}

func (h *Handler) updateFeedbackDigestSettings(
	ctx context.Context,
	actor *identitykit.Profile,
	r *http.Request,
	weeklyEnabled, monthlyEnabled bool,
	expectedAt time.Time,
) error {
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		return feedbackDigestUpdateError{kind: errFeedbackDigestUnavailable, err: err}
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var beforeWeekly, beforeMonthly bool
	err = tx.QueryRow(ctx, `
select weekly_enabled, monthly_enabled from platform.admin_feedback_digest_settings where singleton=true`).Scan(&beforeWeekly, &beforeMonthly)
	if err != nil {
		return feedbackDigestUpdateError{kind: errFeedbackDigestUnavailable, err: err}
	}
	var updated time.Time
	err = tx.QueryRow(ctx, `
update platform.admin_feedback_digest_settings
set weekly_enabled=$1, monthly_enabled=$2, updated_at=now()
where singleton=true and updated_at=$3
returning updated_at`, weeklyEnabled, monthlyEnabled, expectedAt).Scan(&updated)
	if errors.Is(err, pgx.ErrNoRows) {
		return errFeedbackDigestConflict
	}
	if err != nil {
		return err
	}
	before, _ := json.Marshal(map[string]bool{"weeklyEnabled": beforeWeekly, "monthlyEnabled": beforeMonthly})
	after, _ := json.Marshal(map[string]bool{"weeklyEnabled": weeklyEnabled, "monthlyEnabled": monthlyEnabled})
	if err := audit.InsertEntry(ctx, tx, actor, r, auditEntry{
		Action: auditConfig, Resource: "feedback_digest", RecordID: "schedule",
		Summary: "Updated feedback digest schedule", Before: before, After: after,
	}); err != nil {
		return feedbackDigestUpdateError{kind: errFeedbackDigestAudit, err: err}
	}
	return tx.Commit(ctx)
}

func (h *Handler) ensureFeedbackDigest(ctx context.Context, period digestPeriod, recipients []string) error {
	uniqueRecipients := make([]string, 0, len(recipients))
	seen := make(map[string]struct{}, len(recipients))
	for _, r := range recipients {
		normalized := strings.ToLower(strings.TrimSpace(r))
		if normalized == "" {
			continue
		}
		if _, ok := seen[normalized]; ok {
			continue
		}
		seen[normalized] = struct{}{}
		uniqueRecipients = append(uniqueRecipients, normalized)
	}
	recipients = uniqueRecipients
	if len(recipients) == 0 {
		return nil
	}
	var existing int
	if err := h.db.Pool().QueryRow(ctx, `
select count(distinct recipient)::int from platform.admin_feedback_digest_deliveries
where period=$1 and period_start=$2 and recipient=any($3::text[]) and status <> 'suppressed'`,
		period.Kind, period.Start, recipients).Scan(&existing); err != nil {
		return err
	}
	if existing == len(recipients) {
		return nil
	}
	analysis, err := h.queryFeedbackAnalysis(ctx, engagementWindow{
		From: period.Start, To: period.End,
		PreviousFrom: period.Start.Add(-period.End.Sub(period.Start)), PreviousTo: period.Start,
	})
	if err != nil {
		return err
	}
	subject, body := renderFeedbackDigest(period, analysis)
	_, err = h.db.Pool().Exec(ctx, `
insert into platform.admin_feedback_digest_deliveries
  (period, period_start, period_end, recipient, subject, body)
select $1, $2, $3, recipient, $5, $6
from unnest($4::text[]) as t(recipient)
on conflict (period,period_start,recipient) do update
  set status='queued', subject=excluded.subject, body=excluded.body,
      next_attempt_at=now(), attempts=0, last_error='', updated_at=now()
  where platform.admin_feedback_digest_deliveries.status='suppressed'`,
		period.Kind, period.Start, period.End, recipients, subject, body)
	return err
}

func (h *Handler) claimFeedbackDigest(ctx context.Context) (feedbackDigestDelivery, error) {
	var d feedbackDigestDelivery
	err := h.db.Pool().QueryRow(ctx, `
with candidate as (
  select id from platform.admin_feedback_digest_deliveries
  where attempts < 5 and next_attempt_at <= now()
    and (status='queued' or (status='sending' and lease_until < now()))
  order by next_attempt_at,id for update skip locked limit 1
)
update platform.admin_feedback_digest_deliveries d
set status='sending', attempts=d.attempts+1, lease_token=gen_random_uuid(),
    lease_until=now()+interval '2 minutes', updated_at=now()
from candidate c where d.id=c.id
returning d.id,d.period,d.period_end,d.recipient,d.subject,d.body,d.lease_token::text,d.attempts`).Scan(
		&d.ID, &d.Period, &d.PeriodEnd, &d.Recipient, &d.Subject, &d.Body, &d.LeaseToken, &d.Attempts,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return d, errFeedbackDigestEmpty
	}
	return d, err
}

func (h *Handler) markFeedbackDigestSent(ctx context.Context, id int64, leaseToken, providerID string) error {
	_, err := h.db.Pool().Exec(ctx, `
update platform.admin_feedback_digest_deliveries
set status='sent', provider_id=$3, sent_at=now(), lease_token=null, lease_until=null, updated_at=now()
where id=$1 and lease_token=$2::uuid`, id, leaseToken, providerID)
	return err
}

func (h *Handler) markFeedbackDigestRetry(ctx context.Context, id int64, leaseToken, status string, backoffMinutes int, lastError string) error {
	_, err := h.db.Pool().Exec(ctx, `
update platform.admin_feedback_digest_deliveries
set status=$3, next_attempt_at=now()+($4::int * interval '1 minute'), last_error=$5,
    lease_token=null, lease_until=null, updated_at=now()
where id=$1 and lease_token=$2::uuid`, id, leaseToken, status, backoffMinutes, lastError)
	return err
}

func (h *Handler) suppressFeedbackDigests(ctx context.Context, weeklyEnabled, monthlyEnabled bool, recipients []string) error {
	_, err := h.db.Pool().Exec(ctx, `
update platform.admin_feedback_digest_deliveries
set status='suppressed', lease_token=null, lease_until=null, updated_at=now()
where status in ('queued','sending') and (
  (period='weekly' and not $1) or (period='monthly' and not $2)
  or not (lower(btrim(recipient))=any($3::text[])))`, weeklyEnabled, monthlyEnabled, recipients)
	return err
}
