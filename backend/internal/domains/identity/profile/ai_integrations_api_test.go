package profile

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

type integrationAuth struct{ role string }

func (a integrationAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", AdminRole: a.role}, 0, ""
}

type integrationStore struct {
	statuses         []aikit.AIProviderIntegrationStatus
	credentials      map[string]aikit.AIProviderCredential
	routes           map[string]aikit.AIFeatureRoute
	platformSettings aikit.PlatformAISettings
	setProvider      string
	setKey           string
	setModel         string
	setActivate      bool
	deletedProvider  string
	activeProvider   string
}

func (s *integrationStore) GetAIFeatureRoutesForProfile(context.Context, string) (map[string]aikit.AIFeatureRoute, error) {
	if s.routes == nil {
		return map[string]aikit.AIFeatureRoute{}, nil
	}
	return s.routes, nil
}

func (s *integrationStore) SaveAIFeatureRoutesForProfile(ctx context.Context, profileID string, routes map[string]aikit.AIFeatureRoute) error {
	if s.routes == nil {
		s.routes = make(map[string]aikit.AIFeatureRoute)
	}
	for k, v := range routes {
		if v.Provider == "" || v.Provider == "default" {
			delete(s.routes, k)
		} else {
			s.routes[k] = v
		}
	}
	return nil
}

func (s *integrationStore) GetPlatformAISettings(context.Context) (aikit.PlatformAISettings, error) {
	return s.platformSettings, nil
}

func (s *integrationStore) UpdateProfile(context.Context, string, *string, *string) (*identitykit.Profile, error) {
	return nil, nil
}
func (s *integrationStore) ProfilesByIDs(context.Context, []string) ([]identitykit.Profile, error) {
	return nil, nil
}
func (s *integrationStore) ProfileByID(context.Context, string) (*identitykit.Profile, error) {
	return nil, nil
}
func (s *integrationStore) GetProfileSettings(context.Context, string) (json.RawMessage, error) {
	return json.RawMessage(`{}`), nil
}
func (s *integrationStore) SaveProfileSettings(context.Context, string, json.RawMessage) error {
	return nil
}
func (s *integrationStore) OpenAIKeyStatus(context.Context, string) (OpenAIKeyIntegrationStatus, error) {
	return OpenAIKeyIntegrationStatus{}, nil
}
func (s *integrationStore) ListAIProviderIntegrations(context.Context, string) ([]aikit.AIProviderIntegrationStatus, error) {
	return append([]aikit.AIProviderIntegrationStatus(nil), s.statuses...), nil
}
func (s *integrationStore) GetAIProviderForProfile(_ context.Context, _ string, provider string) (aikit.AIProviderCredential, bool, error) {
	credential, ok := s.credentials[provider]
	return credential, ok, nil
}
func (s *integrationStore) SaveAIProviderForProfile(_ context.Context, _ string, provider, key, model string, activate bool) error {
	s.setProvider, s.setKey, s.setModel, s.setActivate = provider, key, model, activate
	s.credentials[provider] = aikit.AIProviderCredential{Provider: provider, APIKey: key, Model: model}
	if activate {
		for i := range s.statuses {
			s.statuses[i].Active = false
		}
	}
	for i := range s.statuses {
		if s.statuses[i].Provider == provider {
			s.statuses[i].Configured = true
			s.statuses[i].Hint = "7890"
			s.statuses[i].Model = model
			s.statuses[i].Active = s.statuses[i].Active || activate
			return nil
		}
	}
	s.statuses = append(s.statuses, aikit.AIProviderIntegrationStatus{
		Provider: provider, Configured: true, Hint: "7890", Model: model, Active: activate,
	})
	return nil
}
func (s *integrationStore) UpdateAIProviderModelForProfile(_ context.Context, _ string, provider, model, checkedAPIKey string) error {
	credential, configured := s.credentials[provider]
	if !configured {
		return errAIProviderNotConfigured
	}
	if credential.APIKey != checkedAPIKey {
		return errAIProviderChanged
	}
	s.setProvider, s.setModel = provider, model
	credential.Model = model
	s.credentials[provider] = credential
	for index := range s.statuses {
		if s.statuses[index].Provider == provider {
			s.statuses[index].Model = model
		}
	}
	return nil
}
func (s *integrationStore) SaveActiveAIProviderForProfile(_ context.Context, _ string, provider string) error {
	s.activeProvider = provider
	for i := range s.statuses {
		s.statuses[i].Active = s.statuses[i].Provider == provider
	}
	return nil
}
func (s *integrationStore) DeleteAIProviderForProfile(_ context.Context, _ string, provider string) error {
	s.deletedProvider = provider
	delete(s.credentials, provider)
	remaining := make([]aikit.AIProviderIntegrationStatus, 0, len(s.statuses))
	for _, status := range s.statuses {
		if status.Provider != provider {
			remaining = append(remaining, status)
		}
	}
	s.statuses = remaining
	return nil
}

