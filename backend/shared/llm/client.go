package llm

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/config"
	"github.com/LinearBits/linear-bits/shared/egress"
)

const (
	defaultOpenAIBase     = "https://api.openai.com"
	defaultOpenAIModel    = "gpt-4o"
	defaultEmbeddingModel = "text-embedding-3-small"
)

// clientTimeout is kept under the transport AI-route deadline (55s — see
// internal/transport/http).
const clientTimeout = 45 * time.Second

// openAIMaxTokens bounds output cost on the hosted OpenAI path — generous enough
// for full résumé JSON and cover letters without truncating legitimate output.
const openAIMaxTokens = 4096

// maxChatAttempts bounds retries on transient upstream failures (429/5xx/network).
const maxChatAttempts = 3

// Client calls an OpenAI-compatible chat API for resume parsing and rewriting.
type Client struct {
	apiKey         string
	model          string
	baseURL        string
	chatPath       string
	embeddingPath  string
	provider       string
	structuredJSON bool
	personal       bool
	http           *http.Client
	streamHTTP     *http.Client
	meter          UsageMeter
	guard          SpendGuard
	spendSource    string
	accountReserve AccountSpendReservation
}

type providerEndpoint struct {
	baseURL        string
	chatPath       string
	embeddingPath  string
	defaultModel   string
	structuredJSON bool
}

var providerEndpoints = map[string]providerEndpoint{
	"openai": {
		baseURL:        defaultOpenAIBase,
		chatPath:       "/v1/chat/completions",
		embeddingPath:  "/v1/embeddings",
		defaultModel:   defaultOpenAIModel,
		structuredJSON: true,
	},
	"anthropic": {
		baseURL:      "https://api.anthropic.com",
		chatPath:     "/v1/messages",
		defaultModel: "claude-sonnet-4-6",
	},
	"gemini": {
		baseURL:        "https://generativelanguage.googleapis.com",
		chatPath:       "/v1beta/openai/chat/completions",
		defaultModel:   "gemini-2.5-flash",
		structuredJSON: false,
	},
	"deepseek": {
		baseURL:        "https://api.deepseek.com",
		chatPath:       "/v1/chat/completions",
		defaultModel:   "deepseek-chat",
		structuredJSON: false,
	},
	"xai": {
		baseURL:      "https://api.x.ai",
		chatPath:     "/v1/chat/completions",
		defaultModel: "grok-3-mini",
	},
	"mistral": {
		baseURL:      "https://api.mistral.ai",
		chatPath:     "/v1/chat/completions",
		defaultModel: "mistral-small-latest",
	},
	"groq": {
		baseURL:      "https://api.groq.com",
		chatPath:     "/openai/v1/chat/completions",
		defaultModel: "llama-3.3-70b-versatile",
	},
	"openrouter": {
		baseURL:        "https://openrouter.ai",
		chatPath:       "/api/v1/chat/completions",
		defaultModel:   "openai/gpt-4o-mini",
		structuredJSON: false,
	},
	"ollama": {
		baseURL:      DefaultOllamaBaseURL,
		chatPath:     "/v1/chat/completions",
		defaultModel: "llama3.2",
	},
	"lmstudio": {
		baseURL:      DefaultLMStudioBaseURL,
		chatPath:     "/v1/chat/completions",
		defaultModel: "local-model",
	},
	"custom": {
		baseURL:      "",
		chatPath:     "/v1/chat/completions",
		defaultModel: "default",
	},
}

// ProviderConfig describes a per-profile BYOK LLM client, including optional
// custom or local OpenAI-compatible endpoints.
type ProviderConfig struct {
	Provider   string
	APIKey     string
	Model      string
	BaseURL    string
	AllowLocal bool
}

// IsKeyOptionalProvider reports whether a provider may run without an API key
// (for example local Ollama / LM Studio or keyless custom OpenAI-compatible servers).
func IsKeyOptionalProvider(provider string) bool {
	switch strings.ToLower(strings.TrimSpace(provider)) {
	case "ollama", "lmstudio", "custom":
		return true
	default:
		return false
	}
}

// IsCustomEndpointProvider reports whether a provider honors a user-supplied base URL.
func IsCustomEndpointProvider(provider string) bool {
	switch strings.ToLower(strings.TrimSpace(provider)) {
	case "ollama", "lmstudio", "custom":
		return true
	default:
		return false
	}
}

// sharedLLMHTTPClient reuses pooled TCP/TLS connections across per-call BYOK
// and server LLM clients instead of allocating a fresh client on every call.
// initialDefaultTransport lets tests that replace http.DefaultTransport keep
// intercepting requests.
const streamClientTimeout = 90 * time.Second

