package profile

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/crypto"
	"github.com/LinearBits/linear-bits/shared/httputil"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

type OpenAIKeyIntegrationStatus struct {
	Configured bool   `json:"configured"`
	Hint       string `json:"hint,omitempty"`
}

const maxIntegrationBodyBytes = 16 * 1024

func validateAIProviderConfig(ctx context.Context, provider, apiKey, model, baseURL string) error {
	client, err := resumeopenai.NewClientForProviderWithConfig(resumeopenai.ProviderConfig{
		Provider:   provider,
		APIKey:     apiKey,
		Model:      model,
		BaseURL:    baseURL,
		AllowLocal: resumeopenai.LocalEndpointsAllowed(),
	})
	if err != nil {
		return err
	}
	validationCtx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	return client.ValidateCredentials(validationCtx)
}

// writeAICredentialErr answers a failed key check. A key on an account with no
// credit is valid but unusable, so it gets its own message instead of the
// generic verification failure.
func writeAICredentialErr(w http.ResponseWriter, err error) {
	if errors.Is(err, resumeopenai.ErrCreditExhausted) {
		httputil.WriteErr(w, http.StatusUnprocessableEntity, resumeopenai.CreditExhaustedKeyMessage)
		return
	}
	httputil.WriteClientErr(w, err, http.StatusUnprocessableEntity, "key or model verification failed")
}

func (h *Handler) validateAICredentialWithConfig(ctx context.Context, provider, apiKey, model, baseURL string) error {
	if h.validateAIProvider != nil {
		return h.validateAIProvider(ctx, provider, apiKey, model, baseURL)
	}
	return validateAIProviderConfig(ctx, provider, apiKey, model, baseURL)
}

type aiIntegrationConfigStore interface {
	SaveAIProviderConfigForProfile(ctx context.Context, profileID string, input AIProviderSaveInput) error
	UpdateAIProviderConfigForProfile(ctx context.Context, profileID, provider, model, baseURL, label, checkedAPIKey string) error
}

type aiIntegrationStore interface {
	ListAIProviderIntegrations(ctx context.Context, profileID string) ([]aikit.AIProviderIntegrationStatus, error)
	GetAIProviderForProfile(ctx context.Context, profileID, provider string) (aikit.AIProviderCredential, bool, error)
	SaveAIProviderForProfile(ctx context.Context, profileID, provider, apiKey, model string, activate bool) error
	UpdateAIProviderModelForProfile(ctx context.Context, profileID, provider, model, checkedAPIKey string) error
	SaveActiveAIProviderForProfile(ctx context.Context, profileID, provider string) error
	DeleteAIProviderForProfile(ctx context.Context, profileID, provider string) error
}

type aiFeatureRouteStore interface {
	GetAIFeatureRoutesForProfile(ctx context.Context, profileID string) (map[string]aikit.AIFeatureRoute, error)
	SaveAIFeatureRoutesForProfile(ctx context.Context, profileID string, routes map[string]aikit.AIFeatureRoute) error
}

type platformAISettingsStore interface {
	GetPlatformAISettings(ctx context.Context) (aikit.PlatformAISettings, error)
}

type profileAIStatus struct {
	ActiveProvider    string                              `json:"activeProvider,omitempty"`
	Providers         []aikit.AIProviderIntegrationStatus `json:"providers"`
	DisabledProviders []string                            `json:"disabledProviders"`
	Routes            map[string]aikit.AIFeatureRoute     `json:"routes"`
}

type profileStorageStatus struct {
	ActiveProvider string                     `json:"activeProvider,omitempty"`
	Providers      []StorageIntegrationStatus `json:"providers"`
}

type profileIntegrationsV2Response struct {
	SchemaVersion int                        `json:"schemaVersion"`
	AI            profileAIStatus            `json:"ai"`
	Storage       profileStorageStatus       `json:"storage"`
	OpenAI        OpenAIKeyIntegrationStatus `json:"openai"`
}

type integrationCatalogResponse struct {
	SchemaVersion         int                          `json:"schemaVersion"`
	AIProviders           []aikit.AIProviderDefinition `json:"aiProviders"`
	CustomPresets         []aikit.CustomEndpointPreset `json:"customPresets"`
	LocalEndpointsAllowed bool                         `json:"localEndpointsAllowed"`
	StorageProviders      []StorageProviderDefinition  `json:"storageProviders"`
	DisabledProviders     []string                     `json:"disabledProviders"`
}

