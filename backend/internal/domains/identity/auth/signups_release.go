package auth

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

// SetFeatureGate wires the release-flag gate (see Service.featureGatedHandlers).
func (s *Handler) SetFeatureGate(flags featureflags.Gate) { s.flags = flags }

func (s *Handler) signupsOpen(r *http.Request) bool {
	return featureflags.Enabled(r.Context(), s.flags, featureflags.Signups)
}

// signupContext is the request context for an external sign-in. With sign-ups
// paused it carries the marker that makes identity resolution refuse a first
// sign-in (profile.ErrSignupsPaused) while a returning member still gets in.
func (s *Handler) signupContext(r *http.Request) context.Context {
	if s.signupsOpen(r) {
		return r.Context()
	}
	return identitykit.WithSignupsPaused(r.Context())
}

// writeSignupsPaused is the release refusal with its own code rather than the
// generic "feature temporarily unavailable": the sign-in dialog has to tell a
// newcomer what happened and that members are unaffected.
func writeSignupsPaused(w http.ResponseWriter) {
	w.Header().Set("Retry-After", "60")
	httputil.WriteErr(w, http.StatusServiceUnavailable, "signups_paused")
}
