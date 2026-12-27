package mcp

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

// New callers past the cap used to share one bucket, so a flood of made-up
// client ids refused every other assistant's token request.
func TestRateWindowGivesNewKeysTheirOwnBudgetWhenFull(t *testing.T) {
	rw := newRateWindow()
	now := time.Now()
	for i := range rateWindowMaxKeys + 1 {
		rw.allow("flood-"+strconv.Itoa(i), 1, time.Minute, now)
	}
	for _, key := range []string{"first", "second"} {
		if !rw.allow(key, 1, time.Minute, now) {
			t.Fatalf("%s was refused its first call by other keys' traffic", key)
		}
		if rw.allow(key, 1, time.Minute, now) {
			t.Fatalf("%s got two calls from a budget of one", key)
		}
		if !rw.allow(key, 1, time.Minute, now.Add(time.Minute)) {
			t.Fatalf("%s is still refused a window later", key)
		}
	}
}

func TestSyncThatTimesOutRecordsTheErrorAndKeepsTheTools(t *testing.T) {
	release := make(chan struct{})
	remote := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { <-release }))
	defer remote.Close()
	defer close(release)
	store := newMemStore()
	store.servers["s1"] = externalServerWithSecret{ExternalServer: ExternalServer{
		ID: "s1", EndpointURL: remote.URL, AuthType: "none", LastStatus: "connected",
		CachedTools: []mcp.RemoteTool{{Name: "search"}},
	}}
	svc := New(Deps{Store: store, AllowLoopback: true}).Service()

	ctx, cancel := context.WithTimeout(t.Context(), 50*time.Millisecond)
	defer cancel()
	srv, err := svc.SyncExternalServer(ctx, "p1", "s1")
	if err == nil || srv == nil {
		t.Fatalf("sync = %+v, %v; want the server and an error", srv, err)
	}
	if srv.LastStatus != "error" || srv.LastError == "" {
		t.Fatalf("status %q, error %q; the failure was not recorded", srv.LastStatus, srv.LastError)
	}
	if len(srv.CachedTools) != 1 {
		t.Fatalf("tools = %v; one failed sync took them away", srv.CachedTools)
	}
}

type failingClientStore struct{ *memStore }

func (failingClientStore) GetOAuthClient(context.Context, string) (*OAuthClient, error) {
	return nil, errors.New("db timeout")
}

func TestAFailedLookupIsNotReportedAsABadCredential(t *testing.T) {
	verifier := strings.Repeat("c", 50)
	newStore := func() *memStore {
		store := newMemStore()
		store.clients["c1"] = OAuthClient{ClientID: "c1", TokenEndpointAuthMethod: "client_secret_post", ClientSecretHash: hashSecret("secret")}
		store.codes[hashSecret("code")] = memCode{clientID: "c1", profileID: "p1", redirectURI: "https://a.example.test/cb", expires: time.Now().Add(time.Minute)}
		_ = store.IssueOAuthTokens(t.Context(), "c1", "p1", ScopeLearnRead, hashSecret(mcpTokenPrefix+"access"), hashSecret("refresh"), time.Now().Add(time.Hour), time.Now().Add(time.Hour))
		return store
	}
	failing := &flakyProfiles{err: errors.New("db timeout")}
	healthy := &flakyProfiles{p: &identitykit.Profile{ID: "p1", AccountStatus: "active"}}
	tokenForm := url.Values{
		"grant_type": {"authorization_code"}, "client_id": {"c1"}, "client_secret": {"secret"},
		"code": {"code"}, "redirect_uri": {"https://a.example.test/cb"}, "code_verifier": {verifier},
	}.Encode()

	for _, tc := range []struct {
		name string
		h    *Handler
		path string
		body string
	}{
		{"bearer request, profile lookup", New(Deps{Store: newStore(), Profiles: failing}), "/api/mcp", `{}`},
		{"code grant, profile lookup", New(Deps{Store: newStore(), Profiles: failing}), "/api/oauth/token", tokenForm},
		{"token request, client lookup", New(Deps{Store: failingClientStore{newStore()}, Profiles: healthy}), "/api/oauth/token", tokenForm},
	} {
		t.Run(tc.name, func(t *testing.T) {
			mux := http.NewServeMux()
			tc.h.Register(mux)
			req := httptest.NewRequest(http.MethodPost, tc.path, strings.NewReader(tc.body))
			if tc.path == "/api/mcp" {
				req.Header.Set("Authorization", "Bearer "+mcpTokenPrefix+"access")
			} else {
				req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
			}
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)
			if rec.Code != http.StatusServiceUnavailable {
				t.Fatalf("status = %d %s, want 503", rec.Code, rec.Body.String())
			}
		})
	}
}

