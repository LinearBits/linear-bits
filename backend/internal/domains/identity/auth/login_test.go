package auth

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/alexedwards/scs/v2"
	"golang.org/x/crypto/bcrypt"
)

func TestPasswordLoginDoesNotRevealOAuthOnlyAccount(t *testing.T) {
	store := newMockAuthStore()
	store.byEmail["oauth@example.com"] = &identitykit.Profile{ID: "oauth-profile", Email: "oauth@example.com"}
	store.byEmail["password@example.com"] = &identitykit.Profile{ID: "password-profile", Email: "password@example.com"}
	hash, err := bcrypt.GenerateFromPassword([]byte("real-password"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	store.hashes["password@example.com"] = string(hash)
	handler := &Handler{profiles: store, sessions: scs.New()}
	mux := http.NewServeMux()
	handler.Register(mux)
	endpoint := handler.SessionMiddleware(mux)
	login := func(identifier string) *httptest.ResponseRecorder {
		request := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(`{"identifier":"`+identifier+`","password":"wrong-password"}`))
		request.Header.Set("Content-Type", "application/json")
		request.RemoteAddr = "203.0.113.229:5177"
		response := httptest.NewRecorder()
		endpoint.ServeHTTP(response, request)
		return response
	}

	unknown := login("unknown@example.com")
	if unknown.Code != http.StatusUnauthorized {
		t.Fatalf("unknown account status = %d, want 401", unknown.Code)
	}
	for _, scenario := range []struct {
		name     string
		response *httptest.ResponseRecorder
	}{
		{"OAuth-only account", login("oauth@example.com")},
		{"wrong password", login("password@example.com")},
	} {
		if scenario.response.Code != unknown.Code || scenario.response.Body.String() != unknown.Body.String() {
			t.Fatalf("%s revealed account type: got %d %s, want %d %s", scenario.name, scenario.response.Code, scenario.response.Body.String(), unknown.Code, unknown.Body.String())
		}
	}
}

func TestFailedPasswordLoginKeepsExistingSession(t *testing.T) {
	store := newMockAuthStore()
	p := &identitykit.Profile{ID: "password-profile", Email: "password@example.com"}
	store.byEmail[p.Email] = p
	store.byID[p.ID] = p
	hash, err := bcrypt.GenerateFromPassword([]byte("real-password"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	store.hashes[p.Email] = string(hash)
	handler := &Handler{profiles: store, sessions: scs.New()}
	mux := http.NewServeMux()
	handler.Register(mux)
	endpoint := handler.SessionMiddleware(mux)
	login := func(password string, cookies []*http.Cookie) *httptest.ResponseRecorder {
		request := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(`{"identifier":"password@example.com","password":"`+password+`"}`))
		request.Header.Set("Content-Type", "application/json")
		request.RemoteAddr = "203.0.113.230:5177"
		for _, cookie := range cookies {
			request.AddCookie(cookie)
		}
		response := httptest.NewRecorder()
		endpoint.ServeHTTP(response, request)
		return response
	}

	first := login("real-password", nil)
	if first.Code != http.StatusOK {
		t.Fatalf("sign-in status = %d, body = %s", first.Code, first.Body.String())
	}
	cookies := first.Result().Cookies()
	if len(cookies) == 0 {
		t.Fatal("sign-in did not issue a session cookie")
	}
	signedIn, err := handler.sessions.Load(context.Background(), cookies[0].Value)
	if err != nil || handler.SessionSignInMethod(signedIn) != "password" {
		t.Fatalf("signed in by %q, want password (%v)", handler.SessionSignInMethod(signedIn), err)
	}
	failed := login("wrong-password", cookies)
	if failed.Code != http.StatusUnauthorized {
		t.Fatalf("failed sign-in status = %d, body = %s", failed.Code, failed.Body.String())
	}
	if len(failed.Result().Cookies()) != 0 {
		t.Fatal("failed sign-in replaced the session cookie")
	}
	request := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	for _, cookie := range cookies {
		request.AddCookie(cookie)
	}
	response := httptest.NewRecorder()
	endpoint.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), `"id":"password-profile"`) {
		t.Fatalf("session after failed sign-in: status = %d, body = %s", response.Code, response.Body.String())
	}
}

// Both address-keyed buckets reset for every new source IP, so before the
// per-identifier budget a script rotating addresses could guess one account's
// password without limit. The budget must hold across IPs, and must answer the
// same for an identifier that matches no account.
func TestPasswordLoginBudgetHoldsAcrossAddresses(t *testing.T) {
	passwordLoginByIP = newKeyedLimiter(30, 15*time.Minute)
	passwordLoginByIPAndID = newKeyedLimiter(10, 15*time.Minute)
	passwordLoginByID = newKeyedLimiter(3, 15*time.Minute)
	t.Cleanup(func() { passwordLoginByID = newKeyedLimiter(PerReplicaLimit(30), 15*time.Minute) })

	store := newMockAuthStore()
	store.byEmail["victim@example.com"] = &identitykit.Profile{ID: "victim", Email: "victim@example.com"}
	hash, err := bcrypt.GenerateFromPassword([]byte("real-password"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	store.hashes["victim@example.com"] = string(hash)
	handler := &Handler{profiles: store, sessions: scs.New()}
	mux := http.NewServeMux()
	handler.Register(mux)
	endpoint := handler.SessionMiddleware(mux)
	login := func(identifier string, attempt int) int {
		request := httptest.NewRequest(http.MethodPost, "/api/auth/login",
			strings.NewReader(`{"identifier":"`+identifier+`","password":"guess-`+strconv.Itoa(attempt)+`"}`))
		request.Header.Set("Content-Type", "application/json")
		request.RemoteAddr = "198.51.100." + strconv.Itoa(attempt+1) + ":4000"
		response := httptest.NewRecorder()
		endpoint.ServeHTTP(response, request)
		return response.Code
	}

	for _, identifier := range []string{"victim@example.com", "nobody@example.com"} {
		for attempt := 0; attempt < 3; attempt++ {
			if code := login(identifier, attempt); code != http.StatusUnauthorized {
				t.Fatalf("%s attempt %d from a fresh address: status %d, want 401", identifier, attempt, code)
			}
		}
		if code := login(identifier, 3); code != http.StatusTooManyRequests {
			t.Fatalf("%s: a fourth guess from yet another address got %d, want 429", identifier, code)
		}
	}
}