func newIntegrationHandler(store *integrationStore) *Handler {
	return &Handler{
		repo:  store,
		auth:  integrationAuth{},
		flags: featureflags.StaticGate{featureflags.AICoach: true, featureflags.AICoachCustomers: true},
		aiWriteAccess: func(context.Context, *identitykit.Profile, bool, bool) (int, string) {
			return 0, ""
		},
		validateAIProvider: func(context.Context, string, string, string, string) error {
			return nil
		},
	}
}

func TestAIProviderWritesRequirePlanButRemovalStaysOpen(t *testing.T) {
	store := &integrationStore{credentials: map[string]aikit.AIProviderCredential{
		"openai": {Provider: "openai", APIKey: "saved", Model: "gpt-4o"},
	}}
	handler := newIntegrationHandler(store)
	handler.aiWriteAccess = func(context.Context, *identitykit.Profile, bool, bool) (int, string) {
		return http.StatusPaymentRequired, "upgrade required"
	}
	for _, tc := range []struct{ method, path, body string }{
		{http.MethodPut, "/api/profiles/me/integrations/ai/anthropic", `{"apiKey":"sk-ant-test-only-123456","model":"claude-sonnet-4-6"}`},
		{http.MethodPatch, "/api/profiles/me/integrations/ai/openai", `{"model":"gpt-4o"}`},
		{http.MethodPost, "/api/profiles/me/integrations/ai/openai/verify", ""},
		{http.MethodPatch, "/api/profiles/me/integrations/ai/runtime", `{"provider":"openai"}`},
	} {
		response := serveIntegrationRequest(t, handler, tc.method, tc.path, tc.body)
		if response.Code != http.StatusPaymentRequired {
			t.Errorf("%s %s status = %d, want 402", tc.method, tc.path, response.Code)
		}
	}
	if store.setProvider != "" || store.activeProvider != "" {
		t.Fatal("plan gate allowed a provider write")
	}
	response := serveIntegrationRequest(t, handler, http.MethodDelete, "/api/profiles/me/integrations/ai/openai", "")
	if response.Code != http.StatusOK || store.deletedProvider != "openai" {
		t.Fatalf("key removal status = %d, removed = %q", response.Code, store.deletedProvider)
	}
}

func serveIntegrationRequest(t *testing.T, handler *Handler, method, target, body string) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	handler.Register(mux)
	request := httptest.NewRequest(method, target, strings.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	mux.ServeHTTP(response, request)
	return response
}

func TestProfileIntegrationsV2NeverReturnsSecrets(t *testing.T) {
	store := &integrationStore{
		credentials: map[string]aikit.AIProviderCredential{},
		statuses: []aikit.AIProviderIntegrationStatus{{
			Provider: "anthropic", Configured: true, Hint: "7890", Model: "claude-sonnet-4-6", Active: true,
		}},
	}
	response := serveIntegrationRequest(t, newIntegrationHandler(store), http.MethodGet, "/api/profiles/me/integrations", "")
	if response.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	if strings.Contains(response.Body.String(), "apiKey") || strings.Contains(response.Body.String(), "secret") {
		t.Fatalf("response exposed a secret field: %s", response.Body.String())
	}
	var payload profileIntegrationsV2Response
	if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if payload.SchemaVersion != 2 || payload.AI.ActiveProvider != "anthropic" {
		t.Fatalf("unexpected payload: %#v", payload)
	}
	if len(payload.AI.Providers) != len(aikit.AIProviderCatalog()) {
		t.Fatalf("providers=%d want %d", len(payload.AI.Providers), len(aikit.AIProviderCatalog()))
	}
}

