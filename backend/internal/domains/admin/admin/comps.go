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
	"github.com/jackc/pgx/v5"
)

// How long an unclaimed invitation stays claimable. Long enough to survive a
// holiday, short enough that a forgotten grant does not sit live forever.
const compInvitationTTL = 30 * 24 * time.Hour

// compAddressVerifiedSQL is true when profile p's owner has proved its email
// address: an activation link, or a sign-in provider that verified the same
// address. Anyone can register an address they do not own, so a gift to an
// unproven one would land on whoever typed it in first.
const compAddressVerifiedSQL = `(p.email_verified_at is not null or exists (
  select 1 from public.auth_identities i
  where i.profile_id = p.id and i.email_verified
    and lower(btrim(i.email)) = lower(btrim(p.email))))`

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
	admin.HandleFunc("GET /api/admin/comps", h.handleListComps)
	admin.HandleFunc("POST /api/admin/comps", h.handleCreateComp)
	admin.HandleFunc("POST /api/admin/comps/{id}/revoke", h.handleRevokeComp)
	admin.HandleFunc("POST /api/admin/comps/{id}/resend", h.handleResendComp)
	// Redemption is a customer route, not an admin one: the recipient is signed
	// in as themselves when they claim it.
	mux.HandleFunc("POST /api/comps/redeem", h.handleRedeemComp)
	// POST carries the token in the body so it stays out of access logs; GET
	// remains for clients loaded before the switch.
	mux.HandleFunc("GET /api/comps/preview", h.handlePreviewComp)
	mux.HandleFunc("POST /api/comps/preview", h.handlePreviewComp)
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
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}

	// A retry of a request that already landed answers from its ledger row: no
	// second period, no second row, no second email.
	opRef := compOperationRef(actor, r)
	prior, err := findCompByOperationRef(r.Context(), h.db.Pool(), opRef)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "lookup failed")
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
	var targetID, targetName string
	var targetVerified bool
	err = h.db.Pool().QueryRow(r.Context(),
		`select p.id::text, coalesce(p.display_name, ''), `+compAddressVerifiedSQL+`
		 from public.profiles p
		 where lower(coalesce(p.email, '')) = $1 and p.is_anonymous = false limit 1`, email,
	).Scan(&targetID, &targetName, &targetVerified)
	switch {
	case err == nil && targetVerified:
		h.grantCompToExistingUser(w, r, actor, targetID, targetName, email, planID, duration, note, opRef)
	case err == nil, database.IsNoRows(err):
		h.inviteCompByEmail(w, r, actor, email, planID, duration, note, opRef)
	default:
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "lookup failed")
	}
}

// compWindow is the stretch of access one gift added: From is where it
// started (now, or the end of time already granted), Until where it ends.
// Both are stored on the gift's ledger row so a revoke removes exactly it.
type compWindow struct {
	From, Until time.Time
}

