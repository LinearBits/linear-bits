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
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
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

func (h *Handler) handleGetFeedbackDigest(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner); !ok {
		return
	}
	settings, err := h.feedbackDigestSettings(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "feedback digest unavailable")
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
	err := h.updateFeedbackDigestSettings(r.Context(), actor, r, *input.WeeklyEnabled, *input.MonthlyEnabled, *input.ExpectedAt)
	if errors.Is(err, errFeedbackDigestUnavailable) {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "feedback digest unavailable")
		return
	}
	if errors.Is(err, errFeedbackDigestConflict) {
		httputil.WriteErr(w, http.StatusConflict, "digest settings changed; refresh and retry")
		return
	}
	if errors.Is(err, errFeedbackDigestAudit) {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "digest settings audit failed")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "digest settings update failed")
		return
	}
	settings, err := h.feedbackDigestSettings(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "feedback digest unavailable")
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

func renderFeedbackDigest(period digestPeriod, analysis feedbackAnalysis, appURL string) (string, string) {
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
				if appURL != "" {
					fmt.Fprintf(&body, " — %s/admin/feedback?open=%s", appURL, url.QueryEscape(reference.ID))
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

// WithFeedbackDigestOrigin configures the validated app link used in digest emails.
func WithFeedbackDigestOrigin(appURL, fallbackURL string) HandlerOption {
	appURL = strings.TrimSpace(appURL)
	if appURL == "" {
		appURL = strings.TrimSpace(fallbackURL)
	}
	return func(h *Handler) { h.feedbackDigestURL = feedbackDigestBaseURL(appURL) }
}

func feedbackDigestBaseURL(base string) string {
	u, err := url.Parse(base)
	if err != nil || u.Host == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" ||
		(u.Scheme != "https" && !(u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1"))) {
		return ""
	}
	return strings.TrimRight(base, "/")
}

func (h *Handler) canDeliverFeedbackDigest() bool {
	return h.automaticDeliveryEnabled() && h.platformReportMail != nil &&
		h.platformReportMail.Available() && h.feedbackDigestURL != ""
}

func (h *Handler) deliverFeedbackDigest(ctx context.Context, d feedbackDigestDelivery) error {
	keySource := fmt.Sprintf("feedback-digest:%s:%s:%s", d.Period, d.PeriodEnd.Format(time.RFC3339), d.Recipient)
	digest := sha256.Sum256([]byte(keySource))
	key := "feedback-digest-" + hex.EncodeToString(digest[:])
	providerID, sendErr := h.platformReportMail.SendPlatformReport(ctx, d.Recipient, d.Subject, d.Body, key)
	if sendErr == nil {
		return h.markFeedbackDigestSent(ctx, d.ID, d.LeaseToken, providerID)
	}
	status := "queued"
	if d.Attempts >= 5 {
		status = "failed"
	}
	backoffMinutes := 1 << min(d.Attempts, 5)
	if err := h.markFeedbackDigestRetry(ctx, d.ID, d.LeaseToken, status, backoffMinutes, truncateDigestError(sendErr)); err != nil {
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
	if !h.canDeliverFeedbackDigest() {
		return
	}
	settings, err := h.feedbackDigestSettings(ctx)
	if err != nil {
		slog.WarnContext(ctx, "admin: feedback digest settings unavailable", "error", err)
		return
	}
	normalizedRecipients := make([]string, 0, len(settings.Recipients))
	for _, r := range settings.Recipients {
		if norm := strings.ToLower(strings.TrimSpace(r)); norm != "" {
			normalizedRecipients = append(normalizedRecipients, norm)
		}
	}
	settings.Recipients = normalizedRecipients
	if err := h.suppressFeedbackDigests(ctx, settings.WeeklyEnabled, settings.MonthlyEnabled, settings.Recipients); err != nil {
		slog.WarnContext(ctx, "admin: feedback digest suppression failed", "error", err)
		return
	}
	if len(settings.Recipients) == 0 {
		return
	}
	periods, err := dueFeedbackDigestPeriods(now, settings.Timezone, settings.SendTime, settings.WeeklyEnabled, settings.MonthlyEnabled)
	if err != nil {
		slog.WarnContext(ctx, "admin: feedback digest schedule invalid", "error", err)
		return
	}
	for _, period := range periods {
		if err := h.ensureFeedbackDigest(ctx, period, settings.Recipients); err != nil {
			slog.WarnContext(ctx, "admin: feedback digest preparation failed", "error", err, "period", period.Kind)
			return
		}
	}
	for i := 0; i < 20; i++ {
		delivery, err := h.claimFeedbackDigest(ctx)
		if errors.Is(err, errFeedbackDigestEmpty) {
			return
		}
		if err != nil {
			slog.WarnContext(ctx, "admin: feedback digest claim failed", "error", err)
			return
		}
		if err := h.deliverFeedbackDigest(ctx, delivery); err != nil {
			slog.WarnContext(ctx, "admin: feedback digest delivery failed", "error", err, "delivery_id", delivery.ID)
		}
	}
}

func (h *Handler) RunFeedbackDigestWorker(ctx context.Context) {
	if h == nil || !h.configured {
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
