package connectkit

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"golang.org/x/oauth2"
)

func testProvider(base string) Provider {
	return Provider{
		ID:           "acme",
		Endpoint:     oauth2.Endpoint{AuthURL: base + "/auth", TokenURL: base + "/token", AuthStyle: oauth2.AuthStyleInParams},
		RevokeURL:    base + "/revoke",
		ClientID:     "client-id",
		ClientSecret: "client-secret",
		Scopes:       []string{"read", "write"},
		AuthParams:   map[string]string{"access_type": "offline"},
	}
}

var testOrigins = Origins{APIURL: "http://localhost:8070", AppURL: "http://localhost:4321"}

func TestNewClientNeedsKeysAndTrustedOrigins(t *testing.T) {
	good := testProvider("https://acme.example")
	noKeys := good
	noKeys.ClientSecret = ""
	crossSite := testOrigins
	crossSite.CookieCrossSite = true
	plainHTTP := testOrigins
	plainHTTP.APIURL = "http://api.example.com"
	noApp := testOrigins
	noApp.AppURL = ""
	for name, tc := range map[string]struct {
		provider Provider
		origins  Origins
		want     bool
	}{
		"configured":        {good, testOrigins, true},
		"no secret":         {noKeys, testOrigins, false},
		"cross-site cookie": {good, crossSite, false},
		"plain http API":    {good, plainHTTP, false},
		"no app origin":     {good, noApp, false},
	} {
		if got := NewClient(tc.provider, tc.origins, "/cb") != nil; got != tc.want {
			t.Errorf("%s: client built = %v, want %v", name, got, tc.want)
		}
	}
}

func TestAuthURLCarriesStateChallengeAndProviderParams(t *testing.T) {
	client := NewClient(testProvider("https://acme.example"), testOrigins, "/api/cb")
	parsed, err := url.Parse(client.AuthURL("state-1", oauth2.GenerateVerifier()))
	if err != nil {
		t.Fatal(err)
	}
	q := parsed.Query()
	for key, want := range map[string]string{
		"state": "state-1", "code_challenge_method": "S256", "access_type": "offline",
		"scope": "read write", "redirect_uri": "http://localhost:8070/api/cb",
	} {
		if q.Get(key) != want {
			t.Errorf("%s = %q, want %q", key, q.Get(key), want)
		}
	}
	if q.Get("code_challenge") == "" {
		t.Error("no PKCE challenge")
	}
}