func applyCompOnTx(
	ctx context.Context, tx pgx.Tx, profileID, planID, duration string,
) (compWindow, error) {
	if planID != "pro" {
		return compWindow{}, errCompInvalidPlan
	}
	if err := refuseWhileStripeIsBilling(ctx, tx, profileID); err != nil {
		return compWindow{}, err
	}
	var currentPlan, status string
	var existing *time.Time
	if err := tx.QueryRow(ctx,
		`select coalesce(plan_id, ''), coalesce(subscription_status, ''), current_period_end
		 from public.profiles where id = $1::uuid`, profileID,
	).Scan(&currentPlan, &status, &existing); err != nil {
		return compWindow{}, err
	}
	now := time.Now().UTC()
	from := now
	if existing != nil && existing.After(from) {
		from = existing.UTC()
	}
	until, ok := compPeriodEnd(duration, from)
	if !ok {
		return compWindow{}, fmt.Errorf("invalid duration")
	}
	if compAccessIsOpenEnded(currentPlan, status, existing, now) {
		// Rewriting open-ended Pro (set in user billing) as a dated comp cut it
		// down to this gift's window. The ledger row is all the gift adds, as
		// a revoke already assumes for such an account.
		return compWindow{From: from, Until: until}, nil
	}
	_, err := tx.Exec(ctx, `
update public.profiles
set plan_id = $2, subscription_status = 'comp', current_period_end = $3, updated_at = now()
where id = $1::uuid`, profileID, planID, until)
	if err != nil {
		return compWindow{}, err
	}
	return compWindow{From: from, Until: until}, nil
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
	var id string
	var until time.Time
	var prior *compReplay
	committed, err := h.commitUserBillingMutationOnly(r.Context(), actor, r, targetID,
		fmt.Sprintf("Granted %s of %s to %s", compDurationLabel(duration), planID, targetID),
		func(tx pgx.Tx) error {
			var currentEmail string
			if err := tx.QueryRow(r.Context(),
				`select lower(coalesce(email, '')) from public.profiles where id = $1::uuid`,
				targetID).Scan(&currentEmail); err != nil {
				return err
			}
			if currentEmail != email {
				return errCompRecipientChanged
			}
			// The profile row is locked by now, so two requests carrying one
			// key run in turn and the second finds the first one's row here.
			// Returning an error rolls this transaction back untouched.
			var lookupErr error
			if prior, lookupErr = findCompByOperationRef(r.Context(), tx, opRef); lookupErr != nil {
				return lookupErr
			}
			if prior != nil {
				return errCompReplayed
			}
			window, grantErr := applyCompOnTx(r.Context(), tx, targetID, planID, duration)
			if grantErr != nil {
				return grantErr
			}
			until = window.Until
			if _, err := tx.Exec(r.Context(), `
update public.comp_invitations set revoked_at = now(), revoked_by_profile_id = $2::uuid
where lower(email) = $1 and redeemed_at is null and revoked_at is null`,
				email, actor.ID); err != nil {
				return err
			}
			return tx.QueryRow(r.Context(), `
insert into public.comp_invitations
  (email, plan_id, duration, note, granted_by_profile_id, expires_at,
   redeemed_at, redeemed_by_profile_id, granted_until, operation_ref, granted_from)
values ($1, $2, $3, $4, $5::uuid, now(), now(), $6::uuid, $7, $8, $9)
returning id::text`,
				email, planID, duration, note, actor.ID, targetID, until, nullableRef(opRef), window.From).Scan(&id)
		})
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
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not apply the gift")
		return
	}
	if !committed {
		httputil.WriteErr(w, http.StatusNotFound, "recipient account not found")
		return
	}
	h.sendCompGranted(r.Context(), email, targetName, duration, note, until)
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"ok": true, "id": id, "status": "active", "applied": true,
		"granted_until": until.Format(time.RFC3339),
		"message": fmt.Sprintf("%s already has an account — %s of %s is active now and we emailed them.",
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
			"APP_BASE_URL is unset, so the redemption link would go nowhere.")
		return
	}
	raw, err := newCompToken()
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not mint a token")
		return
	}
	// Keep the previous link claimable if the replacement email fails.
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not save the invitation")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	if _, err := tx.Exec(r.Context(), `
update public.comp_invitations set revoked_at = now(), revoked_by_profile_id = $2::uuid
where lower(email) = $1 and redeemed_at is null and revoked_at is null`,
		email, actor.ID,
	); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not replace the previous invitation")
		return
	}
	var id string
	if err := tx.QueryRow(r.Context(), `
insert into public.comp_invitations
  (email, plan_id, duration, note, token_hash, granted_by_profile_id, expires_at, operation_ref)
