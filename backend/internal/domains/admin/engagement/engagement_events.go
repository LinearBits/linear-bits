package engagement

import (
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgkit"
	"github.com/LinearBits/linear-bits/shared/telemetry"
	"github.com/jackc/pgx/v5"
)

const maxEngagementBatchSize = 20

var engagementNames = map[string]bool{
	// Core & Learn study engagement events
	"screen_view": true, "sign_in": true, "sign_up": true,
	"onboarding_step_view": true, "onboarding_room_complete": true, "onboarding_skip": true,
	"problem_opened": true, "room_opened": true, "room_interaction": true,
	"animation_started": true, "animation_completed": true,
	"dojo_started": true, "dojo_completed": true,
	"similarity_opened": true, "similar_problem_opened": true,
	"explanation_requested": true, "room_3d_activated": true, "run_completed": true,
	"editor_action": true, "plan_template_viewed": true, "plan_viewed": true, "plan_run_started": true, "plan_run_finished": true,
	"plan_item_completed":   true,
	"schedule_viewed":       true,
	"collaboration_started": true, "collaboration_joined": true, "collaboration_left": true,
	"interview_started": true, "interview_completed": true,
	"library_viewed": true, "big_o_viewed": true, "alphabet_viewed": true,
	// Funnel, Pro gating, quota & monetization events (synced with track.ts)
	"guest_to_account": true, "first_run": true, "problem_solved": true,
	"paywall_view": true, "lock_view": true,
	"public_problem_view": true, "public_recall_start": true, "public_recall_complete": true,
	"coding_signin_gate_view": true, "coding_signin_gate_complete": true,
	"review_session_start": true, "review_session_complete": true,
	"token_spend": true, "wallet_nudge_view": true, "wallet_nudge_click": true,
	"auth_dialog_view": true, "upgrade_dialog_view": true,
	"checkout_start": true, "purchase": true,
	"reminder_opt_in": true, "run_quota_exhausted": true, "billing_portal_open": true,
	"dashboard_primary_cta_click": true, "dashboard_recommendation_action": true,
	"hero_cta_click": true, "hero_demo_start": true, "hero_demo_verdict": true,
	"share_click": true, "referral_claim": true, "quota_wall_view": true,
	"blindspot_quiz_answer": true, "blindspot_quiz_complete": true,
	"landed_job_pay_it_forward": true,
	// Jobs marketplace events (synced with track.ts)
	"jobs_market_action": true, "jobs_search": true, "jobs_job_open": true,
	"jobs_job_save": true, "jobs_saved_search_create": true, "jobs_apply": true,
	"jobs_resume_upload": true, "jobs_resume_tailor": true, "jobs_resume_export": true,
	"jobs_resume_prepare": true, "jobs_interview_book": true, "jobs_posting_publish": true,
	"jobs_candidate_advance": true, "jobs_candidate_reject": true, "jobs_candidate_message": true,
	"jobs_application_move": true, "jobs_follow_up": true,
}

var engagementSlug = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]*$`)
var engagementID = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_./:-]*$`)

type engagementEventInput struct {
	ID        string `json:"id"`
	SessionID string `json:"sessionId"`
	Name      string `json:"name"`
	Section   string `json:"section"`
	Feature   string `json:"feature"`
	Action    string `json:"action"`
	Outcome   string `json:"outcome"`
	ProblemID string `json:"problemId"`
	RoomID    string `json:"roomId"`
	PlanID    string `json:"planId"`
	Pattern   string `json:"pattern"`
	ContentID string `json:"contentId"`
}

func validEngagementSlug(value string, max int) bool {
	return value == "" || (len(value) <= max && engagementSlug.MatchString(value))
}

func validEngagementID(value string) bool {
	return value == "" || (len(value) <= 160 && !strings.Contains(value, "://") && engagementID.MatchString(value))
}

func (in engagementEventInput) valid() bool {
	if !pgkit.IsCanonicalUUID(in.ID) || !pgkit.IsCanonicalUUID(in.SessionID) || !engagementNames[in.Name] {
		return false
	}
	for _, part := range []struct {
		value string
		max   int
	}{
		{in.Section, 48}, {in.Feature, 48}, {in.Action, 48}, {in.Outcome, 32}, {in.Pattern, 80},
	} {
		if !validEngagementSlug(part.value, part.max) {
			return false
		}
	}
	for _, value := range []string{in.ProblemID, in.RoomID, in.PlanID, in.ContentID} {
		if !validEngagementID(value) {
			return false
		}
	}
	return true
}