func TestExchangeRefusesAGrantWithoutOfflineAccess(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"access_token":"at","expires_in":3600,"token_type":"Bearer","scope":"read write"}`))
	}))
	defer srv.Close()
	client := NewClient(testProvider(srv.URL), testOrigins, "/api/cb")
	if _, _, err := client.Exchange(context.Background(), "code", oauth2.GenerateVerifier()); err == nil {
		t.Fatal("accepted a grant that cannot be refreshed")
	}
}

func TestRefresh(t *testing.T) {
	answer, status := "", http.StatusOK
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		_, _ = w.Write([]byte(answer))
	}))
	defer srv.Close()
	client := NewClient(testProvider(srv.URL), testOrigins, "/api/cb")
	ctx := context.Background()
	live := Credential{AccessToken: "at", RefreshToken: "rt", Expiry: time.Now().Add(time.Hour)}
	expired := Credential{AccessToken: "at", RefreshToken: "rt", Expiry: time.Now().Add(-time.Hour)}

	status = http.StatusInternalServerError
	if got, changed, err := client.Refresh(ctx, live); err != nil || changed || got != live {
		t.Fatalf("live token = %+v, %v, %v; want it untouched without a request", got, changed, err)
	}
	if _, _, err := client.Refresh(ctx, expired); !errors.Is(err, ErrUnavailable) {
		t.Fatalf("outage = %v, want ErrUnavailable", err)
	}
	status, answer = http.StatusOK, `{"access_token":"at-2","expires_in":3600,"token_type":"Bearer"}`
	got, changed, err := client.Refresh(ctx, expired)
	if err != nil || !changed || got.AccessToken != "at-2" || got.RefreshToken != "rt" {
		t.Fatalf("refresh = %+v, %v, %v; want a new access token and the old refresh token", got, changed, err)
	}
	answer = `{"access_token":"at-3","refresh_token":"rt-2","expires_in":3600,"token_type":"Bearer"}`
	if got, _, _ = client.Refresh(ctx, expired); got.RefreshToken != "rt-2" {
		t.Fatalf("rotated refresh token = %q, want rt-2", got.RefreshToken)
	}
	status, answer = http.StatusBadRequest, `{"error":"invalid_grant"}`
	if _, _, err := client.Refresh(ctx, expired); !errors.Is(err, ErrReauth) {
		t.Fatalf("revoked grant = %v, want ErrReauth", err)
	}
}

func TestGrantRefusedOnlyForTheMembersGrant(t *testing.T) {
	unauthorized := &http.Response{StatusCode: http.StatusUnauthorized}
	for _, tc := range []struct {
		re   *oauth2.RetrieveError
		want bool
	}{
		{&oauth2.RetrieveError{ErrorCode: "invalid_grant", Response: &http.Response{StatusCode: http.StatusBadRequest}}, true},
		{&oauth2.RetrieveError{Response: unauthorized}, true},
		{&oauth2.RetrieveError{ErrorCode: "invalid_client", Response: unauthorized}, false},
		{&oauth2.RetrieveError{ErrorCode: "unauthorized_client", Response: unauthorized}, false},
		{&oauth2.RetrieveError{Response: &http.Response{StatusCode: http.StatusInternalServerError}}, false},
	} {
		if got := grantRefused(tc.re); got != tc.want {
			t.Errorf("grantRefused(%q, %d) = %v, want %v", tc.re.ErrorCode, tc.re.Response.StatusCode, got, tc.want)
		}
	}
}

func TestCredentialOpensOnlyUnderItsOwnScope(t *testing.T) {
	t.Setenv("SECRETS_ENCRYPTION_KEY", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=")
	cred := Credential{AccessToken: "at-secret", RefreshToken: "rt-secret"}
	sealed, err := cred.Seal("owner-1/acme")
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(sealed, []byte("secret")) {
		t.Fatal("tokens readable in the sealed credential")
	}
	if got, err := OpenCredential(sealed, "owner-1/acme"); err != nil || got != cred {
		t.Fatalf("open = %+v, %v", got, err)
	}
	if _, err := OpenCredential(sealed, "owner-2/acme"); err == nil {
		t.Fatal("another owner's scope opened the credential")
	}
}

func TestStateIsRandomAndValidated(t *testing.T) {
	a, err := NewState()
	if err != nil {
		t.Fatal(err)
	}
	b, _ := NewState()
	if a == b || !ValidState(a) || !ValidState(b) {
		t.Fatalf("states %q and %q", a, b)
	}
	for _, bad := range []string{"", "short", a + "x", strings.Repeat("!", 43)} {
		if ValidState(bad) {
			t.Errorf("accepted state %q", bad)
		}
	}
}

func TestRevokeSendsTheRefreshToken(t *testing.T) {
	var sent []string
	srv := httptest.NewServer(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		sent = append(sent, r.FormValue("token"))
	}))
	defer srv.Close()
	p := testProvider(srv.URL)
	p.Revoke(context.Background(), Credential{AccessToken: "at", RefreshToken: "rt"})
	p.Revoke(context.Background(), Credential{AccessToken: "at"})
	p.Revoke(context.Background(), Credential{})
	p.RevokeURL = ""
	p.Revoke(context.Background(), Credential{RefreshToken: "rt"})
	if strings.Join(sent, ",") != "rt,at" {
		t.Fatalf("revoked = %v, want the refresh token, then the access token", sent)
	}
}

func TestSafeReturnPath(t *testing.T) {
	const fallback = "/learn#fallback"
	for in, want := range map[string]string{
		"":                                  fallback,
		"/learn#scheduling/availability":    "/learn#scheduling/availability",
		"/jobs/pipeline/scheduler#bookings": "/jobs/pipeline/scheduler#bookings",
		"//evil.example/x":                  fallback,
		"https://evil.example/":             fallback,
		"/\\evil.example":                   fallback,
		"/learn?x=1#scheduling":             "/learn#scheduling",
		"javascript:alert(1)":               fallback,
		"/learn\n#scheduling/availability":  fallback,
		"/" + strings.Repeat("a", 600):      fallback,
	} {
		if got := SafeReturnPath(in, fallback); got != want {
			t.Errorf("SafeReturnPath(%q) = %q, want %q", in, got, want)
		}
	}
}
