package learning

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

type LearningAIProfileStore interface {
	GetOpenAIKeyForProfile(context.Context, string) (string, bool, error)
}

type learningAIActiveProviderStore interface {
	GetActiveAIProviderForProfile(
		context.Context,
		string,
	) (aikit.AIProviderCredential, bool, error)
}

type learningAIProviderListStore interface {
	ListAIProviderIntegrations(context.Context, string) ([]aikit.AIProviderIntegrationStatus, error)
}

type learningAIProviderLookupStore interface {
	GetAIFeatureRoutesForProfile(context.Context, string) (map[string]aikit.AIFeatureRoute, error)
	GetAIProviderForProfile(context.Context, string, string) (aikit.AIProviderCredential, bool, error)
}

type learningAIPlatformSettingsStore interface {
	GetPlatformAISettings(context.Context) (aikit.PlatformAISettings, error)
}

type learningAIPlatformEligibilityStore interface {
	IsAIPlatformEligible(context.Context, string) (bool, error)
}

func learningCredentialUsable(cred aikit.AIProviderCredential) bool {
	if strings.TrimSpace(cred.APIKey) != "" {
		return true
	}
	return resumeopenai.IsKeyOptionalProvider(cred.Provider)
}

func learningClientFromCredential(cred aikit.AIProviderCredential, model string) (*resumeopenai.Client, error) {
	if strings.TrimSpace(model) == "" {
		model = cred.Model
	}
	return resumeopenai.NewClientForProviderWithConfig(resumeopenai.ProviderConfig{
		Provider:   cred.Provider,
		APIKey:     cred.APIKey,
		Model:      model,
		BaseURL:    cred.BaseURL,
		AllowLocal: resumeopenai.LocalEndpointsAllowed(),
	})
}

type configuredLearningAIProvider struct {
	profiles           LearningAIProfileStore
	fallback           *resumeopenai.Client
	fallbacks          []*resumeopenai.Client
	mcp                LearningAIMCPBridge
	platformSettingsMu sync.Mutex
	platformSettingsAt time.Time
	platformDisabled   []string
}

// AIProviderStatus exposes non-secret information about which LLM powers AI Coach.
type AIProviderStatus struct {
	Configured bool   `json:"configured"`
	Provider   string `json:"provider,omitempty"`
	Model      string `json:"model,omitempty"`
	Source     string `json:"source"` // "feature_route" | "active_byok" | "byok_fallback" | "legacy_openai" | "platform" | "none"
	BYOK       bool   `json:"byok"`
}

const platformAISettingsCacheTTL = 5 * time.Second

func (p *configuredLearningAIProvider) disabledProviders(ctx context.Context) ([]string, error) {
	settingsStore, ok := p.profiles.(learningAIPlatformSettingsStore)
	if !ok {
		return nil, nil
	}
	now := time.Now()
	p.platformSettingsMu.Lock()
	if !p.platformSettingsAt.IsZero() && now.Sub(p.platformSettingsAt) < platformAISettingsCacheTTL {
		cached := p.platformDisabled
		p.platformSettingsMu.Unlock()
		return cached, nil
	}
	p.platformSettingsMu.Unlock()

	settings, err := settingsStore.GetPlatformAISettings(ctx)
	if err != nil {
		return nil, err
	}
	p.platformSettingsMu.Lock()
	p.platformDisabled = settings.DisabledProviders
	p.platformSettingsAt = now
	p.platformSettingsMu.Unlock()
	return settings.DisabledProviders, nil
}

type boundLearningAIProvider struct {
	client *resumeopenai.Client
	mcp    LearningAIMCPBridge
}

func newConfiguredLearningAIProvider(
	profiles LearningAIProfileStore,
	fallback *resumeopenai.Client,
) *configuredLearningAIProvider {
	return &configuredLearningAIProvider{profiles: profiles, fallback: fallback}
}

func newConfiguredLearningAIProviderWithMCP(
	profiles LearningAIProfileStore,
	fallback *resumeopenai.Client,
	mcpBridge LearningAIMCPBridge,
) *configuredLearningAIProvider {
	return &configuredLearningAIProvider{profiles: profiles, fallback: fallback, mcp: mcpBridge}
}

func (p *configuredLearningAIProvider) ResolveClient(
	ctx context.Context,
	ownerID string,
) (*resumeopenai.Client, bool, error) {
	client, status, err := p.resolveWithStatus(ctx, ownerID)
	return client, status.BYOK, err
}

func (p *configuredLearningAIProvider) ResolveProviderStatus(
	ctx context.Context,
	ownerID string,
) (AIProviderStatus, error) {
	_, status, err := p.resolveWithStatus(ctx, ownerID)
	return status, err
}

