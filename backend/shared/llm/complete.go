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
		return "", fmt.Errorf("openai: empty response")
	}
	return strings.TrimSpace(out.Choices[0].Message.Content), nil
}

// CompleteJSON sends a structured-JSON prompt using the provider's native
// JSON schema support when available, or prompt-guided JSON extraction +
// local schema validation otherwise.
func (c *Client) CompleteJSON(ctx context.Context, systemPrompt, userPrompt, schemaName string, schema map[string]any, maxTokens int) (json.RawMessage, error) {
	if !c.Enabled() {
		return nil, errNotConfigured()
	}
	if maxTokens < 128 {
		maxTokens = openAIMaxTokens
	}
	if maxTokens > openAIMaxTokens {
		maxTokens = openAIMaxTokens
	}
	return c.completeJSONWithSystem(ctx, systemPrompt, userPrompt, schemaName, schema, maxTokens)
}

func (c *Client) completeJSON(ctx context.Context, userPrompt, schemaName string, schema map[string]any) (json.RawMessage, error) {
	return c.completeJSONBudget(ctx, userPrompt, schemaName, schema, openAIMaxTokens)
}

// completeJSONBudget is completeJSON with its own output budget, for replies
// that restate a whole résumé (a translation of a long one runs past the
// default).
func (c *Client) completeJSONBudget(ctx context.Context, userPrompt, schemaName string, schema map[string]any, maxTokens int) (json.RawMessage, error) {
	return c.completeJSONWithSystem(ctx, ResumeCoachSystemPrompt, userPrompt, schemaName, schema, maxTokens)
}

// ResumeCoachSystemPrompt is the system prompt of this package's own JSON
// résumé prompts; pass it to CompleteJSON to get the same behaviour.
const ResumeCoachSystemPrompt = "You are a professional resume parser and career coach. Output valid JSON only."

func (c *Client) completeJSONWithSystem(ctx context.Context, systemPrompt, userPrompt, schemaName string, schema map[string]any, maxTokens int) (json.RawMessage, error) {
	if strings.TrimSpace(systemPrompt) == "" {
		systemPrompt = "Output valid JSON only."
	}
	req := c.newChatRequest([]chatMessage{
		{Role: "system", Content: systemPrompt},
		{Role: "user", Content: userPrompt},
	}, 0.2, maxTokens)
	// Compatibility APIs vary in structured-output support. Prompt-only JSON is
	// used unless the selected endpoint guarantees OpenAI's strict schema shape.
	if !c.structuredJSON {
		req.Messages[0].Content += " Respond with a single JSON object only — no markdown fences or extra text."
	} else {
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
		return nil, err
	}

	raw, err := c.doChat(ctx, body)
	if err != nil {
		return nil, err
	}

	var out chatResponse
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, err
	}
	// A reply that is rejected below was still billed; reasoning models spend
	// the whole token budget and come back with empty content.
	c.meterUsage(ctx, "chat", c.model, out.Usage)
	if out.Error != nil && out.Error.Message != "" {
		return nil, fmt.Errorf("%s returned an error response", c.provider)
	}
	if len(out.Choices) == 0 || out.Choices[0].Message.Content == "" {
		return nil, fmt.Errorf("openai: empty response")
	}

	content := strings.TrimSpace(out.Choices[0].Message.Content)
	content = stripMarkdownJSONFence(content)
	if err := validateJSONSchema([]byte(content), schema); err != nil {
		return nil, fmt.Errorf("%s returned JSON that does not match %s: %w", c.provider, schemaName, err)
	}
	return json.RawMessage(content), nil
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