func (h *Handler) handleIntegrationCatalog(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "public, max-age=60")
	disabledProviders := []string{}
	if store, ok := h.repo.(platformAISettingsStore); ok {
		if settings, err := store.GetPlatformAISettings(r.Context()); err == nil && settings.DisabledProviders != nil {
			disabledProviders = settings.DisabledProviders
		}
	}
	httputil.WriteJSON(w, http.StatusOK, integrationCatalogResponse{
		SchemaVersion:         2,
		AIProviders:           aikit.AIProviderCatalog(),
		CustomPresets:         aikit.CustomEndpointPresets(),
		LocalEndpointsAllowed: resumeopenai.LocalEndpointsAllowed(),
		StorageProviders:      StorageProviderCatalog(),
		DisabledProviders:     disabledProviders,
	})
}

func (h *Handler) signedInIntegrationProfile(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if code, msg := requireSignedInProfile(p); code != 0 {
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	return p, true
}

func (h *Handler) writeProfileIntegrationsV2(w http.ResponseWriter, r *http.Request, p *identitykit.Profile) bool {
	store, ok := h.repo.(aiIntegrationStore)
	if !ok {
		return false
	}
	configured, err := store.ListAIProviderIntegrations(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed", "profile_id", p.ID)
		return true
	}
	configuredByProvider := make(map[string]aikit.AIProviderIntegrationStatus, len(configured))
	activeProvider := ""
	for _, status := range configured {
		configuredByProvider[status.Provider] = status
		if status.Active {
			activeProvider = status.Provider
		}
	}
	catalog := aikit.AIProviderCatalog()
	providers := make([]aikit.AIProviderIntegrationStatus, 0, len(catalog))
	for _, definition := range catalog {
		status, exists := configuredByProvider[definition.ID]
		if !exists {
			status = aikit.AIProviderIntegrationStatus{
				Provider: definition.ID,
				Model:    definition.DefaultModel,
			}
		}
		providers = append(providers, status)
	}

	disabledProviders := []string{}
	routes := make(map[string]aikit.AIFeatureRoute)
	if settingsStore, ok := h.repo.(platformAISettingsStore); ok {
		if settings, err := settingsStore.GetPlatformAISettings(r.Context()); err == nil && settings.DisabledProviders != nil {
			disabledProviders = settings.DisabledProviders
		}
	}
	if routeStore, ok := h.repo.(aiFeatureRouteStore); ok {
		if userRoutes, err := routeStore.GetAIFeatureRoutesForProfile(r.Context(), p.ID); err == nil && userRoutes != nil {
			routes = userRoutes
		}
	}

	storageStatus := profileStorageStatus{Providers: make([]StorageIntegrationStatus, 0, len(storageProviderDefinitions))}
	if storageStore, storageAvailable := h.repo.(storageIntegrationStore); storageAvailable {
		configuredStorage, storageErr := storageStore.ListStorageIntegrations(r.Context(), p.ID)
		if storageErr != nil {
			httputil.LogAndWriteErrForRequest(w, r, storageErr, http.StatusInternalServerError, "query failed", "profile_id", p.ID)
			return true
		}
		configuredByStorageProvider := make(map[string]StorageIntegrationStatus, len(configuredStorage))
		for _, status := range configuredStorage {
			configuredByStorageProvider[status.Provider] = status
			if status.Active {
				storageStatus.ActiveProvider = status.Provider
			}
		}
		for _, definition := range StorageProviderCatalog() {
			status, exists := configuredByStorageProvider[definition.ID]
			if !exists {
				status = StorageIntegrationStatus{Provider: definition.ID, AuthKind: definition.AuthKind}
			}
			storageStatus.Providers = append(storageStatus.Providers, status)
		}
	}
	legacyOpenAI := OpenAIKeyIntegrationStatus{}
	if status, exists := configuredByProvider["openai"]; exists {
		legacyOpenAI = OpenAIKeyIntegrationStatus{Configured: true, Hint: status.Hint}
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, profileIntegrationsV2Response{
		SchemaVersion: 2,
		AI: profileAIStatus{
			ActiveProvider:    activeProvider,
			Providers:         providers,
			DisabledProviders: disabledProviders,
			Routes:            routes,
		},
		Storage: storageStatus,
		OpenAI:  legacyOpenAI,
	})
	return true
}

func decodeIntegrationJSON(w http.ResponseWriter, r *http.Request, target any) error {
	r.Body = http.MaxBytesReader(w, r.Body, maxIntegrationBodyBytes)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return err
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		if err == nil {
			return errors.New("multiple JSON values")
		}
		return err
	}
	return nil
}

