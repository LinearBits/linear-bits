package llm

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
)

// FeatureCredential holds the fields needed to construct a BYOK client.
type FeatureCredential struct {
	Provider string
	APIKey   string
	Model    string
	BaseURL  string
}

// FeatureRoute describes a per-feature provider/model override.
type FeatureRoute struct {
	Provider string
	Model    string
}

// FeatureProviderStatus summarizes whether a saved BYOK provider is configured.
type FeatureProviderStatus struct {
	Provider   string
	Configured bool
}

// FeatureResolverHooks adapts a host's profile and settings stores without
// coupling shared/llm to any specific domain or cross-repo contract types.
// A nil hook or ok=false return means the host store does not implement that lookup.
type FeatureResolverHooks struct {
	GetDisabledProviders func(ctx context.Context) ([]string, error)
	GetFeatureRoutes     func(ctx context.Context, profileID string) (map[string]FeatureRoute, bool, error)
	GetProvider          func(ctx context.Context, profileID, provider string) (FeatureCredential, bool, error)
	GetActiveProvider    func(ctx context.Context, profileID string) (FeatureCredential, bool, error)
	ListProviders        func(ctx context.Context, profileID string) ([]FeatureProviderStatus, bool, error)
	GetLegacyOpenAIKey   func(ctx context.Context, profileID string) (string, bool, error)
	IsPlatformEligible   func(ctx context.Context, profileID string) (bool, bool, error)
}

// CredentialUsable reports whether a provider credential has a usable key or
// belongs to a provider that does not require an API key (e.g., local Ollama).
func CredentialUsable(provider, apiKey string) bool {
	if strings.TrimSpace(apiKey) != "" {
		return true
	}
	return IsKeyOptionalProvider(provider)
}

func clientFromFeatureCredential(cred FeatureCredential, model string) (*Client, error) {
	if strings.TrimSpace(model) == "" {
		model = cred.Model
	}
	return NewClientForProviderWithConfig(ProviderConfig{
		Provider:   cred.Provider,
		APIKey:     cred.APIKey,
		Model:      model,
		BaseURL:    cred.BaseURL,
		AllowLocal: LocalEndpointsAllowed(),
	})
}

