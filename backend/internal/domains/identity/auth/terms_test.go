package auth

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/alexedwards/scs/v2"
)

func signupHandlerForTerms(t *testing.T) (*Handler, *signupRecorder, http.Handler) {
	t.Helper()
	store := &signupRecorder{mockAuthStore: newMockAuthStore()}
	h, _ := welcomeHandler()
	h.profiles = store
	h.sessions = scs.New()
	h.sessions.Cookie.Name = "linear_pad_session"
	h.passwordSignupLimit = newKeyedLimiter(100, time.Hour)
	mux := http.NewServeMux()
	h.Register(mux)
	return h, store, h.SessionMiddleware(mux)
}

func postSignup(t *testing.T, srv http.Handler, body map[string]any) *httptest.ResponseRecorder {
	t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest(http.MethodPost, "/api/auth/signup", bytes.NewReader(raw))
	r.RemoteAddr = "192.0.2.77:4321"
	w := httptest.NewRecorder()
	srv.ServeHTTP(w, r)
	return w
}

func TestSignupRequiresTermsAcceptance(t *testing.T) {
	_, store, srv := signupHandlerForTerms(t)
	w := postSignup(t, srv, map[string]any{
		"email": "new@example.com", "password": "long-enough-password", "display_name": "N",
	})
	if w.Code != http.StatusBadRequest || !strings.Contains(w.Body.String(), `"reason":"terms_required"`) {
		t.Fatalf("signup without accept_terms: %d %s", w.Code, w.Body.String())
	}
	if store.displayName != "" {
		t.Fatal("an account was created without terms acceptance")
	}
	w = postSignup(t, srv, map[string]any{
		"email": "new@example.com", "password": "long-enough-password", "display_name": "N", "accept_terms": false,
	})
	if w.Code != http.StatusBadRequest {
		t.Fatalf("accept_terms=false: %d", w.Code)
	}
}

func TestSignupRecordsTermsAcceptanceBeforeTheSession(t *testing.T) {
	h, _, srv := signupHandlerForTerms(t)
	var recorded []string
	WithTermsRecorder(func(_ context.Context, profileID, surface string) error {
		recorded = append(recorded, profileID+"|"+surface)
		return nil
	})(h)
	w := postSignup(t, srv, map[string]any{
		"email": "new@example.com", "password": "long-enough-password", "display_name": "N", "accept_terms": true,
	})
	if w.Code != http.StatusOK {
		t.Fatalf("signup with accept_terms: %d %s", w.Code, w.Body.String())
	}
	if len(recorded) != 1 || !strings.HasSuffix(recorded[0], "|signup") || strings.HasPrefix(recorded[0], "|") {
		t.Fatalf("recorded %v", recorded)
	}
}
