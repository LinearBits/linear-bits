package admin_test

import (
	"context"
	"net/http"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type billingOverrideAuth struct {
	actor      *identitykit.Profile
	invalidate func(string)
}

func (a billingOverrideAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.actor, 0, ""
}

func (billingOverrideAuth) StartImpersonation(context.Context, string) error { return nil }

func (billingOverrideAuth) IsImpersonating(context.Context) bool { return false }

func (a billingOverrideAuth) InvalidateAuthCache(profileID string) {
	if a.invalidate != nil {
		a.invalidate(profileID)
	}
}
