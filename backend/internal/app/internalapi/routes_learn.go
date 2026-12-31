package internalapi

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/learncontract"
)

func (s *Server) mountLearnRoutes(mux *http.ServeMux, g Guards) {
	wrap := func(mw func(http.Handler) http.Handler, fn http.HandlerFunc) http.Handler { return mw(fn) }

	mux.Handle("POST /api/internal/v1/auth/verified-email", wrap(g.LearnOnly, s.handleHasVerifiedEmail))
	mux.Handle("POST /api/internal/v1/auth/verified-emails", wrap(g.LearnOnly, s.handleVerifiedEmailsBatch))
	mux.Handle("POST /api/internal/v1/auth/free-access-check", wrap(g.LearnOnly, s.handleFreeAccessCheck))

	mux.Handle("POST /api/internal/v1/billing/grant-checks", wrap(g.LearnOnly, s.handleBillingGrantChecks))
	mux.Handle("POST /api/internal/v1/billing/signals", wrap(g.LearnOnly, s.handleBillingSignals))
	mux.Handle("POST /api/internal/v1/billing/paid-status", wrap(g.LearnOnly, s.handleBillingPaidStatus))
	mux.Handle("GET /api/internal/v1/billing/paying-candidates", wrap(g.LearnOnly, s.handleBillingPayingCandidates))

	mux.Handle("GET /api/internal/v1/profiles/{id}/exists", wrap(g.LearnOnly, s.handleProfileExists))
	mux.Handle("GET /api/internal/v1/profiles/{id}/wallet", wrap(g.LearnOnly, s.handleProfileWallet))
	mux.Handle("POST /api/internal/v1/profiles/orbit", wrap(g.LearnOnly, s.handleProfilesOrbit))
	mux.Handle("GET /api/internal/v1/profiles/{id}/holder", wrap(g.LearnOnly, s.handleProfileHolder))
	mux.Handle("POST /api/internal/v1/profiles/holders", wrap(g.LearnOnly, s.handleProfileHolders))
	mux.Handle("POST /api/internal/v1/profiles/drip", wrap(g.LearnOnly, s.handleProfilesDrip))
	mux.Handle("POST /api/internal/v1/profiles/recipient-emails", wrap(g.LearnOnly, s.handleProfileRecipientEmails))
	mux.Handle("GET /api/internal/v1/profiles/{id}/digest-viewer", wrap(g.LearnOnly, s.handleProfileDigestViewer))

	mux.Handle("GET /api/internal/v1/coaching/educators/{id}", wrap(g.LearnOnly, s.handleCoachingEducator))
	mux.Handle("GET /api/internal/v1/coaching/educators", wrap(g.LearnOnly, s.handleCoachingEducators))
	mux.Handle("POST /api/internal/v1/coaching/profiles", wrap(g.LearnOnly, s.handleCoachingProfiles))

	mux.Handle("GET /api/internal/v1/feedback/metrics", wrap(g.LearnOnly, s.handleFeedbackMetrics))
	mux.Handle("POST /api/internal/v1/feedback/metrics/profiles", wrap(g.LearnOnly, s.handleFeedbackMetricsProfiles))
	mux.Handle("GET /api/internal/v1/client-errors/metrics", wrap(g.LearnOnly, s.handleClientErrorMetrics))
	mux.Handle("POST /api/internal/v1/interviews/evidence", wrap(g.LearnOnly, s.handleInterviewEvidence))
}

func (s *Server) handleHasVerifiedEmail(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnAuth == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "auth identity lookup unavailable")
		return
	}
	var req struct {
		ProfileID string `json:"profile_id"`
		Email     string `json:"email"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid request body") {
		return
	}
	ok, err := s.deps.LearnAuth.HasVerifiedEmailIdentity(r.Context(), req.ProfileID, req.Email)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "verified email check failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Verified bool `json:"verified"`
	}{Verified: ok})
}

func (s *Server) handleVerifiedEmailsBatch(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnAuth == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "auth identity lookup unavailable")
		return
	}
	var req struct {
		EmailsByProfile map[string]string `json:"emails_by_profile"`
	}
	if !decodeJSON(w, r, &req, 64<<10, "invalid request body") {
		return
	}
	out, err := s.deps.LearnAuth.VerifiedEmailIdentityProfileIDs(r.Context(), req.EmailsByProfile)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "verified emails lookup failed")
		return
	}
	if out == nil {
		out = map[string]bool{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleFreeAccessCheck(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnAuth == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "free access lookup unavailable")
		return
	}
	var req struct {
		GuestTasteCount int `json:"guest_taste_count"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid request body") {
		return
	}
	ok, err := s.deps.LearnAuth.FreeAccessConfigMatches(r.Context(), req.GuestTasteCount)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "free access check failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Matches bool `json:"matches"`
	}{Matches: ok})
}

