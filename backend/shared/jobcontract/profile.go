package jobcontract

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/llm"
)

const (
	RoleOwner   = "owner"
	RoleAdmin   = "admin"
	RoleSupport = "support"
	RoleEditor  = "editor"

	ModuleConfig = "config"
	GrantView    = "view"
	GrantManage  = "manage"

	FeatureResume  = "resume"
	FeatureWriting = "writing"
	FeatureApply   = "apply"

	ModeUser       = "user"
	ModeBackground = "background"
)

var (
	ErrStorageNotConfigured         = errors.New("storage provider not configured")
	ErrStorageAuthorizationRequired = errors.New("storage provider authorization required")
	ErrStorageProviderUnavailable   = errors.New("storage provider unavailable")
	ErrStorageUploadInvalid         = errors.New("storage upload invalid")
	ErrStorageUploadConflict        = errors.New("storage upload conflict")
	ErrStorageUploadFailed          = errors.New("storage upload failed")
)

// Profile is the identity and subscription snapshot passed across the host
// boundary from Pad's auth and profile services into Jobs.
type Profile struct {
	ID                 string            `json:"id"`
	DisplayName        string            `json:"display_name"`
	Email              string            `json:"email,omitempty"`
	Username           string            `json:"username,omitempty"`
	IsAdmin            bool              `json:"is_admin"`
	IsTest             bool              `json:"is_test,omitempty"`
	AdminRole          string            `json:"admin_role,omitempty"`
	AdminModules       map[string]string `json:"admin_modules,omitempty"`
	EmailVerifiedAt    *time.Time        `json:"email_verified_at,omitempty"`
	IsAnonymous        bool              `json:"is_anonymous"`
	PlanID             string            `json:"plan_id"`
	SubscriptionStatus string            `json:"subscription_status"`
	CurrentPeriodEnd   *time.Time        `json:"current_period_end,omitempty"`
	AccountStatus      string            `json:"account_status"`
	CreatedAt          time.Time         `json:"created_at"`
	UpdatedAt          time.Time         `json:"updated_at"`
}

// ResolvedAdminRole returns the effective admin panel role for a profile.
func (p *Profile) ResolvedAdminRole() string {
	if p == nil {
		return ""
	}
	switch p.AdminRole {
	case RoleOwner, RoleAdmin, RoleSupport, RoleEditor:
		return p.AdminRole
	}
	if p.IsAdmin {
		return RoleAdmin
	}
	return ""
}

// IsAdminTier reports whether the profile is the platform owner or an admin.
func (p *Profile) IsAdminTier() bool {
	switch p.ResolvedAdminRole() {
	case RoleOwner, RoleAdmin:
		return true
	}
	return false
}

// HasStaffEntitlements reports whether the account holds staff-level Pro access.
func (p *Profile) HasStaffEntitlements() bool {
	return p != nil && (p.IsAdmin || p.IsAdminTier())
}

// IsSuspended reports whether the profile is suspended.
func (p *Profile) IsSuspended() bool {
	return p != nil && strings.EqualFold(strings.TrimSpace(p.AccountStatus), "suspended")
}

// CanManageJobSources reports whether the profile can administer Jobs ingest
// sources and catalogs (owner or admin with config:manage).
func (p *Profile) CanManageJobSources() bool {
	if p == nil {
		return false
	}
	switch p.ResolvedAdminRole() {
	case RoleOwner:
		return true
	case RoleAdmin:
		return p.AdminModules != nil && p.AdminModules[ModuleConfig] == GrantManage
	default:
		return false
	}
}

// Authenticator resolves the authenticated Pad profile for an HTTP request.
type Authenticator interface {
	ProfileFromRequest(ctx context.Context, r *http.Request) (*Profile, int, string)
}

// ImpersonationChecker optionally reports whether ctx is an impersonated staff session.
type ImpersonationChecker interface {
	IsImpersonating(ctx context.Context) bool
}

// HubAuthenticator is the full auth port required by the Jobs hub root.
type HubAuthenticator interface {
	Authenticator
	ImpersonationChecker
}

// AIProviderDefinition describes a supported BYOK AI provider.
type AIProviderDefinition struct {
	ID             string `json:"id"`
	Label          string `json:"label"`
	DefaultModel   string `json:"defaultModel"`
	KeyPlaceholder string `json:"keyPlaceholder"`
	Description    string `json:"description"`
	CreateKeyURL   string `json:"createKeyUrl"`
}

// AIProviderCredential holds a decrypted per-profile BYOK provider credential.
type AIProviderCredential struct {
	Provider  string
	APIKey    string
	Model     string
	BaseURL   string
	Label     string
	HasAPIKey bool
}

// AIProviderIntegrationStatus reports whether a profile configured a provider.
type AIProviderIntegrationStatus struct {
	Provider   string `json:"provider"`
	Configured bool   `json:"configured"`
	HasKey     bool   `json:"hasKey"`
	Active     bool   `json:"active"`
	Model      string `json:"model,omitempty"`
	BaseURL    string `json:"baseUrl,omitempty"`
	Label      string `json:"label,omitempty"`
}

// AIFeatureRoute maps a feature ('resume', 'writing', 'apply') to a provider/model.
type AIFeatureRoute struct {
	Provider string `json:"provider"`
	Model    string `json:"model,omitempty"`
}

// PlatformAISettings holds admin-level AI provider restrictions.
type PlatformAISettings struct {
	PlatformFallbackEnabled bool       `json:"platformFallbackEnabled"`
	DisabledProviders       []string   `json:"disabledProviders"`
	UpdatedAt               *time.Time `json:"updatedAt,omitempty"`
}