values ($1, $2, $3, $4, $5, $6::uuid, $7, $8)
returning id::text`,
		email, planID, duration, note, hashCompToken(raw), actor.ID,
		time.Now().Add(compInvitationTTL), nullableRef(opRef),
	).Scan(&id); err != nil {
		// Two requests with one key raced past the lookup; the index let one in.
		// Nothing has been mailed yet on this side, so answer from the winner.
		if database.IsUniqueViolation(err) && opRef != "" {
			_ = tx.Rollback(r.Context())
			if prior, lookupErr := findCompByOperationRef(r.Context(), h.db.Pool(), opRef); lookupErr == nil &&
				writeCompReplay(w, prior, email, planID, duration) {
				return
			}
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not save the invitation")
		return
	}
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
		Action: auditBilling, Resource: "comp_invitations", RecordID: id,
		Summary: fmt.Sprintf("Invited %s to %s of %s", email, compDurationLabel(duration), planID),
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err := mailer.SendCompInvitation(r.Context(), email, mail.CompInvitationData{
		RedeemURL: base + "/redeem?token=" + raw,
		Duration:  compDurationLabel(duration),
		PlanName:  "Pro",
		Note:      note,
		ExpiresIn: "30 days",
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusBadGateway, "could not send the invitation email")
		return
	}
	// The email is out, so its row must commit even if the request ends now.
	commitCtx, cancelCommit := detachedWriteContext(r.Context())
	defer cancelCommit()
	if err := tx.Commit(commitCtx); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not save the invitation")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"ok": true, "id": id, "status": "pending", "applied": false,
		"message": fmt.Sprintf("Invitation sent to %s. It is claimable for 30 days.", email),
	})
}

func (h *Handler) sendCompGranted(
	ctx context.Context, email, name, duration, note string, until time.Time,
) {
	mailer, ok := h.compMailer()
	if !ok {
		slog.Warn("admin: comp granted mail skipped — mail not configured", "email", email)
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
		slog.Error("admin: comp granted email failed", "error", err, "email", email)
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
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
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
			"APP_BASE_URL is unset, so the redemption link would go nowhere.")
		return
	}
	ctx := r.Context()
	tx, err := h.db.Pool().Begin(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "resend failed")
		return
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	// The row lock serialises two requests carrying one key: the second waits
	// here, then finds the first one's audit row below.
	var email, planID, duration, note, status string
	if err := tx.QueryRow(ctx, `
select email, plan_id, duration, note, `+compStatusSQL+`
from public.comp_invitations where id = $1::uuid for update`, id,
	).Scan(&email, &planID, &duration, &note, &status); err != nil {
		if database.IsNoRows(err) {
			httputil.WriteErr(w, http.StatusNotFound, "no gift with that id")
			return
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "lookup failed")
		return
	}
	opRef := compResendRef(actor, r)
	if opRef != "" {
		var expiresAt string
		err := tx.QueryRow(ctx, `
select coalesce(after_json->>'expires_at', '') from kernel.audit_logs
where resource = 'comp_invitations' and record_id = $1 and after_json->>'operation_ref' = $2
limit 1`, id, opRef).Scan(&expiresAt)
		if err == nil {
			out := map[string]any{
				"ok": true, "id": id, "status": status, "replayed": true,
				"message": fmt.Sprintf("The invitation to %s was already resent by this request; no second email went out.", email),
			}
			if expiresAt != "" {
				out["expires_at"] = expiresAt
			}
			httputil.WriteJSON(w, http.StatusOK, out)
			return
		}
		if !database.IsNoRows(err) {
			httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "lookup failed")
			return
		}
	}
	if status != "pending" {
		httputil.WriteErr(w, http.StatusConflict,
			fmt.Sprintf("only a pending invitation can be resent; this gift is %s", status))
		return
	}
	if planID != "pro" {
		httputil.WriteErr(w, http.StatusBadRequest, "This invitation offers an unsupported plan.")
		return
	}
	raw, err := newCompToken()
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not mint a token")
		return
	}
	expires := time.Now().Add(compInvitationTTL).UTC()
	if _, err := tx.Exec(ctx, `
update public.comp_invitations set token_hash = $2, expires_at = $3 where id = $1::uuid`,
		id, hashCompToken(raw), expires); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not save the invitation")
		return
	}
	after, _ := json.Marshal(map[string]string{
		"operation_ref": opRef, "expires_at": expires.Format(time.RFC3339),
	})
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: auditBilling, Resource: "comp_invitations", RecordID: id,
		Summary: "Resent the invitation to " + email + " (previous link withdrawn)",
		After:   after,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed")
		return
	}
	if err := mailer.SendCompInvitation(ctx, email, mail.CompInvitationData{
		RedeemURL: base + "/redeem?token=" + raw,
		Duration:  compDurationLabel(duration),
		PlanName:  "Pro",
		Note:      note,
		ExpiresIn: "30 days",
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusBadGateway, "could not send the invitation email")
		return
	}
	commitCtx, cancelCommit := detachedWriteContext(ctx)
	defer cancelCommit()
	if err := tx.Commit(commitCtx); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "could not save the invitation")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"ok": true, "id": id, "status": "pending", "expires_at": expires.Format(time.RFC3339),
		"message": fmt.Sprintf("Invitation resent to %s. The earlier link no longer works; the new one is claimable for 30 days.", email),
	})
}
