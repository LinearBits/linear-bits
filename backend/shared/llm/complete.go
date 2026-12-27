package llm

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"unicode/utf8"
)

type chatRequest struct {
	Model               string          `json:"model"`
	Messages            []chatMessage   `json:"messages"`
	ResponseFormat      *responseFormat `json:"response_format,omitempty"`
	Temperature         *float64        `json:"temperature,omitempty"`
	MaxTokens           int             `json:"max_tokens,omitempty"`
	MaxCompletionTokens int             `json:"max_completion_tokens,omitempty"`
	PromptCacheKey      string          `json:"prompt_cache_key,omitempty"`
}

// PromptCacheOptions configures provider-native prompt prefix caching.
// CachedPrefix holds stable text (e.g. a candidate's canonical résumé context)
// that remains identical across repeated tailoring calls while only the
// variable userPrompt suffix changes.
type PromptCacheOptions struct {
	CachedPrefix   string
	PromptCacheKey string
}

// JSONResult pairs a validated structured JSON response with token telemetry
// reported by the upstream provider (including prompt-cache reads when present).
type JSONResult struct {
	Raw                json.RawMessage
	PromptTokens       int
	CompletionTokens   int
	CachedPromptTokens int
}

// newChatRequest sets the sampling temperature and output budget the model
// accepts: OpenAI reasoning models (o-series, gpt-5) reject max_tokens and
// any temperature but the default, and take the budget as
// max_completion_tokens.
func (c *Client) newChatRequest(messages []chatMessage, temperature float64, maxTokens int) chatRequest {
	req := chatRequest{Model: c.model, Messages: messages}
	if c.reasoningModel() {
		req.MaxCompletionTokens = maxTokens
		return req
	}
	req.Temperature = &temperature
	req.MaxTokens = maxTokens
	return req
}

func (c *Client) reasoningModel() bool {
	if c.provider != "openai" {
		return false
	}
	model := strings.ToLower(c.model)
	if strings.HasPrefix(model, "gpt-5") {
		return true
	}
	return len(model) > 1 && model[0] == 'o' && model[1] >= '0' && model[1] <= '9'
}

type chatMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type responseFormat struct {
	Type       string         `json:"type"`
	JSONSchema map[string]any `json:"json_schema"`
}

type chatResponse struct {
	Choices []struct {
		Message struct {
			Content string `json:"content"`
		} `json:"message"`
		FinishReason string `json:"finish_reason"`
	} `json:"choices"`
	Error *struct {
		Message string `json:"message"`
	} `json:"error"`
	Usage *usageBlock `json:"usage"`
}

func (c *Client) completeText(ctx context.Context, system, userPrompt string) (string, error) {
	return c.completeTextBounded(ctx, system, userPrompt, openAIMaxTokens)
}

func (c *Client) completeTextBounded(ctx context.Context, system, userPrompt string, maxTokens int) (string, error) {
	if maxTokens < 64 {
		maxTokens = 64
	}
	if maxTokens > openAIMaxTokens {
		maxTokens = openAIMaxTokens
	}
	// Bound OpenAI output cost while leaving room for full letters/answers.
	req := c.newChatRequest([]chatMessage{
		{Role: "system", Content: system},
		{Role: "user", Content: userPrompt},
	}, 0.4, maxTokens)
	body, err := json.Marshal(req)
	if err != nil {
		return "", err
	}
	raw, err := c.doChat(ctx, body)
	if err != nil {
		return "", err
	}
	var out chatResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", err
	}
	c.meterUsage(ctx, "chat", c.model, out.Usage)
	if out.Error != nil && out.Error.Message != "" {
		return "", fmt.Errorf("%s returned an error response", c.provider)
	}
	if len(out.Choices) == 0 {
		return "", fmt.Errorf("%s: empty response", c.provider)
	}
	text := strings.TrimSpace(out.Choices[0].Message.Content)
	if text == "" {
		// A reasoning model that spends its whole budget thinking answers with
		// nothing; saved as a success it became a blank letter.
		return "", c.emptyReplyError(out.Choices[0].FinishReason)
	}
	return text, nil
}

