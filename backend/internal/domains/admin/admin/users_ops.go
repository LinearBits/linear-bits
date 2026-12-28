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

	"github.com/LinearBits/linear-bits/internal/platform/audit"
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
	if !h.hasDatabasePool() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	target, err := h.profiles.ProfileByID(r.Context(), id)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "lookup failed")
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
				err = fmt.Errorf("audit failed: %w; impersonation rollback failed: %w", err, stopErr)
			}
		} else {
			err = fmt.Errorf("audit failed and authenticator cannot roll back impersonation: %w", err)
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "audit failed; impersonation was not started")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, okResponse{OK: true})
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
	if !h.hasDatabasePool() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	uid, err := database.ParseUUID(r.PathValue("id"))
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid id")
		return
	}
	id := database.PgUUIDString(uid)
	appsRevoked, err := h.forceLogoutUser(r.Context(), actor, func(ctx context.Context, exec audit.Executor, entry auditEntry) error {
		return insertAudit(ctx, exec, actor, r, entry)
	}, id)
	if errors.Is(err, errUserOpsNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if errors.Is(err, errUserOpsOutranked) {
		httputil.WriteErr(w, http.StatusForbidden, outrankedMessage)
		return
	}
	if err != nil {
		var stepErr *userOpsStepError
		if errors.As(err, &stepErr) {
			httputil.LogAndWriteErrForRequest(w, r, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "force logout failed")
		return
	}
	h.invalidateAccessCaches(id)
	httputil.WriteJSON(w, http.StatusOK, forceLogoutResponse{OK: true, ConnectedAppTokensRevoked: appsRevoked})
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
	if !h.hasDatabasePool() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}
	opRef := xpOperationRef(actor, r)
	newXP, replayed, err := h.adjustUserXP(r.Context(), actor, func(ctx context.Context, exec audit.Executor, entry auditEntry) error {
		return insertAudit(ctx, exec, actor, r, entry)
	}, id, uid, body.Delta, opRef, maxProfileXP)
	if errors.Is(err, errUserOpsNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if errors.Is(err, errUserOpsOutranked) {
		httputil.WriteErr(w, http.StatusForbidden, outrankedMessage)
		return
	}
	if errors.Is(err, errUserOpsXPKeyReuse) || errors.Is(err, errUserOpsXPOverflow) {
		httputil.WriteErr(w, http.StatusConflict, err.Error())
		return
	}
	if err != nil {
		var stepErr *userOpsStepError
		if errors.As(err, &stepErr) {
			httputil.LogAndWriteErrForRequest(w, r, stepErr.err, http.StatusInternalServerError, stepErr.msg)
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, xpAdjustResponse{XP: newXP, Replayed: replayed})
}
