package aikit

import (
	"context"
	"errors"
	"testing"

	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

// resolverStore is every lookup the resolver can ask a persistent profiles
// store, so the platform branch is decided by the staff question alone.
type resolverStore struct {
	staff            bool
	staffErr         error
	staffAsks        int
	active           AIProviderCredential
	activeFound      bool
	legacyKey        string
	fallbackSetting  bool
	disabledProvider []string
}

func (s *resolverStore) GetAIFeatureRoutesForProfile(context.Context, string) (map[string]AIFeatureRoute, error) {
	return map[string]AIFeatureRoute{}, nil
}

func (s *resolverStore) GetAIProviderForProfile(context.Context, string, string) (AIProviderCredential, bool, error) {
	return AIProviderCredential{}, false, nil
}

func (s *resolverStore) GetActiveAIProviderForProfile(context.Context, string) (AIProviderCredential, bool, error) {
	return s.active, s.activeFound, nil
}

func (s *resolverStore) ListAIProviderIntegrations(context.Context, string) ([]AIProviderIntegrationStatus, error) {
	if s.activeFound {
		return []AIProviderIntegrationStatus{{Provider: s.active.Provider, Configured: true, Active: true}}, nil
	}
	return nil, nil
}

func (s *resolverStore) GetOpenAIKeyForProfile(context.Context, string) (string, bool, error) {
	return s.legacyKey, s.legacyKey != "", nil
}

func (s *resolverStore) GetPlatformAISettings(context.Context) (PlatformAISettings, error) {
	return PlatformAISettings{PlatformFallbackEnabled: s.fallbackSetting, DisabledProviders: s.disabledProvider}, nil
}

func (s *resolverStore) IsAIPlatformEligible(context.Context, string) (bool, error) {
	s.staffAsks++
	return s.staff, s.staffErr
}

func TestResolveAIFeatureClientReservesPlatformForStaff(t *testing.T) {
	platform := resumeopenai.NewClientWithKey("platform-key")
	for _, mode := range []string{ModeUser, ModeBackground} {
		t.Run(mode, func(t *testing.T) {
			store := &resolverStore{staff: true}
			client, err := ResolveAIFeatureClient(context.Background(), store, platform, "staff-id", FeatureResume, mode)
			if err != nil || client != platform {
				t.Fatalf("staff: client=%v err=%v, want the platform client", client, err)
			}
			if store.staffAsks != 1 {
				t.Fatalf("staff question asked %d times, want 1", store.staffAsks)
			}
		})
	}
}

func TestResolveAIFeatureClientMemberWithoutKeyGetsNothing(t *testing.T) {
	platform := resumeopenai.NewClientWithKey("platform-key")
	for _, mode := range []string{ModeUser, ModeBackground} {
		for _, fallbackSetting := range []bool{false, true} {
			store := &resolverStore{fallbackSetting: fallbackSetting}
			client, err := ResolveAIFeatureClient(context.Background(), store, platform, "member-id", FeatureResume, mode)
			if err != nil || client != nil {
				t.Fatalf("member mode=%s platform_fallback_enabled=%v: client=%v err=%v, want nil",
					mode, fallbackSetting, client, err)
			}
		}
	}
}

func TestResolveAIFeatureClientMemberUsesOwnKey(t *testing.T) {
	platform := resumeopenai.NewClientWithKey("platform-key")
	store := &resolverStore{
		active:      AIProviderCredential{Provider: "anthropic", APIKey: "member-key", Model: "claude-sonnet-4-6"},
		activeFound: true,
	}
	client, err := ResolveAIFeatureClient(context.Background(), store, platform, "member-id", FeatureResume, ModeUser)
	if err != nil || client == nil || client == platform {
		t.Fatalf("member with key: client=%v err=%v, want their own client", client, err)
	}
	if !client.IsPersonal() || client.Provider() != "anthropic" || client.Model() != "claude-sonnet-4-6" {
		t.Fatalf("member client = %s/%s personal=%v", client.Provider(), client.Model(), client.IsPersonal())
	}
	if store.staffAsks != 0 {
		t.Fatalf("a member with a key should never reach the platform branch (asks=%d)", store.staffAsks)
	}

	legacy := &resolverStore{legacyKey: "legacy-key"}
	client, err = ResolveAIFeatureClient(context.Background(), legacy, platform, "member-id", FeatureResume, ModeBackground)
	if err != nil || client == nil || !client.IsPersonal() || client.Provider() != "openai" {
		t.Fatalf("member with legacy key: client=%v err=%v", client, err)
	}
}

func TestResolveAIFeatureClientStaffKeyStillWins(t *testing.T) {
	platform := resumeopenai.NewClientWithKey("platform-key")
	store := &resolverStore{
		staff:       true,
		active:      AIProviderCredential{Provider: "openai", APIKey: "own-key", Model: "gpt-4o"},
		activeFound: true,
	}
	client, err := ResolveAIFeatureClient(context.Background(), store, platform, "staff-id", FeatureResume, ModeUser)
	if err != nil || client == nil || client == platform || !client.IsPersonal() {
		t.Fatalf("staff with own key: client=%v err=%v, want the personal client first", client, err)
	}
}

func TestResolveAIFeatureClientStaffLookupFailureIsAnError(t *testing.T) {
	platform := resumeopenai.NewClientWithKey("platform-key")
	store := &resolverStore{staff: true, staffErr: errors.New("db down")}
	client, err := ResolveAIFeatureClient(context.Background(), store, platform, "staff-id", FeatureResume, ModeUser)
	if err == nil || client != nil {
		t.Fatalf("eligibility error: client=%v err=%v, want an error and no platform client", client, err)
	}
}

func TestResolveAIFeatureClientWithoutPlatformKeyIsNil(t *testing.T) {
	store := &resolverStore{staff: true}
	client, err := ResolveAIFeatureClient(context.Background(), store, nil, "staff-id", FeatureResume, ModeUser)
	if err != nil || client != nil {
		t.Fatalf("no platform key: client=%v err=%v", client, err)
	}
	if store.staffAsks != 0 {
		t.Fatalf("staff lookup ran without a platform key (asks=%d)", store.staffAsks)
	}
}

// A store that cannot answer the staff question gets no platform key, in
// either mode: nobody vouched for the profile.
func TestResolveAIFeatureClientWithoutEligibilityStoreIsNil(t *testing.T) {
	platform := resumeopenai.NewClientWithKey("platform-key")
	for _, mode := range []string{ModeUser, ModeBackground} {
		client, err := ResolveAIFeatureClient(context.Background(), nil, platform, "id", FeatureResume, mode)
		if err != nil || client != nil {
			t.Fatalf("%s nil store: client=%v err=%v", mode, client, err)
		}
	}
}

type multiProviderResolverStore struct {
	resolverStore
	routes    map[string]AIFeatureRoute
	providers map[string]AIProviderCredential
}

func (s *multiProviderResolverStore) GetAIFeatureRoutesForProfile(context.Context, string) (map[string]AIFeatureRoute, error) {
	return s.routes, nil
}

func (s *multiProviderResolverStore) GetAIProviderForProfile(_ context.Context, _ string, provider string) (AIProviderCredential, bool, error) {
	cred, ok := s.providers[provider]
	return cred, ok, nil
}

func (s *multiProviderResolverStore) ListAIProviderIntegrations(context.Context, string) ([]AIProviderIntegrationStatus, error) {
	out := make([]AIProviderIntegrationStatus, 0, len(s.providers))
	for provider, cred := range s.providers {
		out = append(out, AIProviderIntegrationStatus{
			Provider:   provider,
			Configured: cred.APIKey != "",
			Model:      cred.Model,
		})
	}
	return out, nil
}

func TestResolveAIFeatureClientUsesAnyConfiguredProviderForMember(t *testing.T) {
	platform := resumeopenai.NewClientWithKey("platform-key")
	store := &multiProviderResolverStore{
		routes: map[string]AIFeatureRoute{
			FeatureWriting: {Provider: "gemini", Model: "gemini-3.5-flash"},
		},
		providers: map[string]AIProviderCredential{
			"gemini": {Provider: "gemini", APIKey: "gem-key", Model: "gemini-3.5-flash"},
		},
	}
	client, err := ResolveAIFeatureClient(context.Background(), store, platform, "member-id", FeatureResume, ModeUser)
	if err != nil || client == nil || !client.IsPersonal() || client.Provider() != "gemini" {
		t.Fatalf("fallback to other route provider: client=%v err=%v", client, err)
	}

	// Even with no active provider and no feature route, any configured provider is used for members.
	store.routes = map[string]AIFeatureRoute{}
	client, err = ResolveAIFeatureClient(context.Background(), store, platform, "member-id", FeatureResume, ModeBackground)
	if err != nil || client == nil || !client.IsPersonal() || client.Provider() != "gemini" {
		t.Fatalf("fallback to saved provider: client=%v err=%v", client, err)
	}
}

type failingPlatformSettingsStore struct {
	resolverStore
	settingsErr error
}

func (s *failingPlatformSettingsStore) GetPlatformAISettings(context.Context) (PlatformAISettings, error) {
	return PlatformAISettings{}, s.settingsErr
}

func TestResolveAIFeatureClientPropagatesPlatformSettingsError(t *testing.T) {
	platform := resumeopenai.NewClientWithKey("platform-key")
	store := &failingPlatformSettingsStore{
		resolverStore: resolverStore{staff: true},
		settingsErr:   errors.New("db unavailable"),
	}
	if _, err := ResolveAIFeatureClient(context.Background(), store, platform, "staff-id", FeatureResume, ModeUser); err == nil {
		t.Fatal("expected GetPlatformAISettings error to fail closed instead of succeeding")
	}
}

type disabledProviderPlatformStore struct {
	resolverStore
	disabled []string
}

func (s *disabledProviderPlatformStore) GetPlatformAISettings(context.Context) (PlatformAISettings, error) {
	return PlatformAISettings{DisabledProviders: s.disabled}, nil
}

func TestResolveAIFeatureClientBlocksDisabledFallbackProvider(t *testing.T) {
	platform := resumeopenai.NewClientWithKey("platform-key")
	store := &disabledProviderPlatformStore{
		resolverStore: resolverStore{staff: true},
		disabled:      []string{"openai"},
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
	platform := resumeopenai.NewClientWithKey("platform-key")
	store := &multiProviderResolverStore{
		resolverStore: resolverStore{
			staff:            true,
			disabledProvider: []string{"openai"},
		},
		providers: map[string]AIProviderCredential{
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
