package aikit

import (
	"strings"
	"time"
)

type AIProviderDefinition struct {
	ID              string   `json:"id"`
	Label           string   `json:"label"`
	Category        string   `json:"category"` // "cloud", "local", or "custom"
	DefaultModel    string   `json:"defaultModel"`
	SuggestedModels []string `json:"suggestedModels,omitempty"`
	KeyPlaceholder  string   `json:"keyPlaceholder"`
	KeyPrefixes     []string `json:"keyPrefixes,omitempty"`
	RequiresKey     bool     `json:"requiresKey"`
	RequiresBaseURL bool     `json:"requiresBaseUrl,omitempty"`
	DefaultBaseURL  string   `json:"defaultBaseUrl,omitempty"`
	Description     string   `json:"description"`
	CreateKeyURL    string   `json:"createKeyUrl,omitempty"`
}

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

var aiProviderCatalog = []AIProviderDefinition{
	{
		ID:              "anthropic",
		Label:           "Claude (Anthropic)",
		Category:        "cloud",
		DefaultModel:    "claude-sonnet-4-6",
		SuggestedModels: []string{"claude-sonnet-4-6", "claude-opus-4-6", "claude-haiku-4-5-20251001"},
		KeyPlaceholder:  "sk-ant-…",
		KeyPrefixes:     []string{"sk-ant-"},
		RequiresKey:     true,
		Description:     "Claude models via Anthropic's native Messages API with prompt caching.",
		CreateKeyURL:    "https://console.anthropic.com/settings/keys",
	},
	{
		ID:              "openai",
		Label:           "ChatGPT (OpenAI)",
		Category:        "cloud",
		DefaultModel:    "gpt-4o",
		SuggestedModels: []string{"gpt-4o", "gpt-4o-mini", "gpt-4.1", "gpt-4.1-mini", "o4-mini"},
		KeyPlaceholder:  "sk-proj-…",
		KeyPrefixes:     []string{"sk-proj-", "sk-"},
		RequiresKey:     true,
		Description:     "OpenAI chat, strict JSON schema, prompt caching, and embeddings.",
		CreateKeyURL:    "https://platform.openai.com/api-keys",
	},
	{
		ID:              "gemini",
		Label:           "Google Gemini",
		Category:        "cloud",
		DefaultModel:    "gemini-2.5-flash",
		SuggestedModels: []string{"gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"},
		KeyPlaceholder:  "AIza…",
		KeyPrefixes:     []string{"AIza"},
		RequiresKey:     true,
		Description:     "Gemini models through Google's OpenAI-compatible API.",
		CreateKeyURL:    "https://aistudio.google.com/app/apikey",
	},
	{
		ID:              "deepseek",
		Label:           "DeepSeek",
		Category:        "cloud",
		DefaultModel:    "deepseek-chat",
		SuggestedModels: []string{"deepseek-chat", "deepseek-reasoner"},
		KeyPlaceholder:  "sk-…",
		KeyPrefixes:     []string{"sk-"},
		RequiresKey:     true,
		Description:     "Cost-effective DeepSeek models via OpenAI-compatible API.",
		CreateKeyURL:    "https://platform.deepseek.com/api_keys",
	},
	{
		ID:              "openrouter",
		Label:           "OpenRouter",
		Category:        "cloud",
		DefaultModel:    "openai/gpt-4o-mini",
		SuggestedModels: []string{"anthropic/claude-sonnet-4", "openai/gpt-4o-mini", "google/gemini-2.5-flash", "deepseek/deepseek-chat"},
		KeyPlaceholder:  "sk-or-…",
		KeyPrefixes:     []string{"sk-or-"},
		RequiresKey:     true,
		Description:     "One key for Claude, GPT, Gemini, Llama, DeepSeek, and 100+ models.",
		CreateKeyURL:    "https://openrouter.ai/keys",
	},
	{
		ID:              "groq",
		Label:           "Groq",
		Category:        "cloud",
		DefaultModel:    "llama-3.3-70b-versatile",
		SuggestedModels: []string{"llama-3.3-70b-versatile", "llama-3.1-8b-instant", "openai/gpt-oss-20b"},
		KeyPlaceholder:  "gsk_…",
		KeyPrefixes:     []string{"gsk_"},
		RequiresKey:     true,
		Description:     "Ultra-fast open-weight models through GroqCloud.",
		CreateKeyURL:    "https://console.groq.com/keys",
	},
	{
		ID:              "mistral",
		Label:           "Mistral",
		Category:        "cloud",
		DefaultModel:    "mistral-small-latest",
		SuggestedModels: []string{"mistral-small-latest", "mistral-large-latest"},
		KeyPlaceholder:  "API key",
		RequiresKey:     true,
		Description:     "Mistral chat-completion models.",
		CreateKeyURL:    "https://console.mistral.ai/api-keys",
	},
	{
		ID:              "xai",
		Label:           "xAI (Grok)",
		Category:        "cloud",
		DefaultModel:    "grok-3-mini",
		SuggestedModels: []string{"grok-3-mini", "grok-3"},
		KeyPlaceholder:  "xai-…",
		KeyPrefixes:     []string{"xai-"},
		RequiresKey:     true,
		Description:     "Grok chat-completion models.",
		CreateKeyURL:    "https://console.x.ai",
	},
	{
		ID:              "ollama",
		Label:           "Ollama (Local)",
		Category:        "local",
		DefaultModel:    "llama3.2",
		SuggestedModels: []string{"llama3.2", "qwen2.5:14b", "mistral", "gemma3"},
		KeyPlaceholder:  "Optional (usually blank)",
		RequiresKey:     false,
		RequiresBaseURL: true,
		DefaultBaseURL:  "http://localhost:11434",
		Description:     "Run open models locally or on your self-hosted server via Ollama.",
	},
	{
		ID:              "lmstudio",
		Label:           "LM Studio (Local)",
		Category:        "local",
		DefaultModel:    "local-model",
		SuggestedModels: []string{"local-model"},
		KeyPlaceholder:  "Optional (usually blank)",
		RequiresKey:     false,
		RequiresBaseURL: true,
		DefaultBaseURL:  "http://localhost:1234",
		Description:     "Connect to a local LM Studio server with OpenAI-compatible API.",
	},
	{
		ID:              "custom",
		Label:           "Custom OpenAI-Compatible",
		Category:        "custom",
		DefaultModel:    "default",
		KeyPlaceholder:  "API key (optional for local)",
		RequiresKey:     false,
		RequiresBaseURL: true,
		Description:     "Together, Fireworks, Perplexity, Azure, vLLM, or any OpenAI-compatible endpoint.",
	},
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
		ID:              "fireworks",
		Label:           "Fireworks AI",
		BaseURL:         "https://api.fireworks.ai/inference/v1",
		DefaultModel:    "accounts/fireworks/models/llama-v3p3-70b-instruct",
		CreateKeyURL:    "https://fireworks.ai/account/api-keys",
		Description:     "Low-latency open model inference.",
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
		ID:              "cerebras",
		Label:           "Cerebras",
		BaseURL:         "https://api.cerebras.ai/v1",
		DefaultModel:    "llama3.3-70b",
		CreateKeyURL:    "https://cloud.cerebras.ai/",
		Description:     "Ultra-fast wafer-scale inference.",
	},
}

func CustomEndpointPresets() []CustomEndpointPreset {
	out := make([]CustomEndpointPreset, len(customEndpointPresets))
	copy(out, customEndpointPresets)
	return out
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
