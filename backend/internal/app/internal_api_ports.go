package app

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
)

func (h *internalAPIHandler) handleProfileCredentials(w http.ResponseWriter, r *http.Request) {
	if h.deps.LearningEvidence == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "learning evidence unavailable")
		return
	}
	limit := parseIntQuery(r, "limit", 20, 1, 100)
	out, err := h.deps.LearningEvidence.ListIssuedPublicCredentials(r.Context(), r.PathValue("id"), limit)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "credentials lookup failed")
		return
	}
	if out == nil {
		out = []jobcontract.IssuedCredentialSummary{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *internalAPIHandler) handlePortfolioProgress(w http.ResponseWriter, r *http.Request) {
	if h.deps.LearningEvidence == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "learning evidence unavailable")
		return
	}
	out, err := h.deps.LearningEvidence.ResumePortfolioProgress(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "portfolio progress failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *internalAPIHandler) handleWeeklyProgress(w http.ResponseWriter, r *http.Request) {
	if h.deps.LearningEvidence == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "learning evidence unavailable")
		return
	}
	since, err := time.Parse(time.RFC3339, r.URL.Query().Get("since"))
	if err != nil {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_since", "since must be RFC3339")
		return
	}
	until, err := time.Parse(time.RFC3339, r.URL.Query().Get("until"))
	if err != nil {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_until", "until must be RFC3339")
		return
	}
	out, err := h.deps.LearningEvidence.WeeklyLearningProgress(r.Context(), r.PathValue("id"), since, until)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "weekly progress failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *internalAPIHandler) handleSkillPrep(w http.ResponseWriter, r *http.Request) {
	if h.deps.SkillPrep == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "skill prep provider unavailable")
		return
	}
	var req jobcontract.SkillPrepRequest
	if !decodeInternalJSON(w, r, &req, 64<<10, "invalid skill-prep request") {
		return
	}
	out, err := h.deps.SkillPrep.BuildSkillPrep(r.Context(), req)
	if errors.Is(err, jobcontract.ErrTooManyPrepSkills) {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "too_many_prep_skills", err.Error())
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "skill prep failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *internalAPIHandler) handleUpsertResumeOriginal(w http.ResponseWriter, r *http.Request) {
	if h.deps.UserFiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "user files port unavailable")
		return
	}
	var file jobcontract.UserFile
	if !decodeInternalJSON(w, r, &file, 64<<10, "invalid file payload") {
		return
	}
	id, err := h.deps.UserFiles.UpsertResumeOriginalFile(r.Context(), file)
	if errors.Is(err, jobcontract.ErrUserFileKeyOwnedElsewhere) {
		httputil.WriteErrForRequest(w, r, http.StatusConflict, "user_file_key_owned_elsewhere", "storage key belongs to another owner")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "file upsert failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		ID string `json:"id"`
	}{ID: id})
}

func (h *internalAPIHandler) handleGetUserFile(w http.ResponseWriter, r *http.Request) {
	if h.deps.UserFiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "user files port unavailable")
		return
	}
	out, err := h.deps.UserFiles.GetUserFileByIDAndOwner(r.Context(), r.PathValue("id"), r.URL.Query().Get("owner_id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "file lookup failed")
		return
	}
	if out == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotFound, "not_found", "file not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *internalAPIHandler) handleDeleteUserFile(w http.ResponseWriter, r *http.Request) {
	if h.deps.UserFiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "user files port unavailable")
		return
	}
	key, deleted, err := h.deps.UserFiles.DeleteUserFileReturningKey(r.Context(), r.PathValue("id"), r.URL.Query().Get("owner_id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "file delete failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		StorageKey string `json:"storage_key"`
		Deleted    bool   `json:"deleted"`
	}{StorageKey: key, Deleted: deleted})
}

func (h *internalAPIHandler) handleListUserFileKeys(w http.ResponseWriter, r *http.Request) {
	if h.deps.UserFiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "user files port unavailable")
		return
	}
	out, err := h.deps.UserFiles.ListUserFileKeysByOwner(r.Context(), r.URL.Query().Get("owner_id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "file list failed")
		return
	}
	if out == nil {
		out = []string{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *internalAPIHandler) handleListExpiredFiles(w http.ResponseWriter, r *http.Request) {
	if h.deps.UserFiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "user files port unavailable")
		return
	}
	before, err := time.Parse(time.RFC3339, r.URL.Query().Get("before"))
	if err != nil {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_before", "before must be RFC3339")
		return
	}
	limit := parseIntQuery(r, "limit", 50, 1, 500)
	out, err := h.deps.UserFiles.ListUserFilesByPurposeBefore(r.Context(), r.URL.Query().Get("purpose"), before, r.URL.Query().Get("after_id"), limit)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "expired files lookup failed")
		return
	}
	if out == nil {
		out = []jobcontract.UserFile{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (h *internalAPIHandler) handlePurgeUserFile(w http.ResponseWriter, r *http.Request) {
	if h.deps.UserFiles == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "user files port unavailable")
		return
	}
	var req struct {
		Purpose string `json:"purpose"`
		Before  string `json:"before"`
	}
	if !decodeInternalJSON(w, r, &req, 16<<10, "invalid purge payload") {
		return
	}
	before, err := time.Parse(time.RFC3339, req.Before)
	if err != nil {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_before", "before must be RFC3339")
		return
	}
	purged, err := h.deps.UserFiles.PurgeExpiredUserFile(r.Context(), r.PathValue("id"), req.Purpose, before)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "file purge failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Purged bool `json:"purged"`
	}{Purged: purged})
}

