package profile

import (
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type unauthenticatedIntegrationAuth struct{}

func (unauthenticatedIntegrationAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return nil, http.StatusUnauthorized, "unauthorized"
}

type impersonatingIntegrationAuth struct{}

func (impersonatingIntegrationAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: "22222222-2222-4222-8222-222222222222"}, 0, ""
}

func (impersonatingIntegrationAuth) IsImpersonating(context.Context) bool { return true }

type ownerIntegrationAuth struct{ id string }

func (a ownerIntegrationAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: a.id}, 0, ""
}

func TestSignS3RequestMatchesAWSSigV4LifecycleVector(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "https://examplebucket.s3.amazonaws.com/?lifecycle", nil)
	request.Host = "examplebucket.s3.amazonaws.com"
	now, err := time.Parse(time.RFC3339, "2013-05-24T00:00:00Z")
	if err != nil {
		t.Fatal(err)
	}
	signS3Request(request, nil, s3CredentialPayload{
		AccessKeyID:     "AKIAIOSFODNN7EXAMPLE",
		SecretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
	}, "us-east-1", now)

	want := "AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=fea454ca298b7da1c68078a5d1bdbfbbe0d65c699e0f91ac7a200a0136783543"
	if got := request.Header.Get("Authorization"); got != want {
		t.Fatalf("authorization = %q, want %q", got, want)
	}
}

func TestForbiddenStorageIPRejectsNonPublicRanges(t *testing.T) {
	tests := []struct {
		address   string
		forbidden bool
	}{
		{address: "127.0.0.1", forbidden: true},
		{address: "10.0.0.1", forbidden: true},
		{address: "100.64.0.1", forbidden: true},
		{address: "169.254.169.254", forbidden: true},
		{address: "192.0.2.10", forbidden: true},
		{address: "198.18.0.1", forbidden: true},
		{address: "203.0.113.10", forbidden: true},
		{address: "::1", forbidden: true},
		{address: "fd00::1", forbidden: true},
		{address: "64:ff9b::a9fe:a9fe", forbidden: true},
		{address: "64:ff9b:1::a9fe:a9fe", forbidden: true},
		{address: "2002:a9fe:a9fe::", forbidden: true},
		{address: "2001:db8::1", forbidden: true},
		{address: "8.8.8.8", forbidden: false},
		{address: "2606:4700:4700::1111", forbidden: false},
	}
	for _, test := range tests {
		t.Run(test.address, func(t *testing.T) {
			if got := forbiddenStorageIP(net.ParseIP(test.address)); got != test.forbidden {
				t.Fatalf("forbiddenStorageIP(%s) = %v, want %v", test.address, got, test.forbidden)
			}
		})
	}
}

func TestProductionStorageRuntimeIgnoresUnsafeFlags(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("GO_ENV", "")
	t.Setenv("ENVIRONMENT", "")
	t.Setenv("RAILWAY_ENVIRONMENT_ID", "")
	t.Setenv("STORAGE_ALLOW_INSECURE_S3", "true")
	t.Setenv("STORAGE_ALLOW_PRIVATE_S3", "true")
	if allowInsecureStorageEndpoints() || allowPrivateStorageEndpoints() {
		t.Fatal("production runtime honored unsafe S3 endpoint flags")
	}
}

func TestGrantedStorageScopesRejectsMissingRequiredScope(t *testing.T) {
	credential := oauthCredentialPayload{Scope: "files.content.write account_info.read"}
	if _, err := grantedStorageScopes(credential, []string{"files.content.write", "offline_access"}); err == nil {
		t.Fatal("missing required OAuth scope was accepted")
	}

	granted, err := grantedStorageScopes(credential, []string{"FILES.CONTENT.WRITE"})
	if err != nil || strings.Join(granted, " ") != credential.Scope {
		t.Fatalf("granted=%v err=%v", granted, err)
	}
}

