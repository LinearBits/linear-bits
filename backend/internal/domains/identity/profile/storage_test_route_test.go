package profile

import (
	"context"
	"errors"
	"net/http"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
)

type storageTestRouteStore struct {
	*integrationStore
	integration storedStorageIntegration
	refreshErr  error
}

func (s *storageTestRouteStore) ListStorageIntegrations(context.Context, string) ([]StorageIntegrationStatus, error) {
	return nil, nil
}

func (s *storageTestRouteStore) GetStorageIntegration(context.Context, string, string) (storedStorageIntegration, bool, error) {
	return s.integration, true, nil
}

func (s *storageTestRouteStore) ReplaceStorageOAuthIntegration(context.Context, string, storedStorageIntegration, bool) (oauthCredentialPayload, bool, error) {
	return oauthCredentialPayload{}, false, nil
}

func (s *storageTestRouteStore) RefreshStorageOAuthCredential(context.Context, string, string, bool) (storedStorageIntegration, oauthCredentialPayload, error) {
	return storedStorageIntegration{}, oauthCredentialPayload{}, s.refreshErr
}

func (s *storageTestRouteStore) SaveActiveStorageIntegration(context.Context, string, string) error {
	return nil
}

func (s *storageTestRouteStore) SaveStorageOAuthState(context.Context, []byte, storageOAuthState) error {
	return nil
}

func (s *storageTestRouteStore) ConsumeStorageOAuthState(context.Context, []byte, string, string) (storageOAuthState, bool, error) {
	return storageOAuthState{}, false, nil
}

func TestStorageConnectionTestClassifiesRefreshFailures(t *testing.T) {
	t.Setenv("SECRETS_ENCRYPTION_KEY", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=")
	t.Setenv("API_PUBLIC_URL", "https://api.example.com")
	t.Setenv("APP_URL", "https://app.example.com")
	t.Setenv("COOKIE_CROSS_SITE", "false")
	t.Setenv("APP_URL", "https://app.example.com")
	t.Setenv("GOOGLE_DRIVE_CLIENT_ID", "client")
	t.Setenv("GOOGLE_DRIVE_CLIENT_SECRET", "secret")
	profileID := "11111111-1111-4111-8111-111111111111"
	expires := time.Now().UTC().Add(-time.Minute)
	encrypted, err := encryptJSONSecret(oauthCredentialPayload{
		AccessToken: "expired-access", RefreshToken: "refresh", ExpiresAt: expires,
	}, storageCredentialScope(profileID, "google_drive"))
	if err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		name   string
		err    error
		status int
	}{
		{name: "deadline", err: context.DeadlineExceeded, status: http.StatusGatewayTimeout},
		{name: "provider unavailable", err: ErrStorageProviderUnavailable, status: http.StatusServiceUnavailable},
		{name: "authorization", err: ErrStorageAuthorizationRequired, status: http.StatusUnprocessableEntity},
		{name: "unexpected", err: errors.New("database failed"), status: http.StatusInternalServerError},
	} {
		t.Run(test.name, func(t *testing.T) {
			store := &storageTestRouteStore{
				integrationStore: &integrationStore{credentials: map[string]aikit.AIProviderCredential{}},
				integration: storedStorageIntegration{
					Provider: "google_drive", AuthKind: "oauth", CredentialsEnc: encrypted, TokenExpiresAt: &expires,
				},
				refreshErr: test.err,
			}
			handler := newIntegrationHandler(store.integrationStore)
			handler.repo = store
			response := serveIntegrationRequest(t, handler, http.MethodPost, "/api/profiles/me/integrations/storage/google_drive/test", "")
			if response.Code != test.status {
				t.Fatalf("status=%d want=%d body=%s", response.Code, test.status, response.Body.String())
			}
		})
	}
}
