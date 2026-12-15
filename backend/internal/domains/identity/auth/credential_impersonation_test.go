package auth

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/alexedwards/scs/v2"
)

func impersonatingCookieRequest(t *testing.T, manager *scs.SessionManager, method, path, body string) *http.Request {
	t.Helper()
	ctx, err := manager.Load(context.Background(), "")
	if err != nil {
		t.Fatal(err)
	}
	manager.Put(ctx, sessionProfileKey, "target-id")
	manager.Put(ctx, impersonatorKey, "admin-id")
	manager.Put(ctx, impersonatorEpochKey, 1)
	manager.Put(ctx, sessionEpochKey, 1)
	token, _, err := manager.Commit(ctx)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.AddCookie(&http.Cookie{Name: manager.Cookie.Name, Value: token})
	req.RemoteAddr = "192.0.2.80:4444"
	req.Header.Set("Content-Type", "application/json")
	return req
}

func TestPasswordAuthRefusesWhileImpersonating(t *testing.T) {
	manager := scs.New()
	handler := &Handler{profiles: newMockAuthStore(), sessions: manager}
	mux := http.NewServeMux()
	handler.Register(mux)
	wrapped := handler.SessionMiddleware(mux)

	cases := []struct {
		name, method, path, body string
	}{
		{"login", http.MethodPost, "/api/auth/login", `{"identifier":"ada@example.com","password":"x"}`},
		{"signup", http.MethodPost, "/api/auth/signup", `{"email":"new@example.com","password":"long-enough-password","display_name":"New","accept_terms":true}`},
		{"guest", http.MethodPost, "/api/auth/guest", `{}`},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			wrapped.ServeHTTP(rec, impersonatingCookieRequest(t, manager, tc.method, tc.path, tc.body))
			if rec.Code != http.StatusForbidden {
				t.Fatalf("status=%d body=%s want 403", rec.Code, rec.Body.String())
			}
			if !strings.Contains(rec.Body.String(), "sign-in unavailable while impersonating") {
				t.Fatalf("body=%s", rec.Body.String())
			}
		})
	}
}