func TestAIProviderPutVerifiesBeforeReplacing(t *testing.T) {
	store := &integrationStore{credentials: map[string]aikit.AIProviderCredential{}}
	handler := newIntegrationHandler(store)
	var verifiedProvider, verifiedKey, verifiedModel string
	handler.validateAIProvider = func(_ context.Context, provider, key, model, _ string) error {
		verifiedProvider, verifiedKey, verifiedModel = provider, key, model
		return nil
	}
	response := serveIntegrationRequest(t, handler, http.MethodPut, "/api/profiles/me/integrations/ai/anthropic", `{"apiKey":"sk-ant-1234567890","model":"claude-sonnet-4-6","activate":true}`)
	if response.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	if verifiedProvider != "anthropic" || verifiedKey != "sk-ant-1234567890" || verifiedModel != "claude-sonnet-4-6" {
		t.Fatalf("unexpected verification: %q %q %q", verifiedProvider, verifiedKey, verifiedModel)
	}
	if store.setProvider != verifiedProvider || store.setKey != verifiedKey || !store.setActivate {
		t.Fatalf("credential was not persisted after verification")
	}
	if strings.Contains(response.Body.String(), verifiedKey) {
		t.Fatal("response exposed API key")
	}
}

func TestAIProviderConnectionAvailableToJobsCustomers(t *testing.T) {
	store := &integrationStore{credentials: map[string]aikit.AIProviderCredential{}}
	handler := newIntegrationHandler(store)
	handler.flags = featureflags.StaticGate{featureflags.Jobs: true, featureflags.JobsCustomers: true}
	response := serveIntegrationRequest(t, handler, http.MethodPut, "/api/profiles/me/integrations/ai/anthropic", `{"apiKey":"sk-ant-1234567890","model":"claude-sonnet-4-6","activate":true}`)
	if response.Code != http.StatusOK || store.setProvider != "anthropic" {
		t.Fatalf("Jobs customer could not connect provider: status=%d body=%s", response.Code, response.Body.String())
	}
	handler.flags = featureflags.StaticGate{featureflags.AICoachCustomers: false, featureflags.JobsCustomers: false}
	blocked := serveIntegrationRequest(t, handler, http.MethodPatch, "/api/profiles/me/integrations/ai/runtime", `{"provider":"anthropic"}`)
	if blocked.Code != http.StatusServiceUnavailable {
		t.Fatalf("closed AI surfaces accepted provider change: %d", blocked.Code)
	}
}

func TestAIProviderRuntimeCanReturnToPlatformWithoutDeletingKeys(t *testing.T) {
	store := &integrationStore{
		credentials: map[string]aikit.AIProviderCredential{"anthropic": {Provider: "anthropic", APIKey: "saved", Model: "claude-sonnet-4-6"}},
		statuses:    []aikit.AIProviderIntegrationStatus{{Provider: "anthropic", Configured: true, Model: "claude-sonnet-4-6", Active: true}},
	}
	response := serveIntegrationRequest(t, newIntegrationHandler(store), http.MethodPatch, "/api/profiles/me/integrations/ai/runtime", `{"provider":"platform"}`)
	if response.Code != http.StatusOK || store.activeProvider != "platform" || len(store.credentials) != 1 {
		t.Fatalf("platform switch failed: status=%d body=%s", response.Code, response.Body.String())
	}
}

