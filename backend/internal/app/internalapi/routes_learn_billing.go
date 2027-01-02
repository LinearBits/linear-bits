package internalapi

import (
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/learncontract"
)

func (s *Server) mountLearnBillingRoutes(mux *http.ServeMux, g Guards) {
	wrap := func(mw func(http.Handler) http.Handler, fn http.HandlerFunc) http.Handler { return mw(fn) }

	mux.Handle("GET /api/internal/v1/learn-billing/catalog", wrap(g.LearnOnly, s.handleLearnBillingCatalog))
	mux.Handle("GET /api/internal/v1/learn-billing/token-prices-all", wrap(g.LearnOnly, s.handleLearnBillingTokenPricesAll))
	mux.Handle("GET /api/internal/v1/learn-billing/token-action-keys", wrap(g.LearnOnly, s.handleLearnBillingTokenActionKeys))
	mux.Handle("POST /api/internal/v1/learn-billing/resolve", wrap(g.LearnOnly, s.handleLearnBillingResolve))
	mux.Handle("POST /api/internal/v1/learn-billing/offer-held", wrap(g.LearnOnly, s.handleLearnBillingOfferHeld))
	mux.Handle("POST /api/internal/v1/learn-billing/allowance", wrap(g.LearnOnly, s.handleLearnBillingAllowance))
	mux.Handle("POST /api/internal/v1/learn-billing/allowance-offered", wrap(g.LearnOnly, s.handleLearnBillingAllowanceOffered))
	mux.Handle("POST /api/internal/v1/learn-billing/spend", wrap(g.LearnOnly, s.handleLearnBillingSpendAllowance))
	mux.Handle("POST /api/internal/v1/learn-billing/metered-balance", wrap(g.LearnOnly, s.handleLearnBillingMeteredBalance))
	mux.Handle("POST /api/internal/v1/learn-billing/metered-spend", wrap(g.LearnOnly, s.handleLearnBillingMeteredSpend))
	mux.Handle("POST /api/internal/v1/learn-billing/meter-charged-at", wrap(g.LearnOnly, s.handleLearnBillingMeterChargedAt))
	mux.Handle("POST /api/internal/v1/learn-billing/refund", wrap(g.LearnOnly, s.handleLearnBillingRefund))
	mux.Handle("POST /api/internal/v1/learn-billing/token-state", wrap(g.LearnOnly, s.handleLearnBillingTokenState))
	mux.Handle("POST /api/internal/v1/learn-billing/token-wallet", wrap(g.LearnOnly, s.handleLearnBillingTokenWallet))
	mux.Handle("POST /api/internal/v1/learn-billing/token-usage", wrap(g.LearnOnly, s.handleLearnBillingTokenUsage))
	mux.Handle("POST /api/internal/v1/learn-billing/token-spend-unlock", wrap(g.LearnOnly, s.handleLearnBillingTokenSpendUnlock))
	mux.Handle("POST /api/internal/v1/learn-billing/token-spend-action", wrap(g.LearnOnly, s.handleLearnBillingTokenSpendAction))
	mux.Handle("POST /api/internal/v1/learn-billing/token-unlock-check", wrap(g.LearnOnly, s.handleLearnBillingTokenUnlockCheck))
	mux.Handle("GET /api/internal/v1/learn-billing/token-unlocks/{id}", wrap(g.LearnOnly, s.handleLearnBillingTokenUnlocks))
	mux.Handle("PUT /api/internal/v1/learn-billing/paywalls/problem/{id}", wrap(g.LearnOnly, s.handleLearnBillingEnsurePaywall))
	mux.Handle("DELETE /api/internal/v1/learn-billing/paywalls/problem/{id}", wrap(g.LearnOnly, s.handleLearnBillingDeletePaywall))
	mux.Handle("POST /api/internal/v1/learn-billing/drip/canceled-pro", wrap(g.LearnOnly, s.handleLearnBillingCanceledPro))
	mux.Handle("POST /api/internal/v1/learn-billing/drip/quota-exhausted", wrap(g.LearnOnly, s.handleLearnBillingQuotaExhausted))
	mux.Handle("POST /api/internal/v1/learn-billing/drip/year-offer-candidates", wrap(g.LearnOnly, s.handleLearnBillingYearOfferCandidates))
	mux.Handle("GET /api/internal/v1/learn-billing/site-config/{key}", wrap(g.LearnOnly, s.handleLearnBillingSiteConfig))
	mux.Handle("POST /api/internal/v1/learn-billing/profiles/identity-summaries", wrap(g.LearnOnly, s.handleLearnIdentitySummaries))
	mux.Handle("GET /api/internal/v1/learn-billing/profiles/{id}/anonymous-status", wrap(g.LearnOnly, s.handleLearnProfileAnonStatus))
	mux.Handle("POST /api/internal/v1/learn-billing/profiles/ml-rows", wrap(g.LearnOnly, s.handleLearnMLProfileRows))
	mux.Handle("POST /api/internal/v1/learn-billing/profiles/ml-recent", wrap(g.LearnOnly, s.handleLearnMLRecentProfiles))
	mux.Handle("GET /api/internal/v1/learn-billing/profiles/ml-signups", wrap(g.LearnOnly, s.handleLearnMLDailySignups))
}

