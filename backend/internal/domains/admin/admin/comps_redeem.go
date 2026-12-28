package admin

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// handlePreviewComp lets the redeem page say what is on offer before asking
// anyone to sign in. It reveals only the gift, never who sent it or to which
// address, so a leaked token cannot be used to fish for an email.
func (h *Handler) handlePreviewComp(w http.ResponseWriter, r *http.Request) {
	token := r.URL.Query().Get("token")
	if r.Method == http.MethodPost {
		r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
		var body struct {
			Token string `json:"token"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
			return
		}
		token = body.Token
	}
	token = strings.TrimSpace(token)
	if token == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "token required")
		return
	}
	planID, duration, note, err := h.loadCompPreviewByToken(r.Context(), hashCompToken(token))
	if err != nil {
		if database.IsNoRows(err) {
			httputil.WriteErr(w, http.StatusNotFound, "This invitation is no longer valid.")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "lookup failed")
		return
	}
	if planID != "pro" {
		httputil.WriteErr(w, http.StatusBadRequest, "This invitation offers an unsupported plan.")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, compPreviewResponse{
		PlanID: planID, PlanName: "Pro",
		Duration: duration, DurationLabel: compDurationLabel(duration), Note: note,
	})
}

func (h *Handler) handleRedeemComp(w http.ResponseWriter, r *http.Request) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var body struct {
		Token string `json:"token"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	token := strings.TrimSpace(body.Token)
	if token == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "token required")
		return
	}

	tokenHash := hashCompToken(token)
	res, committed, err := h.redeemCompTx(r.Context(), p, r, tokenHash)
	if errors.Is(err, errCompNotClaimable) {
		// Distinguish "wrong account" from "dead link": the first is fixable by
		// signing in as someone else, and telling them so beats a flat refusal.
		if invitedFor, lookupErr := h.lookupActiveCompEmailByToken(r.Context(), tokenHash); lookupErr == nil {
			// WriteErr, not WriteClientErr: the latter prefers the *error's* own
			// text when it reads as curated, which would have shipped the
			// internal sentinel instead of the message naming the address.
			httputil.WriteErr(w, http.StatusForbidden, fmt.Sprintf(
				"This invitation was sent to %s. Sign in with that address to claim it.",
				maskEmail(invitedFor)))
			return
		}
		httputil.WriteErr(w, http.StatusBadRequest,
			"This invitation is no longer valid. It may have been claimed already or withdrawn.")
		return
	}
	if errors.Is(err, errCompUnverifiedEmail) {
		httputil.WriteErr(w, http.StatusForbidden,
			"Confirm your email address first, using the activation link we emailed you, "+
				"then open this invitation again.")
		return
	}
	if errors.Is(err, errLiveStripeSubscription) {
		httputil.WriteErr(w, http.StatusConflict,
			"You already have a paid subscription, so this gift would replace your "+
				"plan without stopping the charge. Your invitation is still valid — "+
				"claim it after your current plan ends, or contact support to have it "+
				"applied as credit.")
		return
	}
	if errors.Is(err, errCompInvalidPlan) {
		httputil.WriteErr(w, http.StatusBadRequest, "This invitation offers an unsupported plan.")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "redeem failed")
		return
	}
	if !committed {
		httputil.WriteErr(w, http.StatusNotFound, "account not found")
		return
	}
	h.sendCompGranted(r.Context(), res.Email, strings.TrimSpace(p.DisplayName), res.Duration, res.Note, res.Until)
	httputil.WriteJSON(w, http.StatusOK, compRedeemResponse{
		OK: true, PlanID: res.PlanID, PlanName: "Pro",
		DurationLabel: compDurationLabel(res.Duration),
		GrantedUntil:  res.Until.Format(time.RFC3339),
	})
}

// maskEmail shows enough of an address to be recognised by the person who owns
// it, and not enough to be harvested by someone who found the link.
func maskEmail(email string) string {
	at := strings.LastIndex(email, "@")
	if at <= 0 {
		return "another address"
	}
	// Characters, not bytes: a byte slice cut "é" or "李" in half.
	local, domain := []rune(email[:at]), email[at+1:]
	if len(local) <= 2 {
		return string(local[0]) + "***@" + domain
	}
	return string(local[:2]) + strings.Repeat("*", 3) + "@" + domain
}