func TestFirstSavedAIKeyKeepsPlatformSelectedUntilActivated(t *testing.T) {
	store := &integrationStore{credentials: map[string]aikit.AIProviderCredential{}}
	handler := newIntegrationHandler(store)
	connected := serveIntegrationRequest(t, handler, http.MethodPut, "/api/profiles/me/integrations/ai/anthropic", `{"apiKey":"sk-ant-1234567890","model":"claude-sonnet-4-6"}`)
	if connected.Code != http.StatusOK || store.setActivate {
		t.Fatalf("first key changed runtime: status=%d activate=%v", connected.Code, store.setActivate)
	}
	var before profileIntegrationsV2Response
	if err := json.Unmarshal(connected.Body.Bytes(), &before); err != nil {
		t.Fatal(err)
	}
	if before.AI.ActiveProvider != "" || !before.AI.Providers[0].Configured || before.AI.Providers[0].Active {
		t.Fatalf("first key should be saved but inactive: %+v", before.AI)
	}
	selected := serveIntegrationRequest(t, handler, http.MethodPatch, "/api/profiles/me/integrations/ai/runtime", `{"provider":"anthropic"}`)
	if selected.Code != http.StatusOK || store.activeProvider != "anthropic" {
		t.Fatalf("could not select saved key: status=%d body=%s", selected.Code, selected.Body.String())
	}
	var after profileIntegrationsV2Response
	if err := json.Unmarshal(selected.Body.Bytes(), &after); err != nil {
		t.Fatal(err)
	}
	if after.AI.ActiveProvider != "anthropic" || !after.AI.Providers[0].Active {
		t.Fatalf("saved key was not activated: %+v", after.AI)
	}
}

func TestRemovingActiveAIKeyDoesNotSelectAnotherSavedProvider(t *testing.T) {
	store := &integrationStore{
		credentials: map[string]aikit.AIProviderCredential{
			"openai":    {Provider: "openai", APIKey: "saved-openai", Model: "gpt-4o"},
			"anthropic": {Provider: "anthropic", APIKey: "saved-anthropic", Model: "claude-sonnet-4-6"},
		},
		statuses: []aikit.AIProviderIntegrationStatus{
			{Provider: "openai", Configured: true, Model: "gpt-4o", Active: false},
			{Provider: "anthropic", Configured: true, Model: "claude-sonnet-4-6", Active: true},
		},
	}
	response := serveIntegrationRequest(t, newIntegrationHandler(store), http.MethodDelete, "/api/profiles/me/integrations/ai/anthropic", "")
	if response.Code != http.StatusOK || store.deletedProvider != "anthropic" {
		t.Fatalf("delete failed: status=%d body=%s", response.Code, response.Body.String())
	}
	var payload profileIntegrationsV2Response
	if err := json.Unmarshal(response.Body.Bytes(), &payload); err != nil {
		t.Fatal(err)
	}
	if payload.AI.ActiveProvider != "" || !payload.AI.Providers[1].Configured || payload.AI.Providers[1].Active {
		t.Fatalf("another saved provider was silently selected: %+v", payload.AI)
	}
}

