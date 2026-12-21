package engagement

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/jackc/pgx/v5"
)

type feedbackDigestSettings struct {
	WeeklyEnabled  bool       `json:"weeklyEnabled"`
	MonthlyEnabled bool       `json:"monthlyEnabled"`
	UpdatedAt      time.Time  `json:"updatedAt"`
	Recipients     []string   `json:"recipients"`
	SendTime       string     `json:"sendTime"`
	Timezone       string     `json:"timezone"`
	MailAvailable  bool       `json:"mailAvailable"`
	LastStatus     string     `json:"lastStatus"`
	LastSentAt     *time.Time `json:"lastSentAt,omitempty"`
}

type feedbackDigestSettingsInput struct {
	WeeklyEnabled  *bool      `json:"weeklyEnabled"`
	MonthlyEnabled *bool      `json:"monthlyEnabled"`
	ExpectedAt     *time.Time `json:"expectedUpdatedAt"`
}

func (h *Handler) registerFeedbackDigestRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/engagement/feedback-digest", h.handleGetFeedbackDigest)
	mux.HandleFunc("PUT /api/admin/engagement/feedback-digest", h.handlePutFeedbackDigest)
}

func (h *Handler) feedbackDigestSettings(ctx context.Context) (feedbackDigestSettings, error) {
	var out feedbackDigestSettings
	if h == nil || h.db == nil || h.db.Pool() == nil {
		return out, fmt.Errorf("feedback digest store unavailable")
	}
	err := h.db.Pool().QueryRow(ctx, `
select weekly_enabled, monthly_enabled, updated_at
from crm_ops.admin_feedback_digest_settings where singleton=true`).Scan(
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
select status, sent_at from crm_ops.admin_feedback_digest_deliveries
order by created_at desc, id desc limit 1`).Scan(&out.LastStatus, &out.LastSentAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	return out, err
}

func (h *Handler) handleGetFeedbackDigest(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner); !ok {
		return
	}
	settings, err := h.feedbackDigestSettings(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "feedback digest unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, settings)
}

func (h *Handler) handlePutFeedbackDigest(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner)
	if !ok {
		return
	}
	if !sameOriginEngagement(r) {
		httputil.WriteErr(w, http.StatusForbidden, "same-origin request required")
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "feedback digest unavailable")
		return
	}
	var input feedbackDigestSettingsInput
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&input); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid digest settings")
		return
	}
	if err := decoder.Decode(new(any)); err != io.EOF || input.WeeklyEnabled == nil || input.MonthlyEnabled == nil || input.ExpectedAt == nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid digest settings")
		return
	}
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "feedback digest unavailable")
		return
	}
	defer tx.Rollback(r.Context())
	var beforeWeekly, beforeMonthly bool
	err = tx.QueryRow(r.Context(), `
select weekly_enabled, monthly_enabled from crm_ops.admin_feedback_digest_settings where singleton=true`).Scan(&beforeWeekly, &beforeMonthly)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "feedback digest unavailable")
		return
	}
	var updated time.Time
	err = tx.QueryRow(r.Context(), `
update crm_ops.admin_feedback_digest_settings
set weekly_enabled=$1, monthly_enabled=$2, updated_at=now()
where singleton=true and updated_at=$3
returning updated_at`, *input.WeeklyEnabled, *input.MonthlyEnabled, *input.ExpectedAt).Scan(&updated)
	if errors.Is(err, pgx.ErrNoRows) {
		httputil.WriteErr(w, http.StatusConflict, "digest settings changed; refresh and retry")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "digest settings update failed")
		return
	}
	before, _ := json.Marshal(map[string]bool{"weeklyEnabled": beforeWeekly, "monthlyEnabled": beforeMonthly})
	after, _ := json.Marshal(map[string]bool{"weeklyEnabled": *input.WeeklyEnabled, "monthlyEnabled": *input.MonthlyEnabled})
	if err := audit.InsertEntry(r.Context(), tx, actor, r, auditEntry{
		Action: auditConfig, Resource: "feedback_digest", RecordID: "schedule",
		Summary: "Updated feedback digest schedule", Before: before, After: after,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "digest settings audit failed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "digest settings update failed")
		return
	}
	settings, err := h.feedbackDigestSettings(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "feedback digest unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, settings)
}

type digestPeriod struct {
	Kind  string
	Start time.Time
	End   time.Time
	// Location is the schedule's zone; the subject names the last local day.
	Location *time.Location
}

func dueFeedbackDigestPeriods(now time.Time, timezone, sendTime string, weekly, monthly bool) ([]digestPeriod, error) {
	location, err := time.LoadLocation(timezone)
	if err != nil {
		return nil, err
	}
	clock, err := time.Parse("15:04", sendTime)
	if err != nil {
		return nil, err
	}
	local := now.In(location)
	due := time.Date(local.Year(), local.Month(), local.Day(), clock.Hour(), clock.Minute(), 0, 0, location)
	if local.Before(due) {
		return nil, nil
	}
	var periods []digestPeriod
	if weekly {
		weekday := (int(local.Weekday()) + 6) % 7
		end := time.Date(local.Year(), local.Month(), local.Day()-weekday, 0, 0, 0, 0, location)
		periods = append(periods, digestPeriod{Kind: "weekly", Start: end.AddDate(0, 0, -7).UTC(), End: end.UTC(), Location: location})
	}
	if monthly {
		end := time.Date(local.Year(), local.Month(), 1, 0, 0, 0, 0, location)
		periods = append(periods, digestPeriod{Kind: "monthly", Start: end.AddDate(0, -1, 0).UTC(), End: end.UTC(), Location: location})
	}
	return periods, nil
}

func renderFeedbackDigest(period digestPeriod, analysis feedbackAnalysis) (string, string) {
	location := period.Location
	if location == nil {
		location = time.UTC
	}
	subject := fmt.Sprintf("LinearBits — %s user feedback and recommended actions · %s", period.Kind, period.End.Add(-time.Nanosecond).In(location).Format("2006-01-02"))
	var body strings.Builder
	fmt.Fprintf(&body, "Feedback from %s to %s (UTC)\n\n", period.Start.Format(time.RFC3339), period.End.Format(time.RFC3339))
	fmt.Fprintf(&body, "Reports: %d (%d in the preceding period)\nCritical: %d · Unresolved: %d\n", analysis.Total, analysis.PreviousTotal, analysis.Critical, analysis.Unresolved)
	if len(analysis.Kinds) > 0 {
		body.WriteString("\nBy kind\n")
		for _, kind := range analysis.Kinds {
			fmt.Fprintf(&body, "- %s: %d\n", kind.Label, kind.Count)
		}
	}
	if len(analysis.Themes) > 0 {
		body.WriteString("\nNormalized feedback themes\n")
		for i, theme := range analysis.Themes {
			if i == 8 {
				break
			}
			fmt.Fprintf(&body, "- %s: %d\n", theme.Label, theme.Count)
		}
	}
	for _, group := range []struct {
		name string
		kind string
	}{
		{"Common complaints and recurring bugs", "Bug"},
		{"Requested improvements", "Request"},
		{"Positive themes", "Positive"},
	} {
		shown := 0
		for _, signal := range analysis.Signals {
			if signal.Kind != group.kind {
				continue
			}
			if shown == 0 {
				fmt.Fprintf(&body, "\n%s\n", group.name)
			}
			fmt.Fprintf(&body, "- %s / %s: %d report(s), %d before, %d unresolved; severity %s\n",
				signal.Feature, signal.Topic, signal.Count, signal.PreviousCount, signal.UnresolvedCount,
				strings.TrimSpace(signal.Severity))
			for _, reference := range signal.References {
				fmt.Fprintf(&body, "  %s", reference.Reference)
				if link := feedbackDigestRecordURL(reference.ID); link != "" {
					fmt.Fprintf(&body, " — %s", link)
				}
				body.WriteByte('\n')
			}
			shown++
			if shown == 5 {
				break
			}
		}
	}
	if len(analysis.Actions) > 0 {
		body.WriteString("\nPrioritized action plan\n")
		for _, action := range analysis.Actions {
			fmt.Fprintf(&body, "- [%s] %s\n  Category: %s; frequency: %d; impact: %s\n  Recommendation: %s\n  Evidence: %s\n  Root cause: %s\n",
				action.Priority, action.Issue, action.Category, action.Frequency, action.Impact,
				action.Recommendation, action.Evidence, action.RootCause)
		}
	}
	body.WriteString("\nTopics and recommendations are rule-based triage signals. Related reports are not confirmed duplicates, and root causes have not been verified.\n")
	return subject, body.String()
}

func feedbackDigestAppURL() string {
	base := config.LoadOrigins().AppURL
	if base == "" {
		base = config.String("PUBLIC_APP_URL")
	}
	u, err := url.Parse(base)
	if err != nil || u.Host == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" ||
		(u.Scheme != "https" && !(u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1"))) {
		return ""
	}
	return strings.TrimRight(base, "/")
}

func feedbackDigestRecordURL(id string) string {
	base := feedbackDigestAppURL()
	if base == "" {
		return ""
	}
	return base + "/admin/feedback?open=" + url.QueryEscape(id)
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
select count(distinct recipient)::int from crm_ops.admin_feedback_digest_deliveries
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
insert into crm_ops.admin_feedback_digest_deliveries
  (period, period_start, period_end, recipient, subject, body)
select $1, $2, $3, recipient, $5, $6
from unnest($4::text[]) as t(recipient)
on conflict (period,period_start,recipient) do update
  set status='queued', subject=excluded.subject, body=excluded.body,
      next_attempt_at=now(), attempts=0, last_error='', updated_at=now()
  where crm_ops.admin_feedback_digest_deliveries.status='suppressed'`,
		period.Kind, period.Start, period.End, recipients, subject, body)
	return err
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

func (h *Handler) claimFeedbackDigest(ctx context.Context) (feedbackDigestDelivery, error) {
	var d feedbackDigestDelivery
	err := h.db.Pool().QueryRow(ctx, `
with candidate as (
  select id from crm_ops.admin_feedback_digest_deliveries
  where attempts < 5 and next_attempt_at <= now()
    and (status='queued' or (status='sending' and lease_until < now()))
  order by next_attempt_at,id for update skip locked limit 1
)
update crm_ops.admin_feedback_digest_deliveries d
set status='sending', attempts=d.attempts+1, lease_token=gen_random_uuid(),
    lease_until=now()+interval '2 minutes', updated_at=now()
from candidate c where d.id=c.id
returning d.id,d.period,d.period_end,d.recipient,d.subject,d.body,d.lease_token::text,d.attempts`).Scan(
		&d.ID, &d.Period, &d.PeriodEnd, &d.Recipient, &d.Subject, &d.Body, &d.LeaseToken, &d.Attempts,
	)
	return d, err
}

func (h *Handler) deliverFeedbackDigest(ctx context.Context, d feedbackDigestDelivery) error {
	keySource := fmt.Sprintf("feedback-digest:%s:%s:%s", d.Period, d.PeriodEnd.Format(time.RFC3339), d.Recipient)
	digest := sha256.Sum256([]byte(keySource))
	key := "feedback-digest-" + hex.EncodeToString(digest[:])
	providerID, sendErr := h.platformReportMail.SendPlatformReport(ctx, d.Recipient, d.Subject, d.Body, key)
	if sendErr == nil {
		_, err := h.db.Pool().Exec(ctx, `
update crm_ops.admin_feedback_digest_deliveries
set status='sent', provider_id=$3, sent_at=now(), lease_token=null, lease_until=null, updated_at=now()
where id=$1 and lease_token=$2::uuid`, d.ID, d.LeaseToken, providerID)
		return err
	}
	status := "queued"
	if d.Attempts >= 5 {
		status = "failed"
	}
	backoffMinutes := 1 << min(d.Attempts, 5)
	_, err := h.db.Pool().Exec(ctx, `
update crm_ops.admin_feedback_digest_deliveries
set status=$3, next_attempt_at=now()+($4::int * interval '1 minute'), last_error=$5,
    lease_token=null, lease_until=null, updated_at=now()
where id=$1 and lease_token=$2::uuid`, d.ID, d.LeaseToken, status, backoffMinutes, truncateDigestError(sendErr))
	if err != nil {
		return err
	}
	return sendErr
}

func truncateDigestError(err error) string {
	// Rune-safe: half a multi-byte character is invalid UTF-8, Postgres rejects
	// the retry update, and the row is left 'sending' after its last attempt.
	return audit.ClipRunes(err.Error(), 500)
}

func (h *Handler) runFeedbackDigestCycle(ctx context.Context, now time.Time) {
	if !h.automaticDeliveryEnabled() || h.platformReportMail == nil || !h.platformReportMail.Available() || feedbackDigestAppURL() == "" {
		return
	}
	settings, err := h.feedbackDigestSettings(ctx)
	if err != nil {
		slog.Warn("admin: feedback digest settings unavailable", "error", err)
		return
	}
	normalizedRecipients := make([]string, 0, len(settings.Recipients))
	for _, r := range settings.Recipients {
		if norm := strings.ToLower(strings.TrimSpace(r)); norm != "" {
			normalizedRecipients = append(normalizedRecipients, norm)
		}
	}
	settings.Recipients = normalizedRecipients
	if _, err := h.db.Pool().Exec(ctx, `
update crm_ops.admin_feedback_digest_deliveries
set status='suppressed', lease_token=null, lease_until=null, updated_at=now()
where status in ('queued','sending') and (
  (period='weekly' and not $1) or (period='monthly' and not $2)
  or not (lower(btrim(recipient))=any($3::text[])))`, settings.WeeklyEnabled, settings.MonthlyEnabled, settings.Recipients); err != nil {
		slog.Warn("admin: feedback digest suppression failed", "error", err)
		return
	}
	if len(settings.Recipients) == 0 {
		return
	}
	periods, err := dueFeedbackDigestPeriods(now, settings.Timezone, settings.SendTime, settings.WeeklyEnabled, settings.MonthlyEnabled)
	if err != nil {
		slog.Warn("admin: feedback digest schedule invalid", "error", err)
		return
	}
	for _, period := range periods {
		if err := h.ensureFeedbackDigest(ctx, period, settings.Recipients); err != nil {
			slog.Warn("admin: feedback digest preparation failed", "error", err, "period", period.Kind)
			return
		}
	}
	for i := 0; i < 20; i++ {
		delivery, err := h.claimFeedbackDigest(ctx)
		if errors.Is(err, pgx.ErrNoRows) {
			return
		}
		if err != nil {
			slog.Warn("admin: feedback digest claim failed", "error", err)
			return
		}
		if err := h.deliverFeedbackDigest(ctx, delivery); err != nil {
			slog.Warn("admin: feedback digest delivery failed", "error", err, "delivery_id", delivery.ID)
		}
	}
}

func (h *Handler) RunFeedbackDigestWorker(ctx context.Context) {
	if h == nil || h.db == nil || h.db.Pool() == nil {
		return
	}
	ticker := time.NewTicker(15 * time.Minute)
	defer ticker.Stop()
	for {
		cycleCtx, cancel := context.WithTimeout(ctx, 5*time.Minute)
		h.runFeedbackDigestCycle(cycleCtx, time.Now().UTC())
		cancel()
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