// writeBodyDecodeError answers a failed request-body decode: 413 when the body
// tripped its MaxBytesReader cap, otherwise 400 with msg.
func writeBodyDecodeError(w http.ResponseWriter, err error, msg string) {
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		httputil.WriteErr(w, http.StatusRequestEntityTooLarge, "request body too large")
		return
	}
	httputil.WriteErr(w, http.StatusBadRequest, msg)
}

// normalizeAPIKeyInput trims whitespace, strips matching surrounding quotes, and
// drops an accidental "Bearer " prefix from pasted API keys.
func normalizeAPIKeyInput(raw string) string {
	s := strings.TrimSpace(raw)
	if len(s) >= 2 && ((s[0] == '"' && s[len(s)-1] == '"') || (s[0] == '\'' && s[len(s)-1] == '\'')) {
		s = strings.TrimSpace(s[1 : len(s)-1])
	}
	if len(s) > 7 && strings.EqualFold(s[:7], "bearer ") {
		s = strings.TrimSpace(s[7:])
	}
	return s
}

// refuseDisabledAIProvider answers 403 when the platform administrator has
// disabled provider. A failed settings read does not block the write: the
// resolver refuses a disabled provider again at use.
func (h *Handler) refuseDisabledAIProvider(w http.ResponseWriter, r *http.Request, provider string) bool {
	settingsStore, ok := h.repo.(platformAISettingsStore)
	if !ok {
		return false
	}
	settings, err := settingsStore.GetPlatformAISettings(r.Context())
	if err != nil || !slices.Contains(settings.DisabledProviders, provider) {
		return false
	}
	httputil.WriteErr(w, http.StatusForbidden, "this AI provider has been disabled by the platform administrator")
	return true
}

