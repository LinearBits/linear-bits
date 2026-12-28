package app

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/domains/learning/credential"
	"github.com/LinearBits/linear-bits/internal/domains/learning/learning"
	"github.com/LinearBits/linear-bits/internal/domains/learning/techskills"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

type internalUserFileStoreAdapter struct {
	jobsUserFileStoreAdapter
}

func (a internalUserFileStoreAdapter) UpsertResumeOriginalFile(ctx context.Context, file jobcontract.UserFile) (string, error) {
	id, err := a.repo.UpsertResumeOriginalFile(ctx, profile.UserFile{
		ID:             file.ID,
		OwnerProfileID: file.OwnerProfileID,
		Purpose:        file.Purpose,
		StorageKey:     file.StorageKey,
		FileName:       file.FileName,
		ContentType:    file.ContentType,
		SizeBytes:      file.SizeBytes,
		SHA256:         file.SHA256,
		CreatedAt:      file.CreatedAt,
	})
	if errors.Is(err, profile.ErrUserFileKeyOwnedElsewhere) {
		return "", jobcontract.ErrUserFileKeyOwnedElsewhere
	}
	return id, err
}

func (a internalUserFileStoreAdapter) DeleteUserFileReturningKey(ctx context.Context, fileID, ownerID string) (string, bool, error) {
	return a.repo.DeleteUserFileReturningKey(ctx, fileID, ownerID)
}

func (a internalUserFileStoreAdapter) PurgeExpiredUserFile(ctx context.Context, fileID, purpose string, before time.Time) (bool, error) {
	return a.repo.PurgeExpiredUserFile(ctx, fileID, purpose, before)
}

type statusCaptureWriter struct {
	header http.Header
	status int
}

func (w *statusCaptureWriter) Header() http.Header {
	if w.header == nil {
		w.header = make(http.Header)
	}
	return w.header
}

func (w *statusCaptureWriter) Write(b []byte) (int, error) {
	if w.status == 0 {
		w.status = http.StatusOK
	}
	return len(b), nil
}

func (w *statusCaptureWriter) WriteHeader(code int) {
	w.status = code
}

func openInternalAPIHandler(
	cfg config.CoreConfig,
	authSvc *auth.Handler,
	profileRepo *profile.Repository,
	learningRepo *learning.Repository,
	credentialRepo *credential.Repository,
	entEngine *entitlement.Engine,
	techskillsHandler *techskills.Handler,
	events *domainevents.Bus,
) (*internalAPIHandler, error) {
	secret := strings.TrimSpace(cfg.InternalServiceJWTSecret)
	if secret == "" {
		return nil, nil
	}
	verifier, err := serviceauth.NewVerifierWithIssuerScopes(secret, "linear-core", map[string][]string{
		"linear-jobs": {"jobs"},
		"linear-erp":  {"erp"},
	})
	if err != nil {
		return nil, err
	}
	var resolver func(ctx context.Context, cookieHeader string) (*erpcontract.PadIdentity, int, string, error)
	if authSvc != nil {
		padRes := erpbridge.NewPadSessionResolver(authSvc)
		resolver = func(ctx context.Context, cookieHeader string) (*erpcontract.PadIdentity, int, string, error) {
			req, reqErr := http.NewRequestWithContext(ctx, http.MethodGet, "/", nil)
			if reqErr != nil {
				return nil, http.StatusInternalServerError, "session lookup failed", reqErr
			}
			if strings.TrimSpace(cookieHeader) != "" {
				req.Header.Set("Cookie", cookieHeader)
			}
			var (
				ident  *erpcontract.PadIdentity
				status int
				msg    string
				called bool
			)
			// Run through SessionContextMiddleware so SCS loads the forwarded
			// Cookie into the request context (ProfileFromRequest never parses
			// Cookie headers directly and returns 401 without an SCS context).
			rec := &statusCaptureWriter{}
			loaded := authSvc.SessionContextMiddleware(http.HandlerFunc(func(_ http.ResponseWriter, sr *http.Request) {
				called = true
				ident, status, msg = padRes(sr.Context(), sr)
			}))
			loaded.ServeHTTP(rec, req)
			if !called || rec.status >= http.StatusInternalServerError {
				return nil, http.StatusServiceUnavailable, "session lookup unavailable", nil
			}
			return ident, status, msg, nil
		}
	}
	var publish func(ctx context.Context, eventType, tenantID, entityID string, payload map[string]any) error
	if events != nil {
		publish = func(_ context.Context, eventType, tenantID, entityID string, payload map[string]any) error {
			companyID, _ := payload["company_id"].(string)
			domainevents.Publish(events, domainevents.ERPDomainEvent, "", domainevents.ERPDomainEventPayload{
				EventType: eventType,
				TenantID:  tenantID,
				CompanyID: companyID,
				EntityID:  entityID,
			})
			return nil
		}
	}
	var studyEvents studyEventCounter
	if learningRepo != nil {
		studyEvents = learningRepo
	}
	var (
		userFiles  jobcontract.UserFileStorePort
		aiPlatform internalAIPlatformPort
	)
	if profileRepo != nil {
		userFiles = internalUserFileStoreAdapter{jobsUserFileStoreAdapter{repo: profileRepo}}
		aiPlatform = newJobsProfileStoreAdapter(profileRepo)
	}
	return newInternalAPIHandler(InternalCoreDeps{
		Verifier:         verifier,
		Profiles:         newJobsProfileLookupAdapter(profileRepo),
		ProfileSnapshots: newJobsProfileStoreAdapter(profileRepo),
		AIPlatform:       aiPlatform,
		UserFiles:        userFiles,
		LearningEvidence: newJobsLearningEvidenceAdapter(studyEvents, learningRepo, credentialRepo),
		SkillPrep:        newJobsTechSkillsAdapter(techskillsHandler),
		Entitlements:     newJobsEntitlementAdapter(entEngine),
		ResolveSession:   resolver,
		PublishERPEvent:  publish,
	}), nil
}

