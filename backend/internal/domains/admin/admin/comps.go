package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	mailaddress "net/mail"
	"strings"
	"time"
	"unicode/utf8"

	billing "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/mail"
)

var (
	errCompUnverifiedEmail  = errors.New("comp claimant email is not verified")
	errCompRecipientChanged = errors.New("comp recipient changed")
	errCompNotClaimable     = errors.New("comp invitation is not claimable")
	errCompNotRevocable     = errors.New("comp invitation is not revocable")
	errCompInvalidPlan      = errors.New("comp invitation has an unsupported plan")
	errCompReplayed         = errors.New("comp request was already applied")
)

// compMailer is the slice of the mail service this file needs. It is asserted
// off the existing MailStatus rather than widened into NewHandler, so a deploy
// with no mail configured still constructs an admin handler — it simply cannot
// invite, and says so.
type compMailer interface {
	Available() bool
	AppBaseURL() string
	SendCompInvitation(ctx context.Context, to string, data mail.CompInvitationData) error
	SendCompGranted(ctx context.Context, to string, data mail.CompGrantedData) error
}

func (h *Handler) compMailer() (compMailer, bool) {
	if h == nil || h.mail == nil {
		return nil, false
	}
	m, ok := h.mail.(compMailer)
	if !ok || !m.Available() {
		return nil, false
	}
	return m, true
}

func (h *Handler) registerCompRoutes(mux httproute.Router) {
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	user := httproute.With(mux, httproute.Access(httproute.User))
	delegated := httproute.With(mux, httproute.Access(httproute.Delegated))
	admin.HandleFunc("GET /api/admin/comps", h.handleListComps)
	admin.HandleFunc("POST /api/admin/comps", h.handleCreateComp)
	admin.HandleFunc("POST /api/admin/comps/{id}/revoke", h.handleRevokeComp)
	admin.HandleFunc("POST /api/admin/comps/{id}/resend", h.handleResendComp)
	// Redemption is a customer route, not an admin one: the recipient is signed
	// in as themselves when they claim it.
	user.HandleFunc("POST /api/comps/redeem", h.handleRedeemComp)
	// POST carries the token in the body so it stays out of access logs; GET
	// remains for clients loaded before the switch.
	delegated.HandleFunc("GET /api/comps/preview", h.handlePreviewComp)
	delegated.HandleFunc("POST /api/comps/preview", h.handlePreviewComp)
}

