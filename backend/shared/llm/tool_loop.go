package llm

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"time"
)

// ToolDefinition describes a callable tool passed to CompleteWithTools.
type ToolDefinition struct {
	Name        string          `json:"name"`
	Description string          `json:"description"`
	Parameters  json.RawMessage `json:"parameters"`
}

// ToolCallRequest represents one tool invocation requested by the model.
type ToolCallRequest struct {
	ID        string          `json:"id"`
	Name      string          `json:"name"`
	Arguments json.RawMessage `json:"arguments"`
}

// PendingToolConfirmation pauses the tool loop when a write or unannotated
// tool requires explicit user approval before running.
type PendingToolConfirmation struct {
	ToolCallID string          `json:"toolCallId"`
	Name       string          `json:"name"`
	Arguments  json.RawMessage `json:"arguments"`
}

// ToolCallOutcome is returned by the caller's tool executor.
type ToolCallOutcome struct {
	Content             string
	IsError             bool
	PendingConfirmation *PendingToolConfirmation
}

// ExecutedToolStep records one completed tool call during a turn.
type ExecutedToolStep struct {
	Name       string `json:"name"`
	OK         bool   `json:"ok"`
	DurationMs int    `json:"durationMs"`
}

// ToolTurnResult is the outcome of CompleteWithTools.
type ToolTurnResult struct {
	Text                string                   `json:"text"`
	ToolTrace           []ExecutedToolStep       `json:"toolTrace,omitempty"`
	PendingConfirmation *PendingToolConfirmation `json:"pendingConfirmation,omitempty"`
	Rounds              int                      `json:"rounds"`
}

const maxToolOutputBytes = 12 * 1024

func clampToolOutput(s string) string {
	s = strings.TrimSpace(s)
	if len(s) <= maxToolOutputBytes {
		return s
	}
	return truncate(s, maxToolOutputBytes) + "\n...[truncated]"
}

// CompleteWithTools runs a bounded multi-turn tool-calling conversation across
// OpenAI, Gemini, Anthropic, and OpenAI-compatible providers.
func (c *Client) CompleteWithTools(
	ctx context.Context,
	systemPrompt, userPrompt string,
	tools []ToolDefinition,
	maxRounds, maxTokens int,
	exec func(context.Context, ToolCallRequest) (ToolCallOutcome, error),
) (ToolTurnResult, error) {
	if !c.Enabled() {
		return ToolTurnResult{}, errNotConfigured()
	}
	if maxRounds <= 0 {
		maxRounds = 4
	}
	if maxRounds > 8 {
		maxRounds = 8
	}
	if maxTokens < 128 {
		maxTokens = openAIMaxTokens
	}
	if maxTokens > openAIMaxTokens {
		maxTokens = openAIMaxTokens
	}
	if len(tools) == 0 || exec == nil {
		text, err := c.completeTextBounded(ctx, systemPrompt, userPrompt, maxTokens)
		return ToolTurnResult{Text: text, Rounds: 1}, err
	}
	if c.provider == "anthropic" {
		return c.completeWithToolsAnthropic(ctx, systemPrompt, userPrompt, tools, maxRounds, maxTokens, exec)
	}
	return c.completeWithToolsOpenAI(ctx, systemPrompt, userPrompt, tools, maxRounds, maxTokens, exec)
}

