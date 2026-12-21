package admin

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

type impersonationStopper interface {
	StopImpersonation(context.Context) (bool, error)
}

func (h *Handler) registerUserOpsRoutes(mux httproute.Router) {
	mux.HandleFunc("POST /api/admin/users/{id}/xp", h.handleAdjustXP)
	mux.HandleFunc("POST /api/admin/users/{id}/anonymize", h.handleAnonymizeUser)
	mux.HandleFunc("GET /api/admin/users/{id}/activity", h.handleUserActivity)
	mux.HandleFunc("GET /api/admin/users/{id}/learning", h.handleUserLearning)
	mux.HandleFunc("POST /api/admin/users/{id}/force-logout", h.handleForceLogout)
	mux.HandleFunc("POST /api/admin/users/{id}/suspend", h.handleSuspendUser)
	mux.HandleFunc("POST /api/admin/users/{id}/reactivate", h.handleReactivateUser)
	mux.HandleFunc("POST /api/admin/users/{id}/impersonate", h.handleImpersonate)
	mux.HandleFunc("POST /api/admin/users/{id}/notes", h.handleAddUserNote)
	mux.HandleFunc("GET /api/admin/users/{id}/sessions", h.handleListUserSessions)
	mux.HandleFunc("DELETE /api/admin/users/{id}/sessions/{sessionId}", h.handleRevokeUserSession)
	mux.HandleFunc("POST /api/admin/users/{id}/password-reset", h.handleSendPasswordReset)
}

// handleImpersonate starts a read-only "view as" session for the target user.
// Restricted to full admins; a full admin may not impersonate another admin or
// themselves. The caller's own admin session is remembered and can be restored
// via POST /api/auth/stop-impersonation.
func (h *Handler) handleImpersonate(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanManageUsers)
	if !ok {
		return
	}
	// Impersonation hands the operator someone else's whole session, so it
	// stays with the owner tier rather than following the `users` grant.
	if !actor.IsPlatformOwner() {
		httputil.WriteErr(w, http.StatusForbidden, "only the platform owner can impersonate")
		return
	}
	uid, err := database.ParseUUID(r.PathValue("id"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	id := database.PgUUIDString(uid)
	if sameProfileID(id, actor.ID) {
		httputil.WriteErr(w, http.StatusConflict, "you cannot impersonate yourself")
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	target, err := h.profiles.ProfileByID(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "lookup failed")
		return
	}
	if target == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if target.ResolvedAdminRole() != "" {
		httputil.WriteErr(w, http.StatusForbidden, "cannot impersonate an admin")
		return
	}
	if target.IsSuspended() {
		httputil.WriteErr(w, http.StatusConflict, "cannot impersonate a suspended account")
		return
	}
	if err := h.auth.StartImpersonation(r.Context(), id); err != nil {
		httputil.WriteClientErr(w, err, http.StatusConflict, "conflict")
		return
	}
	if err := insertAudit(r.Context(), h.db.Pool(), actor, r, auditEntry{
		Action: "impersonate", Resource: "profiles", RecordID: id,
		Summary: "Started read-only impersonation of " + id,
	}); err != nil {
		if stopper, ok := h.auth.(impersonationStopper); ok {
			if _, stopErr := stopper.StopImpersonation(context.WithoutCancel(r.Context())); stopErr != nil {
				err = fmt.Errorf("audit failed: %v; impersonation rollback failed: %w", err, stopErr)
			}
		} else {
			err = fmt.Errorf("audit failed and authenticator cannot roll back impersonation: %w", err)
		}
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit failed; impersonation was not started")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true})
}

// handleForceLogout revokes every active session for a user by bumping their
// session_epoch. The next request on any prior session is rejected as revoked.
func (h *Handler) handleForceLogout(w http.ResponseWriter, r *http.Request) {
	// CanEditUsers (manage), not CanManageUsers: that one is the view-level
	// predicate the read handlers use, and a view grant must not sign anyone out.
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanEditUsers)
	if !ok {
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	uid, err := database.ParseUUID(r.PathValue("id"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	id := database.PgUUIDString(uid)
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "force logout failed")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	// Signing someone out is the quickest way to disrupt them, so the same rank
	// rule as suspension applies: an operator may act on their own tier and
	// below. The row is locked so the tier cannot change under the check.
	var targetIsAdmin bool
	var targetRole *string
	err = tx.QueryRow(r.Context(), `
select is_admin, admin_role from public.profiles where id = $1 for update`, id).Scan(&targetIsAdmin, &targetRole)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "force logout failed")
		return
	}
	role := ""
	if targetRole != nil {
		role = *targetRole
	}
	if targetOutranksActor(actor, targetIsAdmin, role) {
		httputil.WriteErr(w, http.StatusForbidden, outrankedMessage)
		return
	}
	var beforeEpoch, afterEpoch int
	err = tx.QueryRow(r.Context(), `
update public.profiles
set session_epoch = session_epoch + 1, session_token = null, updated_at = now()
where id = $1
returning session_epoch - 1, session_epoch`, id).Scan(&beforeEpoch, &afterEpoch)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "force logout failed")
		return
	}
	// A connected app's bearer token is not a session and never read the
	// epoch, so an MCP client authorised from a hijacked session kept acting
	// for the account for the refresh token's 30 days after "Force logout".
	appsRevoked, err := h.revokeConnectedAppGrantsOnTx(r.Context(), tx, id)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "force logout failed")
		return
	}
	before, _ := json.Marshal(map[string]any{"session_epoch": beforeEpoch})
	after, _ := json.Marshal(map[string]any{
		"session_epoch": afterEpoch, "connected_app_tokens_revoked": appsRevoked,
	})
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
		Action: "force_logout", Resource: "profiles", RecordID: id,
		Summary: "Revoked all sessions and connected apps for " + id, Before: before, After: after,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit write failed; sessions were not revoked")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "force logout failed")
		return
	}
	h.invalidateAccessCaches(id)
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"ok": true, "connected_app_tokens_revoked": appsRevoked})
}