type failingRevokeStore struct{ *memStore }

func (failingRevokeStore) RevokeConnectedApp(context.Context, string, string) (bool, error) {
	return false, errors.New("db timeout")
}

func (failingRevokeStore) RevokeByRefresh(context.Context, string, string) error {
	return errors.New("db timeout")
}

type failingLookupStore struct{ *memStore }

func (failingLookupStore) LookupAccessToken(context.Context, string) (*TokenGrant, error) {
	return nil, errors.New("db timeout")
}

// A client that reads 200 forgets the token, so it must not hear it for one
// that still works.
func TestAFailedRevocationIsReported(t *testing.T) {
	newStore := func() *memStore {
		store := newMemStore()
		store.clients["c1"] = OAuthClient{ClientID: "c1", TokenEndpointAuthMethod: "none"}
		_ = store.IssueOAuthTokens(t.Context(), "c1", "p1", ScopeLearnRead, hashSecret("access"), hashSecret("refresh"), time.Now().Add(time.Hour), time.Now().Add(time.Hour))
		return store
	}
	for _, tc := range []struct {
		name  string
		store mcpStore
		form  url.Values
		want  int
	}{
		{"access token", failingRevokeStore{newStore()}, url.Values{"token": {"access"}}, http.StatusServiceUnavailable},
		{"refresh token", failingRevokeStore{newStore()}, url.Values{"token": {"refresh"}}, http.StatusServiceUnavailable},
		{"refresh token with client", failingRevokeStore{newStore()}, url.Values{"token": {"refresh"}, "client_id": {"c1"}}, http.StatusServiceUnavailable},
		{"token lookup", failingLookupStore{newStore()}, url.Values{"token": {"access"}}, http.StatusServiceUnavailable},
		{"client lookup", failingClientStore{newStore()}, url.Values{"token": {"access"}, "client_id": {"c1"}}, http.StatusServiceUnavailable},
		{"unknown token", failingRevokeStore{newStore()}, url.Values{"token": {"unknown"}}, http.StatusOK},
		{"working store", newStore(), url.Values{"token": {"access"}}, http.StatusOK},
	} {
		t.Run(tc.name, func(t *testing.T) {
			mux := http.NewServeMux()
			New(Deps{Store: tc.store}).Register(mux)
			req := httptest.NewRequest(http.MethodPost, "/api/oauth/revoke", strings.NewReader(tc.form.Encode()))
			req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)
			if rec.Code != tc.want {
				t.Fatalf("status = %d %s, want %d", rec.Code, rec.Body.String(), tc.want)
			}
		})
	}
}

type failingServerStore struct{ *memStore }

func (failingServerStore) GetExternalServer(context.Context, string, string) (*externalServerWithSecret, error) {
	return nil, errors.New("db timeout")
}

func TestPlaygroundDoesNotCallAServerMissingWhenItCouldNotBeRead(t *testing.T) {
	mux := http.NewServeMux()
	New(Deps{Store: failingServerStore{newMemStore()}, Auth: fakeAuth{p: &identitykit.Profile{ID: "p1"}}}).Register(mux)
	for path, body := range map[string]string{
		"/api/mcp/playground/call":     `{"source":"s1","tool":"t"}`,
		"/api/mcp/playground/resource": `{"source":"s1","uri":"x://y"}`,
		"/api/mcp/playground/prompt":   `{"source":"s1","prompt":"n"}`,
	} {
		req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusServiceUnavailable {
			t.Fatalf("%s status = %d %s, want 503", path, rec.Code, rec.Body.String())
		}
	}
}
