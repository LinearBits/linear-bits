package aikit

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"

	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

const (
	FeatureResume  = "resume"
	FeatureWriting = "writing"
	FeatureApply   = "apply"
	FeatureCoach   = "coach"

	ModeUser       = "user"
	ModeBackground = "background"
)

type aiProviderLookupStore interface {
	GetActiveAIProviderForProfile(ctx context.Context, profileID string) (AIProviderCredential, bool, error)
}

type aiProviderListLookupStore interface {
	ListAIProviderIntegrations(ctx context.Context, profileID string) ([]AIProviderIntegrationStatus, error)
}

type aiFeatureRouteLookupStore interface {
	GetAIFeatureRoutesForProfile(ctx context.Context, profileID string) (map[string]AIFeatureRoute, error)
	GetAIProviderForProfile(ctx context.Context, profileID, provider string) (AIProviderCredential, bool, error)
}

type platformAISettingsLookupStore interface {
	GetPlatformAISettings(ctx context.Context) (PlatformAISettings, error)
}

type aiLegacyKeyLookupStore interface {
	GetOpenAIKeyForProfile(ctx context.Context, profileID string) (string, bool, error)
}

// aiPlatformEligibilityStore answers the staff question for the platform key.
type aiPlatformEligibilityStore interface {
	IsAIPlatformEligible(ctx context.Context, profileID string) (bool, error)
}

func credentialUsable(cred AIProviderCredential) bool {
	if strings.TrimSpace(cred.APIKey) != "" {
		return true
	}
	return resumeopenai.IsKeyOptionalProvider(cred.Provider)
}