func (h *Handler) handleAIProviderIntegration(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedInIntegrationProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.repo.(aiIntegrationStore)
	if !ok {
		httputil.WriteErr(w, http.StatusNotImplemented, "provider integrations unavailable")
		return
	}
	provider := strings.ToLower(strings.TrimSpace(r.PathValue("provider")))
	definition, supported := aikit.AIProviderByID(provider)
	if !supported {
		httputil.WriteErr(w, http.StatusNotFound, "unsupported AI provider")
		return
	}

	if r.Method != http.MethodDelete && h.refuseDisabledAIProvider(w, r, provider) {
		return
	}

	switch r.Method {
	case http.MethodPost:
		credential, configured, err := store.GetAIProviderForProfile(r.Context(), p.ID, provider)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed", "profile_id", p.ID, "provider", provider)
			return
		}
		if !configured {
			httputil.WriteErr(w, http.StatusConflict, "AI provider is not configured")
			return
		}
		if err := h.validateAICredentialWithConfig(r.Context(), provider, credential.APIKey, credential.Model, credential.BaseURL); err != nil {
			writeAICredentialErr(w, err)
			return
		}
		current, stillConfigured, err := store.GetAIProviderForProfile(r.Context(), p.ID, provider)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed", "profile_id", p.ID, "provider", provider)
			return
		}
		if !stillConfigured || current.APIKey != credential.APIKey || current.Model != credential.Model || current.BaseURL != credential.BaseURL {
			httputil.WriteErr(w, http.StatusConflict, "AI provider changed while verifying; try again")
			return
		}
	case http.MethodPut:
		var body struct {
			APIKey   string `json:"apiKey"`
			Model    string `json:"model"`
			BaseURL  string `json:"baseUrl"`
			Label    string `json:"label"`
			Activate bool   `json:"activate"`
		}
		if err := decodeIntegrationJSON(w, r, &body); err != nil {
			writeBodyDecodeError(w, err, "invalid JSON")
			return
		}
		body.APIKey = normalizeAPIKeyInput(body.APIKey)
		if err := crypto.ValidateProviderAPIKey(provider, body.APIKey); err != nil {
			httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid API key")
			return
		}
		model, err := normalizeAIModel(provider, body.Model)
		if err != nil {
			httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid model")
			return
		}
		baseURL := strings.TrimSpace(body.BaseURL)
		if resumeopenai.IsCustomEndpointProvider(provider) {
			if baseURL == "" {
				baseURL = definition.DefaultBaseURL
			}
			validatedBase, _, urlErr := resumeopenai.ValidateCustomBaseURL(baseURL, resumeopenai.LocalEndpointsAllowed())
			if urlErr != nil {
				httputil.WriteClientErr(w, urlErr, http.StatusBadRequest, "invalid base URL")
				return
			}
			baseURL = validatedBase
		} else {
			baseURL = ""
		}
		label := strings.TrimSpace(body.Label)
		if utf8.RuneCountInString(label) > 80 {
			httputil.WriteErr(w, http.StatusBadRequest, "provider label must be 80 characters or fewer")
			return
		}
		if strings.IndexFunc(label, unicode.IsControl) >= 0 {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid provider label")
			return
		}
		if err := h.validateAICredentialWithConfig(r.Context(), provider, body.APIKey, model, baseURL); err != nil {
			writeAICredentialErr(w, err)
			return
		}
		var saveErr error
		if cfgStore, ok := h.repo.(aiIntegrationConfigStore); ok {
			saveErr = cfgStore.SaveAIProviderConfigForProfile(r.Context(), p.ID, AIProviderSaveInput{
				Provider: provider,
				APIKey:   body.APIKey,
				Model:    model,
				BaseURL:  baseURL,
				Label:    label,
				Activate: body.Activate,
			})
		} else {
			saveErr = store.SaveAIProviderForProfile(r.Context(), p.ID, provider, body.APIKey, model, body.Activate)
		}
		if saveErr != nil {
			if IsSecretsEncryptionUnavailable(saveErr) {
				httputil.WriteErr(w, http.StatusServiceUnavailable, "secret encryption not configured")
				return
			}
			httputil.LogAndWriteErrForRequest(w, r, saveErr, http.StatusInternalServerError, "save failed", "profile_id", p.ID, "provider", definition.ID)
			return
		}
	case http.MethodDelete:
		if err := store.DeleteAIProviderForProfile(r.Context(), p.ID, provider); err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed", "profile_id", p.ID, "provider", definition.ID)
			return
		}
	case http.MethodPatch:
		var body struct {
			Model   string  `json:"model"`
			BaseURL *string `json:"baseUrl"`
			Label   *string `json:"label"`
		}
		if err := decodeIntegrationJSON(w, r, &body); err != nil {
			writeBodyDecodeError(w, err, "invalid JSON")
			return
		}
		model, err := normalizeAIModel(provider, body.Model)
		if err != nil {
			httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid model")
			return
		}
		credential, configured, err := store.GetAIProviderForProfile(r.Context(), p.ID, provider)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed", "profile_id", p.ID, "provider", provider)
			return
		}
		if !configured {
			httputil.WriteErr(w, http.StatusConflict, "AI provider is not configured")
			return
		}
		baseURL := credential.BaseURL
		if body.BaseURL != nil {
			if !resumeopenai.IsCustomEndpointProvider(provider) {
				if strings.TrimSpace(*body.BaseURL) != "" {
					httputil.WriteErr(w, http.StatusBadRequest, "custom base URL is only supported for local or custom providers")
					return
				}
			} else {
				candidate := strings.TrimSpace(*body.BaseURL)
				if candidate == "" {
					candidate = definition.DefaultBaseURL
				}
				validatedBase, _, urlErr := resumeopenai.ValidateCustomBaseURL(candidate, resumeopenai.LocalEndpointsAllowed())
				if urlErr != nil {
					httputil.WriteClientErr(w, urlErr, http.StatusBadRequest, "invalid base URL")
					return
				}
				baseURL = validatedBase
			}
		}
		label := credential.Label
		if body.Label != nil {
			label = strings.TrimSpace(*body.Label)
			if utf8.RuneCountInString(label) > 80 {
				httputil.WriteErr(w, http.StatusBadRequest, "provider label must be 80 characters or fewer")
				return
			}
			if strings.IndexFunc(label, unicode.IsControl) >= 0 {
				httputil.WriteErr(w, http.StatusBadRequest, "invalid provider label")
				return
			}
		}
		if err := h.validateAICredentialWithConfig(r.Context(), provider, credential.APIKey, model, baseURL); err != nil {
			writeAICredentialErr(w, err)
			return
		}
		var updateErr error
		if cfgStore, ok := h.repo.(aiIntegrationConfigStore); ok && (body.BaseURL != nil || body.Label != nil) {
			updateErr = cfgStore.UpdateAIProviderConfigForProfile(r.Context(), p.ID, provider, model, baseURL, label, credential.APIKey)
		} else {
			updateErr = store.UpdateAIProviderModelForProfile(r.Context(), p.ID, provider, model, credential.APIKey)
		}
		if updateErr != nil {
			if errors.Is(updateErr, errAIProviderNotConfigured) {
				httputil.WriteErr(w, http.StatusConflict, "AI provider is not configured")
				return
			}
			if errors.Is(updateErr, errAIProviderChanged) {
				httputil.WriteErr(w, http.StatusConflict, "AI provider key changed while checking the model; try again")
				return
			}
			httputil.LogAndWriteErrForRequest(w, r, updateErr, http.StatusInternalServerError, "update failed", "profile_id", p.ID, "provider", provider)
			return
		}
	default:
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	_ = h.writeProfileIntegrationsV2(w, r, p)
}

