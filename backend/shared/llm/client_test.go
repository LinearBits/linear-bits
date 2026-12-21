package llm

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestNewClient(t *testing.T) {
	t.Setenv("OPENAI_BASE_URL", "")
	t.Setenv("OPENAI_API_KEY", "")
	t.Setenv("OPENAI_MODEL", "")
	c := NewClient()
	if c == nil {
		t.Fatal("expected non-nil client")
	}
	if c.Enabled() {
		t.Fatal("expected disabled client without API key")
	}
	if c.baseURL != defaultOpenAIBase {
		t.Fatalf("baseURL=%q want %q", c.baseURL, defaultOpenAIBase)
	}
}

func TestNewClientWithKey(t *testing.T) {
	t.Setenv("OPENAI_BASE_URL", "")
	c := NewClientWithKey("sk-user")
	if c.baseURL != defaultOpenAIBase {
		t.Fatalf("baseURL=%q want openai default", c.baseURL)
	}
	if !c.Enabled() {
		t.Fatal("expected enabled with key")
	}
}

func TestCompleteText_HitsConfigurableBaseURL(t *testing.T) {
	var gotAuth string
	var gotPath string
	var gotBody map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath = r.URL.Path
		gotAuth = r.Header.Get("Authorization")
		_ = json.NewDecoder(r.Body).Decode(&gotBody)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": "pong"}},
			},
		})
	}))
	t.Cleanup(srv.Close)

	t.Setenv("OPENAI_BASE_URL", srv.URL)
	t.Setenv("OPENAI_API_KEY", "sk-test")
	t.Setenv("OPENAI_MODEL", "gpt-4o")
	c := NewClient()

	out, err := c.Complete(context.Background(), "You are a coach.", "Why us?")
	if err != nil {
		t.Fatal(err)
	}
	if out != "pong" {
		t.Fatalf("got %q", out)
	}
	if gotPath != "/v1/chat/completions" {
		t.Fatalf("path=%q", gotPath)
	}
	if !strings.HasPrefix(gotAuth, "Bearer sk-test") {
		t.Fatalf("auth=%q", gotAuth)
	}
	if maxTok, ok := gotBody["max_tokens"].(float64); !ok || int(maxTok) != openAIMaxTokens {
		t.Fatalf("max_tokens=%v want %d", gotBody["max_tokens"], openAIMaxTokens)
	}
}

func TestCompleteLongJSON_OpenAIUsesStructuredSchemaAndLongBudget(t *testing.T) {
	var body map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewDecoder(r.Body).Decode(&body)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": `{"contact":{"name":"A","email":"","phone":"","location":"","links":[]},"summary":"","skills":[],"experience":[],"projects":[],"education":[],"certifications":[],"awards":[],"publications":[],"languages":[]}`}},
			},
		})
	}))
	t.Cleanup(srv.Close)

	t.Setenv("OPENAI_BASE_URL", srv.URL)
	t.Setenv("OPENAI_API_KEY", "sk-test")
	c := NewClient()
	res, err := c.CompleteLongJSON(context.Background(), "", "Jane Doe engineer", "resume", ResumeMappingSchema(), 1<<20)
	if err != nil {
		t.Fatal(err)
	}
	if !json.Valid(res.Raw) {
		t.Fatalf("invalid json: %s", res.Raw)
	}
	if maxTokens, _ := body["max_tokens"].(float64); int(maxTokens) != longReplyMaxTokens {
		t.Fatalf("max_tokens=%v want %d", body["max_tokens"], longReplyMaxTokens)
	}
	responseFormat, ok := body["response_format"].(map[string]any)
	if !ok {
		t.Fatalf("expected response_format, got %#v", body["response_format"])
	}
	if responseFormat["type"] != "json_schema" {
		t.Fatalf("response_format type=%v", responseFormat["type"])
	}
}

func TestPersonalOpenAIKeyIgnoresPlatformEndpointAndModel(t *testing.T) {
	t.Setenv("OPENAI_BASE_URL", "https://gateway.example.test/v1/")
	t.Setenv("OPENAI_MODEL", "platform-only-model")
	platform := NewClientWithKey("server-owned")
	if platform.baseURL != "https://gateway.example.test/v1" || platform.model != "platform-only-model" {
		t.Fatalf("platform client base=%q model=%q", platform.baseURL, platform.model)
	}
	account, err := NewClientForProvider("openai", "account-owned", "")
	if err != nil {
		t.Fatal(err)
	}
	for _, client := range []*Client{NewPersonalOpenAIClientWithKey("account-owned"), account} {
		if client.baseURL != defaultOpenAIBase || client.model != defaultOpenAIModel {
			t.Fatalf("personal client base=%q model=%q", client.baseURL, client.model)
		}
	}
}

