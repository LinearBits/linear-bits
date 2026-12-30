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
	"unicode/utf8"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// signupRecorder creates the account it is asked for and remembers the name.
type signupRecorder struct {
	*mockAuthStore
	displayName string
}

func (s *signupRecorder) CreatePasswordUser(_ context.Context, email, _, _, displayName string) (*identitykit.GuestSession, error) {
	s.displayName = displayName
	p := &identitykit.Profile{ID: "signed-up", Email: email, DisplayName: displayName, AccountStatus: "active"}
	s.byID[p.ID] = p
	return &identitykit.GuestSession{ProfileID: p.ID, Profile: *p}, nil
}

// The signup form accepts any display_name up to the 2 MiB body cap, and the
// name is stored, shown on public pages, and interpolated into the welcome mail.
func TestSignupBoundsTheDisplayNameItStoresAndMails(t *testing.T) {
	store := &signupRecorder{mockAuthStore: newMockAuthStore()}
	h, sender := welcomeHandler()
	h.profiles = store
	h.sessions = scs.New()
	h.sessions.Cookie.Name = "linear_pad_session"
	h.passwordSignupLimit = newKeyedLimiter(100, time.Hour)
	mux := http.NewServeMux()
	h.Register(mux)

	body, err := json.Marshal(map[string]any{
		"email": "new@example.com", "password": "long-enough-password", "accept_terms": true,
		"display_name": " \x00\n" + strings.Repeat("N", 1<<20) + "\t ",
	})
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest(http.MethodPost, "/api/auth/signup", bytes.NewReader(body))
	r.RemoteAddr = "192.0.2.77:4321"
	w := httptest.NewRecorder()
	h.SessionMiddleware(mux).ServeHTTP(w, r)
	if w.Code != http.StatusOK {
		t.Fatalf("signup status = %d, body = %.200s", w.Code, w.Body.String())
	}
	var result identitykit.GuestSession
	if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil || !result.AccountCreated {
		t.Fatalf("new signup account_created = %t, decode error = %v", result.AccountCreated, err)
	}

	if got := utf8.RuneCountInString(store.displayName); got != identitykit.MaxDisplayNameRunes {
		t.Errorf("stored display_name has %d runes, want it clipped to %d", got, identitykit.MaxDisplayNameRunes)
	}
	if strings.ContainsAny(store.displayName, "\x00\n\t ") {
		t.Errorf("control characters or padding were stored: %.40q", store.displayName)
	}
	mailed := awaitSend(t, sender)
	if !strings.Contains(mailed, strings.Repeat("N", identitykit.MaxDisplayNameRunes)) ||
		strings.Contains(mailed, strings.Repeat("N", identitykit.MaxDisplayNameRunes+1)) {
		t.Errorf("the welcome mail greets by a name that was not clipped to %d characters (mail is %d bytes)",
			identitykit.MaxDisplayNameRunes, len(mailed))
	}
}

// Boot promotes whichever row holds PLATFORM_ADMIN_EMAIL, so password signup
// must not let anyone claim that address first.
func TestSignupRefusesThePlatformAdminEmail(t *testing.T) {
	t.Setenv("PLATFORM_ADMIN_EMAIL", "Admin@LinearBits.com")
	store := &signupRecorder{mockAuthStore: newMockAuthStore()}
	h, _ := welcomeHandler()
	h.profiles = store
	h.sessions = scs.New()
	h.sessions.Cookie.Name = "linear_pad_session"
	h.passwordSignupLimit = newKeyedLimiter(100, time.Hour)
	mux := http.NewServeMux()
	h.Register(mux)

	r := httptest.NewRequest(http.MethodPost, "/api/auth/signup", strings.NewReader(
		`{"email":"admin@linearbits.com","password":"long-enough-password","display_name":"Mallory","accept_terms":true}`))
	r.RemoteAddr = "192.0.2.78:4321"
	w := httptest.NewRecorder()
	h.SessionMiddleware(mux).ServeHTTP(w, r)
	if w.Code != http.StatusConflict {
		t.Fatalf("signup status = %d, want 409; body = %.200s", w.Code, w.Body.String())
	}
	if store.displayName != "" {
		t.Fatalf("an account was created for the platform admin address")
	}
}
