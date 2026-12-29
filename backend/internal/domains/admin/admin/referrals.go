package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Referrals: "give a week, get a week".
//
// A member's share code is redeemed by a brand-new account, which gets a free
// Pro week on the spot. The referrer's week waits until that account is
// activated — it has studied, not merely signed up — and is paid by the reward
// pass in referral_rewards.go. Both grants are rows in comp_invitations with
// source = 'referral', so the console lists them beside owner gifts, erasure
// scrubs them the same way, and applyCompOnTx stays the one place a comp is
// written.
//
// The routes are customer routes, not admin ones: the member is signed in as
// themselves when they read their code or claim somebody else's.

func (h *Handler) registerReferralRoutes(mux httproute.Router) {
	user := httproute.With(mux, httproute.Access(httproute.User))
	user.HandleFunc("GET /api/referrals/me", h.handleReferralMe)
	user.HandleFunc("POST /api/referrals/claim", h.handleReferralClaim)
	// Public: the share link's landing page reports the visit before anyone
	// has an account. Rate-limited per address in internal/transport/http.
	httproute.With(mux, httproute.Access(httproute.Public)).HandleFunc("POST /api/referrals/visit", h.handleReferralVisit)
}

func (h *Handler) handleReferralMe(w http.ResponseWriter, r *http.Request) {
	p, ok := h.customerProfile(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	mintIfMissing := false
	if impersonation, ok := h.auth.(interface{ IsImpersonating(context.Context) bool }); ok {
		mintIfMissing = !impersonation.IsImpersonating(ctx)
	}
	code, err := referralCodeFor(ctx, h.db.Pool(), p.ID, mintIfMissing)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not read your code")
		return
	}
	program, err := loadReferralProgram(ctx, h.db.Pool())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not read the referral program")
		return
	}
	sharePath := ""
	if code != "" {
		sharePath = fmt.Sprintf(referralSharePath, code)
	}
	status := referralStatus{
		Code:             code,
		SharePath:        sharePath,
		RewardCap:        program.RewardCap,
		RewardWindowDays: program.RewardWindowDays,
		History:          []referralHistoryRow{},
	}
	if err := h.populateReferralStatus(ctx, p.ID, code, program, &status); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not read your referrals")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, status)
}

// customerProfile resolves the signed-in member behind a customer route.
func (h *Handler) customerProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	return p, true
}

func (h *Handler) handleReferralClaim(w http.ResponseWriter, r *http.Request) {
	p, ok := h.customerProfile(w, r)
	if !ok {
		return
	}
	var body struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	code, valid := normalizeReferralCode(body.Code)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "that does not look like a referral code")
		return
	}
	program, err := loadReferralProgram(r.Context(), h.db.Pool())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "claim failed")
		return
	}
	if !program.Enabled {
		httputil.WriteErr(w, http.StatusConflict, "The referral program is paused.")
		return
	}

	until, committed, err := h.claimReferral(r.Context(), p, r, code, program)
	switch {
	case errors.Is(err, errReferralUnknownCode):
		httputil.WriteErr(w, http.StatusNotFound, "That referral code is not one we know.")
	case errors.Is(err, errReferralSelf):
		httputil.WriteErr(w, http.StatusBadRequest, "That is your own code — share it with someone else.")
	case errors.Is(err, errReferralUnverified):
		httputil.WriteErr(w, http.StatusForbidden,
			"Verify your email address first, then claim the week.")
	case errors.Is(err, errReferralAlreadyUsed):
		httputil.WriteErr(w, http.StatusConflict, "A referral week was already claimed on this account.")
	case errors.Is(err, errReferralPaidHistory):
		httputil.WriteErr(w, http.StatusConflict,
			"Referral weeks are for new members; this account has a billing history.")
	case errors.Is(err, errLiveStripeSubscription):
		httputil.WriteErr(w, http.StatusConflict,
			"You already have a paid subscription, so a free week would replace your plan "+
				"without stopping the charge.")
	case err != nil:
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "claim failed")
	case !committed:
		httputil.WriteErr(w, http.StatusNotFound, "account not found")
	default:
		httputil.WriteJSON(w, http.StatusOK, compRedeemResponse{
			OK: true, PlanID: referralPlanID, PlanName: "Pro",
			DurationLabel: compDurationLabel(program.RefereeReward),
			GrantedUntil:  until.Format(time.RFC3339),
		})
	}
}

// handleReferralVisit counts one visit to a share link. It is public and
// answers 204 for every well-formed code, known or not, so the route cannot be
// used to discover which codes exist. A visit is stored only for a code that
// exists, at most once per code, visitor and UTC day, and never with an IP.
func (h *Handler) handleReferralVisit(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Code string `json:"code"`
		Path string `json:"path"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2<<10)).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	code, valid := normalizeReferralCode(body.Code)
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "that does not look like a referral code")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	visitor := referralVisitorHash(h.referralVisitSalt(), clientip.From(r), r.UserAgent(), time.Now())
	if err := h.recordReferralVisit(r.Context(), code, visitor, normalizeReferralLandingPath(body.Path)); err != nil {
		// A lost visit is a slightly lower number on a chart; the visitor's
		// page must not learn anything from it.
		slog.WarnContext(r.Context(), "referrals: visit not recorded", "error", err)
	}
	w.WriteHeader(http.StatusNoContent)
}