func (h *Handler) handleCreateComp(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
	var body struct {
		Email    string `json:"email"`
		Duration string `json:"duration"`
		PlanID   string `json:"plan_id"`
		Note     string `json:"note"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	email := strings.ToLower(strings.TrimSpace(body.Email))
	// One bare address only: "Jane <jane@x.com>" or a comma list would be
	// stored verbatim, misroute the mail, and never match an account at redeem.
	if parsed, err := mailaddress.ParseAddress(email); err != nil || parsed.Address != email ||
		len(email) > 254 || strings.ContainsAny(email, " ,;\t\r\n") {
		httputil.WriteErr(w, http.StatusBadRequest, "a valid email address is required")
		return
	}
	duration := strings.TrimSpace(strings.ToLower(body.Duration))
	if _, ok := compDurations[duration]; !ok {
		httputil.WriteErr(w, http.StatusBadRequest, "duration must be week, two_week, month, or year")
		return
	}
	planID := strings.TrimSpace(strings.ToLower(body.PlanID))
	if planID == "" {
		planID = "pro"
	}
	if planID != "pro" {
		httputil.WriteErr(w, http.StatusBadRequest, "free access gifts must grant Pro")
		return
	}
	note := strings.TrimSpace(body.Note)
	if utf8.RuneCountInString(note) > 500 {
		httputil.WriteErr(w, http.StatusBadRequest, "note must be at most 500 characters")
		return
	}

	// A retry of a request that already landed answers from its ledger row: no
	// second period, no second row, no second email.
	opRef := compOperationRef(actor, r)
	prior, err := findCompByOperationRef(r.Context(), h.db.Pool(), opRef)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "lookup failed")
		return
	}
	if writeCompReplay(w, prior, email, planID, duration) {
		return
	}

	// Does the address already have an account? That decides whether this is a
	// grant applied now or an invitation to claim later — the two halves of the
	// same offer, and the recipient should never have to know which they got.
	// An account that never proved the address gets the invitation: the claim
	// link goes to the inbox, so only its owner can take the gift.
	target, err := h.lookupCompRecipient(r.Context(), email)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "lookup failed")
		return
	}
	if target.Found && target.Verified {
		h.grantCompToExistingUser(w, r, actor, target.ID, target.Name, email, planID, duration, note, opRef)
		return
	}
	h.inviteCompByEmail(w, r, actor, email, planID, duration, note, opRef)
}

// compWindow is the stretch of access one gift added: From is where it
// started (now, or the end of time already granted), Until where it ends.
// Both are stored on the gift's ledger row so a revoke removes exactly it.
type compWindow struct {
	From, Until time.Time
}

// compAccessIsOpenEnded reports Pro with no end date: active or trialing with
// no live Stripe subscription (refuseWhileStripeIsBilling has ruled that out),
// or a comp with no period end.
func compAccessIsOpenEnded(planID, status string, periodEnd *time.Time, now time.Time) bool {
	if billing.EffectivePlanIDAt(planID, status, periodEnd, now) != billing.PlanPro {
		return false
	}
	switch strings.TrimSpace(strings.ToLower(status)) {
	case "active", "trialing":
		return true
	case "comp":
		return periodEnd == nil
	}
	return false
}

func (h *Handler) grantCompToExistingUser(
	w http.ResponseWriter, r *http.Request, actor *identitykit.Profile,
	targetID, targetName, email, planID, duration, note, opRef string,
) {
	id, until, prior, committed, err := h.grantCompToExistingUserTx(
		r.Context(), actor, r, targetID, email, planID, duration, note, opRef,
	)
	if errors.Is(err, errCompReplayed) && writeCompReplay(w, prior, email, planID, duration) {
		return
	}
	if errors.Is(err, errLiveStripeSubscription) {
		httputil.WriteErr(w, http.StatusConflict,
			"this account is already paying through Stripe. A comp would overwrite the "+
				"subscription status without stopping the charge, and the next webhook "+
				"would erase it — apply the goodwill as a Stripe coupon or credit instead")
		return
	}
	if errors.Is(err, errCompRecipientChanged) {
		httputil.WriteErr(w, http.StatusConflict, "recipient email changed; refresh and try again")
		return
	}
	if errors.Is(err, errCompInvalidPlan) {
		httputil.WriteErr(w, http.StatusBadRequest, "This invitation offers an unsupported plan.")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not apply the gift")
		return
	}
	if !committed {
		httputil.WriteErr(w, http.StatusNotFound, "recipient account not found")
		return
	}
	h.sendCompGranted(r.Context(), email, targetName, duration, note, until)
	httputil.WriteJSON(w, http.StatusOK, compActiveResponse{
		OK: true, ID: id, Status: "active", Applied: true,
		GrantedUntil: until.Format(time.RFC3339),
		Message: fmt.Sprintf("%s already has an account — %s of %s is active now and we emailed them.",
			email, compDurationLabel(duration), planID),
	})
}

func (h *Handler) inviteCompByEmail(
	w http.ResponseWriter, r *http.Request, actor *identitykit.Profile,
	email, planID, duration, note, opRef string,
) {
	mailer, ok := h.compMailer()
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable,
			"Email is not configured, so an invitation could not be sent.")
		return
	}
	base := strings.TrimRight(mailer.AppBaseURL(), "/")
	if base == "" {
		httputil.WriteErr(w, http.StatusServiceUnavailable,
			"APP_URL is unset, so the redemption link would go nowhere.")
		return
	}
	raw, err := newCompToken()
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not mint a token")
		return
	}
	id, expiresIn, prior, err := h.inviteCompByEmailTx(r.Context(), actor, r, mailer, base, email, planID, duration, note, opRef, raw)
	if errors.Is(err, errCompReplayed) && writeCompReplay(w, prior, email, planID, duration) {
		return
	}
	if err != nil {
		switch {
		case errors.Is(err, errCompReplaceFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not replace the previous invitation")
		case errors.Is(err, errCompAuditFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit failed")
		case errors.Is(err, errCompMailSendFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "could not send the invitation email")
		default:
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not save the invitation")
		}
		return
	}
	httputil.WriteJSON(w, http.StatusOK, compPendingResponse{
		OK: true, ID: id, Status: "pending", Applied: false,
		Message: fmt.Sprintf("Invitation sent to %s. It is claimable for %s.", email, expiresIn),
	})
}

func (h *Handler) sendCompGranted(
	ctx context.Context, email, name, duration, note string, until time.Time,
) {
	mailer, ok := h.compMailer()
	if !ok {
		slog.WarnContext(ctx, "admin: comp granted mail skipped — mail not configured", "email", email)
		return
	}
	action := strings.TrimRight(mailer.AppBaseURL(), "/")
	if action != "" {
		action += "/learn"
	}
	if err := mailer.SendCompGranted(ctx, email, mail.CompGrantedData{
		UserName:  name,
		Duration:  compDurationLabel(duration),
		PlanName:  "Pro",
		Until:     until.Format("2 January 2006"),
		Note:      note,
		ActionURL: action,
	}); err != nil {
		// The access is already live; the mail is the courtesy, not the grant.
		slog.ErrorContext(ctx, "admin: comp granted email failed", "error", err, "email", email)
	}
}

// compResendRef names one "resend" intent. Kept apart from the create ref so a
// key reused across the two actions cannot replay the wrong one.
func compResendRef(actor *identitykit.Profile, r *http.Request) string {
	ref := compOperationRef(actor, r)
	if ref == "" {
		return ""
	}
	return "resend:" + ref
}

// handleResendComp mails a pending invitation again. The token is stored only
// as a hash, so the original link cannot be re-sent: a fresh link is minted,
// the old one stops working, and the claim window restarts. As with the first
// invite, nothing commits unless the email went out, so a failed send leaves
// the previous link claimable. A retried request (same Idempotency-Key) is
// answered from its audit row without a second email.
func (h *Handler) handleResendComp(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.ownerProfile(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	mailer, ok := h.compMailer()
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable,
			"Email is not configured, so the invitation could not be resent.")
		return
	}
	base := strings.TrimRight(mailer.AppBaseURL(), "/")
	if base == "" {
		httputil.WriteErr(w, http.StatusServiceUnavailable,
			"APP_URL is unset, so the redemption link would go nowhere.")
		return
	}
	res, err := h.resendCompTx(r.Context(), actor, r, mailer, base, id, compResendRef(actor, r))
	if err != nil {
		switch {
		case errors.Is(err, errCompResendBeginFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "resend failed")
		case errors.Is(err, errCompNotFound):
			httputil.WriteErr(w, http.StatusNotFound, "no gift with that id")
		case errors.Is(err, errCompLookupFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "lookup failed")
		case errors.Is(err, errCompNotPending):
			httputil.WriteErr(w, http.StatusConflict,
				fmt.Sprintf("only a pending invitation can be resent; this gift is %s", res.Status))
		case errors.Is(err, errCompInvalidPlan):
			httputil.WriteErr(w, http.StatusBadRequest, "This invitation offers an unsupported plan.")
		case errors.Is(err, errCompTokenMintFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not mint a token")
		case errors.Is(err, errCompAuditFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit failed")
		case errors.Is(err, errCompMailSendFailed):
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "could not send the invitation email")
		default:
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not save the invitation")
		}
		return
	}
	if res.Replayed {
		out := map[string]any{
			"ok": true, "id": id, "status": res.Status, "replayed": true,
			"message": fmt.Sprintf("The invitation to %s was already resent by this request; no second email went out.", res.Email),
		}
		if res.ExpiresAt != "" {
			out["expires_at"] = res.ExpiresAt
		}
		httputil.WriteJSON(w, http.StatusOK, out)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, compResendResponse{
		OK: true, ID: id, Status: "pending", ExpiresAt: res.ExpiresAt,
		Message: fmt.Sprintf("Invitation resent to %s. The earlier link no longer works; the new one is claimable for %s.", res.Email, res.ExpiresIn),
	})
}
