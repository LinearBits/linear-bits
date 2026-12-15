package aikit

import (
	"strings"
	"time"
)

type AIProviderDefinition struct {
	ID             string `json:"id"`
	Label          string `json:"label"`
	DefaultModel   string `json:"defaultModel"`
	KeyPlaceholder string `json:"keyPlaceholder"`
	Description    string `json:"description"`
	CreateKeyURL   string `json:"createKeyUrl"`
}

var aiProviderCatalog = []AIProviderDefinition{
	{ID: "openai", Label: "OpenAI", DefaultModel: "gpt-4o", KeyPlaceholder: "sk-…", Description: "OpenAI chat and structured-output models.", CreateKeyURL: "https://platform.openai.com/api-keys"},
	{ID: "anthropic", Label: "Anthropic", DefaultModel: "claude-sonnet-4-6", KeyPlaceholder: "sk-ant-…", Description: "Claude models through Anthropic's native Messages API.", CreateKeyURL: "https://console.anthropic.com/settings/keys"},
	{ID: "gemini", Label: "Google Gemini", DefaultModel: "gemini-3.5-flash", KeyPlaceholder: "AIza…", Description: "Gemini models through Google's compatibility API.", CreateKeyURL: "https://aistudio.google.com/app/apikey"},
	{ID: "xai", Label: "xAI", DefaultModel: "grok-4", KeyPlaceholder: "xai-…", Description: "Grok chat-completion models.", CreateKeyURL: "https://console.x.ai"},
	{ID: "mistral", Label: "Mistral", DefaultModel: "mistral-small-latest", KeyPlaceholder: "API key", Description: "Mistral chat-completion models.", CreateKeyURL: "https://console.mistral.ai/api-keys"},
	{ID: "groq", Label: "Groq", DefaultModel: "openai/gpt-oss-20b", KeyPlaceholder: "gsk_…", Description: "Low-latency models through GroqCloud.", CreateKeyURL: "https://console.groq.com/keys"},
	{ID: "openrouter", Label: "OpenRouter", DefaultModel: "openai/gpt-5.2", KeyPlaceholder: "sk-or-…", Description: "OpenRouter's normalized multi-provider API.", CreateKeyURL: "https://openrouter.ai/keys"},
}

func AIProviderCatalog() []AIProviderDefinition {
	out := make([]AIProviderDefinition, len(aiProviderCatalog))
	copy(out, aiProviderCatalog)
	return out
}

func AIProviderByID(id string) (AIProviderDefinition, bool) {
	id = strings.ToLower(strings.TrimSpace(id))
	for _, provider := range aiProviderCatalog {
		if provider.ID == id {
			return provider, true
		}
	}
	return AIProviderDefinition{}, false
}

type AIProviderIntegrationStatus struct {
	Provider   string     `json:"provider"`
	Configured bool       `json:"configured"`
	Hint       string     `json:"hint,omitempty"`
	Model      string     `json:"model"`
	Active     bool       `json:"active"`
	UpdatedAt  *time.Time `json:"updatedAt,omitempty"`
}

type AIProviderCredential struct {
	Provider string
	APIKey   string
	Model    string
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
