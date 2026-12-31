package internalapi

import (
	"net/http"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/learncontract"
)

type learnTokenSpendResponse struct {
	Result     any    `json:"result"`
	ErrTag     string `json:"err_tag,omitempty"`
	ErrMessage string `json:"err_message,omitempty"`
}

func (s *Server) handleLearnBillingTokenState(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var opts learncontract.EntitlementResolveOptions
	if !decodeJSON(w, r, &opts, 16<<10, "invalid token-state request") {
		return
	}
	out, err := p.TokenStateFor(r.Context(), opts)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token state failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleLearnBillingTokenWallet(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var opts learncontract.EntitlementResolveOptions
	if !decodeJSON(w, r, &opts, 16<<10, "invalid token-wallet request") {
		return
	}
	out, err := p.TokenWalletFor(r.Context(), opts)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token wallet failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleLearnBillingTokenUsage(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		ProfileID string `json:"profile_id"`
		PeriodRef string `json:"period_ref"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid token-usage request") {
		return
	}
	out, err := p.TokenUsageFor(r.Context(), req.ProfileID, req.PeriodRef)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token usage failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleLearnBillingTokenSpendUnlock(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		Opts         learncontract.EntitlementResolveOptions `json:"opts"`
		ActionKey    string                                `json:"action_key"`
		TargetID     string                                `json:"target_id"`
		ExpectedCost *int                                  `json:"expected_cost"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid token-spend-unlock request") {
		return
	}
	res, err := p.SpendForUnlock(r.Context(), req.Opts, req.ActionKey, req.TargetID, req.ExpectedCost)
	errTag, errMsg := classifyLearnTokenErr(err)
	if err != nil && errTag == "" {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token unlock spend failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, learnTokenSpendResponse{
		Result:     res,
		ErrTag:     errTag,
		ErrMessage: errMsg,
	})
}

func (s *Server) handleLearnBillingTokenSpendAction(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		Opts      learncontract.EntitlementResolveOptions `json:"opts"`
		ActionKey string                                `json:"action_key"`
		UsageRef  string                                `json:"usage_ref"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid token-spend-action request") {
		return
	}
	res, err := p.SpendForAction(r.Context(), req.Opts, req.ActionKey, req.UsageRef)
	errTag, errMsg := classifyLearnTokenErr(err)
	if err != nil && errTag == "" {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token action spend failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, learnTokenSpendResponse{
		Result:     res,
		ErrTag:     errTag,
		ErrMessage: errMsg,
	})
}

func (s *Server) handleLearnBillingTokenUnlockCheck(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		ProfileID  string `json:"profile_id"`
		TargetKind string `json:"target_kind"`
		TargetID   string `json:"target_id"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid token-unlock-check request") {
		return
	}
	unlocked, exp, err := p.HasTokenUnlock(r.Context(), req.ProfileID, req.TargetKind, req.TargetID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token unlock check failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Unlocked  bool `json:"unlocked"`
		ExpiresAt any  `json:"expires_at,omitempty"`
	}{Unlocked: unlocked, ExpiresAt: exp})
}

func (s *Server) handleLearnBillingTokenUnlocks(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	out, err := p.ListTokenUnlocks(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token unlocks list failed")
		return
	}
	if out == nil {
		out = []learncontract.TokenUnlockDTO{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleLearnBillingEnsurePaywall(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	if err := p.EnsureProblemPlanPaywall(r.Context(), r.PathValue("id")); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "ensure paywall failed")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleLearnBillingDeletePaywall(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	if err := p.DeleteProblemPlanPaywall(r.Context(), r.PathValue("id")); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete paywall failed")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleLearnBillingCanceledPro(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		Before  string   `json:"before"`
		HeldIDs []string `json:"held_ids"`
		Limit   int      `json:"limit"`
	}
	if !decodeJSON(w, r, &req, 32<<10, "invalid canceled-pro request") {
		return
	}
	out, err := p.ListCanceledProProfiles(r.Context(), parseOptionalTime(req.Before), req.HeldIDs, min(max(req.Limit, 1), 500))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "canceled pro list failed")
		return
	}
	if out == nil {
		out = []string{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleLearnBillingQuotaExhausted(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		Now     string   `json:"now"`
		HeldIDs []string `json:"held_ids"`
		Limit   int      `json:"limit"`
	}
	if !decodeJSON(w, r, &req, 32<<10, "invalid quota-exhausted request") {
		return
	}
	out, err := p.ListQuotaExhaustedProfiles(r.Context(), parseOptionalTime(req.Now), req.HeldIDs, min(max(req.Limit, 1), 500))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "quota exhausted list failed")
		return
	}
	if out == nil {
		out = []string{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleLearnBillingYearOfferCandidates(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		Now   string   `json:"now"`
		Held  []string `json:"held"`
		Limit int      `json:"limit"`
	}
	if !decodeJSON(w, r, &req, 32<<10, "invalid year-offer request") {
		return
	}
	out, err := p.ListYearOfferProfileCandidates(r.Context(), parseOptionalTime(req.Now), req.Held, min(max(req.Limit, 1), 500))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "year offer candidates failed")
		return
	}
	if out == nil {
		out = []learncontract.DripProfile{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleLearnBillingSiteConfig(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	val, found, err := p.GetSiteConfigValue(r.Context(), r.PathValue("key"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "site config lookup failed")
		return
	}
	if !found {
		httputil.WriteErrForRequest(w, r, http.StatusNotFound, "not_found", "site config key not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Value []byte `json:"value"`
		Found bool   `json:"found"`
	}{Value: val, Found: true})
}

func (s *Server) handleLearnIdentitySummaries(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		IDs []string `json:"ids"`
	}
	if !decodeJSON(w, r, &req, 64<<10, "invalid ids request") {
		return
	}
	out, err := p.IdentitySummariesByIDs(r.Context(), req.IDs)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "identity summaries failed")
		return
	}
	if out == nil {
		out = map[string]learncontract.IdentitySummaryDTO{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleLearnProfileAnonStatus(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	exists, anon, err := p.ProfileAnonymousStatus(r.Context(), r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "profile status failed")
		return
	}
	if !exists {
		httputil.WriteErrForRequest(w, r, http.StatusNotFound, "not_found", "profile not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Exists      bool `json:"exists"`
		IsAnonymous bool `json:"is_anonymous"`
	}{Exists: true, IsAnonymous: anon})
}

func (s *Server) handleLearnMLProfileRows(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		IDs []string `json:"ids"`
	}
	if !decodeJSON(w, r, &req, 64<<10, "invalid ml rows request") {
		return
	}
	out, err := p.MLProfileRowsByIDs(r.Context(), req.IDs)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "ml profile rows failed")
		return
	}
	if out == nil {
		out = map[string]learncontract.MLProfile{}
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleLearnMLRecentProfiles(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		Since string `json:"since"`
		AsOf  string `json:"as_of"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid ml recent request") {
		return
	}
	out, err := p.MLRecentCreatedProfiles(r.Context(), parseOptionalTime(req.Since), parseOptionalTime(req.AsOf))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "ml recent profiles failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleLearnMLDailySignups(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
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
	out, err := p.MLDailySignupCounts(r.Context(), from, to)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "ml daily signups failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}