// CompleteJSON sends a structured-JSON prompt using the provider's native
// JSON schema support when available, or prompt-guided JSON extraction +
// local schema validation otherwise.
func (c *Client) CompleteJSON(ctx context.Context, systemPrompt, userPrompt, schemaName string, schema map[string]any, maxTokens int) (json.RawMessage, error) {
	res, err := c.CompleteJSONCached(ctx, systemPrompt, userPrompt, schemaName, schema, maxTokens, PromptCacheOptions{})
	if err != nil {
		return nil, err
	}
	return res.Raw, nil
}

// CompleteJSONCached is CompleteJSON with provider-native prompt prefix
// caching and token usage telemetry. When cache.CachedPrefix is set, the
// static instructions and CachedPrefix form an invariant prefix ahead of the
// variable userPrompt so Anthropic (cache_control ephemeral), OpenAI
// (prompt_cache_key + prefix cache), and Gemini/OpenAI-compatible providers
// can reuse the cached prefix across repeated calls on the same résumé.
func (c *Client) CompleteJSONCached(
	ctx context.Context,
	systemPrompt, userPrompt, schemaName string,
	schema map[string]any,
	maxTokens int,
	cache PromptCacheOptions,
) (JSONResult, error) {
	if !c.Enabled() {
		return JSONResult{}, errNotConfigured()
	}
	if maxTokens < 128 {
		maxTokens = openAIMaxTokens
	}
	if maxTokens > openAIMaxTokens {
		maxTokens = openAIMaxTokens
	}
	return c.completeJSONWithCache(ctx, systemPrompt, userPrompt, schemaName, schema, maxTokens, cache)
}

// longReplyMaxTokens bounds the replies that hold a whole document.
const longReplyMaxTokens = 8192

// CompleteLongJSON is CompleteJSON for a reply that holds a whole document,
// such as a read résumé, with the token usage the provider reported.
func (c *Client) CompleteLongJSON(ctx context.Context, systemPrompt, userPrompt, schemaName string, schema map[string]any, maxTokens int) (JSONResult, error) {
	if !c.Enabled() {
		return JSONResult{}, errNotConfigured()
	}
	return c.completeJSONWithCache(ctx, systemPrompt, userPrompt, schemaName, schema, min(maxTokens, longReplyMaxTokens), PromptCacheOptions{})
}

// StructuredJSON reports whether the provider enforces JSON schemas itself. A
// prompt for one that does not has to describe the shape in words.
func (c *Client) StructuredJSON() bool { return c != nil && c.structuredJSON }

func (c *Client) completeJSON(ctx context.Context, userPrompt, schemaName string, schema map[string]any) (json.RawMessage, error) {
	return c.completeJSONBudget(ctx, userPrompt, schemaName, schema, openAIMaxTokens)
}

// completeJSONBudget is completeJSON with its own output budget, for replies
// that restate a whole résumé (a translation of a long one runs past the
// default).
func (c *Client) completeJSONBudget(ctx context.Context, userPrompt, schemaName string, schema map[string]any, maxTokens int) (json.RawMessage, error) {
	res, err := c.completeJSONWithCache(ctx, ResumeCoachSystemPrompt, userPrompt, schemaName, schema, maxTokens, PromptCacheOptions{})
	if err != nil {
		return nil, err
	}
	return res.Raw, nil
}

// ResumeCoachSystemPrompt is the system prompt of this package's own JSON
// résumé prompts; pass it to CompleteJSON to get the same behaviour.
const ResumeCoachSystemPrompt = "You are a professional resume parser and career coach. Output valid JSON only."

