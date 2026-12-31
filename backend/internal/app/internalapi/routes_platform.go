package internalapi

import (
	"context"
	"encoding/base64"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/flagsync"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/learncontract"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

func (s *Server) mountPlatformRoutes(mux *http.ServeMux, g Guards) {
	wrap := func(mw func(http.Handler) http.Handler, fn http.HandlerFunc) http.Handler { return mw(fn) }

	mux.Handle("GET /api/internal/v1/flags", wrap(g.AllServices, s.handleFlags))
	mux.Handle("POST /api/internal/v1/notifications", wrap(g.AllServices, s.handleSendNotification))
	mux.Handle("POST /api/internal/v1/audit", wrap(g.AllServices, s.handleRecordAudit))

	mux.Handle("POST /api/internal/v1/billing/revenue-postings/claim", wrap(g.ERPOnly, s.handleClaimRevenuePostings))
	mux.Handle("POST /api/internal/v1/billing/revenue-postings/ack", wrap(g.ERPOnly, s.handleAckRevenuePostings))
	mux.Handle("POST /api/internal/v1/learn/catalog-courses", wrap(g.ERPOnly, s.handleLearnCatalogCourses))

	mux.Handle("POST /api/internal/v1/ai/reserve-spend", wrap(g.LearnOrJobs, s.handleAIReserveSpend))
	mux.Handle("POST /api/internal/v1/ai/byok-resolve", wrap(g.LearnOrJobs, s.handleAIBYOKResolve))
	mux.Handle("GET /api/internal/v1/ai/integrations/{id}", wrap(g.LearnOrJobs, s.handleAIIntegrations))
	mux.Handle("GET /api/internal/v1/ai/feature-routes/{id}", wrap(g.LearnOrJobs, s.handleAIFeatureRoutes))
	mux.Handle("POST /api/internal/v1/storage/active-upload", wrap(g.JobsOnly, s.handleActiveStorageUpload))
}

func (s *Server) handleFlags(w http.ResponseWriter, r *http.Request) {
	if s.deps.Flags == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "feature flags unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, flagsync.Snapshot{
		Flags:     s.deps.Flags.AllFlags(r.Context()),
		FetchedAt: time.Now().UTC(),
	})
}

func (s *Server) handleClaimRevenuePostings(w http.ResponseWriter, r *http.Request) {
	if s.deps.RevenueLease == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "revenue lease port unavailable")
		return
	}
	var req struct {
		ConsumerID string `json:"consumer_id"`
		Limit      int    `json:"limit"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid claim request") {
		return
	}
	limit := min(max(req.Limit, 1), 200)
	if req.Limit <= 0 {
		limit = 50
	}
	batch, err := s.deps.RevenueLease.Claim(r.Context(), limit)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "revenue claim failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, batch)
}

func (s *Server) handleAckRevenuePostings(w http.ResponseWriter, r *http.Request) {
	if s.deps.RevenueLease == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "revenue lease port unavailable")
		return
	}
	var req struct {
		LeaseToken string                              `json:"lease_token"`
		Results    []erpbridge.RevenuePostingAckResult `json:"results"`
	}
	if !decodeJSON(w, r, &req, 128<<10, "invalid ack payload") {
		return
	}
	if err := s.deps.RevenueLease.Ack(r.Context(), req.Results); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "revenue ack failed")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleLearnCatalogCourses(w http.ResponseWriter, r *http.Request) {
	if s.deps.CatalogCourses == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "catalog courses unavailable")
		return
	}
	var req struct {
		CourseIDs []string `json:"course_ids"`
	}
	if !decodeJSON(w, r, &req, 64<<10, "invalid request body") {
		return
	}
	rows, err := s.deps.CatalogCourses.LearnCatalogCourses(r.Context(), req.CourseIDs)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "catalog lookup failed")
		return
	}
	if rows == nil {
		rows = []erpcontract.LearnCatalogCourse{}
	}
	httputil.WriteJSON(w, http.StatusOK, rows)
}

func (s *Server) handleAIReserveSpend(w http.ResponseWriter, r *http.Request) {
	if s.deps.AISpend == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "ai spend ledger unavailable")
		return
	}
	var req struct {
		Op        string  `json:"op"`
		Account   string  `json:"account"`
		Day       string  `json:"day"`
		CostCents float64 `json:"cost_cents"`
		Cost      float64 `json:"cost"`
		Ceiling   int64   `json:"ceiling"`
		ID        string  `json:"id"`
		Known     bool    `json:"known"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid ai spend request") {
		return
	}
	switch req.Op {
	case "add_day":
		if err := s.deps.AISpend.AddAccountDay(r.Context(), req.Account, parseOptionalTime(req.Day), req.CostCents); err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "ai add_day failed")
			return
		}
		w.WriteHeader(http.StatusNoContent)
	case "day_cents":
		cents, err := s.deps.AISpend.AccountDayCents(r.Context(), req.Account, parseOptionalTime(req.Day))
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "ai day_cents failed")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, struct {
			Cents float64 `json:"cents"`
		}{Cents: cents})
	case "reserve":
		id, err := s.deps.AISpend.ReserveAccountReservation(r.Context(), req.Account, parseOptionalTime(req.Day), req.Cost, req.Ceiling)
		if errors.Is(err, aispend.ErrAccountDailyCeiling) {
			httputil.WriteErrForRequest(w, r, http.StatusTooManyRequests, "account_daily_ceiling", "daily AI spend limit reached")
			return
		}
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "ai reservation failed")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, struct {
			ID string `json:"id"`
		}{ID: id})
	case "settle":
		if err := s.deps.AISpend.SettleAccountReservation(r.Context(), req.ID, req.Cost, req.Known); err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "ai settle failed")
			return
		}
		w.WriteHeader(http.StatusNoContent)
	default:
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_op", "unknown ai reserve-spend operation")
	}
}