func TestAIProviderPutPreservesExistingCredentialWhenVerificationFails(t *testing.T) {
	store := &integrationStore{credentials: map[string]aikit.AIProviderCredential{}}
	handler := newIntegrationHandler(store)
	handler.validateAIProvider = func(context.Context, string, string, string, string) error {
		return errors.New("provider rejected credentials")
	}
	response := serveIntegrationRequest(t, handler, http.MethodPut, "/api/profiles/me/integrations/ai/openai", `{"apiKey":"sk-1234567890123456","model":"gpt-4o"}`)
	if response.Code != http.StatusUnprocessableEntity {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	if store.setProvider != "" {
		t.Fatal("failed verification replaced the stored credential")
	}
}

func TestAIProviderModelPatchUsesStoredCredentialForVerification(t *testing.T) {
	store := &integrationStore{
		credentials: map[string]aikit.AIProviderCredential{
			"openai": {Provider: "openai", APIKey: "sk-existing-123456", Model: "gpt-4o"},
		},
		statuses: []aikit.AIProviderIntegrationStatus{{Provider: "openai", Configured: true, Model: "gpt-4o", Active: true}},
	}
	handler := newIntegrationHandler(store)
	var verifiedKey, verifiedModel string
	handler.validateAIProvider = func(_ context.Context, _, key, model, _ string) error {
		verifiedKey, verifiedModel = key, model
		return nil
	}
	response := serveIntegrationRequest(t, handler, http.MethodPatch, "/api/profiles/me/integrations/ai/openai", `{"model":"gpt-4.1"}`)
	if response.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	if verifiedKey != "sk-existing-123456" || verifiedModel != "gpt-4.1" || store.setModel != "gpt-4.1" {
		t.Fatalf("model update was not verified with the saved key")
	}
}

func TestAIProviderModelPatchRejectsAKeyReplacedDuringVerification(t *testing.T) {
	store := &integrationStore{
		credentials: map[string]aikit.AIProviderCredential{
			"openai": {Provider: "openai", APIKey: "sk-original-123456", Model: "gpt-4o"},
		},
		statuses: []aikit.AIProviderIntegrationStatus{{Provider: "openai", Configured: true, Model: "gpt-4o", Active: true}},
	}
	handler := newIntegrationHandler(store)
	handler.validateAIProvider = func(_ context.Context, provider, key, model, _ string) error {
		if provider != "openai" || key != "sk-original-123456" || model != "gpt-4.1" {
			t.Fatal("model validation used the wrong credential")
		}
		store.credentials[provider] = aikit.AIProviderCredential{Provider: provider, APIKey: "sk-replaced-123456", Model: "gpt-4o"}
		return nil
	}
	response := serveIntegrationRequest(t, handler, http.MethodPatch, "/api/profiles/me/integrations/ai/openai", `{"model":"gpt-4.1"}`)
	if response.Code != http.StatusConflict || store.setModel != "" {
		t.Fatalf("model update should conflict after key replacement: status=%d body=%s", response.Code, response.Body.String())
	}
	if got := store.credentials["openai"]; got.APIKey != "sk-replaced-123456" || got.Model != "gpt-4o" {
		t.Fatal("replacement key or its model was changed")
	}
}

func TestVerifySavedAIProviderUsesStoredCredentialWithoutChangingIt(t *testing.T) {
	store := &integrationStore{
		credentials: map[string]aikit.AIProviderCredential{
			"gemini": {Provider: "gemini", APIKey: "test-saved-secret", Model: "gemini-test"},
		},
		statuses: []aikit.AIProviderIntegrationStatus{{Provider: "gemini", Configured: true, Model: "gemini-test", Active: false}},
	}
	handler := newIntegrationHandler(store)
	var verifiedProvider, verifiedKey, verifiedModel string
	handler.validateAIProvider = func(_ context.Context, provider, key, model, _ string) error {
		verifiedProvider, verifiedKey, verifiedModel = provider, key, model
		return nil
	}
	path := "/api/profiles/me/integrations/ai/gemini/verify"
	response := serveIntegrationRequest(t, handler, http.MethodPost, path, "")
	if response.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	if verifiedProvider != "gemini" || verifiedKey != "test-saved-secret" || verifiedModel != "gemini-test" {
		t.Fatal("saved provider credential was not used for verification")
	}
	if strings.Contains(response.Body.String(), "test-saved-secret") || store.setProvider != "" || store.setModel != "" || store.activeProvider != "" {
		t.Fatal("verification exposed the secret or changed the saved connection")
	}
	store.credentials = map[string]aikit.AIProviderCredential{}
	if response := serveIntegrationRequest(t, handler, http.MethodPost, path, ""); response.Code != http.StatusConflict {
		t.Fatalf("missing key status=%d want 409", response.Code)
	}
	store.credentials["gemini"] = aikit.AIProviderCredential{Provider: "gemini", APIKey: "test-saved-secret", Model: "gemini-test"}
	handler.validateAIProvider = func(context.Context, string, string, string, string) error {
		return errors.New("provider rejected credentials")
	}
	if response := serveIntegrationRequest(t, handler, http.MethodPost, path, ""); response.Code != http.StatusUnprocessableEntity || strings.Contains(response.Body.String(), "test-saved-secret") {
		t.Fatalf("rejected key status=%d or secret leaked", response.Code)
	}
}

func TestVerifySavedAIProviderRejectsAConnectionChangedDuringTheCheck(t *testing.T) {
	for _, change := range []struct {
		name  string
		key   string
		model string
	}{
		{name: "key replaced", key: "replacement-secret", model: "gemini-test"},
		{name: "model updated", key: "original-secret", model: "gemini-new"},
	} {
		t.Run(change.name, func(t *testing.T) {
			store := &integrationStore{credentials: map[string]aikit.AIProviderCredential{
				"gemini": {Provider: "gemini", APIKey: "original-secret", Model: "gemini-test"},
			}}
			handler := newIntegrationHandler(store)
			handler.validateAIProvider = func(_ context.Context, provider, key, model, _ string) error {
				if provider != "gemini" || key != "original-secret" || model != "gemini-test" {
					t.Fatal("verification used the wrong connection")
				}
				store.credentials[provider] = aikit.AIProviderCredential{Provider: provider, APIKey: change.key, Model: change.model}
				return nil
			}
			response := serveIntegrationRequest(t, handler, http.MethodPost, "/api/profiles/me/integrations/ai/gemini/verify", "")
			if response.Code != http.StatusConflict || strings.Contains(response.Body.String(), "original-secret") || strings.Contains(response.Body.String(), "replacement-secret") {
				t.Fatalf("stale verification status=%d body=%s", response.Code, response.Body.String())
			}
		})
	}
}

type runtimeErrStore struct {
	*integrationStore
	err error
}

func (s runtimeErrStore) SaveActiveAIProviderForProfile(context.Context, string, string) error {
	return s.err
}

func TestAIRuntimeMapsStoreErrors(t *testing.T) {
	for _, tc := range []struct {
		name string
		err  error
		want int
	}{
		{"not configured", fmt.Errorf("wrapped: %w", errAIProviderNotConfigured), http.StatusUnprocessableEntity},
		{"database fault", errors.New("connection reset"), http.StatusInternalServerError},
	} {
		t.Run(tc.name, func(t *testing.T) {
			handler := &Handler{repo: runtimeErrStore{integrationStore: &integrationStore{credentials: map[string]aikit.AIProviderCredential{}}, err: tc.err}, auth: integrationAuth{}, flags: featureflags.StaticGate{featureflags.AICoach: true, featureflags.AICoachCustomers: true}, aiWriteAccess: func(context.Context, *identitykit.Profile, bool, bool) (int, string) { return 0, "" }}
			mux := http.NewServeMux()
			handler.Register(mux)
			req := httptest.NewRequest(http.MethodPatch, "/api/profiles/me/integrations/ai/runtime", strings.NewReader(`{"provider":"openai"}`))
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)
			if rec.Code != tc.want {
				t.Fatalf("status=%d want %d body=%s", rec.Code, tc.want, rec.Body.String())
			}
		})
	}
}

