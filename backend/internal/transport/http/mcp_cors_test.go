package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
)

func TestMCPOrigin(t *testing.T) {
	const browser = "https://assistant.example"
	allowed := []string{browser}
	for _, tc := range []struct {
		name    string
		allowed []string
		origins []string
		want    int
	}{
		{"hosted client", allowed, nil, 200},
		{"hosted client without browser configuration", nil, nil, 200},
		{"trusted browser", allowed, []string{browser}, 200},
		{"unconfigured browser", nil, []string{browser}, 403},
		{"unlisted browser", allowed, []string{"https://other.example"}, 403},
		{"opaque origin", allowed, []string{"null"}, 403},
		{"empty origin", allowed, []string{""}, 403},
		{"multiple origins", allowed, []string{browser, "https://other.example"}, 403},
		{"malformed loopback", allowed, []string{"http://localhost:4321@other.example"}, 403},
	} {
		t.Run(tc.name, func(t *testing.T) {
			reached := 0
			handler := corsAPI(tc.allowed, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
				reached++
			}), 100, 10)
			for _, method := range []string{http.MethodOptions, http.MethodPost} {
				r := httptest.NewRequest(method, "/api/mcp", nil)
				for _, origin := range tc.origins {
					r.Header.Add("Origin", origin)
				}
				w := httptest.NewRecorder()
				handler.ServeHTTP(w, r)
				want := tc.want
				if method == http.MethodOptions && want == 200 {
					want = 204
				}
				if w.Code != want {
					t.Fatalf("%s returned %d, want %d", method, w.Code, want)
				}
				if want == 403 && w.Header().Get("Access-Control-Allow-Origin") != "" {
					t.Fatal("reflected an invalid origin")
				}
			}
			if (tc.want == 200 && reached != 1) || (tc.want == 403 && reached != 0) {
				t.Fatalf("handler reached %d times", reached)
			}
		})
	}
}

func TestMCPBrowserHeadersAndBearerBudgets(t *testing.T) {
	const browser = "https://assistant.example"
	handler := corsAPI([]string{browser}, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") == "" {
			w.Header().Set("WWW-Authenticate", "Bearer")
			w.WriteHeader(http.StatusUnauthorized)
		}
	}), 1, 1)
	send := func(method, token string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, "/api/mcp", nil)
		r.Header.Set("Origin", browser)
		if token != "" {
			r.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Header().Get("Access-Control-Allow-Origin") != browser {
			t.Fatalf("missing CORS origin on %d", w.Code)
		}
		return w
	}
	preflight := send(http.MethodOptions, "")
	if preflight.Code != http.StatusNoContent {
		t.Fatalf("preflight returned %d", preflight.Code)
	}
	headers := preflight.Header().Get("Access-Control-Allow-Headers")
	for _, h := range []string{"Authorization", "Content-Type", "MCP-Protocol-Version", "Mcp-Method", "Mcp-Name"} {
		if !strings.Contains(headers, h) {
			t.Errorf("preflight omitted %s", h)
		}
	}
	challenge := send(http.MethodPost, "")
	if challenge.Code != http.StatusUnauthorized || challenge.Header().Get("WWW-Authenticate") == "" ||
		!strings.Contains(challenge.Header().Get("Access-Control-Expose-Headers"), "WWW-Authenticate") {
		t.Fatal("browser could not read the authentication challenge")
	}
	for i := 0; i < auth.PerReplicaLimit(120); i++ {
		if w := send(http.MethodPost, "first"); w.Code != http.StatusOK {
			t.Fatalf("call %d returned %d", i+1, w.Code)
		}
	}
	limited := send(http.MethodPost, "first")
	if limited.Code != http.StatusTooManyRequests || limited.Header().Get("Retry-After") == "" ||
		!strings.Contains(limited.Header().Get("Access-Control-Expose-Headers"), "Retry-After") {
		t.Fatal("browser could not read the rate limit response")
	}
	if w := send(http.MethodPost, "second"); w.Code != http.StatusOK {
		t.Fatalf("one token exhausted another's budget: %d", w.Code)
	}
}
