package admin

import (
	"errors"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgkit"
)

type userHistoryGrantRow struct {
	ID             string  `json:"id"`
	SourceKind     string  `json:"source_kind"`
	Reason         string  `json:"reason"`
	EntitlementKey string  `json:"entitlement_key"`
	ContentRefType string  `json:"content_ref_type"`
	ContentRefID   string  `json:"content_ref_id"`
	GrantAmount    *int    `json:"grant_amount"`
	StartsAt       string  `json:"starts_at"`
	ExpiresAt      *string `json:"expires_at"`
	RevokedAt      *string `json:"revoked_at"`
	State          string  `json:"state"`
}

type userHistoryPromoRow struct {
	Code        string  `json:"code"`
	PlanID      string  `json:"plan_id"`
	Interval    string  `json:"interval"`
	TrialDays   int     `json:"trial_days"`
	Status      string  `json:"status"`
	StartedAt   string  `json:"started_at"`
	ConvertedAt *string `json:"converted_at"`
	CanceledAt  *string `json:"canceled_at"`
}

type userHistoryLedgerRow struct {
	ID        int64  `json:"id"`
	MeterKey  string `json:"meter_key"`
	Delta     int    `json:"delta"`
	Reason    string `json:"reason"`
	RefID     string `json:"ref_id"`
	PeriodRef string `json:"period_ref"`
	CreatedAt string `json:"created_at"`
}

type userBillingHistoryResponse struct {
	ProfileID          string                 `json:"profile_id"`
	SubscriptionEvents []subscriptionEventRow `json:"subscription_events"`
	Grants             []userHistoryGrantRow  `json:"grants"`
	PromoRedemptions   []userHistoryPromoRow  `json:"promo_redemptions"`
	MeterLedger        []userHistoryLedgerRow `json:"meter_ledger"`
}

func (h *Handler) registerBillingHistoryRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/billing/users/{id}/history", h.handleUserBillingHistory)
}

func (h *Handler) handleUserBillingHistory(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanViewBilling); !ok {
		return
	}
	profileID := strings.TrimSpace(r.PathValue("id"))
	if !pgkit.IsCanonicalUUID(profileID) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid user id")
		return
	}
	out, err := h.loadUserBillingHistory(r.Context(), profileID)
	if err != nil {
		var stepErr *userBillingHistoryStepError
		if errors.As(err, &stepErr) {
			httputil.LogAndWriteErrForRequest(w, r, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "billing history query failed")
		return
	}

	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, out)
}