func TestIntegrationBodyOverCapAnswers413(t *testing.T) {
	handler := newIntegrationHandler(&integrationStore{credentials: map[string]aikit.AIProviderCredential{}})
	mux := http.NewServeMux()
	handler.Register(mux)
	body := `{"provider":"` + strings.Repeat("a", maxIntegrationBodyBytes) + `"}`
	req := httptest.NewRequest(http.MethodPatch, "/api/profiles/me/integrations/ai/runtime", strings.NewReader(body))
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status=%d want 413 body=%s", rec.Code, rec.Body.String())
	}
}

func TestSaveActiveAIProviderForProfileLocksProfileRow(t *testing.T) {
	raw, err := os.ReadFile("ai_integrations.go")
	if err != nil {
		t.Fatal(err)
	}
	src := string(raw)
	start := strings.Index(src, "func (r *Repository) SaveActiveAIProviderForProfile")
	if start < 0 {
		t.Fatal("SaveActiveAIProviderForProfile not found")
	}
	end := strings.Index(src[start:], "func (r *Repository) UpdateAIProviderModelForProfile")
	if end < 0 {
		t.Fatal("SaveActiveAIProviderForProfile terminator not found")
	}
	fn := src[start : start+end]
	if !strings.Contains(fn, "lockProfileForAIIntegration(ctx, tx, uid)") {
		t.Fatal("SaveActiveAIProviderForProfile must serialize per-profile updates via lockProfileForAIIntegration")
	}
}

