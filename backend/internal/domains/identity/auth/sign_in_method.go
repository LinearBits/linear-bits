package auth

import (
	"context"

	"github.com/LinearBits/linear-bits/shared/erpcontract"
)

// sessionSignInMethodKey is how this session was signed in: one of
// erpcontract's SignIn names, or signInGuest. Sessions issued before this key
// existed carry none.
const sessionSignInMethodKey = "sign_in_method"

const signInGuest = "guest"

func (s *Handler) keepSignInMethod(ctx context.Context, method string) {
	if method != "" {
		s.sessions.Put(ctx, sessionSignInMethodKey, method)
	}
}

// SessionSignInMethod reports how the current session was signed in, or "" when
// it is unknown: a session issued before the method was kept, or an
// impersonated one.
func (s *Handler) SessionSignInMethod(ctx context.Context) string {
	if s == nil || s.sessions == nil || s.IsImpersonating(ctx) {
		return ""
	}
	return s.sessionString(ctx, sessionSignInMethodKey)
}

// SignInMethods lists the ways this server lets somebody sign in.
func (s *Handler) SignInMethods() []string {
	if s == nil || !s.SessionsEnabled() {
		return nil
	}
	methods := []string{erpcontract.SignInPassword}
	for _, offered := range []struct {
		method string
		on     bool
	}{
		{erpcontract.SignInGoogle, s.googleEnabled()},
		{erpcontract.SignInGitHub, s.githubEnabled()},
		{erpcontract.SignInPhone, s.phoneEnabled()},
		{erpcontract.SignInWallet, s.walletEnabled()},
	} {
		if offered.on {
			methods = append(methods, offered.method)
		}
	}
	return methods
}