func (s *Server) requireLearnBilling(w http.ResponseWriter, r *http.Request) learncontract.BillingEntitlementPort {
	if s.deps.LearnBilling == nil {
		httputil.WriteErrForRequest(w, r, http.StatusNotImplemented, "not_configured", "learn billing port unavailable")
		return nil
	}
	return s.deps.LearnBilling
}

func (s *Server) handleLearnBillingCatalog(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	includeInactive := strings.EqualFold(r.URL.Query().Get("include_inactive"), "true")
	snap, err := p.LoadCatalog(r.Context(), includeInactive)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "catalog unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, snap)
}

func (s *Server) handleLearnBillingTokenPricesAll(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	prices, err := p.LoadTokenPricesAll(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token prices lookup failed")
		return
	}
	if prices == nil {
		prices = []learncontract.EntitlementTokenPriceDTO{}
	}
	httputil.WriteJSON(w, http.StatusOK, prices)
}

func (s *Server) handleLearnBillingTokenActionKeys(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	keys, err := p.AllTokenPriceActionKeys(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token action keys lookup failed")
		return
	}
	if keys == nil {
		keys = []string{}
	}
	httputil.WriteJSON(w, http.StatusOK, keys)
}

func (s *Server) handleLearnBillingResolve(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req learncontract.EntitlementResolveOptions
	if !decodeJSON(w, r, &req, 16<<10, "invalid resolve request") {
		return
	}
	out, err := p.ResolveEntitlement(r.Context(), req)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "resolve unavailable")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, out)
}

func (s *Server) handleLearnBillingOfferHeld(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		ProfileID string `json:"profile_id"`
		OfferID   string `json:"offer_id"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid offer request") {
		return
	}
	held, err := p.HasOfferAccess(r.Context(), req.ProfileID, req.OfferID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "offer check failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Held bool `json:"held"`
	}{Held: held})
}

func (s *Server) handleLearnBillingAllowance(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		Opts     learncontract.EntitlementResolveOptions `json:"opts"`
		MeterKey string                                `json:"meter_key"`
		Now      string                                `json:"now"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid allowance request") {
		return
	}
	a, known, err := p.AllowanceFor(r.Context(), req.Opts, req.MeterKey, parseOptionalTime(req.Now))
	if errors.Is(err, entitlementkit.ErrAllowanceUnavailable) {
		httputil.WriteErrForRequest(w, r, http.StatusServiceUnavailable, "allowance_unavailable", "allowance unavailable")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "allowance lookup failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Allowance learncontract.EntitlementAllowanceDTO `json:"allowance"`
		Known     bool                                  `json:"known"`
	}{Allowance: a, Known: known})
}