func TestEmptyStoredAIModelUsesPersonalProviderDefault(t *testing.T) {
	t.Setenv("OPENAI_MODEL", "platform-only-model")
	for _, provider := range aikit.AIProviderCatalog() {
		if got := resolveStoredAIModel(provider.ID, ""); got != provider.DefaultModel {
			t.Errorf("provider %s default = %q, want %q", provider.ID, got, provider.DefaultModel)
		}
		baseURL := provider.DefaultBaseURL
		if provider.ID == "custom" {
			baseURL = "https://1.1.1.1/v1"
		}
		client, err := resumeopenai.NewClientForProviderWithConfig(resumeopenai.ProviderConfig{
			Provider:   provider.ID,
			APIKey:     "test-key",
			BaseURL:    baseURL,
			AllowLocal: provider.Category == "local",
		})
		if err != nil || client.Model() != provider.DefaultModel {
			t.Errorf("provider %s runtime default = %q, error = %v", provider.ID, client.Model(), err)
		}
	}
	if got := resolveStoredAIModel("openai", "my-model"); got != "my-model" {
		t.Fatalf("stored model was replaced: %q", got)
	}
}

func TestAIFeatureRoutesAndDisabledProviders(t *testing.T) {
	store := &integrationStore{
		platformSettings: aikit.PlatformAISettings{
			DisabledProviders: []string{"xai"},
		},
		statuses: []aikit.AIProviderIntegrationStatus{
			{Provider: "openai", Configured: true, Active: true, Model: "gpt-4o"},
			{Provider: "anthropic", Configured: true, Model: "claude-sonnet-4-6"},
		},
	}
	h := NewHandler(store, integrationAuth{role: "owner"})

	// Catalog returns disabledProviders
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/api/integrations/catalog", nil)
	h.handleIntegrationCatalog(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("catalog code: %d", rec.Code)
	}
	var catalogResp struct {
		DisabledProviders []string `json:"disabledProviders"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &catalogResp)
	if len(catalogResp.DisabledProviders) != 1 || catalogResp.DisabledProviders[0] != "xai" {
		t.Fatalf("expected xai disabled in catalog, got %v", catalogResp.DisabledProviders)
	}

	// Connecting disabled provider is forbidden
	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/api/profiles/me/integrations/ai/xai", strings.NewReader(`{"apiKey":"xai-test","model":"grok-4"}`))
	req.SetPathValue("provider", "xai")
	h.handleAIProviderIntegration(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("connecting disabled provider status: %d, want 403", rec.Code)
	}

	// Setting valid feature routes succeeds
	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/api/profiles/me/integrations/ai/routes", strings.NewReader(`{"routes":{"resume":{"provider":"anthropic","model":"claude-sonnet-4-6"}}}`))
	h.handleAIFeatureRoutes(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("set routes status: %d, want 200", rec.Code)
	}
	if store.routes["resume"].Provider != "anthropic" {
		t.Fatalf("expected resume route anthropic, got %v", store.routes["resume"])
	}

	// Setting disabled provider in route is rejected
	rec = httptest.NewRecorder()
	req = httptest.NewRequest(http.MethodPut, "/api/profiles/me/integrations/ai/routes", strings.NewReader(`{"routes":{"resume":{"provider":"xai","model":"grok-4"}}}`))
	h.handleAIFeatureRoutes(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("route to disabled provider status: %d, want 403", rec.Code)
	}
}

func TestNormalizeAPIKeyInputAndCreateKeyURLs(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{`  "sk-proj-abc123"  `, "sk-proj-abc123"},
		{` 'sk-ant-xyz789' `, "sk-ant-xyz789"},
		{"Bearer sk-or-v1-1234", "sk-or-v1-1234"},
		{"bearer   AIzaSy1234  ", "AIzaSy1234"},
	}
	for _, tc := range cases {
		if got := normalizeAPIKeyInput(tc.in); got != tc.want {
			t.Errorf("normalizeAPIKeyInput(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
	for _, def := range aikit.AIProviderCatalog() {
		if def.RequiresKey && !strings.HasPrefix(def.CreateKeyURL, "https://") {
			t.Errorf("provider %s has invalid CreateKeyURL %q", def.ID, def.CreateKeyURL)
		}
	}
}