type internalAIPlatformPort interface {
	IsAIPlatformEligible(ctx context.Context, profileID string) (bool, error)
	GetPlatformAISettings(ctx context.Context) (jobcontract.PlatformAISettings, error)
	RecordAIUsageEvent(ctx context.Context, event jobcontract.AIUsageEvent) error
}

// InternalCoreDeps supplies transport-agnostic ports backing /api/internal/v1/*
// so standalone ERP and Jobs services can call Core Platform over HTTP with
// short-lived HS256 serviceauth JWTs.
type InternalCoreDeps struct {
	Verifier         *serviceauth.Verifier
	Profiles         jobcontract.ProfileLookupPort
	ProfileSnapshots interface {
		ProfileByID(ctx context.Context, id string) (*jobcontract.Profile, error)
	}
	AIPlatform       internalAIPlatformPort
	UserFiles        jobcontract.UserFileStorePort
	LearningEvidence jobcontract.LearningEvidencePort
	SkillPrep        jobcontract.SkillPrepProvider
	Entitlements     jobcontract.EntitlementEngine
	ResolveSession   func(ctx context.Context, cookieHeader string) (*erpcontract.PadIdentity, int, string, error)
	PublishERPEvent  func(ctx context.Context, eventType, tenantID, entityID string, payload map[string]any) error
	RevenuePostings  func(ctx context.Context, limit int) ([]erpcontract.PlatformRevenuePosting, error)
}

// internalAPIHandler serves /api/internal/v1/* behind serviceauth.Middleware.
type internalAPIHandler struct {
	deps InternalCoreDeps
}

func newInternalAPIHandler(deps InternalCoreDeps) *internalAPIHandler {
	if deps.Verifier == nil {
		return nil
	}
	return &internalAPIHandler{deps: deps}
}

func decodeInternalJSON(w http.ResponseWriter, r *http.Request, dst any, maxBytes int64, invalidMsg string) bool {
	if err := httputil.DecodeStrictJSON(w, r, dst, maxBytes); err != nil {
		if errors.Is(err, httputil.ErrRequestTooLarge) {
			httputil.WriteErrForRequest(w, r, http.StatusRequestEntityTooLarge, "payload_too_large", "request body too large")
			return false
		}
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_json", invalidMsg)
		return false
	}
	return true
}

