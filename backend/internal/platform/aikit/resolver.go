package aikit

import (
	"context"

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
	var hooks resumeopenai.FeatureResolverHooks
	if settingsStore, ok := profiles.(platformAISettingsLookupStore); ok {
		hooks.GetDisabledProviders = func(ctx context.Context) ([]string, error) {
			settings, err := settingsStore.GetPlatformAISettings(ctx)
			if err != nil {
				return nil, err
			}
			return settings.DisabledProviders, nil
		}
	}
	if profiles != nil {
		if routeStore, ok := profiles.(aiFeatureRouteLookupStore); ok {
			hooks.GetFeatureRoutes = func(ctx context.Context, id string) (map[string]resumeopenai.FeatureRoute, bool, error) {
				routes, err := routeStore.GetAIFeatureRoutesForProfile(ctx, id)
				if err != nil {
					return nil, false, err
				}
				out := make(map[string]resumeopenai.FeatureRoute, len(routes))
				for k, v := range routes {
					out[k] = resumeopenai.FeatureRoute{Provider: v.Provider, Model: v.Model}
				}
				return out, true, nil
			}
			hooks.GetProvider = func(ctx context.Context, id, provider string) (resumeopenai.FeatureCredential, bool, error) {
				cred, configured, err := routeStore.GetAIProviderForProfile(ctx, id, provider)
				if err != nil || !configured {
					return resumeopenai.FeatureCredential{}, configured, err
				}
				return resumeopenai.FeatureCredential{
					Provider: cred.Provider,
					APIKey:   cred.APIKey,
					Model:    cred.Model,
					BaseURL:  cred.BaseURL,
				}, true, nil
			}
		}
		if providerStore, ok := profiles.(aiProviderLookupStore); ok {
			hooks.GetActiveProvider = func(ctx context.Context, id string) (resumeopenai.FeatureCredential, bool, error) {
				cred, configured, err := providerStore.GetActiveAIProviderForProfile(ctx, id)
				if err != nil || !configured {
					return resumeopenai.FeatureCredential{}, configured, err
				}
				return resumeopenai.FeatureCredential{
					Provider: cred.Provider,
					APIKey:   cred.APIKey,
					Model:    cred.Model,
					BaseURL:  cred.BaseURL,
				}, true, nil
			}
		}
		if listStore, ok := profiles.(aiProviderListLookupStore); ok {
			hooks.ListProviders = func(ctx context.Context, id string) ([]resumeopenai.FeatureProviderStatus, bool, error) {
				providers, err := listStore.ListAIProviderIntegrations(ctx, id)
				if err != nil {
					return nil, false, err
				}
				out := make([]resumeopenai.FeatureProviderStatus, len(providers))
				for i, entry := range providers {
					out[i] = resumeopenai.FeatureProviderStatus{
						Provider:   entry.Provider,
						Configured: entry.Configured,
					}
				}
				return out, true, nil
			}
		}
		if keyStore, ok := profiles.(aiLegacyKeyLookupStore); ok {
			hooks.GetLegacyOpenAIKey = func(ctx context.Context, id string) (string, bool, error) {
				return keyStore.GetOpenAIKeyForProfile(ctx, id)
			}
		}
	}
	if eligibility, ok := profiles.(aiPlatformEligibilityStore); ok {
		hooks.IsPlatformEligible = func(ctx context.Context, id string) (bool, bool, error) {
			staff, err := eligibility.IsAIPlatformEligible(ctx, id)
			return staff, true, err
		}
	}
	return resumeopenai.ResolveFeatureClient(
		ctx,
		hooks,
		fallback,
		profileID,
		feature,
		[]string{FeatureResume, FeatureWriting, FeatureApply},
	)
}