var (
	initialDefaultTransport = http.DefaultTransport
	sharedLLMTransport      = func() *http.Transport {
		tr := http.DefaultTransport.(*http.Transport).Clone()
		tr.MaxIdleConnsPerHost = 32
		return tr
	}()
	sharedLLMHTTPClient = egress.NewClient(egress.Options{
		Name:       "llm",
		Timeout:    clientTimeout,
		NoRedirect: true,
		Transport:  sharedLLMTransport,
	})
	sharedLLMStreamHTTPClient = egress.NewClient(egress.Options{
		Name:       "llm_stream",
		Timeout:    streamClientTimeout,
		NoRedirect: true,
		Transport:  sharedLLMTransport,
	})
)

func llmHTTPClient() *http.Client {
	if http.DefaultTransport != initialDefaultTransport {
		return egress.NewClient(egress.Options{
			Name:       "llm",
			Timeout:    clientTimeout,
			NoRedirect: true,
		})
	}
	return sharedLLMHTTPClient
}

func llmStreamHTTPClient() *http.Client {
	if http.DefaultTransport != initialDefaultTransport {
		return egress.NewClient(egress.Options{
			Name:       "llm_stream",
			Timeout:    streamClientTimeout,
			NoRedirect: true,
		})
	}
	return sharedLLMStreamHTTPClient
}

// NewClient returns the server-configured OpenAI client (OPENAI_API_KEY).
func NewClient() *Client {
	return NewClientWithKey(config.LoadOpenAI().APIKey)
}

// NewPlatformChatClients returns all configured server-side chat clients in
// fallback priority order: OpenAI, Anthropic, Gemini.
func NewPlatformChatClients() []*Client {
	var clients []*Client
	if oai := config.LoadOpenAI(); strings.TrimSpace(oai.APIKey) != "" {
		clients = append(clients, NewClientWithKey(oai.APIKey))
	}
	if ant := config.LoadAnthropic(); strings.TrimSpace(ant.APIKey) != "" {
		ep := providerEndpoints["anthropic"]
		base := normalizeBaseURL(ant.BaseURL)
		if base == "" {
			base = ep.baseURL
		}
		model := strings.TrimSpace(ant.Model)
		if model == "" {
			model = ep.defaultModel
		}
		clients = append(clients, &Client{
			apiKey:         strings.TrimSpace(ant.APIKey),
			model:          model,
			baseURL:        base,
			chatPath:       ep.chatPath,
			provider:       "anthropic",
			structuredJSON: ep.structuredJSON,
			http:           llmHTTPClient(),
			streamHTTP:     llmStreamHTTPClient(),
		})
	}
	if gem := config.LoadGemini(); strings.TrimSpace(gem.APIKey) != "" {
		ep := providerEndpoints["gemini"]
		base := normalizeBaseURL(gem.BaseURL)
		if base == "" {
			base = ep.baseURL
		}
		model := strings.TrimSpace(gem.Model)
		if model == "" {
			model = ep.defaultModel
		}
		clients = append(clients, &Client{
			apiKey:         strings.TrimSpace(gem.APIKey),
			model:          model,
			baseURL:        base,
			chatPath:       ep.chatPath,
			provider:       "gemini",
			structuredJSON: ep.structuredJSON,
			http:           llmHTTPClient(),
			streamHTTP:     llmStreamHTTPClient(),
		})
	}
	return clients
}

// NewPlatformChatClient returns the highest-priority configured server-side
// chat client (OpenAI -> Anthropic -> Gemini), or an empty disabled Client.
func NewPlatformChatClient() *Client {
	if clients := NewPlatformChatClients(); len(clients) > 0 {
		return clients[0]
	}
	return NewClientWithKey("")
}

// NewClientWithKey returns a server-configured OpenAI client using the given key.
// The platform may route it through OPENAI_BASE_URL.
func NewClientWithKey(apiKey string) *Client {
	cfg := config.LoadOpenAI()
	base := cfg.BaseURL
	if base == "" {
		base = defaultOpenAIBase
	}
	model := cfg.Model
	if model == "" {
		model = defaultOpenAIModel
	}
	return &Client{
		apiKey:         strings.TrimSpace(apiKey),
		model:          model,
		baseURL:        normalizeBaseURL(base),
		chatPath:       "/v1/chat/completions",
		embeddingPath:  "/v1/embeddings",
		provider:       "openai",
		structuredJSON: true,
		http:           llmHTTPClient(),
		streamHTTP:     llmStreamHTTPClient(),
	}
}

// NewServerClientWithModel is NewClientWithKey for a call that names its model:
// the platform key keeps the operator's OPENAI_BASE_URL routing.
func NewServerClientWithModel(apiKey, model string) *Client {
	client := NewClientWithKey(apiKey)
	if model = strings.TrimSpace(model); model != "" {
		client.model = model
	}
	return client
}

// NewPersonalOpenAIClientWithKey keeps a legacy account key on OpenAI's own
// endpoint instead of inheriting the server's optional platform proxy.
func NewPersonalOpenAIClientWithKey(apiKey string) *Client {
	client := NewClientWithKey(apiKey)
	client.baseURL = defaultOpenAIBase
	client.model = defaultOpenAIModel
	client.personal = true
	return client
}

