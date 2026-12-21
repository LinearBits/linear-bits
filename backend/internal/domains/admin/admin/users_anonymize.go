package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// handleAnonymizeUser scrubs a user's PII for GDPR erasure while keeping their
// aggregate rows intact. Full admin only, and never the acting user.
func (h *Handler) handleAnonymizeUser(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageUsers)
	if !ok {
		return
	}
	// Anonymizing is irreversible identity erasure. Owner tier only.
	if !actor.IsPlatformOwner() {
		httputil.WriteErr(w, http.StatusForbidden, "only the platform owner can anonymize accounts")
		return
	}
	uid, err := database.ParseUUID(r.PathValue("id"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	id := database.PgUUIDString(uid)
	if sameProfileID(id, actor.ID) {
		httputil.WriteErr(w, http.StatusConflict, "you cannot anonymize your own account")
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	// Resolve the target before making the external billing change. The row is
	// locked and revalidated below after billing cancellation.
	var preIsAdmin, preIsAnonymous, targetEmailVerified bool
	var preAdminRole *string
	var targetEmail *string
	if err := h.db.Pool().QueryRow(r.Context(), `
select is_admin, is_anonymous, admin_role, email, email_verified_at is not null
from public.profiles where id = $1`, uid).Scan(
		&preIsAdmin, &preIsAnonymous, &preAdminRole, &targetEmail, &targetEmailVerified,
	); database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	} else if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "account lookup failed")
		return
	}
	preResolvedRole := ""
	if preAdminRole != nil {
		preResolvedRole = *preAdminRole
	}
	if refusal, err := anonymizeRefusal(
		actor,
		accountTarget{IsAdmin: preIsAdmin, IsAnonymous: preIsAnonymous, AdminRole: preResolvedRole},
		func() (int, error) { return countOtherActiveFullAdmins(r.Context(), h.db.Pool(), uid) },
		func() (int, error) { return countOtherActivePlatformOwners(r.Context(), h.db.Pool(), uid) },
	); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "admin safety check failed")
		return
	} else if refusal != nil {
		httputil.WriteErr(w, refusal.Status, refusal.Message)
		return
	}
	// Erasure reaches the member's rows in every tenant, so the transaction
	// below runs on the RLS bypass pool. Resolved before anything irreversible
	// (billing, Jobs, ERP, stored files), so a missing pool erases nothing.
	bypass, err := h.db.BypassPool(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusServiceUnavailable,
			"cross-tenant erasure is unavailable, so nothing was erased")
		return
	}
	if h.erasure == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable,
			"account erasure is unavailable, so nothing was erased")
		return
	}
	// Stop the money before scrubbing the identity. Anonymising a subscriber
	// used to leave their Stripe subscription live, so an erased account kept
	// being charged — and the resulting complaint was unanswerable, because the
	// account it referred to no longer had an email. Aborts on failure: an
	// account that is erased but still billed is worse than one still here.
	if h.closureBilling == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable,
			"billing is unavailable, so nothing was erased")
		return
	}
	subscriptionEnded, cancelErr := h.closureBilling.CancelForAccountClosure(r.Context(), id)
	if cancelErr != nil {
		httputil.LogAndWriteErr(w, cancelErr, http.StatusBadGateway,
			"could not cancel their subscription, so nothing was erased")
		return
	}
	// Billing has stopped: finish the erasure, as self-service closure does.
	ctx, cancel := detachedWriteContext(r.Context())
	defer cancel()

	email := ""
	if targetEmail != nil {
		email = *targetEmail
	}
	if err := h.erasure.EraseJobsAccount(ctx, id, email, targetEmailVerified); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusBadGateway,
			"could not erase their Jobs data, so nothing was anonymized")
		return
	}
	// ERP accounts are matched by the email the transaction below clears.
	if err := h.erasure.DetachERPAccounts(ctx, id, email, targetEmailVerified); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusBadGateway,
			"could not close their ERP workspace accounts, so nothing was anonymized")
		return
	}

	// EraseProfileData deletes the storage rows that hold the refresh tokens,
	// so the provider grants have to be withdrawn first. Best effort and
	// bounded, exactly as self-service closure does it.
	h.erasure.RevokeStorageGrants(ctx, id)
	// Likewise the objects behind public.user_files (résumé originals).
	if h.storedFiles != nil {
		h.storedFiles.PurgeStoredFiles(ctx, id)
	}

	tx, err := bypass.Begin(ctx)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "anonymize failed")
		return
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, `select pg_advisory_xact_lock(hashtextextended('admin-safety', 0))`); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "anonymize failed")
		return
	}
	var hadEmail, hadUsername, isAdmin, isAnonymous bool
	var adminRole *string
	err = tx.QueryRow(ctx, `
select email is not null, username is not null, is_admin, is_anonymous, admin_role
from public.profiles where id = $1 for update`, uid).Scan(
		&hadEmail, &hadUsername, &isAdmin, &isAnonymous, &adminRole,
	)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "account lookup failed")
		return
	}
	resolvedRole := ""
	if adminRole != nil {
		resolvedRole = *adminRole
	}
	if refusal, err := anonymizeRefusal(
		actor,
		accountTarget{IsAdmin: isAdmin, IsAnonymous: isAnonymous, AdminRole: resolvedRole},
		func() (int, error) { return countOtherActiveFullAdmins(ctx, tx, uid) },
		func() (int, error) { return countOtherActivePlatformOwners(ctx, tx, uid) },
	); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "admin safety check failed")
		return
	} else if refusal != nil {
		httputil.WriteErr(w, refusal.Status, refusal.Message)
		return
	}
	before, _ := json.Marshal(map[string]any{
		"had_email": hadEmail, "had_username": hadUsername,
		"is_admin": isAdmin, "admin_role": adminRole, "is_anonymous": isAnonymous,
	})
	// Matched on the address, so it has to run before the UPDATE below clears it.
	if err := h.erasure.EraseUnclaimedCompInvitations(ctx, tx, uid); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "anonymize failed")
		return
	}
	if _, err := tx.Exec(ctx, `
update public.profiles
set email = null, username = null, display_name = 'Deleted user', password_hash = null,
    openai_api_key_enc = null, session_token = null, settings = '{}'::jsonb,
    is_admin = false, admin_role = null, admin_modules = '{}'::jsonb, is_anonymous = true,
    email_verified_at = null, stripe_customer_id = null, stripe_subscription_id = null,
    plan_id = 'free', subscription_status = 'none', current_period_end = null,
    billing_price_book = 'standard', billing_interval = null,
    subscription_cancel_at_period_end = false, subscription_cancel_at = null,
    access_revoked_through = null, company_access_until = null,
    terms_version = null, terms_accepted_at = null,
    avatar_seed = md5(random()::text), personal_tenant_id = kernel.system_tenant_id(),
    account_status = 'suspended', suspended_at = now(),
    suspension_reason = 'GDPR erasure', suspended_by_profile_id = $2,
    session_epoch = session_epoch + 1, updated_at = now()
where id = $1`, uid, actor.ID); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "anonymize failed")
		return
	}
	// The whole erasure plan, shared with the self-service closure path rather
	// than restated here: an operator honouring a mailed-in erasure request must
	// remove exactly what the button removes. These two lists had already
	// diverged — this one covered nine tables and the button covered
	// twenty-four — so the same request got a different answer depending on how
	// it arrived, and neither reached the résumé or the applicant vault.
	if err := h.erasure.EraseProfileData(ctx, tx, uid); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "anonymize failed")
		return
	}
	after, _ := json.Marshal(map[string]any{
		"email": nil, "display_name": "Deleted user", "username": nil,
		"is_admin": false, "admin_role": nil, "is_anonymous": true, "account_status": "suspended",
		"credentials_removed": true, "sessions_revoked": true,
	})
	if err := insertAudit(ctx, tx, actor, r, auditEntry{
		Action: "anonymize", Resource: "profiles", RecordID: id,
		Summary: "Anonymized (GDPR erasure) account " + id, Before: before, After: after,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit write failed; account was not anonymized")
		return
	}
	if err := tx.Commit(ctx); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "anonymize failed")
		return
	}
	h.invalidateAccessCaches(id)
	httputil.WriteJSON(w, http.StatusOK, map[string]any{
		"ok": true, "subscription_ended": subscriptionEnded,
	})
}

