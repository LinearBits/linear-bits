package aikit

import (
	"time"

	"github.com/LinearBits/linear-bits/shared/llm"
)

// AIProviderDefinition aliases the canonical catalog definition in shared/llm.
type AIProviderDefinition = llm.ProviderDefinition

// CustomEndpointPreset gives users one-click base URL presets for popular
// OpenAI-compatible services without needing another database enum value.
type CustomEndpointPreset struct {
	ID              string   `json:"id"`
	Label           string   `json:"label"`
	BaseURL         string   `json:"baseUrl"`
	DefaultModel    string   `json:"defaultModel"`
	SuggestedModels []string `json:"suggestedModels,omitempty"`
	CreateKeyURL    string   `json:"createKeyUrl,omitempty"`
	Description     string   `json:"description"`
}

var customEndpointPresets = []CustomEndpointPreset{
	{
		ID:              "together",
		Label:           "Together AI",
		BaseURL:         "https://api.together.xyz/v1",
		DefaultModel:    "meta-llama/Llama-3.3-70B-Instruct-Turbo",
		SuggestedModels: []string{"meta-llama/Llama-3.3-70B-Instruct-Turbo", "deepseek-ai/DeepSeek-V3"},
		CreateKeyURL:    "https://api.together.ai/settings/api-keys",
		Description:     "Fast hosted open-weight models.",
	},
	{
		ID:           "fireworks",
		Label:        "Fireworks AI",
		BaseURL:      "https://api.fireworks.ai/inference/v1",
		DefaultModel: "accounts/fireworks/models/llama-v3p3-70b-instruct",
		CreateKeyURL: "https://fireworks.ai/account/api-keys",
		Description:  "Low-latency open model inference.",
	},
	{
		ID:              "perplexity",
		Label:           "Perplexity",
		BaseURL:         "https://api.perplexity.ai",
		DefaultModel:    "sonar",
		SuggestedModels: []string{"sonar", "sonar-pro"},
		CreateKeyURL:    "https://www.perplexity.ai/settings/api",
		Description:     "Perplexity Sonar chat API.",
	},
	{
		ID:           "cerebras",
		Label:        "Cerebras",
		BaseURL:      "https://api.cerebras.ai/v1",
		DefaultModel: "llama3.3-70b",
		CreateKeyURL: "https://cloud.cerebras.ai/",
		Description:  "Ultra-fast wafer-scale inference.",
	},
}

func CustomEndpointPresets() []CustomEndpointPreset {
	out := make([]CustomEndpointPreset, len(customEndpointPresets))
	copy(out, customEndpointPresets)
	return out
}

func AIProviderCatalog() []AIProviderDefinition {
	return llm.ProviderCatalog()
}

func AIProviderByID(id string) (AIProviderDefinition, bool) {
	return llm.ProviderByID(id)
}

type AIProviderIntegrationStatus struct {
	Provider   string     `json:"provider"`
	Configured bool       `json:"configured"`
	HasKey     bool       `json:"hasKey"`
	Hint       string     `json:"hint,omitempty"`
	Model      string     `json:"model"`
	BaseURL    string     `json:"baseUrl,omitempty"`
	Label      string     `json:"label,omitempty"`
	Active     bool       `json:"active"`
	UpdatedAt  *time.Time `json:"updatedAt,omitempty"`
}

type AIProviderCredential struct {
	Provider  string
	APIKey    string
	Model     string
	BaseURL   string
	Label     string
	HasAPIKey bool
}

// AIFeatureRoute represents an override for a specific AI-assisted feature.
type AIFeatureRoute struct {
	Feature   string     `json:"feature"`
	Provider  string     `json:"provider"`
	Model     string     `json:"model"`
	UpdatedAt *time.Time `json:"updatedAt,omitempty"`
}

// PlatformAISettings holds system-wide AI configuration for the platform admin.
// PlatformFallbackEnabled is still stored and served, but the resolver ignores
// it: the platform key is reserved for the owner and admins.
type PlatformAISettings struct {
	PlatformFallbackEnabled bool       `json:"platformFallbackEnabled"`
	DisabledProviders       []string   `json:"disabledProviders"`
	UpdatedAt               *time.Time `json:"updatedAt,omitempty"`
}

// AIUsageEvent holds metadata-only metrics for an AI call executed on a user's key.
type AIUsageEvent struct {
	ProfileID        string `json:"profileId"`
	Feature          string `json:"feature"`
	Provider         string `json:"provider"`
	Model            string `json:"model"`
	Status           string `json:"status"` // "ok", "error", "rejected"
	PromptTokens     int    `json:"promptTokens"`
	CompletionTokens int    `json:"completionTokens"`
	LatencyMs        int    `json:"latencyMs"`
	ErrorMessage     string `json:"errorMessage,omitempty"`
}

// AIUsageCount is a pair of call and error counts for a time window.
type AIUsageCount struct {
	Calls  int `json:"calls"`
	Errors int `json:"errors"`
}

// AIUsage24hStats aggregates 24-hour calls across providers.
type AIUsage24hStats struct {
	TotalCalls  int                     `json:"totalCalls"`
	TotalErrors int                     `json:"totalErrors"`
	ByProvider  map[string]AIUsageCount `json:"byProvider"`
}

// AIProviderStats aggregates adoption and telemetry across the user base.
type AIProviderStats struct {
	TotalProfilesWithKeys int             `json:"totalProfilesWithKeys"`
	ByProvider            map[string]int  `json:"byProvider"`
	Usage24h              AIUsage24hStats `json:"usage24h"`
}