func (c *Client) completeWithToolsOpenAI(
	ctx context.Context,
	systemPrompt, userPrompt string,
	tools []ToolDefinition,
	maxRounds, maxTokens int,
	exec func(context.Context, ToolCallRequest) (ToolCallOutcome, error),
) (ToolTurnResult, error) {
	type openAIToolCall struct {
		ID       string `json:"id"`
		Type     string `json:"type"`
		Function struct {
			Name      string `json:"name"`
			Arguments string `json:"arguments"`
		} `json:"function"`
	}
	type openAIMessage struct {
		Role       string           `json:"role"`
		Content    any              `json:"content,omitempty"`
		ToolCallID string           `json:"tool_call_id,omitempty"`
		ToolCalls  []openAIToolCall `json:"tool_calls,omitempty"`
	}

	toolSpecs := make([]map[string]any, 0, len(tools))
	for _, t := range tools {
		params := t.Parameters
		if len(params) == 0 {
			params = json.RawMessage(`{"type":"object","properties":{}}`)
		}
		toolSpecs = append(toolSpecs, map[string]any{
			"type": "function",
			"function": map[string]any{
				"name":        t.Name,
				"description": t.Description,
				"parameters":  params,
			},
		})
	}

	messages := []openAIMessage{
		{Role: "system", Content: systemPrompt},
		{Role: "user", Content: userPrompt},
	}

	var result ToolTurnResult
	for round := 1; round <= maxRounds; round++ {
		result.Rounds = round
		if err := c.allow(ctx); err != nil {
			return result, err
		}
		payload := map[string]any{
			"model":    c.model,
			"messages": messages,
		}
		if round < maxRounds {
			payload["tools"] = toolSpecs
			payload["tool_choice"] = "auto"
		}
		if c.reasoningModel() {
			payload["max_completion_tokens"] = maxTokens
		} else {
			payload["temperature"] = 0.3
			payload["max_tokens"] = maxTokens
		}
		body, err := json.Marshal(payload)
		if err != nil {
			return result, err
		}
		raw, err := c.doPost(ctx, c.chatURL(), body)
		if err != nil {
			return result, err
		}
		var out struct {
			Choices []struct {
				Message struct {
					Content   string           `json:"content"`
					ToolCalls []openAIToolCall `json:"tool_calls"`
				} `json:"message"`
			} `json:"choices"`
			Error *struct {
				Message string `json:"message"`
			} `json:"error"`
			Usage *usageBlock `json:"usage"`
		}
		if err := json.Unmarshal(raw, &out); err != nil {
			return result, err
		}
		c.meterUsage(ctx, "chat", c.model, out.Usage)
		if out.Error != nil && out.Error.Message != "" {
			return result, fmt.Errorf("%s returned an error response", c.provider)
		}
		if len(out.Choices) == 0 {
			return result, fmt.Errorf("%s: empty response", c.provider)
		}
		msg := out.Choices[0].Message
		if len(msg.ToolCalls) == 0 || round == maxRounds {
			result.Text = strings.TrimSpace(msg.Content)
			return result, nil
		}

		const maxToolCallsPerRound = 8
		calls := msg.ToolCalls
		if len(calls) > maxToolCallsPerRound {
			calls = calls[:maxToolCallsPerRound]
		}
		messages = append(messages, openAIMessage{
			Role:      "assistant",
			Content:   msg.Content,
			ToolCalls: calls,
		})
		for _, tc := range calls {
			args := json.RawMessage(strings.TrimSpace(tc.Function.Arguments))
			if len(args) == 0 || !json.Valid(args) {
				args = json.RawMessage(`{}`)
			}
			start := time.Now()
			outcome, err := exec(ctx, ToolCallRequest{
				ID:        tc.ID,
				Name:      tc.Function.Name,
				Arguments: args,
			})
			dur := int(time.Since(start).Milliseconds())
			if err != nil {
				result.ToolTrace = append(result.ToolTrace, ExecutedToolStep{Name: tc.Function.Name, OK: false, DurationMs: dur})
				messages = append(messages, openAIMessage{
					Role:       "tool",
					ToolCallID: tc.ID,
					Content:    clampToolOutput("Error: " + err.Error()),
				})
				continue
			}
			if outcome.PendingConfirmation != nil {
				result.PendingConfirmation = outcome.PendingConfirmation
				return result, nil
			}
			result.ToolTrace = append(result.ToolTrace, ExecutedToolStep{
				Name:       tc.Function.Name,
				OK:         !outcome.IsError,
				DurationMs: dur,
			})
			messages = append(messages, openAIMessage{
				Role:       "tool",
				ToolCallID: tc.ID,
				Content:    clampToolOutput(outcome.Content),
			})
		}
	}
	return result, nil
}