// xpOperationRef names the operator's intent so a retried XP adjustment lands
// once. Mirrors compOperationRef: a keyless request gets no ref and is applied
// as before.
func xpOperationRef(actor *identitykit.Profile, r *http.Request) string {
	key := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if key == "" {
		return ""
	}
	actorID := "unknown"
	if actor != nil && strings.TrimSpace(actor.ID) != "" {
		actorID = actor.ID
	}
	sum := sha256.Sum256([]byte(key))
	return fmt.Sprintf("admin-xp:%s:%x", actorID, sum[:12])
}

// handleAdjustXP grants or deducts XP; the level column recomputes automatically.
func (h *Handler) handleAdjustXP(w http.ResponseWriter, r *http.Request) {
	const maxProfileXP = 1<<31 - 1 // public.profiles.xp is a PostgreSQL integer.
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).CanEditUsers)
	if !ok {
		return
	}
	id := strings.ToLower(strings.TrimSpace(r.PathValue("id")))
	uid, err := database.ParseUUID(id)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	var body struct {
		Delta int `json:"delta"`
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if body.Delta == 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "delta must be non-zero")
		return
	}
	if body.Delta > 0 && refuseSelfGrant(w, actor, id) {
		return
	}
	if body.Delta < -maxProfileXP || body.Delta > maxProfileXP {
		httputil.WriteErr(w, http.StatusBadRequest, "delta is outside the XP range")
		return
	}
	if h.db == nil || h.db.Pool() == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	tx, err := h.db.Pool().Begin(r.Context())
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	defer tx.Rollback(r.Context()) //nolint:errcheck
	var oldXP, newXP int
	var targetIsAdmin bool
	var targetRole *string
	err = tx.QueryRow(r.Context(), `
select xp, is_admin, admin_role from public.profiles where id = $1 for update`, uid,
	).Scan(&oldXP, &targetIsAdmin, &targetRole)
	if database.IsNoRows(err) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	// The same tier rule as suspend and reactivate: an operator acts on their
	// own tier and below, never above.
	role := ""
	if targetRole != nil {
		role = *targetRole
	}
	if targetOutranksActor(actor, targetIsAdmin, role) {
		httputil.WriteErr(w, http.StatusForbidden, outrankedMessage)
		return
	}
	// The profile row is locked, so two requests carrying one key run in turn
	// and the second finds the first one's audit row here.
	opRef := xpOperationRef(actor, r)
	priorDelta, priorXP, replay, err := priorXPAdjustment(r.Context(), tx, id, opRef)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	if replay {
		if priorDelta != body.Delta {
			httputil.WriteErr(w, http.StatusConflict,
				"this Idempotency-Key was already used for a different XP adjustment")
			return
		}
		httputil.WriteJSON(w, http.StatusOK, map[string]any{"xp": priorXP, "replayed": true})
		return
	}
	if int64(oldXP)+int64(body.Delta) > maxProfileXP {
		httputil.WriteErr(w, http.StatusConflict, "XP would exceed the maximum")
		return
	}
	if err := tx.QueryRow(r.Context(), `
update public.profiles
set xp = greatest(xp + $2, 0), updated_at = now()
where id = $1
returning xp`, uid, body.Delta).Scan(&newXP); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	before, _ := json.Marshal(map[string]any{"xp": oldXP})
	afterFields := map[string]any{"xp": newXP, "delta": body.Delta}
	if opRef != "" {
		afterFields["operation_ref"] = opRef
	}
	after, _ := json.Marshal(afterFields)
	if err := insertAudit(r.Context(), tx, actor, r, auditEntry{
		Action: "xp_adjust", Resource: "profiles", RecordID: id,
		Summary: fmt.Sprintf("Adjusted XP of %s by %+d → %d", id, body.Delta, newXP), Before: before, After: after,
	}); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "audit write failed; XP was not changed")
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "update failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"xp": newXP, "replayed": false})
}