func sameOriginEngagement(r *http.Request) bool {
	if r.Header.Get("Sec-Fetch-Site") == "cross-site" {
		return false
	}
	origin := r.Header.Get("Origin")
	if origin == "" {
		if r.Header.Get("Sec-Fetch-Site") == "same-origin" {
			return true
		}
		ref := r.Header.Get("Referer")
		if ref == "" {
			return false
		}
		origin = ref
	}
	u, err := url.Parse(origin)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" {
		return false
	}
	// The Learn hub proxies /api with Host rewritten to the upstream and the
	// visitor's host in X-Forwarded-Host, so r.Host alone never matches there. A
	// cross-site page cannot set that header without a preflight this API refuses.
	forwarded, _, _ := strings.Cut(r.Header.Get("X-Forwarded-Host"), ",")
	return u.Host == r.Host || u.Host == strings.TrimSpace(forwarded)
}

// engagementEventOrigin is sameOriginEngagement, plus the local dev pairing
// where Learn (:4321) calls this API (:8070) directly. Production stays on the
// host match: the hub proxies /api and forwards the visitor host.
func engagementEventOrigin(r *http.Request) bool {
	if sameOriginEngagement(r) {
		return true
	}
	if config.IsProduction() || r.Header.Get("Sec-Fetch-Site") == "cross-site" {
		return false
	}
	origin := r.Header.Get("Origin")
	u, err := url.Parse(origin)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" {
		return false
	}
	apiHost := requestHostname(r.Host)
	return strings.EqualFold(u.Hostname(), apiHost) && loopbackHost(apiHost)
}

func requestHostname(host string) string {
	if name, _, err := net.SplitHostPort(host); err == nil {
		return name
	}
	return host
}

func loopbackHost(host string) bool {
	switch strings.ToLower(host) {
	case "localhost", "127.0.0.1", "::1":
		return true
	default:
		return false
	}
}

func (h *Handler) registerEngagementRoutes(mux httproute.Router) {
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	mux.HandleFunc("POST /api/engagement/events", h.handleRecordEngagement)
	mux.HandleFunc("POST /api/engagement/events/batch", h.handleRecordEngagementBatch)
	admin.HandleFunc("GET /api/admin/engagement", h.handleEngagementReport)
	h.registerFeedbackDigestRoutes(admin)
	h.registerProductUpdateRoutes(admin)
}

type engagementBatchInput struct {
	Events []engagementEventInput `json:"events"`
}

func (h *Handler) requireEngagementProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if !engagementEventOrigin(r) || r.Header.Get("X-Analytics-Consent") != "granted" {
		httputil.WriteErr(w, http.StatusForbidden, "analytics consent required")
		return nil, false
	}
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "authentication unavailable")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p == nil || p.ID == "" {
		httputil.WriteErr(w, http.StatusUnauthorized, "profile required")
		return nil, false
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "analytics unavailable")
		return nil, false
	}
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		httputil.WriteErr(w, http.StatusUnsupportedMediaType, "JSON required")
		return nil, false
	}
	return p, true
}

const insertEngagementSQL = `
insert into public.product_engagement_events (
 id, profile_id, session_id, name, section, feature, action, outcome,
 problem_id, room_id, plan_id, pattern, content_id, plan_id_at_event
) values ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
on conflict (id) do nothing`

func (h *Handler) persistEngagementBatch(ctx context.Context, p *identitykit.Profile, events []engagementEventInput) error {
	if len(events) == 1 {
		in := events[0]
		_, err := h.db.Pool().Exec(ctx, insertEngagementSQL,
			in.ID, p.ID, in.SessionID, in.Name, in.Section, in.Feature, in.Action, in.Outcome,
			in.ProblemID, in.RoomID, in.PlanID, in.Pattern, in.ContentID, p.PlanID,
		)
		return err
	}
	var batch pgx.Batch
	for _, in := range events {
		batch.Queue(insertEngagementSQL,
			in.ID, p.ID, in.SessionID, in.Name, in.Section, in.Feature, in.Action, in.Outcome,
			in.ProblemID, in.RoomID, in.PlanID, in.Pattern, in.ContentID, p.PlanID,
		)
	}
	results := h.db.Pool().SendBatch(ctx, &batch)
	defer results.Close()
	for range events {
		if _, err := results.Exec(); err != nil {
			return err
		}
	}
	return nil
}

