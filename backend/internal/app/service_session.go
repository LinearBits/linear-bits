package app

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// SessionMiddleware wraps API routes with session loading. What a route's
// caller must be entitled to is enforced on the route itself (Register).
func (s *Service) SessionMiddleware(next http.Handler) http.Handler {
	if s == nil || s.auth == nil {
		return next
	}
	return s.auth.SessionMiddleware(next)
}

// SessionContextMiddleware loads the session into context without wrapping the
// ResponseWriter (safe for WebSocket upgrades).
func (s *Service) SessionContextMiddleware(next http.Handler) http.Handler {
	if s == nil || s.auth == nil {
		return next
	}
	return s.auth.SessionContextMiddleware(next)
}

// ProfileFromRequest resolves the signed-in profile from the request session.
func (s *Service) ProfileFromRequest(ctx context.Context, r *http.Request) (*identitykit.Profile, int, string) {
	if s == nil || s.auth == nil {
		return nil, http.StatusUnauthorized, "missing session"
	}
	return s.auth.ProfileFromRequest(ctx, r)
}