// userActivityQuery scopes the account activity feed to what the caller may
// read. The platform owner gets the whole trail: what the account did as an
// operator and every record about it. A Users grant opens the account record,
// not the audit log (Database, owner-only), and handleGetUser strips billing and
// console grants from that record for a non-owner — so the feed keeps only the
// account operations recorded on this profile, without its billing and
// role/grant changes or anything the account itself did in the console.
// handleUserActivity returns the audit trail touching a user, both as actor and
// as the affected record (see userActivityQuery for a non-owner's view).
func (h *Handler) handleUserActivity(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageUsers)
	if !ok {
		return
	}
	uid, err := database.ParseUUID(r.PathValue("id"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	id := database.PgUUIDString(uid)
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	out, err := h.queryUserActivityRows(r.Context(), id, actor.IsPlatformOwner())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if h.auditStaffView(w, r, actor, id, staffViewActivity) {
		httputil.WriteJSON(w, http.StatusOK, map[string]any{"rows": out})
	}
}

// maxStaffNoteRunes bounds a staff note. Notes live in admin_audit_log.summary,
// which every audit view lists, so they stay paragraph-sized.
const maxStaffNoteRunes = 2000

// parseStaffNote validates a note body: trimmed, non-empty, at most
// maxStaffNoteRunes characters.
func parseStaffNote(raw string) (string, error) {
	body := strings.TrimSpace(raw)
	if body == "" {
		return "", errors.New("note is empty")
	}
	if utf8.RuneCountInString(body) > maxStaffNoteRunes {
		return "", fmt.Errorf("note is longer than %d characters", maxStaffNoteRunes)
	}
	return body, nil
}

// handleAddUserNote records an internal staff note about an account. Notes are
// audit rows (action `note`), so they appear in the account's activity feed and
// the audit log with their author, and cannot be edited afterwards.
func (h *Handler) handleAddUserNote(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanEditUsers)
	if !ok {
		return
	}
	uid, err := database.ParseUUID(r.PathValue("id"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	var payload struct {
		Body string `json:"body"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&payload); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	body, err := parseStaffNote(payload.Body)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	id := database.PgUUIDString(uid)
	exists, err := h.profileExists(r.Context(), uid)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "note failed")
		return
	}
	if !exists {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err := insertAudit(r.Context(), h.db.Pool(), actor, r, auditEntry{
		Action: "note", Resource: "profiles", RecordID: id, Summary: body,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "note could not be saved")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true})
}

// handleSendPasswordReset emails the account a password-reset link through the
// public forgot-password machinery. Credential operations exclude legacy
// support, like credential revocation.
func (h *Handler) handleSendPasswordReset(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageUserCredentials)
	if !ok {
		return
	}
	uid, err := database.ParseUUID(r.PathValue("id"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	issuer, ok := h.auth.(passwordResetIssuer)
	if !ok || h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "password reset is unavailable")
		return
	}
	id := database.PgUUIDString(uid)
	var t passwordResetTarget
	var role *string
	err = h.db.Pool().QueryRow(r.Context(), `
select is_admin, admin_role, is_anonymous, account_status,
       coalesce(btrim(email), '') <> '', coalesce(password_hash, '') <> ''
from public.profiles where id = $1`, uid).Scan(
		&t.IsAdmin, &role, &t.IsAnonymous, &t.AccountStatus, &t.HasEmail, &t.HasPassword,
	)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "account lookup failed")
		return
	}
	if role != nil {
		t.AdminRole = *role
	}
	if refusal := passwordResetRefusal(actor, t); refusal != nil {
		httputil.WriteErr(w, refusal.Status, refusal.Message)
		return
	}
	// The cooldown and the hourly cap are checked inside the issuer's locked
	// token replace, so they hold across operators and replicas.
	if err := issuer.IssueAdminPasswordReset(r.Context(), id, r.UserAgent()); err != nil {
		switch {
		case errors.Is(err, identitykit.ErrAdminResetTooRecent), errors.Is(err, identitykit.ErrAdminResetHourlyCap):
			httputil.WriteErr(w, http.StatusTooManyRequests, err.Error())
		case errors.Is(err, identitykit.ErrAdminResetNotFound):
			httputil.WriteErr(w, http.StatusNotFound, "not found")
		case errors.Is(err, identitykit.ErrAdminResetMailUnavailable), errors.Is(err, identitykit.ErrAdminResetUnavailable):
			httputil.WriteErr(w, http.StatusServiceUnavailable, err.Error())
		case errors.Is(err, identitykit.ErrAdminResetSuspended), errors.Is(err, identitykit.ErrAdminResetAnonymized),
			errors.Is(err, identitykit.ErrAdminResetNoEmail), errors.Is(err, identitykit.ErrAdminResetNoPassword):
			httputil.WriteErr(w, http.StatusConflict, err.Error())
		default:
			httputil.LogAndWriteErr(w, err, http.StatusBadGateway, "the reset email could not be sent")
		}
		return
	}
	if err := insertAudit(r.Context(), h.db.Pool(), actor, r, auditEntry{
		Action: "password_reset_sent", Resource: "profiles", RecordID: id,
		Summary: "Sent a password reset link to " + id,
	}); err != nil {
		if revokeErr := issuer.RevokeAdminPasswordReset(context.WithoutCancel(r.Context()), id); revokeErr != nil {
			err = errors.Join(err, revokeErr)
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit write failed; the reset link was revoked")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true})
}