func (h *Handler) handleRecordEngagement(w http.ResponseWriter, r *http.Request) {
	p, ok := h.requireEngagementProfile(w, r)
	if !ok {
		return
	}
	var in engagementEventInput
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&in); err != nil {
		telemetry.AnalyticsEvent(r.Context(), "engagement_ingest", "first_party_engagement", "failure")
		httputil.WriteErr(w, http.StatusBadRequest, "invalid analytics event")
		return
	}
	if err := decoder.Decode(new(any)); err != io.EOF || !in.valid() {
		telemetry.AnalyticsEvent(r.Context(), "engagement_ingest", "first_party_engagement", "failure")
		httputil.WriteErr(w, http.StatusBadRequest, "invalid analytics event")
		return
	}
	if !h.analyticsIntegrationEnabled(r.Context(), "first_party_engagement") {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if err := h.persistEngagementBatch(r.Context(), p, []engagementEventInput{in}); err != nil {
		telemetry.AnalyticsEvent(r.Context(), in.Name, "first_party_engagement", "failure", "feature", in.Feature)
		h.recordTelemetryLog("analytics", in.Name, "failure", p.PlanID, in.Feature, "", nil)
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "analytics unavailable")
		return
	}
	telemetry.AnalyticsEvent(r.Context(), in.Name, "first_party_engagement", "ok", "section", in.Section, "feature", in.Feature)
	if isNotableTelemetryEvent(in.Name) {
		h.recordTelemetryLog("analytics", in.Name, "ok", p.PlanID, in.Feature, "", nil)
	}
	w.WriteHeader(http.StatusNoContent)
}

func isNotableTelemetryEvent(name string) bool {
	switch name {
	case "checkout_start", "purchase", "run_quota_exhausted", "quota_wall_view", "billing_portal_open":
		return true
	default:
		return false
	}
}

func decodeEngagementBatch(w http.ResponseWriter, r *http.Request) ([]engagementEventInput, bool) {
	var in engagementBatchInput
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32768))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&in); err != nil {
		return nil, false
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		return nil, false
	}
	if len(in.Events) == 0 || len(in.Events) > maxEngagementBatchSize {
		return nil, false
	}
	for _, ev := range in.Events {
		if !ev.valid() {
			return nil, false
		}
	}
	return in.Events, true
}

func (h *Handler) handleRecordEngagementBatch(w http.ResponseWriter, r *http.Request) {
	p, ok := h.requireEngagementProfile(w, r)
	if !ok {
		return
	}
	events, valid := decodeEngagementBatch(w, r)
	if !valid {
		telemetry.AnalyticsEvent(r.Context(), "engagement_batch_ingest", "first_party_engagement", "failure")
		httputil.WriteErr(w, http.StatusBadRequest, "invalid analytics event batch")
		return
	}
	if !h.analyticsIntegrationEnabled(r.Context(), "first_party_engagement") {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if err := h.persistEngagementBatch(r.Context(), p, events); err != nil {
		telemetry.AnalyticsEvent(r.Context(), "engagement_batch_ingest", "first_party_engagement", "failure", "count", len(events))
		h.recordNotableTelemetry(events, "failure", p.PlanID)
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable, "analytics unavailable")
		return
	}
	telemetry.AnalyticsEvent(r.Context(), "engagement_batch_ingest", "first_party_engagement", "ok", "count", len(events))
	h.recordNotableTelemetry(events, "ok", p.PlanID)
	w.WriteHeader(http.StatusNoContent)
}

// recordNotableTelemetry writes, for each notable event in a batch, the
// operational telemetry row the single-event route writes for it.
func (h *Handler) recordNotableTelemetry(events []engagementEventInput, outcome, planID string) {
	for _, in := range events {
		if isNotableTelemetryEvent(in.Name) {
			h.recordTelemetryLog("analytics", in.Name, outcome, planID, in.Feature, "", nil)
		}
	}
}

func (h *Handler) engagementReader(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	return h.adminProfileWith(w, r, func(p *identitykit.Profile) bool {
		return p.CanViewModule(identitykit.ModuleAnalytics)
	})
}