// NewClientForProvider returns a per-profile client for one supported BYOK
// provider. Built-in cloud endpoints are fixed server-side; custom/local
// providers should use NewClientForProviderWithConfig.
func NewClientForProvider(provider, apiKey, model string) (*Client, error) {
	return NewClientForProviderWithConfig(ProviderConfig{
		Provider:   provider,
		APIKey:     apiKey,
		Model:      model,
		AllowLocal: LocalEndpointsAllowed(),
	})
}

// NewClientForProviderWithConfig builds a per-profile BYOK client for any
// supported cloud, local (Ollama / LM Studio), or custom OpenAI-compatible
// endpoint with SSRF protection on user-supplied base URLs.
func NewClientForProviderWithConfig(cfg ProviderConfig) (*Client, error) {
	provider := strings.ToLower(strings.TrimSpace(cfg.Provider))
	endpoint, ok := providerEndpoints[provider]
	if !ok {
		return nil, fmt.Errorf("unsupported AI provider %q", provider)
	}
	model := strings.TrimSpace(cfg.Model)
	if model == "" {
		model = endpoint.defaultModel
	}
	baseURL := endpoint.baseURL
	chatPath := endpoint.chatPath
	httpClient := llmHTTPClient()
	streamClient := llmStreamHTTPClient()

	if IsCustomEndpointProvider(provider) {
		rawBase := strings.TrimSpace(cfg.BaseURL)
		if rawBase == "" {
			rawBase = endpoint.baseURL
		}
		if rawBase == "" {
			return nil, fmt.Errorf("base URL is required for %s provider", provider)
		}
		// Per-dial DNS/IP verification happens in customLLMHTTPClient; validate syntax
		// and IP literals here without blocking construction on a DNS lookup.
		validatedBase, validatedChatPath, _, err := validateCustomBaseURLSyntax(rawBase, cfg.AllowLocal)
		if err != nil {
			return nil, err
		}
		baseURL = validatedBase
		chatPath = validatedChatPath
		httpClient = customLLMHTTPClient(cfg.AllowLocal)
		streamClient = customLLMStreamHTTPClient(cfg.AllowLocal)
	}

	return &Client{
		apiKey:         strings.TrimSpace(cfg.APIKey),
		model:          model,
		baseURL:        baseURL,
		chatPath:       chatPath,
		embeddingPath:  endpoint.embeddingPath,
		provider:       provider,
		structuredJSON: endpoint.structuredJSON,
		personal:       true,
		http:           httpClient,
		streamHTTP:     streamClient,
	}, nil
}

func (c *Client) IsPersonal() bool {
	return c != nil && c.personal
}

func (c *Client) Provider() string {
	if c == nil {
		return ""
	}
	return c.provider
}

func (c *Client) SupportsEmbeddings() bool {
	return c != nil && c.embeddingPath != ""
}

func (c *Client) WithoutEmbeddings() *Client {
	if !c.SupportsEmbeddings() {
		return c
	}
	clone := *c
	clone.embeddingPath = ""
	return &clone
}

func (c *Client) Model() string {
	if c == nil {
		return ""
	}
	return c.model
}

// WithModel returns a copy of c configured to use the specified model when non-empty.
func (c *Client) WithModel(model string) *Client {
	if c == nil {
		return nil
	}
	model = strings.TrimSpace(model)
	if model == "" || strings.ContainsAny(model, "\r\n\t") || len(model) > 200 || model == c.model {
		return c
	}
	clone := *c
	clone.model = model
	return &clone
}

// ValidateCredentials performs the smallest real chat request supported by all
// configured compatibility providers. It validates both the secret and model
// before a working credential is replaced in the account vault.
func (c *Client) ValidateCredentials(ctx context.Context) error {
	if c == nil || !c.Enabled() {
		return fmt.Errorf("AI credentials are not configured")
	}
	maxTokens := 16
	if c.reasoningModel() {
		// Reasoning models (o-series, gpt-5) spend reasoning tokens inside
		// max_completion_tokens, so 1 token can fail or yield empty choices.
		maxTokens = 64
	}
	req := c.newChatRequest([]chatMessage{{Role: "user", Content: "Reply OK."}}, 0, maxTokens)
	body, err := json.Marshal(req)
	if err != nil {
		return err
	}
	raw, err := c.doChat(ctx, body)
	if err != nil {
		return err
	}
	var out chatResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return fmt.Errorf("%s returned an invalid validation response", c.provider)
	}
	if out.Error != nil || len(out.Choices) == 0 {
		return fmt.Errorf("%s rejected the key or model", c.provider)
	}
	return nil
}

func (c *Client) Enabled() bool {
	if c == nil {
		return false
	}
	if c.apiKey != "" {
		return true
	}
	return IsKeyOptionalProvider(c.provider) && c.baseURL != ""
}

func (c *Client) chatURL() string {
	return c.baseURL + c.chatPath
}

func normalizeBaseURL(base string) string {
	return strings.TrimRight(strings.TrimSpace(base), "/")
}