func (p *configuredLearningAIProvider) platformCandidates() []*resumeopenai.Client {
	if len(p.fallbacks) > 0 {
		return p.fallbacks
	}
	if p.fallback != nil {
		return []*resumeopenai.Client{p.fallback}
	}
	return nil
}

func (p *configuredLearningAIProvider) resolve(
	ctx context.Context,
	ownerID string,
) (*resumeopenai.Client, bool, error) {
	client, status, err := p.resolveWithStatus(ctx, ownerID)
	return client, status.BYOK, err
}

func (p *configuredLearningAIProvider) resolveWithStatus(
	ctx context.Context,
	ownerID string,
) (*resumeopenai.Client, AIProviderStatus, error) {
	none := AIProviderStatus{Configured: false, Source: "none"}
	var disabledProviders []string
	if p.profiles != nil {
		var err error
		disabledProviders, err = p.disabledProviders(ctx)
		if err != nil {
			return nil, none, err
		}
	}
	isDisabled := func(prov string) bool {
		prov = strings.ToLower(strings.TrimSpace(prov))
		for _, d := range disabledProviders {
			if strings.ToLower(strings.TrimSpace(d)) == prov {
				return true
			}
		}
		return false
	}
	firstEnabledPlatform := func() *resumeopenai.Client {
		for _, cand := range p.platformCandidates() {
			if cand != nil && cand.Enabled() && !isDisabled(cand.Provider()) {
				return cand
			}
		}
		return nil
	}
	statusFor := func(client *resumeopenai.Client, source string, byok bool) AIProviderStatus {
		if client == nil {
			return none
		}
		return AIProviderStatus{
			Configured: true,
			Provider:   client.Provider(),
			Model:      client.Model(),
			Source:     source,
			BYOK:       byok,
		}
	}

	if p.profiles != nil {
		// 1. Dedicated "coach" per-feature route override takes top priority.
		type cachedCred struct {
			cred       aikit.AIProviderCredential
			configured bool
			err        error
		}
		credCache := map[string]cachedCred{}
		var (
			routes     map[string]aikit.AIFeatureRoute
			routesRead bool
		)
		lookup, hasLookup := p.profiles.(learningAIProviderLookupStore)
		getProvider := func(provider string) (aikit.AIProviderCredential, bool, error) {
			if hit, exists := credCache[provider]; exists {
				return hit.cred, hit.configured, hit.err
			}
			cred, configured, err := lookup.GetAIProviderForProfile(ctx, ownerID, provider)
			credCache[provider] = cachedCred{cred: cred, configured: configured, err: err}
			return cred, configured, err
		}
		if hasLookup {
			if r, err := lookup.GetAIFeatureRoutesForProfile(ctx, ownerID); err == nil {
				routes = r
				routesRead = true
				if route, exists := routes[aikit.FeatureCoach]; exists && route.Provider != "" && route.Provider != "default" && !isDisabled(route.Provider) {
					cred, configured, err := getProvider(route.Provider)
					if err == nil && configured && learningCredentialUsable(cred) {
						model := strings.TrimSpace(route.Model)
						if model == "" {
							model = cred.Model
						}
						client, err := learningClientFromCredential(cred, model)
						return client, statusFor(client, "feature_route", true), err
					}
				}
			}
		}

		// 2. Active default BYOK provider.
		skipLegacyKey := false
		var savedProviders []aikit.AIProviderIntegrationStatus
		if providers, ok := p.profiles.(learningAIActiveProviderStore); ok {
			credential, configured, err := providers.GetActiveAIProviderForProfile(ctx, ownerID)
			if err != nil {
				return nil, none, err
			}
			if configured && learningCredentialUsable(credential) && !isDisabled(credential.Provider) {
				client, err := learningClientFromCredential(credential, credential.Model)
				return client, statusFor(client, "active_byok", true), err
			}
			if listStore, ok := p.profiles.(learningAIProviderListStore); ok {
				integrations, err := listStore.ListAIProviderIntegrations(ctx, ownerID)
				if err != nil {
					return nil, none, err
				}
				savedProviders = integrations
				skipLegacyKey = len(integrations) > 0
			}
		}

		platformCand := firstEnabledPlatform()
		staffPlatformPreferred := false
		if platformCand != nil && len(savedProviders) > 0 {
			if eligibility, ok := p.profiles.(learningAIPlatformEligibilityStore); ok {
				if staff, err := eligibility.IsAIPlatformEligible(ctx, ownerID); err == nil && staff {
					staffPlatformPreferred = true
				}
			} else {
				// Preserve test stubs where no eligibility store is present and a saved provider intentionally skips to platform.
				staffPlatformPreferred = true
			}
		}

		// 3. Fallback to other feature routes or any configured BYOK provider.
		if !staffPlatformPreferred && hasLookup {
			if !routesRead {
				if r, err := lookup.GetAIFeatureRoutesForProfile(ctx, ownerID); err == nil {
					routes = r
				}
			}
			for _, feature := range []string{aikit.FeatureWriting, aikit.FeatureResume, aikit.FeatureApply} {
				route, exists := routes[feature]
				if !exists || route.Provider == "" || route.Provider == "default" || isDisabled(route.Provider) {
					continue
				}
				cred, configured, err := getProvider(route.Provider)
				if err == nil && configured && learningCredentialUsable(cred) {
					model := strings.TrimSpace(route.Model)
					if model == "" {
						model = cred.Model
					}
					client, err := learningClientFromCredential(cred, model)
					return client, statusFor(client, "byok_fallback", true), err
				}
			}
			for _, entry := range savedProviders {
				if !entry.Configured || isDisabled(entry.Provider) {
					continue
				}
				cred, configured, err := getProvider(entry.Provider)
				if err == nil && configured && learningCredentialUsable(cred) {
					client, err := learningClientFromCredential(cred, cred.Model)
					return client, statusFor(client, "byok_fallback", true), err
				}
			}
		}

		// 4. Legacy personal OpenAI key.
		if !skipLegacyKey && !isDisabled("openai") {
			key, configured, err := p.profiles.GetOpenAIKeyForProfile(ctx, ownerID)
			if err != nil {
				return nil, none, err
			}
			if configured && strings.TrimSpace(key) != "" {
				client := resumeopenai.NewPersonalOpenAIClientWithKey(key)
				return client, statusFor(client, "legacy_openai", true), nil
			}
		}
	}
	// 5. Multi-provider platform fallback (OpenAI -> Anthropic -> Gemini).
	if platformCand := firstEnabledPlatform(); platformCand != nil {
		return platformCand, statusFor(platformCand, "platform", false), nil
	}
	return nil, none, nil
}

