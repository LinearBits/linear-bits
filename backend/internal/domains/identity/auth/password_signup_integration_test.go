//go:build integration

package auth

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestPasswordSignupAndLoginUsePersistedAccount(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	t.Cleanup(cancel)
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	store := profile.NewRepository(database.NewDB(pool), nil)
	handler, err := NewHandler(NewAccounts(database.NewDB(pool), store), url, nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(handler.Close)
	mux := http.NewServeMux()
	handler.Register(mux)
	endpoint := handler.SessionMiddleware(mux)
	email := fmt.Sprintf("auth-flow-%d@example.com", time.Now().UnixNano())
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where email = $1`, email)
	})
	var cookies []*http.Cookie
	request := func(path, body string, cookie *http.Cookie) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		r.RemoteAddr = "203.0.113.231:5177"
		if cookie != nil {
			r.AddCookie(cookie)
		}
		response := httptest.NewRecorder()
		endpoint.ServeHTTP(response, r)
		return response
	}
	decodeSession := func(response *httptest.ResponseRecorder) (identitykit.GuestSession, *http.Cookie) {
		t.Helper()
		if response.Code != http.StatusOK {
			t.Fatalf("auth status = %d: %s", response.Code, response.Body.String())
		}
		var result identitykit.GuestSession
		if err := json.Unmarshal(response.Body.Bytes(), &result); err != nil {
			t.Fatal(err)
		}
		setCookies := response.Result().Cookies()
		if result.ProfileID == "" || len(setCookies) != 1 || setCookies[0].Value == "" {
			t.Fatalf("missing account or session: profile=%q cookies=%d", result.ProfileID, len(setCookies))
		}
		cookies = append(cookies, setCookies[0])
		return result, setCookies[0]
	}
	t.Cleanup(func() {
		for _, cookie := range cookies {
			if response := request("/api/auth/logout", `{}`, cookie); response.Code != http.StatusNoContent {
				t.Errorf("session cleanup status = %d", response.Code)
			}
		}
	})
	assertMe := func(cookie *http.Cookie, expectedID string) {
		t.Helper()
		meRequest := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
		meRequest.AddCookie(cookie)
		meResponse := httptest.NewRecorder()
		endpoint.ServeHTTP(meResponse, meRequest)
		var me identitykit.Profile
		if meResponse.Code != http.StatusOK || json.Unmarshal(meResponse.Body.Bytes(), &me) != nil || me.ID != expectedID {
			t.Fatalf("session did not resolve: %d %s", meResponse.Code, meResponse.Body.String())
		}
	}
	signupBody := fmt.Sprintf(`{"email":%q,"password":"long-enough-password","display_name":"Auth Flow","accept_terms":true}`, email)
	created, cookie := decodeSession(request("/api/auth/signup", signupBody, nil))
	if !created.AccountCreated || created.Profile.Email != email {
		t.Fatalf("new signup = %+v", created)
	}
	assertMe(cookie, created.ProfileID)
	retry, retryCookie := decodeSession(request("/api/auth/signup", signupBody, nil))
	if retry.AccountCreated || retry.ProfileID != created.ProfileID {
		t.Fatalf("signup retry created another account: %+v", retry)
	}
	assertMe(retryCookie, created.ProfileID)
	loginBody := fmt.Sprintf(`{"identifier":%q,"password":"long-enough-password"}`, email)
	login, loginCookie := decodeSession(request("/api/auth/login", loginBody, nil))
	if login.AccountCreated || login.ProfileID != created.ProfileID {
		t.Fatalf("login returned a different account: %+v", login)
	}
	assertMe(loginCookie, created.ProfileID)
}