func (h *internalAPIHandler) handleRequireEntitlement(w http.ResponseWriter, r *http.Request) {
	if h.deps.Entitlements == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "entitlements port unavailable")
		return
	}
	var req struct {
		Opts jobcontract.ResolveOptions `json:"opts"`
		Flag string                     `json:"flag"`
	}
	if !decodeInternalJSON(w, r, &req, 16<<10, "invalid entitlement request") {
		return
	}
	status, msg := h.deps.Entitlements.Require(r.Context(), req.Opts, req.Flag)
	httputil.WriteJSON(w, http.StatusOK, struct {
		Status  int    `json:"status"`
		Message string `json:"message"`
	}{Status: status, Message: msg})
}

func (h *internalAPIHandler) handleFlagGrantedByAnyPlan(w http.ResponseWriter, r *http.Request) {
	if h.deps.Entitlements == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "entitlements port unavailable")
		return
	}
	flag := strings.TrimSpace(r.PathValue("flag"))
	if flag == "" {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "missing_flag", "flag is required")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		GrantedByAnyPlan bool `json:"granted_by_any_plan"`
	}{GrantedByAnyPlan: h.deps.Entitlements.GrantedByAnyPlan(r.Context(), flag)})
}

func (h *internalAPIHandler) handleMeterLimit(w http.ResponseWriter, r *http.Request) {
	if h.deps.Entitlements == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "entitlements port unavailable")
		return
	}
	var req struct {
		Opts     jobcontract.ResolveOptions `json:"opts"`
		MeterKey string                     `json:"meter_key"`
	}
	if !decodeInternalJSON(w, r, &req, 16<<10, "invalid meter limit request") {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Limit int `json:"limit"`
	}{Limit: h.deps.Entitlements.MeterLimit(r.Context(), req.Opts, req.MeterKey)})
}

func (h *internalAPIHandler) handleMonthlyApplyCredits(w http.ResponseWriter, r *http.Request) {
	if h.deps.Entitlements == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "entitlements port unavailable")
		return
	}
	var req struct {
		Opts jobcontract.ResolveOptions `json:"opts"`
	}
	if !decodeInternalJSON(w, r, &req, 16<<10, "invalid monthly apply credits request") {
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Credits int `json:"credits"`
	}{Credits: h.deps.Entitlements.MonthlyApplyCredits(r.Context(), req.Opts)})
}

func (h *internalAPIHandler) handleLimitReachedBody(w http.ResponseWriter, r *http.Request) {
	if h.deps.Entitlements == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "entitlements port unavailable")
		return
	}
	var req struct {
		Allowance jobcontract.Allowance `json:"allowance"`
		Feature   string                `json:"feature"`
	}
	if !decodeInternalJSON(w, r, &req, 16<<10, "invalid limit reached request") {
		return
	}
	if withContext, ok := h.deps.Entitlements.(interface {
		LimitReachedBodyContext(ctx context.Context, a jobcontract.Allowance, feature string) map[string]any
	}); ok {
		httputil.WriteJSON(w, http.StatusOK, withContext.LimitReachedBodyContext(r.Context(), req.Allowance, req.Feature))
		return
	}
	httputil.WriteJSON(w, http.StatusOK, h.deps.Entitlements.LimitReachedBody(req.Allowance, req.Feature))
}

func (h *internalAPIHandler) handleIsAIPlatformEligible(w http.ResponseWriter, r *http.Request) {
	if h.deps.AIPlatform == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "AI platform port unavailable")
		return
	}
	eligible, err := h.deps.AIPlatform.IsAIPlatformEligible(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "AI eligibility lookup failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Eligible bool `json:"eligible"`
	}{Eligible: eligible})
}

func (h *internalAPIHandler) handleGetPlatformAISettings(w http.ResponseWriter, r *http.Request) {
	if h.deps.AIPlatform == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "AI platform port unavailable")
		return
	}
	settings, err := h.deps.AIPlatform.GetPlatformAISettings(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "AI settings lookup failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, settings)
}

