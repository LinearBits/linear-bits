package identitykit

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/shared/httputil"
)

// Authenticator resolves the signed-in profile from a request.
type Authenticator interface {
	ProfileFromRequest(ctx context.Context, r *http.Request) (*Profile, int, string)
}

// AuthenticateAdmin resolves a signed-in, non-anonymous profile with admin panel access.
func AuthenticateAdmin(w http.ResponseWriter, r *http.Request, auth Authenticator) (*Profile, bool) {
	if auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "auth unavailable")
		return nil, false
	}
	p, code, msg := auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p == nil || p.IsAnonymous {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign in required")
		return nil, false
	}
	if !p.HasAdminPanelAccess() {
		httputil.WriteErr(w, http.StatusForbidden, "admin required")
		return nil, false
	}
	return p, true
}

// AuthenticateAdminWith authenticates a staff user and checks the supplied authorization predicate.
func AuthenticateAdminWith(
	w http.ResponseWriter,
	r *http.Request,
	auth Authenticator,
	allowed func(*Profile) bool,
) (*Profile, bool) {
	p, ok := AuthenticateAdmin(w, r, auth)
	if !ok {
		return nil, false
	}
	if allowed != nil && !allowed(p) {
		httputil.WriteErr(w, http.StatusForbidden, "forbidden")
		return nil, false
	}
	return p, true
}