func clientFromCredential(cred AIProviderCredential, model string) (*resumeopenai.Client, error) {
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

// ResolveAIFeatureClient resolves the AI client for a given feature ('resume', 'writing', 'apply')
// and mode ('user' or 'background'). Lookup order: the feature route, the
// active provider, the legacy personal OpenAI key, then the platform client.
//
// The platform client spends the operator's env-var key, so it is reserved
// for the owner and admins in both modes; every other member brings their
// own key and gets nil without one. The admin platform_fallback_enabled
// setting no longer widens that, and a profiles store that cannot answer the
// staff question gets nil too.
func ResolveAIFeatureClient(
	ctx context.Context,
	profiles any,
	fallback *resumeopenai.Client,
	profileID string,
	feature string,
	mode string,
) (*resumeopenai.Client, error) {
	// Retained for caller compatibility; platform fallback is staff-only in all modes.
	_ = mode
	if feature == "" {
		feature = FeatureResume
	}

	var disabledProviders []string
	if settingsStore, ok := profiles.(platformAISettingsLookupStore); ok {
		settings, err := settingsStore.GetPlatformAISettings(ctx)
		if err != nil {
			return nil, err
		}
		disabledProviders = settings.DisabledProviders
	}

	isProviderDisabled := func(prov string) bool {
		prov = strings.ToLower(strings.TrimSpace(prov))
		return slices.ContainsFunc(disabledProviders, func(d string) bool {
			return strings.ToLower(strings.TrimSpace(d)) == prov
		})
	}

	var staffChecked, staffEligible bool
	if profiles != nil {
		// 1. Check feature-specific route override
		var (
			cachedRoutes map[string]AIFeatureRoute
			haveRoutes   bool
		)
		if routeStore, ok := profiles.(aiFeatureRouteLookupStore); ok {
			routes, err := routeStore.GetAIFeatureRoutesForProfile(ctx, profileID)
			if err != nil {
				return nil, err
			}
			cachedRoutes = routes
			haveRoutes = true
			if route, ok := routes[feature]; ok && route.Provider != "" && route.Provider != "default" {
				if isProviderDisabled(route.Provider) {
					return nil, fmt.Errorf("AI provider %q is disabled by the platform administrator", route.Provider)
				}
				cred, configured, err := routeStore.GetAIProviderForProfile(ctx, profileID, route.Provider)
				if err != nil {
					return nil, err
				}
				if configured {
					if !credentialUsable(cred) {
						return nil, errors.New("feature AI provider key unavailable")
					}
					return clientFromCredential(cred, route.Model)
				}
			}
		}

		// 2. Check profile's active default provider
		skipLegacyKey := false
		var savedProviders []AIProviderIntegrationStatus
		if providerStore, ok := profiles.(aiProviderLookupStore); ok {
			credential, configured, err := providerStore.GetActiveAIProviderForProfile(ctx, profileID)
			if err != nil {
				return nil, err
			}
			if configured {
				if isProviderDisabled(credential.Provider) {
					return nil, fmt.Errorf("AI provider %q is disabled by the platform administrator", credential.Provider)
				}
				if !credentialUsable(credential) {
					return nil, errors.New("active AI provider key unavailable")
				}
				return clientFromCredential(credential, credential.Model)
			}
			if listStore, ok := profiles.(aiProviderListLookupStore); ok {
				providers, err := listStore.ListAIProviderIntegrations(ctx, profileID)
				if err != nil {
					return nil, err
				}
				savedProviders = providers
				skipLegacyKey = len(providers) > 0
			}
		}

		// 3. Fallback to any other configured BYOK key on the profile ("use any AI available")
		// unless this profile is staff and explicitly chose the platform client by leaving
		// its saved providers inactive while a platform fallback is available.
		staffPlatformPreferred := false
		if fallback != nil && fallback.Enabled() && !isProviderDisabled(fallback.Provider()) && len(savedProviders) > 0 {
			if eligibility, ok := profiles.(aiPlatformEligibilityStore); ok {
				if staff, err := eligibility.IsAIPlatformEligible(ctx, profileID); err == nil {
					staffChecked = true
					staffEligible = staff
					staffPlatformPreferred = staff
				}
			}
		}
		if !staffPlatformPreferred {
			if routeStore, ok := profiles.(aiFeatureRouteLookupStore); ok {
				if !haveRoutes {
					if routes, err := routeStore.GetAIFeatureRoutesForProfile(ctx, profileID); err == nil {
						cachedRoutes = routes
						haveRoutes = true
					}
				}
				if haveRoutes {
					for _, candidateFeature := range []string{FeatureResume, FeatureWriting, FeatureApply} {
						if candidateFeature == feature {
							continue
						}
						route, exists := cachedRoutes[candidateFeature]
						if !exists || route.Provider == "" || route.Provider == "default" || isProviderDisabled(route.Provider) {
							continue
						}
						cred, configured, err := routeStore.GetAIProviderForProfile(ctx, profileID, route.Provider)
						if err == nil && configured && credentialUsable(cred) {
							return clientFromCredential(cred, route.Model)
						}
					}
				}
				for _, entry := range savedProviders {
					if !entry.Configured || isProviderDisabled(entry.Provider) {
						continue
					}
					cred, configured, err := routeStore.GetAIProviderForProfile(ctx, profileID, entry.Provider)
					if err == nil && configured && credentialUsable(cred) {
						return clientFromCredential(cred, cred.Model)
					}
				}
			}
		}

		// 4. Fallback to legacy personal OpenAI key if not disabled
		if !skipLegacyKey && !isProviderDisabled("openai") {
			if keyStore, ok := profiles.(aiLegacyKeyLookupStore); ok {
				if key, ok, err := keyStore.GetOpenAIKeyForProfile(ctx, profileID); err != nil {
					return nil, err
				} else if ok && strings.TrimSpace(key) != "" {
					return resumeopenai.NewPersonalOpenAIClientWithKey(key), nil
				}
			}
		}
	}

	// 4. Platform client: staff only.
	if fallback == nil || !fallback.Enabled() || isProviderDisabled(fallback.Provider()) {
		return nil, nil
	}
	// A store that cannot answer the staff question gets no platform key: the
	// env credentials never reach a profile nobody vouched for.
	eligibility, ok := profiles.(aiPlatformEligibilityStore)
	if !ok {
		return nil, nil
	}
	if staffChecked {
		if staffEligible {
			return fallback, nil
		}
		return nil, nil
	}
	staff, err := eligibility.IsAIPlatformEligible(ctx, profileID)
	if err != nil {
		return nil, err
	}
	if staff {
		return fallback, nil
	}
	return nil, nil
}
