package auth

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestResendActivationHonorsSessionAndAccountState(t *testing.T) {
	verifiedAt := time.Now()
	for _, tc := range []struct {
		name        string
		profile     *identitykit.Profile
		cookieEpoch int
		wantStatus  int
		wantBody    string
	}{
		{name: "revoked session", profile: &identitykit.Profile{ID: "account-1", Email: "a@example.com"}, cookieEpoch: 0, wantStatus: http.StatusUnauthorized},
		{name: "suspended account", profile: &identitykit.Profile{ID: "account-1", Email: "a@example.com", AccountStatus: "suspended"}, cookieEpoch: 1, wantStatus: http.StatusForbidden},
		{name: "already verified", profile: &identitykit.Profile{ID: "account-1", Email: "a@example.com", EmailVerifiedAt: &verifiedAt}, cookieEpoch: 1, wantStatus: http.StatusOK, wantBody: "already_verified"},
		{name: "mail not configured", profile: &identitykit.Profile{ID: "account-1", Email: "a@example.com"}, cookieEpoch: 1, wantStatus: http.StatusServiceUnavailable},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := newMockAuthStore()
			store.byID[tc.profile.ID] = tc.profile
			manager := scs.New()
			handler := &Handler{profiles: store, sessions: manager}
			mux := http.NewServeMux()
			handler.Register(mux)
			ctx, err := manager.Load(context.Background(), "")
			if err != nil {
				t.Fatal(err)
			}
			manager.Put(ctx, sessionProfileKey, tc.profile.ID)
			manager.Put(ctx, sessionEpochKey, tc.cookieEpoch)
			token, _, err := manager.Commit(ctx)
			if err != nil {
				t.Fatal(err)
			}
			req := httptest.NewRequest(http.MethodPost, "/api/auth/resend-activation", nil)
			req.AddCookie(&http.Cookie{Name: manager.Cookie.Name, Value: token})
			rec := httptest.NewRecorder()
			handler.SessionMiddleware(mux).ServeHTTP(rec, req)
			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d: %s", rec.Code, tc.wantStatus, rec.Body.String())
			}
			if tc.wantBody != "" && !strings.Contains(rec.Body.String(), tc.wantBody) {
				t.Fatalf("body = %s, want it to contain %q", rec.Body.String(), tc.wantBody)
			}
		})
	}
}