func (s *Server) handleAIBYOKResolve(w http.ResponseWriter, r *http.Request) {
	if s.deps.AIProviders == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "ai providers unavailable")
		return
	}
	var req struct {
		Op        string `json:"op"`
		ProfileID string `json:"profile_id"`
		Provider  string `json:"provider"`
		Feature   string `json:"feature"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid byok request") {
		return
	}
	var (
		cred       jobcontract.AIProviderCredential
		configured bool
		err        error
	)
	switch req.Op {
	case "provider":
		cred, configured, err = s.deps.AIProviders.GetAIProviderForProfile(r.Context(), req.ProfileID, req.Provider)
	case "active":
		cred, configured, err = s.deps.AIProviders.GetActiveAIProviderForProfile(r.Context(), req.ProfileID)
	case "":
		cred, configured, err = resolveBYOKForFeature(r.Context(), s.deps.AIProviders, req.ProfileID, req.Feature, req.Provider)
	default:
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_op", "unknown byok operation")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "byok lookup failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Credential jobcontract.AIProviderCredential `json:"credential"`
		Configured bool                             `json:"configured"`
	}{Credential: cred, Configured: configured})
}

func resolveBYOKForFeature(
	ctx context.Context,
	store AIProvidersPort,
	profileID, feature, preferredProvider string,
) (jobcontract.AIProviderCredential, bool, error) {
	if pref := strings.TrimSpace(preferredProvider); pref != "" {
		return store.GetAIProviderForProfile(ctx, profileID, pref)
	}
	if feat := strings.TrimSpace(feature); feat != "" {
		if routes, err := store.GetAIFeatureRoutesForProfile(ctx, profileID); err == nil {
			if rt, ok := routes[feat]; ok && rt.Provider != "" && rt.Provider != "default" {
				cred, configured, cerr := store.GetAIProviderForProfile(ctx, profileID, rt.Provider)
				if cerr == nil && configured {
					if m := strings.TrimSpace(rt.Model); m != "" {
						cred.Model = m
					}
					return cred, true, nil
				}
			}
		}
	}
	return store.GetActiveAIProviderForProfile(ctx, profileID)
}

func (s *Server) handleAIIntegrations(w http.ResponseWriter, r *http.Request) {
	if s.deps.AIProviders == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "ai providers unavailable")
		return
	}
	rows, err := s.deps.AIProviders.ListAIProviderIntegrations(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "ai integrations lookup failed")
		return
	}
	if rows == nil {
		rows = []jobcontract.AIProviderIntegrationStatus{}
	}
	httputil.WriteJSON(w, http.StatusOK, rows)
}

func (s *Server) handleAIFeatureRoutes(w http.ResponseWriter, r *http.Request) {
	if s.deps.AIProviders == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "ai providers unavailable")
		return
	}
	routes, err := s.deps.AIProviders.GetAIFeatureRoutesForProfile(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "ai routes lookup failed")
		return
	}
	if routes == nil {
		routes = map[string]jobcontract.AIFeatureRoute{}
	}
	httputil.WriteJSON(w, http.StatusOK, routes)
}

func (s *Server) handleActiveStorageUpload(w http.ResponseWriter, r *http.Request) {
	if s.deps.ActiveStorage == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "active storage upload unavailable")
		return
	}
	var req struct {
		ProfileID   string `json:"profile_id"`
		Filename    string `json:"filename"`
		ContentType string `json:"content_type"`
		DataBase64  string `json:"data_base64"`
	}
	if !decodeJSON(w, r, &req, 20<<20, "invalid upload payload") {
		return
	}
	raw, err := base64.StdEncoding.DecodeString(req.DataBase64)
	if err != nil {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "storage_upload_invalid", "invalid base64 payload")
		return
	}
	res, err := s.deps.ActiveStorage.UploadToActiveStorage(r.Context(), req.ProfileID, req.Filename, req.ContentType, raw)
	if err != nil {
		switch {
		case errors.Is(err, jobcontract.ErrStorageNotConfigured):
			httputil.WriteErrForRequest(w, r, http.StatusServiceUnavailable, "storage_not_configured", "storage not configured")
		case errors.Is(err, jobcontract.ErrStorageAuthorizationRequired):
			httputil.WriteErrForRequest(w, r, http.StatusUnauthorized, "storage_authorization_required", "storage authorization required")
		case errors.Is(err, jobcontract.ErrStorageProviderUnavailable):
			httputil.WriteErrForRequest(w, r, http.StatusServiceUnavailable, "storage_provider_unavailable", "storage provider unavailable")
		case errors.Is(err, jobcontract.ErrStorageUploadInvalid):
			httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "storage_upload_invalid", "invalid storage upload")
		case errors.Is(err, jobcontract.ErrStorageUploadConflict):
			httputil.WriteErrForRequest(w, r, http.StatusConflict, "storage_upload_conflict", "storage upload conflict")
		case errors.Is(err, jobcontract.ErrStorageUploadFailed):
			httputil.WriteErrForRequest(w, r, http.StatusBadGateway, "storage_upload_failed", "storage upload failed")
		default:
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "storage upload failed")
		}
		return
	}
	httputil.WriteJSON(w, http.StatusOK, res)
}

func (s *Server) handleSendNotification(w http.ResponseWriter, r *http.Request) {
	if s.deps.Notifications == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "notifications port unavailable")
		return
	}
	var in learncontract.NotificationInput
	if !decodeJSON(w, r, &in, 64<<10, "invalid notification payload") {
		return
	}
	sourceModule := "system"
	if claims, ok := serviceauth.ClaimsFromContext(r.Context()); ok {
		switch claims.Issuer {
		case "linear-learn":
			sourceModule = "learn"
		case "linear-erp":
			sourceModule = "erp"
		case "linear-jobs":
			sourceModule = "jobs"
		}
	}
	if err := s.deps.Notifications.CreateInternal(r.Context(), sourceModule, in); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "notification send failed")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleRecordAudit(w http.ResponseWriter, r *http.Request) {
	if s.deps.Audit == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "audit port unavailable")
		return
	}
	var entry learncontract.AuditEntry
	if !decodeJSON(w, r, &entry, 64<<10, "invalid audit payload") {
		return
	}
	if err := s.deps.Audit.RecordInternal(r.Context(), entry); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit record failed")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