func (h *internalAPIHandler) Mount(mux *http.ServeMux) {
	if h == nil || h.deps.Verifier == nil {
		return
	}
	forbidden := func(w http.ResponseWriter, r *http.Request, _ error) {
		httputil.WriteErrForRequest(w, r, http.StatusForbidden, "service_scope_forbidden", "service caller not permitted for this route")
	}
	erpOnly := serviceauth.RequireIssuers([]string{"linear-erp"}, forbidden)
	jobsOnly := serviceauth.RequireIssuers([]string{"linear-jobs"}, forbidden)
	erpOrJobs := serviceauth.RequireIssuers([]string{"linear-erp", "linear-jobs"}, forbidden)
	wrap := func(mw func(http.Handler) http.Handler, fn http.HandlerFunc) http.Handler {
		return mw(fn)
	}

	inner := http.NewServeMux()
	// Shared session resolution (ERP & Jobs)
	inner.Handle("POST /api/internal/v1/auth/resolve-session", wrap(erpOrJobs, h.handleResolveSession))
	// ERP -> Core
	inner.Handle("POST /api/internal/v1/events/erp", wrap(erpOnly, h.handlePublishERPEvent))
	inner.Handle("GET /api/internal/v1/billing/revenue-postings", wrap(erpOnly, h.handleListRevenuePostings))
	// Jobs -> Core (Profiles)
	inner.Handle("GET /api/internal/v1/profiles/by-verified-email", wrap(jobsOnly, h.handleProfileByVerifiedEmail))
	inner.Handle("GET /api/internal/v1/profiles/with-email", wrap(jobsOnly, h.handleProfilesWithEmail))
	inner.Handle("GET /api/internal/v1/profiles/search", wrap(jobsOnly, h.handleSearchProfiles))
	inner.Handle("POST /api/internal/v1/profiles/summaries", wrap(jobsOnly, h.handleProfileSummaries))
	inner.Handle("GET /api/internal/v1/profiles/{id}/summary", wrap(jobsOnly, h.handleProfileSummary))
	inner.Handle("GET /api/internal/v1/profiles/{id}/ai-platform-eligible", wrap(jobsOnly, h.handleIsAIPlatformEligible))
	inner.Handle("GET /api/internal/v1/profiles/{id}", wrap(jobsOnly, h.handleProfileByID))
	// Jobs -> Platform AI settings & usage metering
	inner.Handle("GET /api/internal/v1/ai/platform-settings", wrap(jobsOnly, h.handleGetPlatformAISettings))
	inner.Handle("POST /api/internal/v1/ai/usage-events", wrap(jobsOnly, h.handleRecordAIUsageEvent))
	// Jobs -> Learn evidence
	inner.Handle("GET /api/internal/v1/learn/profiles/{id}/credentials", wrap(jobsOnly, h.handleProfileCredentials))
	inner.Handle("GET /api/internal/v1/learn/profiles/{id}/portfolio-progress", wrap(jobsOnly, h.handlePortfolioProgress))
	inner.Handle("GET /api/internal/v1/learn/profiles/{id}/weekly-progress", wrap(jobsOnly, h.handleWeeklyProgress))
	inner.Handle("POST /api/internal/v1/learn/skill-prep", wrap(jobsOnly, h.handleSkillPrep))
	// Jobs -> User files
	inner.Handle("PUT /api/internal/v1/user-files/resume-original", wrap(jobsOnly, h.handleUpsertResumeOriginal))
	inner.Handle("GET /api/internal/v1/user-files/expired", wrap(jobsOnly, h.handleListExpiredFiles))
	inner.Handle("GET /api/internal/v1/user-files", wrap(jobsOnly, h.handleListUserFileKeys))
	inner.Handle("GET /api/internal/v1/user-files/{id}", wrap(jobsOnly, h.handleGetUserFile))
	inner.Handle("DELETE /api/internal/v1/user-files/{id}", wrap(jobsOnly, h.handleDeleteUserFile))
	inner.Handle("POST /api/internal/v1/user-files/{id}/purge", wrap(jobsOnly, h.handlePurgeUserFile))
	// Jobs -> Entitlements
	inner.Handle("POST /api/internal/v1/entitlements/require", wrap(jobsOnly, h.handleRequireEntitlement))
	inner.Handle("GET /api/internal/v1/entitlements/flags/{flag}", wrap(jobsOnly, h.handleFlagGrantedByAnyPlan))
	inner.Handle("POST /api/internal/v1/entitlements/meter-limit", wrap(jobsOnly, h.handleMeterLimit))
	inner.Handle("POST /api/internal/v1/entitlements/monthly-apply-credits", wrap(jobsOnly, h.handleMonthlyApplyCredits))
	inner.Handle("POST /api/internal/v1/entitlements/limit-reached-body", wrap(jobsOnly, h.handleLimitReachedBody))
	inner.Handle("POST /api/internal/v1/entitlements/allowance", wrap(jobsOnly, h.handleAllowanceFor))
	inner.Handle("POST /api/internal/v1/entitlements/spend", wrap(jobsOnly, h.handleSpendAllowance))
	inner.Handle("POST /api/internal/v1/entitlements/refund", wrap(jobsOnly, h.handleRefundAllowance))

	unauthReqID := logging.RequestIDMiddleware(false)
	guarded := serviceauth.Middleware(h.deps.Verifier, func(w http.ResponseWriter, r *http.Request, authErr error) {
		unauthReqID(http.HandlerFunc(func(rw http.ResponseWriter, rr *http.Request) {
			slog.WarnContext(rr.Context(), "internal api unauthorized", "reason", authErr.Error(), "route", rr.URL.Path)
			httputil.WriteErrForRequest(rw, rr, http.StatusUnauthorized, "invalid_service_token", "valid service token required")
		})).ServeHTTP(w, r)
	})(logging.RequestIDMiddleware(true)(inner))
	const maxInternalInflight = 64
	sem := make(chan struct{}, maxInternalInflight)
	limited := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		select {
		case sem <- struct{}{}:
			defer func() { <-sem }()
			guarded.ServeHTTP(w, r)
		default:
			httputil.WriteErrForRequest(w, r, http.StatusServiceUnavailable, "service_busy", "internal API temporarily saturated")
		}
	})
	mux.Handle("/api/internal/v1/", limited)
}

