package llm

import "strings"

// ProviderDefinition describes a supported BYOK LLM provider across core and
// sibling services.
type ProviderDefinition struct {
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

var defaultProviderCatalog = []ProviderDefinition{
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

// ProviderCatalog returns a copy of the canonical BYOK provider catalog.
func ProviderCatalog() []ProviderDefinition {
	out := make([]ProviderDefinition, len(defaultProviderCatalog))
	copy(out, defaultProviderCatalog)
	return out
}

// ProviderByID returns metadata for a supported BYOK provider ID.
func ProviderByID(id string) (ProviderDefinition, bool) {
	id = strings.ToLower(strings.TrimSpace(id))
	for _, provider := range defaultProviderCatalog {
		if provider.ID == id {
			return provider, true
		}
	}
	return ProviderDefinition{}, false
}
