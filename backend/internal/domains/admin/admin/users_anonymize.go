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
	if !h.hasDatabasePool() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	// Resolve the target before making the external billing change. The row is
	// locked and revalidated below after billing cancellation.
	pre, err := h.lookupAnonymizePrecheck(r.Context(), uid)
	if errors.Is(err, errUsersAnonymizeNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "account lookup failed")
		return
	}
	if refusal, err := anonymizeRefusal(
		actor,
		accountTarget{IsAdmin: pre.isAdmin, IsAnonymous: pre.isAnonymous, AdminRole: pre.adminRole},
		func() (int, error) { return h.h1.Profiles.CountOtherActiveFullAdmins(r.Context(), nil, uid) },
		func() (int, error) { return h.h1.Profiles.CountOtherActivePlatformOwners(r.Context(), nil, uid) },
	); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "admin safety check failed")
		return
	} else if refusal != nil {
		httputil.WriteErr(w, refusal.Status, refusal.Message)
		return
	}
	// Erasure reaches the member's rows in every tenant, so the transaction
	// below runs on the RLS bypass pool. Resolved before anything irreversible
	// (billing, Jobs, ERP, stored files), so a missing pool erases nothing.
	if _, err := h.db.BypassPool(r.Context()); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable,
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
		httputil.LogAndWriteErrForRequest(w, r, cancelErr, http.StatusBadGateway,
			"could not cancel their subscription, so nothing was erased")
		return
	}
	// Billing has stopped: finish the erasure, as self-service closure does.
	ctx, cancel := detachedWriteContext(r.Context())
	defer cancel()

	email := pre.email
	targetEmailVerified := pre.targetEmailVerified
	if err := h.erasure.EraseJobsAccount(ctx, id, email, targetEmailVerified); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway,
			"could not erase their Jobs data, so nothing was anonymized")
		return
	}
	// ERP accounts are matched by the email the transaction below clears.
	if err := h.erasure.DetachERPAccounts(ctx, id, email, targetEmailVerified); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway,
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

	if refusal, err := h.executeUserAnonymize(ctx, actor, r, uid, id); errors.Is(err, errUsersAnonymizeNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	} else if err != nil {
		var stepErr *usersAnonymizeStepError
		if errors.As(err, &stepErr) {
			httputil.LogAndWriteErrForRequest(w, r, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "anonymize failed")
		return
	} else if refusal != nil {
		httputil.WriteErr(w, refusal.Status, refusal.Message)
		return
	}
	h.invalidateAccessCaches(id)
	httputil.WriteJSON(w, http.StatusOK, anonymizeUserResponse{
		OK: true, SubscriptionEnded: subscriptionEnded,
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
	if !h.hasDatabasePool() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	out, err := h.queryUserActivityRows(r.Context(), id, actor.IsPlatformOwner())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if h.auditStaffView(w, r, actor, id, staffViewActivity) {
		httputil.WriteJSON(w, http.StatusOK, userActivityListResponse{Rows: out})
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
	id := database.PgUUIDString(uid)
	exists, err := h.profileExists(r.Context(), uid)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "note failed")
		return
	}
	if !exists {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err := insertAudit(r.Context(), h.db.Pool(), actor, r, auditEntry{
		Action: "note", Resource: "profiles", RecordID: id, Summary: body,
	}); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "note could not be saved")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, okResponse{OK: true})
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
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "password reset is unavailable")
		return
	}
	id := database.PgUUIDString(uid)
	t, err := h.lookupPasswordResetTarget(r.Context(), uid)
	if errors.Is(err, errUsersAnonymizeNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "account lookup failed")
		return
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
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "the reset email could not be sent")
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
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit write failed; the reset link was revoked")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, okResponse{OK: true})
}