func (h *internalAPIHandler) handleResolveSession(w http.ResponseWriter, r *http.Request) {
	if h.deps.ResolveSession == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "session resolver unavailable")
		return
	}
	var req struct {
		Cookie string `json:"cookie"`
	}
	if !decodeInternalJSON(w, r, &req, 16<<10, "invalid request body") {
		return
	}
	if strings.ContainsAny(req.Cookie, "\r\n") {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_cookie", "invalid cookie header")
		return
	}
	ident, status, msg, err := h.deps.ResolveSession(r.Context(), req.Cookie)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "session lookup failed")
		return
	}
	if status >= 500 {
		httputil.WriteErrForRequest(w, r, status, "session_unavailable", "session lookup unavailable")
		return
	}
	if status == http.StatusRequestTimeout {
		httputil.WriteErrForRequest(w, r, status, "session_timeout", "session lookup timed out")
		return
	}
	if status == http.StatusForbidden {
		if strings.TrimSpace(msg) == "" {
			msg = "forbidden"
		}
		httputil.WriteErrForRequest(w, r, http.StatusForbidden, "forbidden", msg)
		return
	}
	if ident == nil {
		httputil.WriteErrForRequest(w, r, http.StatusUnauthorized, "unauthorized", "no valid session")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, ident)
}

