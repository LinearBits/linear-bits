package llm

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"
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
		defaultModel:   "gemini-3.5-flash",
		structuredJSON: false,
	},
	"xai": {
		baseURL:      "https://api.x.ai",
		chatPath:     "/v1/chat/completions",
		defaultModel: "grok-4",
	},
	"mistral": {
		baseURL:      "https://api.mistral.ai",
		chatPath:     "/v1/chat/completions",
		defaultModel: "mistral-small-latest",
	},
	"groq": {
		baseURL:      "https://api.groq.com",
		chatPath:     "/openai/v1/chat/completions",
		defaultModel: "openai/gpt-oss-20b",
	},
	"openrouter": {
		baseURL:        "https://openrouter.ai",
		chatPath:       "/api/v1/chat/completions",
		defaultModel:   "openai/gpt-5.2",
		structuredJSON: false,
	},
}

// sharedLLMHTTPClient reuses pooled TCP/TLS connections across per-call BYOK
// and server LLM clients instead of allocating a fresh client on every call.
// initialDefaultTransport lets tests that replace http.DefaultTransport keep
// intercepting requests.
var (
	noRedirect = func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	}
	initialDefaultTransport = http.DefaultTransport
	sharedLLMHTTPClient     = func() *http.Client {
		tr := http.DefaultTransport.(*http.Transport).Clone()
		tr.MaxIdleConnsPerHost = 32
		return &http.Client{
			Timeout:       clientTimeout,
			Transport:     tr,
			CheckRedirect: noRedirect,
		}
	}()
)

func llmHTTPClient() *http.Client {
	if http.DefaultTransport != initialDefaultTransport {
		return &http.Client{Timeout: clientTimeout, CheckRedirect: noRedirect}
	}
	return sharedLLMHTTPClient
}

// NewClient returns the server-configured OpenAI client (OPENAI_API_KEY).
func NewClient() *Client {
	return NewClientWithKey(os.Getenv("OPENAI_API_KEY"))
}

// NewClientWithKey returns a server-configured OpenAI client using the given key.
// The platform may route it through OPENAI_BASE_URL.
func NewClientWithKey(apiKey string) *Client {
	base := strings.TrimSpace(os.Getenv("OPENAI_BASE_URL"))
	if base == "" {
		base = defaultOpenAIBase
	}
	model := strings.TrimSpace(os.Getenv("OPENAI_MODEL"))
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
// provider. Endpoints are fixed server-side so stored settings cannot become an
// SSRF vector; only the provider's model identifier is user-selectable.
func NewClientForProvider(provider, apiKey, model string) (*Client, error) {
	provider = strings.ToLower(strings.TrimSpace(provider))
	endpoint, ok := providerEndpoints[provider]
	if !ok {
		return nil, fmt.Errorf("unsupported AI provider %q", provider)
	}
	model = strings.TrimSpace(model)
	if model == "" {
		model = endpoint.defaultModel
	}
	return &Client{
		apiKey:         strings.TrimSpace(apiKey),
		model:          model,
		baseURL:        endpoint.baseURL,
		chatPath:       endpoint.chatPath,
		embeddingPath:  endpoint.embeddingPath,
		provider:       provider,
		structuredJSON: endpoint.structuredJSON,
		personal:       true,
		http:           llmHTTPClient(),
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
	req := c.newChatRequest([]chatMessage{{Role: "user", Content: "Reply OK."}}, 0, 1)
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
	return c.apiKey != ""
}

func (c *Client) chatURL() string {
	return c.baseURL + c.chatPath
}

func normalizeBaseURL(base string) string {
	return strings.TrimRight(strings.TrimSpace(base), "/")
}
