package auth

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// impersonatorKey, when present in a session, holds the admin's real profile id
// while sessionProfileKey points at the impersonated user. Impersonated sessions
// are read-only (see ProfileFromRequest).
const impersonatorKey = "impersonator_id"

// impersonatorEpochKey keeps the admin's own session epoch while impersonating,
// since sessionEpochKey then holds the target's. StopImpersonation checks it so
// a force-logout, password change or suspension of the admin mid-impersonation
// is not undone by restoring the admin identity.
const impersonatorEpochKey = "impersonator_session_epoch"

// IsImpersonating reports whether the current session is the admin's read-only
// view of another account.
func (s *Handler) IsImpersonating(ctx context.Context) bool {
	return s != nil && s.sessionString(ctx, impersonatorKey) != ""
}

func (s *Handler) refuseIfImpersonating(w http.ResponseWriter, r *http.Request) bool {
	if s.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "sign-in unavailable while impersonating")
		return true
	}
	return false
}

// handleStopImpersonation restores an admin's own session. It reads the session
// directly rather than through ProfileFromRequest so it is never caught by the
// impersonation read-only block.
func (s *Handler) handleStopImpersonation(w http.ResponseWriter, r *http.Request) {
	stopped, err := s.StopImpersonation(r.Context())
	if err != nil {
		if errors.Is(err, errAccountSuspended) || errors.Is(err, errSessionRevoked) {
			if s.sessions != nil {
				if destroyErr := s.sessions.Destroy(r.Context()); destroyErr != nil {
					slog.WarnContext(r.Context(), "auth: destroy session failed while stopping impersonation", "error", destroyErr)
				}
			}
			if errors.Is(err, errSessionRevoked) {
				httputil.WriteErr(w, http.StatusUnauthorized, "session revoked")
				return
			}
			httputil.WriteErr(w, http.StatusForbidden, "account suspended")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not stop impersonation")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, stopImpersonationResponse{Stopped: stopped})
}

type stopImpersonationResponse struct {
	Stopped bool `json:"stopped"`
}

// validateImpersonator verifies that the real operator behind an active
// impersonation session still exists, is not suspended or erased, still holds
// the platform owner role, and has not had their own sessions revoked since
// impersonation started.
func (s *Handler) validateImpersonator(ctx context.Context, impID string) (*identitykit.Profile, int, string) {
	imp, impEpoch, err := s.profileAndEpoch(ctx, impID)
	if err != nil {
		if errors.Is(ctx.Err(), context.Canceled) && errors.Is(err, context.Canceled) {
			return nil, http.StatusRequestTimeout, "request canceled"
		}
		if errors.Is(err, context.DeadlineExceeded) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
			return nil, http.StatusGatewayTimeout, "request timed out"
		}
		slog.ErrorContext(ctx, "auth: impersonator lookup failed", "error", err, "profile", impID)
		return nil, http.StatusInternalServerError, "database error"
	}
	if imp == nil || erasedAccount(imp) {
		return nil, http.StatusUnauthorized, "invalid session"
	}
	if imp.IsSuspended() {
		return nil, http.StatusForbidden, "account suspended"
	}
	if s.sessions != nil && s.sessions.GetInt(ctx, impersonatorEpochKey) < impEpoch {
		return nil, http.StatusUnauthorized, "session revoked"
	}
	if !imp.IsPlatformOwner() {
		return nil, http.StatusForbidden, "only the platform owner can impersonate"
	}
	return imp, 0, ""
}

func impersonationSecretsPath(path string) bool {
	switch {
	case strings.HasPrefix(path, "/api/billing/me"),
		strings.HasPrefix(path, "/api/billing/usage"),
		strings.HasPrefix(path, "/api/billing/purchases"),
		// The plan, names and emails of a whole company.
		strings.HasPrefix(path, "/api/enterprise/company"),
		path == "/api/profiles/me/export",
		strings.HasPrefix(path, "/api/profiles/me/integrations"),
		path == "/api/jobs/private-workspace",
		strings.HasPrefix(path, "/api/jobs/private-workspace/"),
		strings.HasPrefix(path, "/api/calendly/connections"),
		strings.HasPrefix(path, "/api/integrations/storage/"),
		strings.HasPrefix(path, "/api/mcp/"),
		strings.HasPrefix(path, "/api/voice/"),
		// Extensions decide what they store, which can include their own tokens.
		strings.HasPrefix(path, "/api/extension-storage/"),
		strings.Contains(path, "/reveal/"):
		return true
	default:
		return false
	}
}

// StartImpersonation swaps the active session to view the app as targetID while
// remembering the admin's real id. It refuses to nest impersonations. The stored
// session epoch is switched to the target's so the force-logout check still
// passes. Callers must have already authorized the acting admin.
func (s *Handler) StartImpersonation(ctx context.Context, targetID string) error {
	if s == nil || s.sessions == nil {
		return errors.New("sessions disabled")
	}
	current := s.sessions.GetString(ctx, sessionProfileKey)
	if current == "" {
		return errors.New("no active session")
	}
	if s.sessions.GetString(ctx, impersonatorKey) != "" {
		return errors.New("already impersonating")
	}
	target, err := s.profiles.ProfileByID(ctx, targetID)
	if err != nil {
		return err
	}
	if target == nil {
		return errors.New("target profile not found")
	}
	if target.IsSuspended() {
		return errAccountSuspended
	}
	epoch, err := s.profiles.SessionEpoch(ctx, targetID)
	if err != nil {
		return err
	}
	// New token per identity switch: a cookie captured before the swap must not
	// keep working under the impersonated profile.
	if err := s.sessions.RenewToken(ctx); err != nil {
		return err
	}
	adminEpoch := s.sessions.GetInt(ctx, sessionEpochKey)
	s.sessions.Put(ctx, impersonatorKey, current)
	s.sessions.Put(ctx, impersonatorEpochKey, adminEpoch)
	s.sessions.Put(ctx, sessionProfileKey, targetID)
	s.sessions.Put(ctx, sessionEpochKey, epoch)
	return nil
}

// StopImpersonation restores the admin's own session. It reports whether a
// session was actually impersonating. It returns errSessionRevoked when the
// admin's own sessions were revoked since impersonation began.
func (s *Handler) StopImpersonation(ctx context.Context) (bool, error) {
	if s == nil || s.sessions == nil {
		return false, nil
	}
	orig := s.sessions.GetString(ctx, impersonatorKey)
	if orig == "" {
		return false, nil
	}
	original, err := s.profiles.ProfileByID(ctx, orig)
	if err != nil {
		return false, err
	}
	if original == nil || original.IsSuspended() {
		return false, errAccountSuspended
	}
	epoch, err := s.profiles.SessionEpoch(ctx, orig)
	if err != nil {
		return false, err
	}
	if s.sessions.GetInt(ctx, impersonatorEpochKey) < epoch {
		return false, errSessionRevoked
	}
	if err := s.sessions.RenewToken(ctx); err != nil {
		return false, err
	}
	s.sessions.Put(ctx, sessionProfileKey, orig)
	s.sessions.Put(ctx, sessionEpochKey, epoch)
	s.sessions.Remove(ctx, impersonatorKey)
	s.sessions.Remove(ctx, impersonatorEpochKey)
	return true, nil
}