func (h *internalAPIHandler) handlePublishERPEvent(w http.ResponseWriter, r *http.Request) {
	if h.deps.PublishERPEvent == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "event bus unavailable")
		return
	}
	var req struct {
		EventType string         `json:"event_type"`
		TenantID  string         `json:"tenant_id"`
		EntityID  string         `json:"entity_id"`
		Payload   map[string]any `json:"payload"`
	}
	if !decodeInternalJSON(w, r, &req, 64<<10, "invalid event payload") {
		return
	}
	req.EventType = strings.TrimSpace(req.EventType)
	req.TenantID = strings.TrimSpace(req.TenantID)
	req.EntityID = strings.TrimSpace(req.EntityID)
	if req.EventType == "" || req.TenantID == "" || req.EntityID == "" {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_event", "event_type, tenant_id, and entity_id are required")
		return
	}
	if err := h.deps.PublishERPEvent(r.Context(), req.EventType, req.TenantID, req.EntityID, req.Payload); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "event publish failed")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *internalAPIHandler) handleListRevenuePostings(w http.ResponseWriter, r *http.Request) {
	if h.deps.RevenuePostings == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "revenue postings reader unavailable")
		return
	}
	limit := parseIntQuery(r, "limit", 100, 1, 500)
	rows, err := h.deps.RevenuePostings(r.Context(), limit)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "revenue postings failed")
		return
	}
	if rows == nil {
		rows = []erpcontract.PlatformRevenuePosting{}
	}
	httputil.WriteJSON(w, http.StatusOK, rows)
}

func (h *internalAPIHandler) handleProfileSummary(w http.ResponseWriter, r *http.Request) {
	if h.deps.Profiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile port unavailable")
		return
	}
	out, err := h.deps.Profiles.ProfileSummaryByID(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "profile lookup failed")
		return
	}
	if out == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotFound, "not_found", "profile not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *internalAPIHandler) handleProfileSummaries(w http.ResponseWriter, r *http.Request) {
	if h.deps.Profiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile port unavailable")
		return
	}
	var req struct {
		IDs []string `json:"ids"`
	}
	if !decodeInternalJSON(w, r, &req, 64<<10, "invalid request body") {
		return
	}
	if len(req.IDs) > 200 {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "too_many_ids", "at most 200 profile IDs per request")
		return
	}
	out, err := h.deps.Profiles.ProfileSummariesByIDs(r.Context(), req.IDs)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "profile summaries failed")
		return
	}
	if out == nil {
		out = map[string]jobcontract.ProfileSummary{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *internalAPIHandler) handleProfileByVerifiedEmail(w http.ResponseWriter, r *http.Request) {
	if h.deps.Profiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile port unavailable")
		return
	}
	out, err := h.deps.Profiles.ProfileSummaryByVerifiedEmail(r.Context(), strings.TrimSpace(r.URL.Query().Get("email")))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "profile lookup failed")
		return
	}
	if out == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotFound, "not_found", "profile not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *internalAPIHandler) handleProfilesWithEmail(w http.ResponseWriter, r *http.Request) {
	if h.deps.Profiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile port unavailable")
		return
	}
	limit := parseIntQuery(r, "limit", 50, 1, 500)
	out, err := h.deps.Profiles.ListProfileSummariesWithEmail(r.Context(), r.URL.Query().Get("after_id"), limit)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "profile list failed")
		return
	}
	if out == nil {
		out = []jobcontract.ProfileSummary{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *internalAPIHandler) handleSearchProfiles(w http.ResponseWriter, r *http.Request) {
	if h.deps.Profiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile port unavailable")
		return
	}
	q := r.URL.Query().Get("q")
	limit := parseIntQuery(r, "limit", 25, 1, 200)
	var (
		out []string
		err error
	)
	if r.URL.Query().Get("email_only") == "1" {
		out, err = h.deps.Profiles.ListProfileIDsMatchingEmail(r.Context(), q, limit)
	} else {
		out, err = h.deps.Profiles.ListProfileIDsMatchingNameOrEmail(r.Context(), q, limit)
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "profile search failed")
		return
	}
	if out == nil {
		out = []string{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *internalAPIHandler) handleProfileByID(w http.ResponseWriter, r *http.Request) {
	if h.deps.ProfileSnapshots == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "profile snapshots unavailable")
		return
	}
	out, err := h.deps.ProfileSnapshots.ProfileByID(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "profile lookup failed")
		return
	}
	if out == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotFound, "not_found", "profile not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}
