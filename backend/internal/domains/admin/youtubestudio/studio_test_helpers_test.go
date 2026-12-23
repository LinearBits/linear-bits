package youtubestudio

import (
	"context"
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type bookAuth struct {
	profile       *identitykit.Profile
	code          int
	impersonating bool
}

func (a bookAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.profile, a.code, "session unavailable"
}

func (bookAuth) StartImpersonation(context.Context, string) error { return nil }
func (a bookAuth) IsImpersonating(context.Context) bool           { return a.impersonating }

func bookMux(t *testing.T, auth bookAuth) *http.ServeMux {
	t.Helper()
	h := NewHandler(nil, nil, auth, WithInMemoryStore())
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}