func (s *Server) handleLearnBillingAllowanceOffered(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		Opts     learncontract.EntitlementResolveOptions `json:"opts"`
		MeterKey string                                `json:"meter_key"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid allowance-offered request") {
		return
	}
	offered, err := p.AllowanceOffered(r.Context(), req.Opts, req.MeterKey)
	if err != nil {
		httputil.WriteErrForRequest(w, r, http.StatusServiceUnavailable, "allowance_unavailable", "allowance check failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Offered bool `json:"offered"`
	}{Offered: offered})
}

func (s *Server) handleLearnBillingSpendAllowance(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		Opts     learncontract.EntitlementResolveOptions `json:"opts"`
		MeterKey string                                `json:"meter_key"`
		Amount   int                                   `json:"amount"`
		Reason   string                                `json:"reason"`
		SpendRef string                                `json:"spend_ref"`
		Now      string                                `json:"now"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid spend request") {
		return
	}
	a, allowed, known, err := p.SpendAllowance(r.Context(), req.Opts, req.MeterKey, req.Amount, req.Reason, req.SpendRef, parseOptionalTime(req.Now))
	if errors.Is(err, entitlementkit.ErrAllowanceUnavailable) {
		httputil.WriteErrForRequest(w, r, http.StatusServiceUnavailable, "allowance_unavailable", "allowance unavailable")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "spend allowance failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Allowance learncontract.EntitlementAllowanceDTO `json:"allowance"`
		Allowed   bool                                  `json:"allowed"`
		Known     bool                                  `json:"known"`
	}{Allowance: a, Allowed: allowed, Known: known})
}

func (s *Server) handleLearnBillingMeteredBalance(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		OwnerID string `json:"owner_id"`
		Key     string `json:"key"`
		Limit   int    `json:"limit"`
		Now     string `json:"now"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid metered-balance request") {
		return
	}
	bal, err := p.MeteredBalance(r.Context(), req.OwnerID, req.Key, req.Limit, parseOptionalTime(req.Now))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "metered balance failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Balance int `json:"balance"`
	}{Balance: bal})
}

func (s *Server) handleLearnBillingMeteredSpend(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		OwnerID string `json:"owner_id"`
		Key     string `json:"key"`
		Limit   int    `json:"limit"`
		Reason  string `json:"reason"`
		Ref     string `json:"ref"`
		Now     string `json:"now"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid metered-spend request") {
		return
	}
	res, err := p.MeteredSpendWithReceipt(r.Context(), req.OwnerID, req.Key, req.Limit, req.Reason, req.Ref, parseOptionalTime(req.Now))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "metered spend failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, res)
}

func (s *Server) handleLearnBillingMeterChargedAt(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		ProfileID string `json:"profile_id"`
		MeterKey  string `json:"meter_key"`
		Reason    string `json:"reason"`
		RefID     string `json:"ref_id"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid meter-charged-at request") {
		return
	}
	at, ok, err := p.MeterChargedAt(r.Context(), req.ProfileID, req.MeterKey, req.Reason, req.RefID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "meter charged-at failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		ChargedAt any  `json:"charged_at"`
		OK        bool `json:"ok"`
	}{ChargedAt: at, OK: ok})
}

func (s *Server) handleLearnBillingRefund(w http.ResponseWriter, r *http.Request) {
	p := s.requireLearnBilling(w, r)
	if p == nil {
		return
	}
	var req struct {
		ProfileID string `json:"profile_id"`
		MeterKey  string `json:"meter_key"`
		Amount    int    `json:"amount"`
		Reason    string `json:"reason"`
		RefID     string `json:"ref_id"`
	}
	if !decodeJSON(w, r, &req, 16<<10, "invalid refund request") {
		return
	}
	bal, err := p.RefundMeter(r.Context(), req.ProfileID, req.MeterKey, req.Amount, req.Reason, req.RefID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "refund failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, struct {
		Balance int `json:"balance"`
	}{Balance: bal})
}