func TestEveryPersonalProviderValidatesOnItsOwnChatContract(t *testing.T) {
	t.Setenv("OPENAI_BASE_URL", "https://gateway.example.test")
	for _, tc := range []struct {
		provider string
		baseURL  string
		path     string
		model    string
	}{
		{"openai", "https://api.openai.com", "/v1/chat/completions", "gpt-4o"},
		{"anthropic", "https://api.anthropic.com", "/v1/messages", "claude-sonnet-4-6"},
		{"gemini", "https://generativelanguage.googleapis.com", "/v1beta/openai/chat/completions", "gemini-2.5-flash"},
		{"deepseek", "https://api.deepseek.com", "/v1/chat/completions", "deepseek-chat"},
		{"xai", "https://api.x.ai", "/v1/chat/completions", "grok-3-mini"},
		{"mistral", "https://api.mistral.ai", "/v1/chat/completions", "mistral-small-latest"},
		{"groq", "https://api.groq.com", "/openai/v1/chat/completions", "llama-3.3-70b-versatile"},
		{"openrouter", "https://openrouter.ai", "/api/v1/chat/completions", "openai/gpt-4o-mini"},
	} {
		t.Run(tc.provider, func(t *testing.T) {
			client, err := NewClientForProvider(tc.provider, "customer-key", "")
			if err != nil {
				t.Fatal(err)
			}
			if client.baseURL != tc.baseURL || client.chatPath != tc.path || client.model != tc.model {
				t.Fatalf("provider route base=%q path=%q model=%q", client.baseURL, client.chatPath, client.model)
			}
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.URL.Path != tc.path {
					t.Errorf("path=%q want %q", r.URL.Path, tc.path)
				}
				if tc.provider == "anthropic" {
					if r.Header.Get("x-api-key") != "customer-key" || r.Header.Get("Authorization") != "" {
						t.Error("Anthropic credential headers are wrong")
					}
					_, _ = w.Write([]byte(`{"content":[{"type":"text","text":"OK"}]}`))
				} else {
					if r.Header.Get("Authorization") != "Bearer customer-key" {
						t.Error("provider bearer credential is wrong")
					}
					_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"OK"}}]}`))
				}
			}))
			defer server.Close()
			client.baseURL = server.URL
			client.http = server.Client()
			if err := client.ValidateCredentials(context.Background()); err != nil {
				t.Fatal(err)
			}
		})
	}
}

func TestAnthropicUsesNativeMessagesContract(t *testing.T) {
	var body map[string]any
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/messages" {
			t.Errorf("path=%q", r.URL.Path)
		}
		if r.Header.Get("x-api-key") != "sk-ant-test" || r.Header.Get("anthropic-version") == "" {
			t.Errorf("missing Anthropic auth headers")
		}
		if r.Header.Get("Authorization") != "" {
			t.Errorf("native Anthropic request must not send bearer auth")
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"content": []map[string]string{{"type": "text", "text": "pong"}},
		})
	}))
	t.Cleanup(server.Close)
	client := &Client{
		apiKey:   "sk-ant-test",
		model:    "claude-sonnet-4-6",
		baseURL:  server.URL,
		chatPath: "/v1/messages",
		provider: "anthropic",
		http:     server.Client(),
	}
	output, err := client.completeText(context.Background(), "system instruction", "hello")
	if err != nil {
		t.Fatal(err)
	}
	if output != "pong" || body["system"] != "system instruction" || int(body["max_tokens"].(float64)) != openAIMaxTokens {
		t.Fatalf("unexpected native contract body=%#v output=%q", body, output)
	}
}

func TestCompatibilityJSONIsCappedAndSchemaValidated(t *testing.T) {
	var body map[string]any
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewDecoder(r.Body).Decode(&body)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{{"message": map[string]string{"content": `{"name":"Ada"}`}}},
		})
	}))
	t.Cleanup(server.Close)
	client := &Client{
		apiKey:   "gsk-test",
		model:    "model",
		baseURL:  server.URL,
		chatPath: "/chat",
		provider: "groq",
		http:     server.Client(),
	}
	schema := map[string]any{
		"type":                 "object",
		"properties":           map[string]any{"name": map[string]any{"type": "string"}},
		"required":             []string{"name"},
		"additionalProperties": false,
	}
	if _, err := client.completeJSON(context.Background(), "return a name", "person", schema); err != nil {
		t.Fatal(err)
	}
	if int(body["max_tokens"].(float64)) != openAIMaxTokens {
		t.Fatalf("max_tokens=%v", body["max_tokens"])
	}
	if _, exists := body["response_format"]; exists {
		t.Fatal("compatibility provider must not receive strict response_format")
	}
}

func TestValidateJSONSchemaRejectsMissingAndTrailingValues(t *testing.T) {
	schema := map[string]any{
		"type":       "object",
		"properties": map[string]any{"name": map[string]any{"type": "string"}},
		"required":   []string{"name"},
	}
	if err := validateJSONSchema([]byte(`{}`), schema); err == nil {
		t.Fatal("missing required field was accepted")
	}
	if err := validateJSONSchema([]byte(`{"name":"Ada"} {"name":"Grace"}`), schema); err == nil {
		t.Fatal("trailing JSON value was accepted")
	}
}

func TestDoPostDoesNotReturnUpstreamBody(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, `{"error":"secret account detail"}`, http.StatusUnauthorized)
	}))
	t.Cleanup(server.Close)
	client := &Client{apiKey: "sk-test", provider: "openai", http: server.Client()}
	_, err := client.doPost(context.Background(), server.URL, []byte(`{}`))
	if err == nil {
		t.Fatal("expected upstream error")
	}
	if strings.Contains(err.Error(), "secret account detail") {
		t.Fatalf("upstream body leaked: %v", err)
	}
}

func TestDoPostCreditExhaustionFailsFastWithoutLeakingBody(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls++
		w.WriteHeader(http.StatusTooManyRequests)
		_, _ = w.Write([]byte(`{"error":{"type":"insufficient_quota","code":"credit_balance_exhausted","message":"private account detail"}}`))
	}))
	t.Cleanup(server.Close)
	client := &Client{apiKey: "sk-test", provider: "openai", http: server.Client()}
	_, err := client.doPost(context.Background(), server.URL, []byte(`{}`))
	if !errors.Is(err, ErrCreditExhausted) {
		t.Fatalf("expected exhausted credit, got %v", err)
	}
	if calls != 1 {
		t.Fatalf("exhausted credit should not retry, got %d calls", calls)
	}
	if strings.Contains(err.Error(), "private account detail") {
		t.Fatalf("upstream body leaked: %v", err)
	}
}

func TestOpenAICreditExhaustedIgnoresRateLimit(t *testing.T) {
	if openAICreditExhausted([]byte(`{"error":{"type":"rate_limit_error","code":"rate_limit_exceeded"}}`)) {
		t.Fatal("rate limiting should remain retryable")
	}
}

func TestRetryDelayCapsRetryAfterHint(t *testing.T) {
	if got := retryDelay(1, time.Hour); got != maxRetryAfter {
		t.Fatalf("retryDelay(1, 1h)=%v want %v", got, maxRetryAfter)
	}
	if got := retryDelay(1, 2*time.Second); got != 2*time.Second {
		t.Fatalf("retryDelay(1, 2s)=%v want 2s", got)
	}
	if got := retryDelay(2, 0); got < 250*time.Millisecond || got >= 500*time.Millisecond {
		t.Fatalf("retryDelay(2, 0)=%v, want in [250ms, 500ms)", got)
	}
}

func TestOpenAIReasoningModelsGetCompletionBudgetAndDefaultTemperature(t *testing.T) {
	for _, tc := range []struct {
		model     string
		reasoning bool
	}{
		{"gpt-4o", false},
		{"gpt-4.1-mini", false},
		{"gpt-5", true},
		{"gpt-5.2-mini", true},
		{"o3", true},
		{"o4-mini", true},
	} {
		t.Run(tc.model, func(t *testing.T) {
			var bodies []map[string]any
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				var body map[string]any
				_ = json.NewDecoder(r.Body).Decode(&body)
				bodies = append(bodies, body)
				_ = json.NewEncoder(w).Encode(map[string]any{
					"choices": []map[string]any{{"message": map[string]string{"content": "OK"}}},
				})
			}))
			t.Cleanup(server.Close)
			client := &Client{
				apiKey:   "sk-test",
				model:    tc.model,
				baseURL:  server.URL,
				chatPath: "/v1/chat/completions",
				provider: "openai",
				http:     server.Client(),
			}
			if err := client.ValidateCredentials(context.Background()); err != nil {
				t.Fatal(err)
			}
			if _, err := client.Complete(context.Background(), "system", "question"); err != nil {
				t.Fatal(err)
			}
			wantValidateBudget := float64(16)
			if tc.reasoning {
				wantValidateBudget = 64
			}
			for index, wantBudget := range []float64{wantValidateBudget, openAIMaxTokens} {
				body := bodies[index]
				_, maxTokens := body["max_tokens"]
				_, temperature := body["temperature"]
				completion, hasCompletion := body["max_completion_tokens"]
				if tc.reasoning && (maxTokens || temperature || !hasCompletion || completion != wantBudget) {
					t.Fatalf("reasoning request %d body=%#v", index, body)
				}
				if !tc.reasoning && (!maxTokens || !temperature || hasCompletion || body["max_tokens"] != wantBudget) {
					t.Fatalf("chat request %d body=%#v", index, body)
				}
			}
		})
	}
}

func TestLLMClientDoesNotFollowRedirects(t *testing.T) {
	var redirected bool
	sink := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		redirected = true
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"leaked"}}]}`))
	}))
	defer sink.Close()

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, sink.URL+"/steal", http.StatusFound)
	}))
	defer srv.Close()

	t.Setenv("OPENAI_BASE_URL", srv.URL)
	client := NewClientWithKey("sk-secret")
	if _, err := client.Complete(context.Background(), "sys", "hello"); err == nil {
		t.Fatal("expected redirect response to fail instead of following")
	}
	if redirected {
		t.Fatal("shared LLM HTTP client followed a redirect and could leak credentials")
	}
}