func (h *Handler) handleAIRuntime(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedInIntegrationProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.repo.(aiIntegrationStore)
	if !ok {
		httputil.WriteErr(w, http.StatusNotImplemented, "provider integrations unavailable")
		return
	}
	var body struct {
		Provider string `json:"provider"`
	}
	if err := decodeIntegrationJSON(w, r, &body); err != nil {
		writeBodyDecodeError(w, err, "invalid JSON")
		return
	}
	body.Provider = strings.ToLower(strings.TrimSpace(body.Provider))
	if body.Provider != "platform" {
		if _, supported := aikit.AIProviderByID(body.Provider); !supported {
			httputil.WriteErr(w, http.StatusBadRequest, "unsupported AI provider")
			return
		}
		if h.refuseDisabledAIProvider(w, r, body.Provider) {
			return
		}
	}
	if err := store.SaveActiveAIProviderForProfile(r.Context(), p.ID, body.Provider); err != nil {
		if errors.Is(err, errAIProviderNotConfigured) {
			httputil.WriteErr(w, http.StatusUnprocessableEntity, "AI provider is not configured")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "save failed", "profile_id", p.ID, "provider", body.Provider)
		return
	}
	_ = h.writeProfileIntegrationsV2(w, r, p)
}

func (h *Handler) handleAIFeatureRoutes(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedInIntegrationProfile(w, r)
	if !ok {
		return
	}
	routeStore, ok := h.repo.(aiFeatureRouteStore)
	if !ok {
		httputil.WriteErr(w, http.StatusNotImplemented, "feature routes unavailable")
		return
	}
	if r.Method != http.MethodPut {
		httputil.WriteErr(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}
	var body struct {
		Routes map[string]aikit.AIFeatureRoute `json:"routes"`
	}
	if err := decodeIntegrationJSON(w, r, &body); err != nil {
		writeBodyDecodeError(w, err, "invalid JSON")
		return
	}
	// Check if any specified provider is disabled by admin
	if settingsStore, ok := h.repo.(platformAISettingsStore); ok {
		if settings, err := settingsStore.GetPlatformAISettings(r.Context()); err == nil {
			for _, route := range body.Routes {
				prov := strings.ToLower(strings.TrimSpace(route.Provider))
				if prov != "" && prov != "default" && slices.Contains(settings.DisabledProviders, prov) {
					httputil.WriteErr(w, http.StatusForbidden, "AI provider "+prov+" has been disabled by the platform administrator")
					return
				}
			}
		}
	}
	if err := routeStore.SaveAIFeatureRoutesForProfile(r.Context(), p.ID, body.Routes); err != nil {
		if errors.Is(err, errInvalidAIFeatureRoute) {
			httputil.WriteErr(w, http.StatusBadRequest, strings.TrimPrefix(err.Error(), errInvalidAIFeatureRoute.Error()+": "))
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "save failed", "profile_id", p.ID)
		return
	}
	_ = h.writeProfileIntegrationsV2(w, r, p)
}