func (s *Server) handleBillingGrantChecks(w http.ResponseWriter, r *http.Request) {
	if s.deps.BillingCore == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "billing port unavailable")
		return
	}
	var req struct {
		ItemIDs    []string `json:"item_ids"`
		TopicIDs   []string `json:"topic_ids"`
		CourseIDs  []string `json:"course_ids"`
		ProblemIDs []string `json:"problem_ids"`
	}
	if !decodeJSON(w, r, &req, 128<<10, "invalid grant-checks request") {
		return
	}
	out, err := s.deps.BillingCore.PaywalledRefs(r.Context(), req.ItemIDs, req.TopicIDs, req.CourseIDs, req.ProblemIDs)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "paywall lookup failed")
		return
	}
	if out == nil {
		out = map[string]bool{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleBillingSignals(w http.ResponseWriter, r *http.Request) {
	if s.deps.BillingCore == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "billing port unavailable")
		return
	}
	var req struct {
		ProfileIDs []string `json:"profile_ids"`
		AsOf       string   `json:"as_of"`
	}
	if !decodeJSON(w, r, &req, 128<<10, "invalid signals request") {
		return
	}
	out, err := s.deps.BillingCore.MLAccountBillingSignals(r.Context(), req.ProfileIDs, parseOptionalTime(req.AsOf))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "billing signals failed")
		return
	}
	if out == nil {
		out = map[string]learncontract.BillingMLSignal{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleBillingPaidStatus(w http.ResponseWriter, r *http.Request) {
	if s.deps.BillingCore == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "billing port unavailable")
		return
	}
	var req struct {
		IDs  []string `json:"ids"`
		AsOf string   `json:"as_of"`
	}
	if !decodeJSON(w, r, &req, 64<<10, "invalid paid-status request") {
		return
	}
	out, err := s.deps.BillingCore.ActiveProfilePaidStatus(r.Context(), req.IDs, parseOptionalTime(req.AsOf))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "paid status lookup failed")
		return
	}
	if out == nil {
		out = map[string]bool{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleBillingPayingCandidates(w http.ResponseWriter, r *http.Request) {
	if s.deps.BillingCore == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "billing port unavailable")
		return
	}
	limit := parseIntQuery(r, "limit", 500, 1, 5000)
	out, err := s.deps.BillingCore.MLPayingCohortCandidateIDs(r.Context(), parseOptionalTime(r.URL.Query().Get("as_of")), limit)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "paying candidates lookup failed")
		return
	}
	if out == nil {
		out = []string{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleProfileExists(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnProfiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile port unavailable")
		return
	}
	exists, err := s.deps.LearnProfiles.NonAnonymousProfileExists(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "profile check failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Exists bool `json:"exists"`
	}{Exists: exists})
}

func (s *Server) handleProfileWallet(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnProfiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile port unavailable")
		return
	}
	out, err := s.deps.LearnProfiles.WalletProfileByID(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "wallet lookup failed")
		return
	}
	if out == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotFound, "not_found", "profile not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleProfilesOrbit(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnProfiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile port unavailable")
		return
	}
	var req struct {
		IDs []string `json:"ids"`
	}
	if !decodeJSON(w, r, &req, 64<<10, "invalid request body") {
		return
	}
	out, err := s.deps.LearnProfiles.OrbitProfilesByIDs(r.Context(), req.IDs)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "orbit profiles failed")
		return
	}
	if out == nil {
		out = map[string]learncontract.OrbitProfile{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleProfileHolder(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnProfiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile port unavailable")
		return
	}
	out, err := s.deps.LearnProfiles.PublicHolderByID(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "holder lookup failed")
		return
	}
	if out == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotFound, "not_found", "holder not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleProfileHolders(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnProfiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile port unavailable")
		return
	}
	var req struct {
		IDs []string `json:"ids"`
	}
	if !decodeJSON(w, r, &req, 64<<10, "invalid request body") {
		return
	}
	out, err := s.deps.LearnProfiles.HolderSummariesByIDs(r.Context(), req.IDs)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "holder summaries failed")
		return
	}
	if out == nil {
		out = map[string]learncontract.HolderProfile{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleProfilesDrip(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnProfiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile port unavailable")
		return
	}
	var req struct {
		IDs []string `json:"ids"`
	}
	if !decodeJSON(w, r, &req, 64<<10, "invalid request body") {
		return
	}
	out, err := s.deps.LearnProfiles.DripProfilesByIDs(r.Context(), req.IDs)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "drip profiles failed")
		return
	}
	if out == nil {
		out = map[string]learncontract.DripProfile{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleProfileRecipientEmails(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnProfiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile port unavailable")
		return
	}
	var req struct {
		IDs []string `json:"ids"`
	}
	if !decodeJSON(w, r, &req, 64<<10, "invalid request body") {
		return
	}
	out, err := s.deps.LearnProfiles.ActiveRecipientEmailsByIDs(r.Context(), req.IDs)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "recipient emails failed")
		return
	}
	if out == nil {
		out = map[string]string{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleProfileDigestViewer(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnProfiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile port unavailable")
		return
	}
	out, err := s.deps.LearnProfiles.ReviewDigestViewerByID(r.Context(), r.PathValue("id"), parseOptionalTime(r.URL.Query().Get("as_of")))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "digest viewer lookup failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleCoachingEducator(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnProfiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "coaching port unavailable")
		return
	}
	prof, found, err := s.deps.LearnProfiles.EligibleEducator(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "educator lookup failed")
		return
	}
	if !found {
		httputil.WriteErrForRequest(w, r, http.StatusNotFound, "not_found", "educator not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Profile learncontract.CoachingProfile `json:"profile"`
		Found   bool                          `json:"found"`
	}{Profile: prof, Found: true})
}

