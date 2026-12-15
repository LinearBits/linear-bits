package erpbridge

import (
	"errors"
	"net/http"
	"strings"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Error codes of the emailed-invitation routes. The page an invitation email
// links to reads them to say what happened.
const (
	errInvitationNotFound      = "not_found"
	errInvitationExpired       = "expired"
	errInvitationEmailMismatch = "email_mismatch"
	errInvitationAccepted      = "already_accepted"
	invitationTokenMaxLength   = 512
)

func invitationTokenOK(w http.ResponseWriter, token string) (string, bool) {
	token = strings.TrimSpace(token)
	if token == "" || len(token) > invitationTokenMaxLength {
		httputil.WriteErr(w, http.StatusBadRequest, "token is required")
		return "", false
	}
	return token, true
}

// handleInvitationByToken describes the invitation an emailed link carries to
// the signed-in LinearBits member who opened it: which workspace and company,
// the address it was sent to, whether that is the member's verified email,
// and whether it can still be accepted.
func (h *Handler) handleInvitationByToken(w http.ResponseWriter, r *http.Request) {
	if !h.requireRuntime(w, r) {
		return
	}
	p, ok := h.requireVerifiedMember(w, r)
	if !ok {
		return
	}
	token, ok := invitationTokenOK(w, r.URL.Query().Get("token"))
	if !ok {
		return
	}
	inv, err := h.runtime.InvitationForToken(r.Context(), token, p.Email)
	if err != nil {
		writeInvitationTokenError(w, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"tenantName":   inv.TenantName,
		"companyName":  inv.CompanyName,
		"invitedEmail": inv.InvitedEmail,
		"emailMatches": inv.EmailMatches,
		"status":       inv.Status,
		"role":         inv.Role,
		"expiresAt":    inv.ExpiresAt,
	})
}

type acceptInvitationTokenInput struct {
	Token string `json:"token"`
}

// handleAcceptInvitationToken accepts the invitation an emailed link carries
// for the signed-in member it was sent to: their verified LinearBits email
// must be the invited address. It answers as POST /api/erp/invitations/accept.
func (h *Handler) handleAcceptInvitationToken(w http.ResponseWriter, r *http.Request) {
	if !h.requireRuntime(w, r) {
		return
	}
	p, ok := h.requireVerifiedMember(w, r)
	if !ok {
		return
	}
	var input acceptInvitationTokenInput
	if !decodeStrictJSON(w, r, 4<<10, &input, "invalid invitation request") {
		return
	}
	token, ok := invitationTokenOK(w, input.Token)
	if !ok {
		return
	}
	res, err := h.runtime.AcceptInvitationByTokenForEmail(r.Context(), erp.AcceptInvitationByTokenRequest{
		ProfileID:   p.ID,
		Email:       p.Email,
		DisplayName: p.DisplayName,
		Token:       token,
	})
	if err != nil {
		writeInvitationTokenError(w, err)
		return
	}
	writeInvitationAccepted(w, res)
}

func writeInvitationTokenError(w http.ResponseWriter, err error) {
	var clientErr *erp.ClientError
	switch {
	case errors.Is(err, erp.ErrInvitationNotFound):
		httputil.WriteErr(w, http.StatusNotFound, errInvitationNotFound)
	case errors.Is(err, erp.ErrInvitationExpired):
		httputil.WriteErr(w, http.StatusGone, errInvitationExpired)
	case errors.Is(err, erp.ErrInvitationEmailMismatch):
		httputil.WriteErr(w, http.StatusForbidden, errInvitationEmailMismatch)
	case errors.Is(err, erp.ErrInvitationAccepted):
		httputil.WriteErr(w, http.StatusConflict, errInvitationAccepted)
	case errors.As(err, &clientErr) && clientErr.Status >= 400 && clientErr.Status < 500:
		httputil.WriteErr(w, clientErr.Status, clientErr.Message)
	default:
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "failed to load ERP invitation")
	}
}
