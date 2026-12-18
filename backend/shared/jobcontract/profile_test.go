package jobcontract

import (
	"context"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/shared/llm"
)

type testProfileAIStore struct {
	staff     bool
	disabled  []string
	active    AIProviderCredential
	hasActive bool
	saved     map[string]AIProviderCredential
	routes    map[string]AIFeatureRoute
	legacyKey string
}

func (s *testProfileAIStore) GetPlatformAISettings(context.Context) (PlatformAISettings, error) {
	return PlatformAISettings{DisabledProviders: s.disabled}, nil
}

func (s *testProfileAIStore) IsAIPlatformEligible(context.Context, string) (bool, error) {
	return s.staff, nil
}

func (s *testProfileAIStore) GetActiveAIProviderForProfile(context.Context, string) (AIProviderCredential, bool, error) {
	return s.active, s.hasActive, nil
}

func (s *testProfileAIStore) ListAIProviderIntegrations(context.Context, string) ([]AIProviderIntegrationStatus, error) {
	out := make([]AIProviderIntegrationStatus, 0, len(s.saved))
	for prov, cred := range s.saved {
		out = append(out, AIProviderIntegrationStatus{
			Provider:   prov,
			Configured: strings.TrimSpace(cred.APIKey) != "",
			Active:     s.hasActive && s.active.Provider == prov,
			Model:      cred.Model,
		})
	}
	return out, nil
}

func (s *testProfileAIStore) GetAIFeatureRoutesForProfile(context.Context, string) (map[string]AIFeatureRoute, error) {
	return s.routes, nil
}

func (s *testProfileAIStore) GetAIProviderForProfile(_ context.Context, _ string, provider string) (AIProviderCredential, bool, error) {
	cred, ok := s.saved[provider]
	return cred, ok, nil
}

func (s *testProfileAIStore) GetOpenAIKeyForProfile(context.Context, string) (string, bool, error) {
	return s.legacyKey, s.legacyKey != "", nil
}

func TestResolveAIFeatureClientBlocksDisabledPlatformFallback(t *testing.T) {
	platform := llm.NewClientWithKey("sk-platform")
	store := &testProfileAIStore{
		staff:    true,
		disabled: []string{"openai"},
	}
	client, err := ResolveAIFeatureClient(context.Background(), store, platform, "staff-id", FeatureResume, ModeUser)
	if err != nil {
		t.Fatalf("unexpected err: %v", err)
	}
	if client != nil {
		t.Fatalf("expected nil when fallback provider %q is disabled, got %#v", platform.Provider(), client)
	}
}

func TestResolveAIFeatureClientStaffFallsBackToBYOKWhenPlatformDisabled(t *testing.T) {
	platform := llm.NewClientWithKey("sk-platform")
	store := &testProfileAIStore{
		staff:    true,
		disabled: []string{"openai"},
		saved: map[string]AIProviderCredential{
			"anthropic": {Provider: "anthropic", APIKey: "sk-ant-staff", Model: "claude-sonnet-4-6"},
		},
	}
	client, err := ResolveAIFeatureClient(context.Background(), store, platform, "staff-id", FeatureResume, ModeUser)
	if err != nil || client == nil {
		t.Fatalf("expected staff BYOK client when platform provider is disabled, got client=%v err=%v", client, err)
	}
	if !client.IsPersonal() || client.Provider() != "anthropic" || client.Model() != "claude-sonnet-4-6" {
		t.Fatalf("unexpected resolved client: provider=%q model=%q personal=%v", client.Provider(), client.Model(), client.IsPersonal())
	}
}
