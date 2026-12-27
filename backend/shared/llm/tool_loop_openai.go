package llm

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"sort"
	"strings"
	"time"
)

type openAIWireToolCall struct {
	ID       string `json:"id"`
	Type     string `json:"type"`
	Function struct {
		Name      string `json:"name"`
		Arguments string `json:"arguments"`
	} `json:"function"`
}

type openAIWireMessage struct {
	Role       string               `json:"role"`
	Content    any                  `json:"content,omitempty"`
	ToolCallID string               `json:"tool_call_id,omitempty"`
	ToolCalls  []openAIWireToolCall `json:"tool_calls,omitempty"`
}

func buildOpenAIToolSpecs(tools []ToolDefinition, codec *toolNameCodec) []map[string]any {
	specs := make([]map[string]any, 0, len(tools))
	for _, t := range tools {
		params := t.Parameters
		if len(params) == 0 || !json.Valid(params) {
			params = json.RawMessage(`{"type":"object","properties":{}}`)
		}
		specs = append(specs, map[string]any{
			"type": "function",
			"function": map[string]any{
				"name":        codec.encode(t.Name),
				"description": t.Description,
				"parameters":  params,
			},
		})
	}
	return specs
}

func (c *Client) runToolLoopOpenAI(ctx context.Context, opts ToolLoopOptions, codec *toolNameCodec) (ToolTurnResult, error) {
	messages := make([]openAIWireMessage, 0, len(opts.Messages)+1)
	if strings.TrimSpace(opts.SystemPrompt) != "" {
		messages = append(messages, openAIWireMessage{Role: "system", Content: opts.SystemPrompt})
	}
	for _, m := range opts.Messages {
		switch m.Role {
		case "assistant":
			wire := openAIWireMessage{Role: "assistant", Content: m.Content}
			if len(m.ToolCalls) > 0 {
				wire.ToolCalls = make([]openAIWireToolCall, 0, len(m.ToolCalls))
				for _, tc := range m.ToolCalls {
					argsStr := strings.TrimSpace(string(tc.Arguments))
					if argsStr == "" || !json.Valid([]byte(argsStr)) {
						argsStr = "{}"
					}
					var wc openAIWireToolCall
					wc.ID = tc.ID
					wc.Type = "function"
					wc.Function.Name = codec.encode(tc.Name)
					wc.Function.Arguments = argsStr
					wire.ToolCalls = append(wire.ToolCalls, wc)
				}
			}
			messages = append(messages, wire)
		case "tool":
			messages = append(messages, openAIWireMessage{
				Role:       "tool",
				ToolCallID: m.ToolCallID,
				Content:    clampToolOutput(m.Content),
			})
		default:
			messages = append(messages, openAIWireMessage{Role: "user", Content: m.Content})
		}
	}

	var result ToolTurnResult
	for round := 1; round <= opts.MaxRounds; round++ {
		result.Rounds = round
		allowTools := opts.Exec != nil && round < opts.MaxRounds
		var toolsNow []ToolDefinition
		if allowTools {
			toolsNow = c.currentTools(opts, codec)
		}
		payload := map[string]any{
			"model":    c.model,
			"messages": messages,
		}
		if allowTools && len(toolsNow) > 0 {
			payload["tools"] = buildOpenAIToolSpecs(toolsNow, codec)
			payload["tool_choice"] = "auto"
		}
		if c.reasoningModel() {
			payload["max_completion_tokens"] = opts.MaxTokens
		} else {
			payload["temperature"] = *opts.Temperature
			payload["max_tokens"] = opts.MaxTokens
		}

		contentText, rawCalls, err := c.callOpenAIRound(ctx, payload, opts.OnEvent)
		if err != nil {
			return result, err
		}
		if len(rawCalls) == 0 || !allowTools {
			finalText := strings.TrimSpace(contentText)
			result.Text = finalText
			if finalText != "" {
				result.NewMessages = append(result.NewMessages, ConversationMessage{
					Role:    "assistant",
					Content: finalText,
				})
			}
			return result, nil
		}

		calls := rawCalls
		if len(calls) > maxToolCallsPerRound {
			calls = calls[:maxToolCallsPerRound]
		}
		recordedCalls := make([]ToolCall, 0, len(calls))
		badArguments := make([]bool, len(calls))
		for i := range calls {
			if strings.TrimSpace(calls[i].ID) == "" {
				calls[i].ID = fmt.Sprintf("call_%d_%d", round, i)
			}
			tc := calls[i]
			args := json.RawMessage(strings.TrimSpace(tc.Function.Arguments))
			if len(args) == 0 || !json.Valid(args) {
				badArguments[i] = len(args) > 0
				args = json.RawMessage(`{}`)
			}
			recordedCalls = append(recordedCalls, ToolCall{
				ID:        tc.ID,
				Name:      codec.decode(tc.Function.Name),
				Arguments: args,
			})
		}
		messages = append(messages, openAIWireMessage{
			Role:      "assistant",
			Content:   contentText,
			ToolCalls: calls,
		})
		result.NewMessages = append(result.NewMessages, ConversationMessage{
			Role:      "assistant",
			Content:   strings.TrimSpace(contentText),
			ToolCalls: recordedCalls,
		})

		for i, tc := range recordedCalls {
			if opts.OnEvent != nil {
				opts.OnEvent(ToolLoopEvent{
					Type:       "tool_start",
					ToolCallID: tc.ID,
					ToolName:   tc.Name,
					Arguments:  tc.Arguments,
				})
			}
			start := time.Now()
			outcome, err := execTool(ctx, opts, tc, badArguments[i])
			dur := int(time.Since(start).Milliseconds())
			if err != nil {
				msg := clampToolOutput("Error: " + err.Error())
				result.ToolTrace = append(result.ToolTrace, ExecutedToolStep{Name: tc.Name, OK: false, DurationMs: dur})
				messages = append(messages, openAIWireMessage{Role: "tool", ToolCallID: tc.ID, Content: msg})
				result.NewMessages = append(result.NewMessages, ConversationMessage{
					Role: "tool", ToolCallID: tc.ID, ToolName: tc.Name, Content: msg, IsError: true,
				})
				if opts.OnEvent != nil {
					opts.OnEvent(ToolLoopEvent{Type: "tool_result", ToolCallID: tc.ID, ToolName: tc.Name, OK: false, DurationMs: dur})
				}
				continue
			}
			if outcome.PendingConfirmation != nil {
				result.PendingConfirmation = outcome.PendingConfirmation
				if opts.OnEvent != nil {
					opts.OnEvent(ToolLoopEvent{
						Type:                "pending_confirmation",
						ToolCallID:          outcome.PendingConfirmation.ToolCallID,
						ToolName:            outcome.PendingConfirmation.Name,
						Arguments:           outcome.PendingConfirmation.Arguments,
						PendingConfirmation: outcome.PendingConfirmation,
					})
				}
				return result, nil
			}
			clamped := clampToolOutput(outcome.Content)
			result.ToolTrace = append(result.ToolTrace, ExecutedToolStep{Name: tc.Name, OK: !outcome.IsError, DurationMs: dur})
			messages = append(messages, openAIWireMessage{Role: "tool", ToolCallID: tc.ID, Content: clamped})
			result.NewMessages = append(result.NewMessages, ConversationMessage{
				Role: "tool", ToolCallID: tc.ID, ToolName: tc.Name, Content: clamped, IsError: outcome.IsError,
			})
			if opts.OnEvent != nil {
				opts.OnEvent(ToolLoopEvent{Type: "tool_result", ToolCallID: tc.ID, ToolName: tc.Name, OK: !outcome.IsError, DurationMs: dur})
			}
		}
	}
	return result, nil
}

