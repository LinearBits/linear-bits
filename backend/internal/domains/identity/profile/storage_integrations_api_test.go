package profile

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
)

func TestStorageProviderCatalog(t *testing.T) {
	t.Setenv("API_PUBLIC_URL", "")
	t.Setenv("SECRETS_ENCRYPTION_KEY", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=")
	catalog := StorageProviderCatalog()
	if len(catalog) != 4 {
		t.Fatalf("provider count = %d, want 4", len(catalog))
	}
	want := []string{"google_drive", "onedrive", "dropbox", "s3"}
	for index, provider := range catalog {
		if provider.ID != want[index] {
			t.Fatalf("provider[%d] = %q, want %q", index, provider.ID, want[index])
		}
		if provider.ID == "s3" && !provider.Available {
			t.Fatal("S3 provider must be available when secret encryption is configured")
		}
	}
}

func TestStorageProviderCatalogDisablesConnectionsWithoutSecretEncryption(t *testing.T) {
	t.Setenv("SECRETS_ENCRYPTION_KEY", "")
	for _, provider := range StorageProviderCatalog() {
		if provider.Available {
			t.Fatalf("provider %q available without secret encryption", provider.ID)
		}
	}
}

func TestStorageAuthorizationURLUsesStateAndPKCE(t *testing.T) {
	config := storageOAuthProviderConfig{
		ClientID:     "client-id",
		AuthorizeURL: "https://provider.example/authorize",
		RedirectURL:  "https://api.example/storage/callback",
		Scopes:       []string{"files.write", "offline_access"},
		ExtraAuth:    map[string]string{"prompt": "consent"},
	}
	authorizationURL := storageAuthorizationURL(config, "state-value", "verifier-value")
	parsed, err := url.Parse(authorizationURL)
	if err != nil {
		t.Fatal(err)
	}
	query := parsed.Query()
	if query.Get("state") != "state-value" || query.Get("code_challenge_method") != "S256" {
		t.Fatalf("OAuth query missing state/PKCE: %s", parsed.RawQuery)
	}
	if query.Get("code_challenge") != pkceChallenge("verifier-value") {
		t.Fatal("OAuth PKCE challenge mismatch")
	}
	if query.Get("scope") != "files.write offline_access" || query.Get("prompt") != "consent" {
		t.Fatalf("OAuth scopes/extras mismatch: %s", parsed.RawQuery)
	}
}

func TestNormalizeS3StorageConfigRejectsUnsafeShape(t *testing.T) {
	t.Setenv("STORAGE_ALLOW_INSECURE_S3", "false")
	for _, endpoint := range []string{
		"http://storage.example",
		"https://user:pass@storage.example",
		"https://storage.example/path",
		"https://storage.example?secret=value",
	} {
		if _, err := normalizeS3StorageConfig(s3StorageConfig{Endpoint: endpoint, Region: "auto", Bucket: "test-bucket"}); err == nil {
			t.Fatalf("endpoint %q unexpectedly accepted", endpoint)
		}
	}
	if _, err := normalizeS3StorageConfig(s3StorageConfig{
		Endpoint: "https://storage.example",
		Region:   "auto",
		Bucket:   "test-bucket",
		Prefix:   "../../metadata",
	}); err == nil {
		t.Fatal("traversal prefix unexpectedly accepted")
	}
}

func TestS3ConnectionTestUsesSignedPutAndCleanup(t *testing.T) {
	t.Setenv("STORAGE_ALLOW_INSECURE_S3", "true")
	t.Setenv("STORAGE_ALLOW_PRIVATE_S3", "true")
	var mu sync.Mutex
	methods := make([]string, 0, 2)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.Header.Get("Authorization"), "AWS4-HMAC-SHA256 Credential=access-key/") {
			t.Errorf("missing SigV4 authorization: %q", r.Header.Get("Authorization"))
		}
		if r.Header.Get("x-amz-content-sha256") == "" || r.Header.Get("x-amz-date") == "" {
			t.Error("missing signed S3 headers")
		}
		if !strings.HasPrefix(r.URL.Path, "/test-bucket/exports/.linearbits/connection-test-") {
			t.Errorf("unexpected object path %q", r.URL.Path)
		}
		if r.Method == http.MethodPut {
			body, _ := io.ReadAll(r.Body)
			if string(body) != "LinearBits storage connection test" {
				t.Errorf("unexpected upload body %q", body)
			}
		}
		mu.Lock()
		methods = append(methods, r.Method)
		mu.Unlock()
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()

	config, err := normalizeS3StorageConfig(s3StorageConfig{
		Endpoint: server.URL,
		Region:   "us-east-1",
		Bucket:   "test-bucket",
		Prefix:   "exports",
	})
	if err != nil {
		t.Fatal(err)
	}
	err = testS3Connection(context.Background(), config, s3CredentialPayload{
		AccessKeyID: "access-key", SecretAccessKey: "test-secret-key",
	})
	if err != nil {
		t.Fatal(err)
	}
	mu.Lock()
	defer mu.Unlock()
	if strings.Join(methods, ",") != "PUT,DELETE" {
		t.Fatalf("methods = %v, want PUT then DELETE", methods)
	}
}

func TestS3ConnectionTestBlocksPrivateEndpointByDefault(t *testing.T) {
	t.Setenv("STORAGE_ALLOW_INSECURE_S3", "false")
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()

	config, err := normalizeS3StorageConfig(s3StorageConfig{
		Endpoint: server.URL,
		Region:   "us-east-1",
		Bucket:   "test-bucket",
	})
	if err != nil {
		t.Fatal(err)
	}
	err = testS3Connection(context.Background(), config, s3CredentialPayload{
		AccessKeyID: "access-key", SecretAccessKey: "test-secret-key",
	})
	if err == nil {
		t.Fatal("private endpoint unexpectedly reached")
	}
}

type busyStorageStore struct {
	callbackStorageStore
	deleteErr error
}

func (s *busyStorageStore) DeleteStorageIntegrationSecure(context.Context, string, string) error {
	return s.deleteErr
}

// Another reconnect, refresh, or delete holding the provider lease is a race the
// client can retry, not a server fault to log as a 500.
func TestDeleteStorageIntegrationReportsABusyLeaseAsConflict(t *testing.T) {
	for _, err := range []error{ErrStorageUploadConflict, errStorageCredentialChanged} {
		store := &busyStorageStore{
			callbackStorageStore: callbackStorageStore{integrationStore: &integrationStore{credentials: map[string]aikit.AIProviderCredential{}}},
			deleteErr:            err,
		}
		response := serveIntegrationRequest(t, &Handler{repo: store, auth: integrationAuth{}}, http.MethodDelete, "/api/profiles/me/integrations/storage/s3", "")
		if response.Code != http.StatusConflict {
			t.Fatalf("err=%v status=%d body=%s, want 409", err, response.Code, response.Body.String())
		}
	}
}

// Learn members read "files created by Linear Job" and found linear-job
// objects in their storage after a test.
func TestStorageCopyCarriesNoRetiredBrand(t *testing.T) {
	name, err := connectionTestFilename()
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(name, "linearbits-connection-test-") {
		t.Fatalf("probe file = %q", name)
	}
	for _, provider := range storageProviderDefinitions {
		if strings.Contains(strings.ToLower(provider.Description), "linear job") {
			t.Fatalf("%s description still says Linear Job: %q", provider.ID, provider.Description)
		}
	}
}