func (c *Client) completeWithToolsAnthropic(
	ctx context.Context,
	systemPrompt, userPrompt string,
	tools []ToolDefinition,
	maxRounds, maxTokens int,
	exec func(context.Context, ToolCallRequest) (ToolCallOutcome, error),
) (ToolTurnResult, error) {
	type anthropicBlock struct {
		Type      string          `json:"type"`
		Text      string          `json:"text,omitempty"`
		ID        string          `json:"id,omitempty"`
		Name      string          `json:"name,omitempty"`
		Input     json.RawMessage `json:"input,omitempty"`
		ToolUseID string          `json:"tool_use_id,omitempty"`
		Content   string          `json:"content,omitempty"`
		IsError   bool            `json:"is_error,omitempty"`
	}
	type anthropicMessage struct {
		Role    string `json:"role"`
		Content any    `json:"content"`
	}

	toolSpecs := make([]map[string]any, 0, len(tools))
	for _, t := range tools {
		params := t.Parameters
		if len(params) == 0 {
			params = json.RawMessage(`{"type":"object","properties":{}}`)
		}
		toolSpecs = append(toolSpecs, map[string]any{
			"name":         t.Name,
			"description":  t.Description,
			"input_schema": params,
		})
	}

	messages := []anthropicMessage{
		{Role: "user", Content: userPrompt},
	}

	var result ToolTurnResult
	for round := 1; round <= maxRounds; round++ {
		result.Rounds = round
		if err := c.allow(ctx); err != nil {
			return result, err
		}
		temp := 0.3
		payload := map[string]any{
			"model":       c.model,
			"system":      systemPrompt,
			"messages":    messages,
			"temperature": temp,
			"max_tokens":  maxTokens,
		}
		if round < maxRounds {
			payload["tools"] = toolSpecs
		}
		body, err := json.Marshal(payload)
		if err != nil {
			return result, err
		}
		raw, err := c.doPost(ctx, c.chatURL(), body)
		if err != nil {
			return result, err
		}
		var out struct {
			Content []anthropicBlock `json:"content"`
			Usage   struct {
				InputTokens              int `json:"input_tokens"`
				OutputTokens             int `json:"output_tokens"`
				CacheReadInputTokens     int `json:"cache_read_input_tokens"`
				CacheCreationInputTokens int `json:"cache_creation_input_tokens"`
			} `json:"usage"`
		}
		if err := json.Unmarshal(raw, &out); err != nil {
			return result, fmt.Errorf("anthropic returned an invalid response")
		}
		c.meterUsage(ctx, "chat", c.model, &usageBlock{
			PromptTokens:     out.Usage.InputTokens + out.Usage.CacheReadInputTokens + out.Usage.CacheCreationInputTokens,
			CompletionTokens: out.Usage.OutputTokens,
		})

		var textParts []string
		var toolUses []anthropicBlock
		for _, b := range out.Content {
			switch b.Type {
			case "text":
				if b.Text != "" {
					textParts = append(textParts, b.Text)
				}
			case "tool_use":
				toolUses = append(toolUses, b)
			}
		}
		if len(toolUses) == 0 || round == maxRounds {
			result.Text = strings.TrimSpace(strings.Join(textParts, "\n"))
			return result, nil
		}

		const maxToolCallsPerRound = 8
		echoed := out.Content
		if len(toolUses) > maxToolCallsPerRound {
			toolUses = toolUses[:maxToolCallsPerRound]
			// Every echoed tool_use needs a tool_result, or the API refuses the turn.
			kept := 0
			echoed = slices.DeleteFunc(slices.Clone(out.Content), func(b anthropicBlock) bool {
				if b.Type != "tool_use" {
					return false
				}
				kept++
				return kept > maxToolCallsPerRound
			})
		}
		messages = append(messages, anthropicMessage{Role: "assistant", Content: echoed})
		toolResults := make([]anthropicBlock, 0, len(toolUses))
		for _, tu := range toolUses {
			args := tu.Input
			if len(args) == 0 || !json.Valid(args) {
				args = json.RawMessage(`{}`)
			}
			start := time.Now()
			outcome, err := exec(ctx, ToolCallRequest{
				ID:        tu.ID,
				Name:      tu.Name,
				Arguments: args,
			})
			dur := int(time.Since(start).Milliseconds())
			if err != nil {
				result.ToolTrace = append(result.ToolTrace, ExecutedToolStep{Name: tu.Name, OK: false, DurationMs: dur})
				toolResults = append(toolResults, anthropicBlock{
					Type:      "tool_result",
					ToolUseID: tu.ID,
					Content:   clampToolOutput("Error: " + err.Error()),
					IsError:   true,
				})
				continue
			}
			if outcome.PendingConfirmation != nil {
				result.PendingConfirmation = outcome.PendingConfirmation
				return result, nil
			}
			result.ToolTrace = append(result.ToolTrace, ExecutedToolStep{
				Name:       tu.Name,
				OK:         !outcome.IsError,
				DurationMs: dur,
			})
			toolResults = append(toolResults, anthropicBlock{
				Type:      "tool_result",
				ToolUseID: tu.ID,
				Content:   clampToolOutput(outcome.Content),
				IsError:   outcome.IsError,
			})
		}
		messages = append(messages, anthropicMessage{Role: "user", Content: toolResults})
	}
	return result, nil
}