func (h *internalAPIHandler) handleRecordAIUsageEvent(w http.ResponseWriter, r *http.Request) {
	if h.deps.AIPlatform == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "AI platform port unavailable")
		return
	}
	var event jobcontract.AIUsageEvent
	if !decodeInternalJSON(w, r, &event, 16<<10, "invalid AI usage event") {
		return
	}
	if err := h.deps.AIPlatform.RecordAIUsageEvent(r.Context(), event); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "AI usage event record failed")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *internalAPIHandler) handleAllowanceFor(w http.ResponseWriter, r *http.Request) {
	if h.deps.Entitlements == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "entitlements port unavailable")
		return
	}
	var req struct {
		Opts     jobcontract.ResolveOptions `json:"opts"`
		MeterKey string                     `json:"meter_key"`
		Now      string                     `json:"now"`
	}
	if !decodeInternalJSON(w, r, &req, 16<<10, "invalid allowance request") {
		return
	}
	now := time.Now().UTC()
	if raw := strings.TrimSpace(req.Now); raw != "" {
		parsed, parseErr := time.Parse(time.RFC3339Nano, raw)
		if parseErr != nil {
			httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_now", "now must be RFC3339")
			return
		}
		now = parsed
	}
	allowance, found, err := h.deps.Entitlements.AllowanceFor(r.Context(), req.Opts, req.MeterKey, now)
	if errors.Is(err, jobcontract.ErrAllowanceUnavailable) {
		httputil.WriteErrForRequest(w, r, http.StatusServiceUnavailable, "allowance_unavailable", "allowance unavailable")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "allowance lookup failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Allowance jobcontract.Allowance `json:"allowance"`
		Found     bool                  `json:"found"`
	}{Allowance: allowance, Found: found})
}

func (h *internalAPIHandler) handleSpendAllowance(w http.ResponseWriter, r *http.Request) {
	if h.deps.Entitlements == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "entitlements port unavailable")
		return
	}
	var req struct {
		Opts     jobcontract.ResolveOptions `json:"opts"`
		MeterKey string                     `json:"meter_key"`
		Amount   int                        `json:"amount"`
		Reason   string                     `json:"reason"`
		SpendRef string                     `json:"spend_ref"`
		Now      string                     `json:"now"`
	}
	if !decodeInternalJSON(w, r, &req, 16<<10, "invalid spend request") {
		return
	}
	if req.Amount <= 0 {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_amount", "amount must be positive")
		return
	}
	now := time.Now().UTC()
	if raw := strings.TrimSpace(req.Now); raw != "" {
		parsed, parseErr := time.Parse(time.RFC3339Nano, raw)
		if parseErr != nil {
			httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_now", "now must be RFC3339")
			return
		}
		now = parsed
	}
	allowance, allowed, known, err := h.deps.Entitlements.SpendAllowance(r.Context(), req.Opts, req.MeterKey, req.Amount, req.Reason, req.SpendRef, now)
	if errors.Is(err, jobcontract.ErrAllowanceUnavailable) {
		httputil.WriteErrForRequest(w, r, http.StatusServiceUnavailable, "allowance_unavailable", "allowance unavailable")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "spend allowance failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Allowance         jobcontract.Allowance `json:"allowance"`
		Allowed           bool                  `json:"allowed"`
		Known             bool                  `json:"known"`
		AllowanceReplayed bool                  `json:"allowance_replayed"`
		ChargedAt         time.Time             `json:"charged_at,omitzero"`
	}{
		Allowance:         allowance,
		Allowed:           allowed,
		Known:             known,
		AllowanceReplayed: allowance.Replayed,
		ChargedAt:         allowance.ChargedAt,
	})
}

func (h *internalAPIHandler) handleRefundAllowance(w http.ResponseWriter, r *http.Request) {
	if h.deps.Entitlements == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "entitlements port unavailable")
		return
	}
	var req struct {
		ProfileID string `json:"profile_id"`
		MeterKey  string `json:"meter_key"`
		Amount    int    `json:"amount"`
		Reason    string `json:"reason"`
		RefID     string `json:"ref_id"`
	}
	if !decodeInternalJSON(w, r, &req, 16<<10, "invalid refund request") {
		return
	}
	if req.Amount <= 0 {
		httputil.WriteErrForRequest(w, r, http.StatusBadRequest, "invalid_amount", "amount must be positive")
		return
	}
	bal, err := h.deps.Entitlements.Refund(r.Context(), req.ProfileID, req.MeterKey, req.Amount, req.Reason, req.RefID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "refund failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Balance int `json:"balance"`
	}{Balance: bal})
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
