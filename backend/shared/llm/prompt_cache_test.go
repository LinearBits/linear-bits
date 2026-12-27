package llm

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestCompleteJSONCached_OpenAIPrefixAndKey(t *testing.T) {
	var gotBody map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewDecoder(r.Body).Decode(&gotBody)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": `{"ok":true}`}},
			},
			"usage": map[string]any{
				"prompt_tokens":     1400,
				"completion_tokens": 120,
				"prompt_tokens_details": map[string]any{
					"cached_tokens": 1100,
				},
			},
		})
	}))
	t.Cleanup(srv.Close)

	t.Setenv("OPENAI_BASE_URL", srv.URL)
	t.Setenv("OPENAI_API_KEY", "sk-test")
	c := NewClient()
	schema := map[string]any{
		"type":                 "object",
		"properties":           map[string]any{"ok": map[string]any{"type": "boolean"}},
		"required":             []string{"ok"},
		"additionalProperties": false,
	}

	res, err := c.CompleteJSONCached(
		context.Background(),
		"Static rules.",
		"Distilled JD delta.",
		"test_schema",
		schema,
		512,
		PromptCacheOptions{
			CachedPrefix:   "Canonical Base Resume JSON",
			PromptCacheKey: "resume-abc-hash123",
		},
	)
	if err != nil {
		t.Fatal(err)
	}
	if res.CachedPromptTokens != 1100 || res.PromptTokens != 1400 || res.CompletionTokens != 120 {
		t.Fatalf("unexpected usage: %+v", res)
	}
	if gotBody["prompt_cache_key"] != "resume-abc-hash123" {
		t.Fatalf("prompt_cache_key=%v", gotBody["prompt_cache_key"])
	}
	msgs := gotBody["messages"].([]any)
	sys := msgs[0].(map[string]any)["content"].(string)
	user := msgs[1].(map[string]any)["content"].(string)
	if !strings.Contains(sys, "Canonical Base Resume JSON") {
		t.Fatalf("expected cached prefix in system message, got %q", sys)
	}
	if user != "Distilled JD delta." {
		t.Fatalf("expected variable JD in user message, got %q", user)
	}
}

func TestCompleteJSONCached_AnthropicCacheControl(t *testing.T) {
	var gotBody map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewDecoder(r.Body).Decode(&gotBody)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"content": []map[string]any{{"type": "text", "text": `{"ok":true}`}},
			"usage": map[string]any{
				"input_tokens":                200,
				"output_tokens":               80,
				"cache_read_input_tokens":     950,
				"cache_creation_input_tokens": 0,
			},
		})
	}))
	t.Cleanup(srv.Close)

	c, err := NewClientForProvider("anthropic", "sk-ant-test", "claude-sonnet-4-6")
	if err != nil {
		t.Fatal(err)
	}
	c.baseURL = srv.URL

	schema := map[string]any{
		"type":                 "object",
		"properties":           map[string]any{"ok": map[string]any{"type": "boolean"}},
		"required":             []string{"ok"},
		"additionalProperties": false,
	}

	res, err := c.CompleteJSONCached(
		context.Background(),
		"Static system instructions.",
		"Variable JD delta.",
		"test_schema",
		schema,
		512,
		PromptCacheOptions{
			CachedPrefix:   "Canonical Base Resume Context",
			PromptCacheKey: "resume-abc-hash123",
		},
	)
	if err != nil {
		t.Fatal(err)
	}
	if res.CachedPromptTokens != 950 || res.PromptTokens != 1150 || res.CompletionTokens != 80 {
		t.Fatalf("unexpected usage: %+v", res)
	}
	blocks, ok := gotBody["system"].([]any)
	if !ok || len(blocks) != 2 {
		t.Fatalf("expected 2 anthropic system blocks, got %#v", gotBody["system"])
	}
	cachedBlock := blocks[1].(map[string]any)
	cc, ok := cachedBlock["cache_control"].(map[string]any)
	if !ok || cc["type"] != "ephemeral" {
		t.Fatalf("expected ephemeral cache_control on prefix block, got %#v", cachedBlock)
	}
	if cachedBlock["text"] != "Canonical Base Resume Context" {
		t.Fatalf("unexpected prefix text: %v", cachedBlock["text"])
	}
}

func TestCompleteJSONCached_GeminiOmitsOpenAICacheKey(t *testing.T) {
	var gotBody map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewDecoder(r.Body).Decode(&gotBody)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []map[string]any{
				{"message": map[string]string{"content": `{"ok":true}`}},
			},
		})
	}))
	t.Cleanup(srv.Close)

	c, err := NewClientForProvider("gemini", "sk-gem-test", "gemini-2.5-flash")
	if err != nil {
		t.Fatal(err)
	}
	c.baseURL = srv.URL

	schema := map[string]any{
		"type":                 "object",
		"properties":           map[string]any{"ok": map[string]any{"type": "boolean"}},
		"required":             []string{"ok"},
		"additionalProperties": false,
	}
	_, err = c.CompleteJSONCached(
		context.Background(),
		"Static system.",
		"Variable JD.",
		"test_schema",
		schema,
		512,
		PromptCacheOptions{
			CachedPrefix:   "Stable Resume Prefix",
			PromptCacheKey: "resume-abc",
		},
	)
	if err != nil {
		t.Fatal(err)
	}
	if _, exists := gotBody["prompt_cache_key"]; exists {
		t.Fatalf("prompt_cache_key must not be sent to non-openai providers")
	}
	msgs := gotBody["messages"].([]any)
	sys := msgs[0].(map[string]any)["content"].(string)
	if !strings.Contains(sys, "Stable Resume Prefix") {
		t.Fatalf("expected stable prefix in system prompt for gemini implicit cache, got %q", sys)
	}
}