func TestRefreshStorageOAuthTokenRotatesRefreshTokenAndRetainsScope(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if err := r.ParseForm(); err != nil {
			t.Error(err)
		}
		if r.Form.Get("grant_type") != "refresh_token" || r.Form.Get("refresh_token") != "old-refresh" {
			t.Errorf("unexpected refresh form: %s", r.Form.Encode())
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"access_token":"new-access","refresh_token":"new-refresh","token_type":"Bearer","expires_in":1800}`))
	}))
	defer server.Close()

	refreshed, err := refreshStorageOAuthToken(context.Background(), storageOAuthProviderConfig{
		ClientID: "client", ClientSecret: "secret", TokenURL: server.URL,
	}, oauthCredentialPayload{RefreshToken: "old-refresh", Scope: "files.write"})
	if err != nil {
		t.Fatal(err)
	}
	if refreshed.AccessToken != "new-access" || refreshed.RefreshToken != "new-refresh" || refreshed.Scope != "files.write" {
		t.Fatalf("unexpected refreshed credential: %#v", refreshed)
	}
}

type callbackStorageStore struct {
	*integrationStore
	state        storageOAuthState
	consumeCalls int
}

func (s *callbackStorageStore) ListStorageIntegrations(context.Context, string) ([]StorageIntegrationStatus, error) {
	return nil, nil
}

func (s *callbackStorageStore) GetStorageIntegration(context.Context, string, string) (storedStorageIntegration, bool, error) {
	return storedStorageIntegration{}, false, nil
}

func (s *callbackStorageStore) ReplaceStorageOAuthIntegration(context.Context, string, storedStorageIntegration, bool) (oauthCredentialPayload, bool, error) {
	return oauthCredentialPayload{}, false, nil
}

func (s *callbackStorageStore) RefreshStorageOAuthCredential(context.Context, string, string, bool) (storedStorageIntegration, oauthCredentialPayload, error) {
	return storedStorageIntegration{}, oauthCredentialPayload{}, nil
}

func (s *callbackStorageStore) SaveActiveStorageIntegration(context.Context, string, string) error {
	return nil
}

func (s *callbackStorageStore) SaveStorageOAuthState(context.Context, []byte, storageOAuthState) error {
	return nil
}

func (s *callbackStorageStore) ConsumeStorageOAuthState(_ context.Context, _ []byte, _ string, profileID string) (storageOAuthState, bool, error) {
	if s.state.ProfileID != profileID {
		return storageOAuthState{}, false, nil
	}
	s.consumeCalls++
	if s.consumeCalls > 1 {
		return storageOAuthState{}, false, nil
	}
	return s.state, true, nil
}

func TestStorageOAuthCallbackBindsSessionAndConsumesStateOnce(t *testing.T) {
	t.Setenv("API_PUBLIC_URL", "https://api.example.com")
	t.Setenv("APP_URL", "https://app.example.com")
	t.Setenv("COOKIE_CROSS_SITE", "false")
	t.Setenv("GOOGLE_DRIVE_CLIENT_ID", "client")
	t.Setenv("GOOGLE_DRIVE_CLIENT_SECRET", "secret")
	stateValue := strings.Repeat("a", 43)
	store := &callbackStorageStore{
		integrationStore: &integrationStore{credentials: map[string]aikit.AIProviderCredential{}},
		state:            storageOAuthState{ProfileID: "22222222-2222-4222-8222-222222222222", Provider: "google_drive"},
	}
	handler := newIntegrationHandler(store.integrationStore)
	handler.repo = store
	target := "/api/integrations/storage/google_drive/oauth/callback?state=" + url.QueryEscape(stateValue) + "&code=authorization-code"

	// Wrong signed-in user must not consume the victim's single-use state.
	wrongUser := serveIntegrationRequest(t, handler, http.MethodGet, target, "")
	if want := "https://app.example.com/profile?storageProvider=google_drive&storageStatus=invalid_state#integrations"; wrongUser.Code != http.StatusSeeOther || wrongUser.Header().Get("Location") != want {
		t.Fatalf("wrong user callback status=%d location=%q, want %q", wrongUser.Code, wrongUser.Header().Get("Location"), want)
	}
	if store.consumeCalls != 0 {
		t.Fatalf("wrong user consumed victim OAuth state: consumeCalls=%d", store.consumeCalls)
	}

	// Unauthenticated caller must be rejected before touching OAuth state.
	unauthHandler := &Handler{repo: store, auth: unauthenticatedIntegrationAuth{}}
	unauth := serveIntegrationRequest(t, unauthHandler, http.MethodGet, target, "")
	if want := "https://app.example.com/profile?storageProvider=google_drive&storageStatus=invalid_session#integrations"; unauth.Code != http.StatusSeeOther || unauth.Header().Get("Location") != want {
		t.Fatalf("unauth callback status=%d location=%q, want %q", unauth.Code, unauth.Header().Get("Location"), want)
	}
	if store.consumeCalls != 0 {
		t.Fatalf("unauth caller consumed victim OAuth state: consumeCalls=%d", store.consumeCalls)
	}

	// Impersonating caller must be rejected before touching OAuth state.
	impHandler := &Handler{repo: store, auth: impersonatingIntegrationAuth{}}
	impResp := serveIntegrationRequest(t, impHandler, http.MethodGet, target, "")
	if want := "https://app.example.com/profile?storageProvider=google_drive&storageStatus=invalid_session#integrations"; impResp.Code != http.StatusSeeOther || impResp.Header().Get("Location") != want {
		t.Fatalf("impersonating callback status=%d location=%q, want %q", impResp.Code, impResp.Header().Get("Location"), want)
	}
	if store.consumeCalls != 0 {
		t.Fatalf("impersonating caller consumed victim OAuth state: consumeCalls=%d", store.consumeCalls)
	}

	// Victim's own session consumes the state once; replay fails.
	ownerHandler := &Handler{repo: store, auth: ownerIntegrationAuth{id: store.state.ProfileID}}
	first := serveIntegrationRequest(t, ownerHandler, http.MethodGet, target, "")
	if first.Code != http.StatusSeeOther || !strings.Contains(first.Header().Get("Location"), "storageStatus=denied") && !strings.Contains(first.Header().Get("Location"), "storageStatus=server_error") {
		if first.Code != http.StatusSeeOther || store.consumeCalls != 1 {
			t.Fatalf("owner callback status=%d location=%q consumeCalls=%d", first.Code, first.Header().Get("Location"), store.consumeCalls)
		}
	}
	second := serveIntegrationRequest(t, ownerHandler, http.MethodGet, target, "")
	if second.Code != http.StatusSeeOther || !strings.Contains(second.Header().Get("Location"), "storageStatus=invalid_state") {
		t.Fatalf("replay status=%d location=%q", second.Code, second.Header().Get("Location"))
	}
}

func TestIsMetadataIPBlocksCloudMetadataAndLinkLocal(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		ip   string
		want bool
	}{
		{"169.254.169.254", true},
		{"169.254.170.2", true},
		{"fe80::1", true},
		{"fd00:ec2::254", true},
		{"10.0.0.5", false},
		{"127.0.0.1", false},
		{"8.8.8.8", false},
	} {
		if got := isMetadataIP(net.ParseIP(tc.ip)); got != tc.want {
			t.Errorf("isMetadataIP(%s) = %v, want %v", tc.ip, got, tc.want)
		}
	}
	client := newSafeS3HTTPClient("169.254.169.254", true)
	req, err := http.NewRequestWithContext(t.Context(), http.MethodGet, "http://169.254.169.254/latest/meta-data/", nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := client.Do(req); err == nil || !strings.Contains(err.Error(), "blocked address") {
		t.Fatalf("expected IMDS dial blocked even with allowPrivate=true, got %v", err)
	}
}