func (c *Client) callOpenAIRound(ctx context.Context, payload map[string]any, onEvent func(ToolLoopEvent)) (string, []openAIWireToolCall, error) {
	if onEvent == nil {
		if err := c.allow(ctx); err != nil {
			return "", nil, err
		}
		body, err := json.Marshal(payload)
		if err != nil {
			return "", nil, err
		}
		raw, err := c.doPost(ctx, c.chatURL(), body)
		if err != nil {
			return "", nil, err
		}
		return c.decodeOpenAIRoundJSON(ctx, raw)
	}

	payload["stream"] = true
	if c.provider == "openai" || c.provider == "openrouter" {
		payload["stream_options"] = map[string]any{"include_usage": true}
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return "", nil, err
	}
	res, finish, err := c.doStreamPost(ctx, c.chatURL(), body)
	if err != nil {
		return "", nil, err
	}
	defer res.Body.Close()

	ct := strings.ToLower(res.Header.Get("Content-Type"))
	if !strings.Contains(ct, "text/event-stream") {
		raw, readErr := io.ReadAll(io.LimitReader(res.Body, maxUpstreamResponse+1))
		if readErr != nil || len(raw) > maxUpstreamResponse {
			finish(nil)
			if readErr != nil {
				return "", nil, readErr
			}
			return "", nil, fmt.Errorf("%w: %s answered over %d bytes", ErrResponseTooLarge, c.provider, maxUpstreamResponse)
		}
		finish(raw)
		text, calls, decErr := c.decodeOpenAIRoundJSON(ctx, raw)
		if decErr == nil && text != "" && len(calls) == 0 {
			onEvent(ToolLoopEvent{Type: "delta", Delta: text})
		}
		return text, calls, decErr
	}

	var contentBuf strings.Builder
	type partialCall struct {
		ID   string
		Name string
		Args strings.Builder
	}
	callsByIdx := map[int]*partialCall{}
	var lastUsage *usageBlock

	scanner := bufio.NewScanner(res.Body)
	scanner.Buffer(make([]byte, 0, 64*1024), 1<<20)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if !strings.HasPrefix(line, "data:") {
			continue
		}
		data := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
		if data == "" || data == "[DONE]" {
			continue
		}
		var chunk struct {
			Choices []struct {
				Delta struct {
					Content   string `json:"content"`
					ToolCalls []struct {
						Index    int    `json:"index"`
						ID       string `json:"id"`
						Type     string `json:"type"`
						Function struct {
							Name      string `json:"name"`
							Arguments string `json:"arguments"`
						} `json:"function"`
					} `json:"tool_calls"`
				} `json:"delta"`
			} `json:"choices"`
			Error *struct {
				Message string `json:"message"`
			} `json:"error"`
			Usage *usageBlock `json:"usage"`
		}
		if json.Unmarshal([]byte(data), &chunk) != nil {
			continue
		}
		if chunk.Error != nil && chunk.Error.Message != "" {
			finish(nil)
			return "", nil, fmt.Errorf("%s returned an error response", c.provider)
		}
		if chunk.Usage != nil {
			lastUsage = chunk.Usage
		}
		if len(chunk.Choices) == 0 {
			continue
		}
		delta := chunk.Choices[0].Delta
		if delta.Content != "" {
			contentBuf.WriteString(delta.Content)
			onEvent(ToolLoopEvent{Type: "delta", Delta: delta.Content})
		}
		for _, tc := range delta.ToolCalls {
			pc := callsByIdx[tc.Index]
			if pc == nil {
				pc = &partialCall{}
				callsByIdx[tc.Index] = pc
			}
			if tc.ID != "" {
				pc.ID = tc.ID
			}
			if tc.Function.Name != "" {
				pc.Name += tc.Function.Name
			}
			if tc.Function.Arguments != "" {
				pc.Args.WriteString(tc.Function.Arguments)
			}
		}
	}
	if err := scanner.Err(); err != nil {
		finish(nil)
		return "", nil, err
	}
	if lastUsage != nil {
		usageJSON, _ := json.Marshal(map[string]any{"usage": lastUsage})
		finish(usageJSON)
		c.meterUsage(ctx, "chat", c.model, lastUsage)
	} else {
		finish(nil)
	}
	indices := make([]int, 0, len(callsByIdx))
	for idx := range callsByIdx {
		indices = append(indices, idx)
	}
	sort.Ints(indices)
	calls := make([]openAIWireToolCall, 0, len(indices))
	for _, idx := range indices {
		pc := callsByIdx[idx]
		if pc.Name == "" {
			continue
		}
		var wc openAIWireToolCall
		wc.ID = pc.ID
		wc.Type = "function"
		wc.Function.Name = pc.Name
		wc.Function.Arguments = pc.Args.String()
		calls = append(calls, wc)
	}
	return contentBuf.String(), calls, nil
}

func (c *Client) decodeOpenAIRoundJSON(ctx context.Context, raw []byte) (string, []openAIWireToolCall, error) {
	var out struct {
		Choices []struct {
			Message struct {
				Content   string               `json:"content"`
				ToolCalls []openAIWireToolCall `json:"tool_calls"`
			} `json:"message"`
		} `json:"choices"`
		Error *struct {
			Message string `json:"message"`
		} `json:"error"`
		Usage *usageBlock `json:"usage"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", nil, err
	}
	c.meterUsage(ctx, "chat", c.model, out.Usage)
	if out.Error != nil && out.Error.Message != "" {
		return "", nil, fmt.Errorf("%s returned an error response", c.provider)
	}
	if len(out.Choices) == 0 {
		return "", nil, fmt.Errorf("%s: empty response", c.provider)
	}
	return out.Choices[0].Message.Content, out.Choices[0].Message.ToolCalls, nil
}