func (s *Server) handleCoachingEducators(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnProfiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "coaching port unavailable")
		return
	}
	limit := parseIntQuery(r, "limit", 25, 1, 200)
	out, err := s.deps.LearnProfiles.ListEligibleEducators(r.Context(), r.URL.Query().Get("learner_id"), limit)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "educators list failed")
		return
	}
	if out == nil {
		out = []learncontract.CoachingProfile{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleCoachingProfiles(w http.ResponseWriter, r *http.Request) {
	if s.deps.LearnProfiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "coaching port unavailable")
		return
	}
	var req struct {
		IDs []string `json:"ids"`
	}
	if !decodeJSON(w, r, &req, 64<<10, "invalid request body") {
		return
	}
	out, err := s.deps.LearnProfiles.CoachingProfilesByIDs(r.Context(), req.IDs)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "coaching profiles failed")
		return
	}
	if out == nil {
		out = map[string]learncontract.CoachingProfile{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleFeedbackMetrics(w http.ResponseWriter, r *http.Request) {
	if s.deps.FeedbackMetrics == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "feedback metrics unavailable")
		return
	}
	from, ok := parseRFC3339Query(w, r, "from")
	if !ok {
		return
	}
	to, ok := parseRFC3339Query(w, r, "to")
	if !ok {
		return
	}
	out, err := s.deps.FeedbackMetrics.DailyProductFeedbackCounts(r.Context(), from, to)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "feedback metrics failed")
		return
	}
	if out == nil {
		out = map[string]float64{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleFeedbackMetricsProfiles(w http.ResponseWriter, r *http.Request) {
	if s.deps.FeedbackMetrics == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "feedback metrics unavailable")
		return
	}
	var req struct {
		ProfileIDs []string `json:"profile_ids"`
		Since      string   `json:"since"`
		AsOf       string   `json:"as_of"`
	}
	if !decodeJSON(w, r, &req, 64<<10, "invalid request body") {
		return
	}
	out, err := s.deps.FeedbackMetrics.ProductFeedbackCountsByProfiles(r.Context(), req.ProfileIDs, parseOptionalTime(req.Since), parseOptionalTime(req.AsOf))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "profile feedback metrics failed")
		return
	}
	if out == nil {
		out = map[string]int{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleClientErrorMetrics(w http.ResponseWriter, r *http.Request) {
	if s.deps.ClientErrorMetrics == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "client error metrics unavailable")
		return
	}
	from, ok := parseRFC3339Query(w, r, "from")
	if !ok {
		return
	}
	to, ok := parseRFC3339Query(w, r, "to")
	if !ok {
		return
	}
	out, err := s.deps.ClientErrorMetrics.DailyCounts(r.Context(), from, to)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "client error metrics failed")
		return
	}
	if out == nil {
		out = map[string]float64{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleInterviewEvidence(w http.ResponseWriter, r *http.Request) {
	if s.deps.InterviewEvidence == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "interview evidence unavailable")
		return
	}
	var req struct {
		Op string `json:"op"`
		ID string `json:"id"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid request body") {
		return
	}
	switch req.Op {
	case "session":
		ev, err := s.deps.InterviewEvidence.GetSessionForAttest(r.Context(), req.ID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "session lookup failed")
			return
		}
		if ev == nil {
			httputil.WriteErrForRequest(w, r, http.StatusNotFound, "not_found", "interview session not found")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, ev)
	case "participants":
		ids, err := s.deps.InterviewEvidence.ListApprovedParticipantIDs(r.Context(), req.ID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "participants lookup failed")
			return
		}
		if ids == nil {
			ids = []string{}
		}
		httputil.WriteJSON(w, http.StatusOK, ids)
	default:
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_op", "unknown interview evidence operation")
	}
}

func parseIntQuery(r *http.Request, key string, fallback, lo, hi int) int {
	raw := strings.TrimSpace(r.URL.Query().Get(key))
	if raw == "" {
		return fallback
	}
	n, err := strconv.Atoi(raw)
	if err != nil {
		return fallback
	}
	return min(max(n, lo), hi)
}