func (c *Client) completeJSONWithCache(
	ctx context.Context,
	systemPrompt, userPrompt, schemaName string,
	schema map[string]any,
	maxTokens int,
	cache PromptCacheOptions,
) (JSONResult, error) {
	if strings.TrimSpace(systemPrompt) == "" {
		systemPrompt = "Output valid JSON only."
	}
	if !c.structuredJSON {
		systemPrompt += " Respond with a single JSON object only — no markdown fences or extra text."
	}
	prefix := strings.TrimSpace(cache.CachedPrefix)
	cacheKey := truncate(strings.TrimSpace(cache.PromptCacheKey), 64)

	systemContent := systemPrompt
	if prefix != "" && c.provider != "anthropic" {
		systemContent = systemPrompt + "\n\n" + prefix
	}
	req := c.newChatRequest([]chatMessage{
		{Role: "system", Content: systemContent},
		{Role: "user", Content: userPrompt},
	}, 0.2, maxTokens)
	if c.provider == "openai" && cacheKey != "" {
		req.PromptCacheKey = cacheKey
	}
	// Compatibility APIs vary in structured-output support. Prompt-only JSON is
	// used unless the selected endpoint guarantees OpenAI's strict schema shape.
	if c.structuredJSON {
		req.ResponseFormat = &responseFormat{
			Type: "json_schema",
			JSONSchema: map[string]any{
				"name":   schemaName,
				"strict": true,
				"schema": providerSchema(schema),
			},
		}
	}

	body, err := json.Marshal(req)
	if err != nil {
		return JSONResult{}, err
	}

	var raw []byte
	if c.provider == "anthropic" && prefix != "" {
		raw, err = c.doChatAnthropicCached(ctx, body, prefix)
	} else {
		raw, err = c.doChat(ctx, body)
	}
	if err != nil {
		return JSONResult{}, err
	}

	var out chatResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return JSONResult{}, err
	}
	// A reply that is rejected below was still billed; reasoning models spend
	// the whole token budget and come back with empty content.
	c.meterUsage(ctx, "chat", c.model, out.Usage)
	if out.Error != nil && out.Error.Message != "" {
		return JSONResult{}, fmt.Errorf("%s returned an error response", c.provider)
	}
	if len(out.Choices) == 0 {
		return JSONResult{}, fmt.Errorf("%s: empty response", c.provider)
	}
	finishReason := out.Choices[0].FinishReason
	if out.Choices[0].Message.Content == "" {
		return JSONResult{}, c.emptyReplyError(finishReason)
	}

	content := strings.TrimSpace(out.Choices[0].Message.Content)
	content = stripMarkdownJSONFence(content)
	if err := validateJSONSchema([]byte(content), schema); err != nil {
		if replyTruncated(finishReason) {
			return JSONResult{}, fmt.Errorf("%s cut the %s reply off at the %d-token limit: %w", c.provider, schemaName, maxTokens, err)
		}
		return JSONResult{}, fmt.Errorf("%s returned JSON that does not match %s: %w", c.provider, schemaName, err)
	}
	result := JSONResult{Raw: json.RawMessage(content)}
	if out.Usage != nil {
		result.PromptTokens = out.Usage.PromptTokens
		result.CompletionTokens = out.Usage.CompletionTokens
		result.CachedPromptTokens = out.Usage.cachedPromptTokens()
	}
	return result, nil
}

// replyTruncated reports a reply the provider cut at the output limit: OpenAI
// says "length", Anthropic "max_tokens".
func replyTruncated(finishReason string) bool {
	return finishReason == "length" || finishReason == "max_tokens"
}

func (c *Client) emptyReplyError(finishReason string) error {
	if replyTruncated(finishReason) {
		return fmt.Errorf("%s spent its whole token limit without writing a reply", c.provider)
	}
	return fmt.Errorf("%s: empty response", c.provider)
}

func stripMarkdownJSONFence(s string) string {
	s = strings.TrimSpace(s)
	// A reply that already is one JSON value is taken whole: a fence quoted
	// inside one of its strings (a code sample in an improved answer) is
	// content, and cutting at it returned the fragment between the fences.
	if json.Valid([]byte(s)) {
		return s
	}
	// Local models sometimes prepend prose ("Here is the JSON:") before the fence,
	// so locate the first opening fence anywhere rather than only at the prefix.
	if open := strings.Index(s, "```"); open >= 0 {
		inner := s[open+3:]
		// Cut at the matching closing fence when present; tolerate an unterminated one.
		if close := strings.Index(inner, "```"); close >= 0 {
			inner = inner[:close]
		}
		inner = strings.TrimSpace(inner)
		// Drop an optional language tag ("json") left on the opening fence line.
		inner = strings.TrimPrefix(inner, "json")
		inner = strings.TrimPrefix(inner, "JSON")
		return strings.TrimSpace(inner)
	}
	if !strings.HasPrefix(s, "{") {
		if start := strings.IndexByte(s, '{'); start >= 0 {
			if end := strings.LastIndexByte(s, '}'); end > start {
				return strings.TrimSpace(s[start : end+1])
			}
		}
	}
	return s
}

func truncate(s string, max int) string {
	if len(s) <= max {
		return s
	}
	// Back up to a rune boundary so a multibyte character isn't split at the cut.
	for max > 0 && !utf8.RuneStart(s[max]) {
		max--
	}
	return s[:max]
}