func (p *configuredLearningAIProvider) Available(ctx context.Context, ownerID string) (bool, error) {
	client, _, err := p.resolve(ctx, ownerID)
	return client != nil, err
}

func (p *configuredLearningAIProvider) Bind(
	ctx context.Context,
	ownerID string,
) (LearningAIProvider, learningAIProviderIdentity, error) {
	client, byok, err := p.resolve(ctx, ownerID)
	if err != nil || client == nil {
		return nil, learningAIProviderIdentity{}, err
	}
	return &boundLearningAIProvider{client: client, mcp: p.mcp}, learningAIProviderIdentity{
		Provider: client.Provider(), Model: client.Model(), BYOK: byok,
	}, nil
}

func (p *configuredLearningAIProvider) Generate(
	ctx context.Context,
	request LearningAIProviderRequest,
) (LearningAIProviderResult, error) {
	bound, _, err := p.Bind(ctx, request.OwnerID)
	if err != nil {
		return LearningAIProviderResult{}, err
	}
	if bound == nil {
		return LearningAIProviderResult{}, fmt.Errorf("learning AI provider unavailable")
	}
	return bound.Generate(ctx, request)
}

func (p *boundLearningAIProvider) Generate(
	ctx context.Context,
	request LearningAIProviderRequest,
) (LearningAIProviderResult, error) {
	var contextBuilder strings.Builder
	for _, citation := range request.Grounding {
		contextBuilder.WriteString("\n\nSOURCE ")
		contextBuilder.WriteString(citation.ID)
		contextBuilder.WriteString(" — ")
		contextBuilder.WriteString(citation.Title)
		contextBuilder.WriteString("\n")
		contextBuilder.WriteString(compactLearningAIContext(request.Mode, citation))
	}
	userPrompt := fmt.Sprintf(
		"Mode: %s\nHint level: %d\nGrounded course context:%s\nLearner request: %s",
		request.Mode,
		request.HintLevel,
		contextBuilder.String(),
		request.Prompt,
	)
	if request.UseTools && p.mcp != nil && request.Owner != nil {
		return p.generateWithMCP(ctx, request, userPrompt)
	}
	text, err := p.client.CompleteBounded(ctx, request.SystemPolicy, userPrompt, learningAIOutputBudget(request.Mode))
	if err != nil {
		return LearningAIProviderResult{}, err
	}
	return LearningAIProviderResult{Text: text, Provider: p.client.Provider()}, nil
}