// ResolveFeatureClient resolves the LLM client for feature using the standard
// priority order: feature route override, active default BYOK provider, any
// other configured BYOK route/provider (unless staff left saved providers
// inactive while a platform fallback is available), legacy personal OpenAI key,
// and finally the staff-only platform fallback client.
func ResolveFeatureClient(
	ctx context.Context,
	hooks FeatureResolverHooks,
	fallback *Client,
	profileID string,
	feature string,
	fallbackFeatures []string,
) (*Client, error) {
	var disabledProviders []string
	if hooks.GetDisabledProviders != nil {
		disabled, err := hooks.GetDisabledProviders(ctx)
		if err != nil {
			return nil, err
		}
		disabledProviders = disabled
	}
	isProviderDisabled := func(prov string) bool {
		prov = strings.ToLower(strings.TrimSpace(prov))
		return slices.ContainsFunc(disabledProviders, func(d string) bool {
			return strings.ToLower(strings.TrimSpace(d)) == prov
		})
	}

	var staffChecked, staffEligible bool
	if hooks.GetFeatureRoutes != nil || hooks.GetActiveProvider != nil || hooks.GetLegacyOpenAIKey != nil {
		var (
			cachedRoutes map[string]FeatureRoute
			haveRoutes   bool
		)
		if hooks.GetFeatureRoutes != nil && hooks.GetProvider != nil {
			routes, ok, err := hooks.GetFeatureRoutes(ctx, profileID)
			if err != nil {
				return nil, err
			}
			if ok {
				cachedRoutes = routes
				haveRoutes = true
				if route, exists := routes[feature]; exists && route.Provider != "" && route.Provider != "default" {
					if isProviderDisabled(route.Provider) {
						return nil, fmt.Errorf("AI provider %q is disabled by the platform administrator", route.Provider)
					}
					cred, configured, err := hooks.GetProvider(ctx, profileID, route.Provider)
					if err != nil {
						return nil, err
					}
					if configured {
						if !CredentialUsable(cred.Provider, cred.APIKey) {
							return nil, errors.New("feature AI provider key unavailable")
						}
						return clientFromFeatureCredential(cred, route.Model)
					}
				}
			}
		}

		skipLegacyKey := false
		var savedProviders []FeatureProviderStatus
		if hooks.GetActiveProvider != nil {
			cred, configured, err := hooks.GetActiveProvider(ctx, profileID)
			if err != nil {
				return nil, err
			}
			if configured {
				if isProviderDisabled(cred.Provider) {
					return nil, fmt.Errorf("AI provider %q is disabled by the platform administrator", cred.Provider)
				}
				if !CredentialUsable(cred.Provider, cred.APIKey) {
					return nil, errors.New("active AI provider key unavailable")
				}
				return clientFromFeatureCredential(cred, cred.Model)
			}
			if hooks.ListProviders != nil {
				providers, ok, err := hooks.ListProviders(ctx, profileID)
				if err != nil {
					return nil, err
				}
				if ok {
					savedProviders = providers
					skipLegacyKey = len(providers) > 0
				}
			}
		}

		// Fall back to any other configured BYOK key on the profile unless this
		// profile is staff and left saved providers inactive to prefer platform.
		staffPlatformPreferred := false
		if fallback != nil && fallback.Enabled() && !isProviderDisabled(fallback.Provider()) && len(savedProviders) > 0 && hooks.IsPlatformEligible != nil {
			if staff, ok, err := hooks.IsPlatformEligible(ctx, profileID); ok && err == nil {
				staffChecked = true
				staffEligible = staff
				staffPlatformPreferred = staff
			}
		}
		if !staffPlatformPreferred && hooks.GetProvider != nil {
			if !haveRoutes && hooks.GetFeatureRoutes != nil {
				if routes, ok, err := hooks.GetFeatureRoutes(ctx, profileID); ok && err == nil {
					cachedRoutes = routes
					haveRoutes = true
				}
			}
			if haveRoutes {
				for _, candidate := range fallbackFeatures {
					if candidate == feature {
						continue
					}
					route, exists := cachedRoutes[candidate]
					if !exists || route.Provider == "" || route.Provider == "default" || isProviderDisabled(route.Provider) {
						continue
					}
					cred, configured, err := hooks.GetProvider(ctx, profileID, route.Provider)
					if err == nil && configured && CredentialUsable(cred.Provider, cred.APIKey) {
						return clientFromFeatureCredential(cred, route.Model)
					}
				}
			}
			for _, entry := range savedProviders {
				if !entry.Configured || isProviderDisabled(entry.Provider) {
					continue
				}
				cred, configured, err := hooks.GetProvider(ctx, profileID, entry.Provider)
				if err == nil && configured && CredentialUsable(cred.Provider, cred.APIKey) {
					return clientFromFeatureCredential(cred, cred.Model)
				}
			}
		}

		if !skipLegacyKey && !isProviderDisabled("openai") && hooks.GetLegacyOpenAIKey != nil {
			key, ok, err := hooks.GetLegacyOpenAIKey(ctx, profileID)
			if err != nil {
				return nil, err
			}
			if ok && strings.TrimSpace(key) != "" {
				return NewPersonalOpenAIClientWithKey(key), nil
			}
		}
	}

	if fallback == nil || !fallback.Enabled() || isProviderDisabled(fallback.Provider()) {
		return nil, nil
	}
	if hooks.IsPlatformEligible == nil {
		return nil, nil
	}
	if staffChecked {
		if staffEligible {
			return fallback, nil
		}
		return nil, nil
	}
	staff, ok, err := hooks.IsPlatformEligible(ctx, profileID)
	if !ok || err != nil {
		return nil, err
	}
	if staff {
		return fallback, nil
	}
	return nil, nil
}