// AIUsageEvent records metadata-only metrics for an AI call on a member's key.
type AIUsageEvent struct {
	ProfileID        string `json:"profileId"`
	Feature          string `json:"feature"`
	Provider         string `json:"provider"`
	Model            string `json:"model"`
	Status           string `json:"status"`
	PromptTokens     int    `json:"promptTokens"`
	CompletionTokens int    `json:"completionTokens"`
	LatencyMs        int    `json:"latencyMs"`
	ErrorMessage     string `json:"errorMessage,omitempty"`
}

// StorageUploadResult is the receipt returned after uploading an export to a
// member's connected cloud storage integration.
type StorageUploadResult struct {
	Provider    string    `json:"provider"`
	Filename    string    `json:"filename"`
	ContentType string    `json:"contentType"`
	Size        int64     `json:"size"`
	RemoteID    string    `json:"remoteId,omitempty"`
	Path        string    `json:"path,omitempty"`
	URL         string    `json:"url,omitempty"`
	UploadedAt  time.Time `json:"uploadedAt"`
}

// ProfileStore exposes the profile, BYOK AI key, usage-logging, and cloud
// export storage operations that Jobs needs from Pad's profile subsystem.
type ProfileStore interface {
	ProfileByID(ctx context.Context, id string) (*Profile, error)
	GetPlatformAISettings(ctx context.Context) (PlatformAISettings, error)
	RecordAIUsageEvent(ctx context.Context, event AIUsageEvent) error
	GetAIProviderForProfile(ctx context.Context, profileID, provider string) (AIProviderCredential, bool, error)
	GetActiveAIProviderForProfile(ctx context.Context, profileID string) (AIProviderCredential, bool, error)
	ListAIProviderIntegrations(ctx context.Context, profileID string) ([]AIProviderIntegrationStatus, error)
	GetAIFeatureRoutesForProfile(ctx context.Context, profileID string) (map[string]AIFeatureRoute, error)
	GetOpenAIKeyForProfile(ctx context.Context, profileID string) (string, bool, error)
	IsAIPlatformEligible(ctx context.Context, profileID string) (bool, error)
	UploadToActiveStorage(ctx context.Context, profileID, filename, contentType string, data []byte) (StorageUploadResult, error)
}

var aiProviderCatalog = []AIProviderDefinition{
	{ID: "anthropic", Label: "Claude (Anthropic)", DefaultModel: "claude-sonnet-4-6"},
	{ID: "openai", Label: "ChatGPT (OpenAI)", DefaultModel: "gpt-4o"},
	{ID: "gemini", Label: "Google Gemini", DefaultModel: "gemini-2.5-flash"},
	{ID: "deepseek", Label: "DeepSeek", DefaultModel: "deepseek-chat"},
	{ID: "openrouter", Label: "OpenRouter", DefaultModel: "openai/gpt-4o-mini"},
	{ID: "groq", Label: "Groq", DefaultModel: "llama-3.3-70b-versatile"},
	{ID: "mistral", Label: "Mistral", DefaultModel: "mistral-small-latest"},
	{ID: "xai", Label: "xAI (Grok)", DefaultModel: "grok-3-mini"},
	{ID: "ollama", Label: "Ollama (Local)", DefaultModel: "llama3.2"},
	{ID: "lmstudio", Label: "LM Studio (Local)", DefaultModel: "local-model"},
	{ID: "custom", Label: "Custom OpenAI-Compatible", DefaultModel: "default"},
}

// AIProviderByID returns metadata for a supported BYOK AI provider ID.
func AIProviderByID(id string) (AIProviderDefinition, bool) {
	id = strings.ToLower(strings.TrimSpace(id))
	for _, p := range aiProviderCatalog {
		if p.ID == id {
			return p, true
		}
	}
	return AIProviderDefinition{}, false
}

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

type aiPlatformEligibilityStore interface {
	IsAIPlatformEligible(ctx context.Context, profileID string) (bool, error)
}

func credentialUsable(cred AIProviderCredential) bool {
	if strings.TrimSpace(cred.APIKey) != "" {
		return true
	}
	return llm.IsKeyOptionalProvider(cred.Provider)
}

func clientFromCredential(cred AIProviderCredential, model string) (*llm.Client, error) {
	if strings.TrimSpace(model) == "" {
		model = cred.Model
	}
	return llm.NewClientForProviderWithConfig(llm.ProviderConfig{
		Provider:   cred.Provider,
		APIKey:     cred.APIKey,
		Model:      model,
		BaseURL:    cred.BaseURL,
		AllowLocal: llm.LocalEndpointsAllowed(),
	})
}

// ResolveAIFeatureClient mirrors profile.ResolveAIFeatureClient over the
// jobcontract interfaces so Jobs resolves BYOK routes and staff-only platform
// fallback identically whether running in-process or in standalone tests.
func ResolveAIFeatureClient(
	ctx context.Context,
	profiles any,
	fallback *llm.Client,
	profileID string,
	feature string,
	mode string,
) (*llm.Client, error) {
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

		if !skipLegacyKey && !isProviderDisabled("openai") {
			if keyStore, ok := profiles.(aiLegacyKeyLookupStore); ok {
				if key, ok, err := keyStore.GetOpenAIKeyForProfile(ctx, profileID); err != nil {
					return nil, err
				} else if ok && strings.TrimSpace(key) != "" {
					return llm.NewPersonalOpenAIClientWithKey(key), nil
				}
			}
		}
	}

	if fallback == nil || !fallback.Enabled() || isProviderDisabled(fallback.Provider()) {
		return nil, nil
	}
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
