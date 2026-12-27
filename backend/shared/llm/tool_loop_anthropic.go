package llm

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"slices"
	"sort"
	"strings"
	"time"
)

type anthropicWireBlock struct {
	Type      string          `json:"type"`
	Text      string          `json:"text,omitempty"`
	ID        string          `json:"id,omitempty"`
	Name      string          `json:"name,omitempty"`
	Input     json.RawMessage `json:"input,omitempty"`
	ToolUseID string          `json:"tool_use_id,omitempty"`
	Content   string          `json:"content,omitempty"`
	IsError   bool            `json:"is_error,omitempty"`
	// badInput marks a tool_use whose streamed arguments did not parse.
	badInput bool
}

type anthropicWireMessage struct {
	Role    string `json:"role"`
	Content any    `json:"content"`
}

func buildAnthropicToolSpecs(tools []ToolDefinition, codec *toolNameCodec) []map[string]any {
	specs := make([]map[string]any, 0, len(tools))
	for _, t := range tools {
		params := t.Parameters
		if len(params) == 0 || !json.Valid(params) {
			params = json.RawMessage(`{"type":"object","properties":{}}`)
		}
		specs = append(specs, map[string]any{
			"name":         codec.encode(t.Name),
			"description":  t.Description,
			"input_schema": params,
		})
	}
	return specs
}

func (c *Client) runToolLoopAnthropic(ctx context.Context, opts ToolLoopOptions, codec *toolNameCodec) (ToolTurnResult, error) {
	messages := make([]anthropicWireMessage, 0, len(opts.Messages))
	appendUserBlock := func(block anthropicWireBlock) {
		if n := len(messages); n > 0 && messages[n-1].Role == "user" {
			switch existing := messages[n-1].Content.(type) {
			case []anthropicWireBlock:
				messages[n-1].Content = append(existing, block)
				return
			case string:
				var merged []anthropicWireBlock
				if existing != "" {
					merged = append(merged, anthropicWireBlock{Type: "text", Text: existing})
				}
				merged = append(merged, block)
				messages[n-1].Content = merged
				return
			}
		}
		if block.Type == "text" {
			messages = append(messages, anthropicWireMessage{Role: "user", Content: block.Text})
			return
		}
		messages = append(messages, anthropicWireMessage{Role: "user", Content: []anthropicWireBlock{block}})
	}
	for _, m := range opts.Messages {
		switch m.Role {
		case "assistant":
			var blocks []anthropicWireBlock
			if strings.TrimSpace(m.Content) != "" {
				blocks = append(blocks, anthropicWireBlock{Type: "text", Text: m.Content})
			}
			for _, tc := range m.ToolCalls {
				args := tc.Arguments
				if len(args) == 0 || !json.Valid(args) {
					args = json.RawMessage(`{}`)
				}
				blocks = append(blocks, anthropicWireBlock{
					Type:  "tool_use",
					ID:    tc.ID,
					Name:  codec.encode(tc.Name),
					Input: args,
				})
			}
			if len(blocks) > 0 {
				messages = append(messages, anthropicWireMessage{Role: "assistant", Content: blocks})
			}
		case "tool":
			appendUserBlock(anthropicWireBlock{
				Type:      "tool_result",
				ToolUseID: m.ToolCallID,
				Content:   clampToolOutput(m.Content),
				IsError:   m.IsError,
			})
		default:
			appendUserBlock(anthropicWireBlock{Type: "text", Text: m.Content})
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
			"model":       c.model,
			"system":      opts.SystemPrompt,
			"messages":    messages,
			"temperature": *opts.Temperature,
			"max_tokens":  opts.MaxTokens,
		}
		if allowTools && len(toolsNow) > 0 {
			payload["tools"] = buildAnthropicToolSpecs(toolsNow, codec)
		}

		blocks, err := c.callAnthropicRound(ctx, payload, opts.OnEvent)
		if err != nil {
			return result, err
		}
		var textParts []string
		var toolUses []anthropicWireBlock
		for _, b := range blocks {
			switch b.Type {
			case "text":
				if b.Text != "" {
					textParts = append(textParts, b.Text)
				}
			case "tool_use":
				toolUses = append(toolUses, b)
			}
		}
		joinedText := strings.TrimSpace(strings.Join(textParts, "\n"))
		if len(toolUses) == 0 || !allowTools {
			result.Text = joinedText
			if joinedText != "" {
				result.NewMessages = append(result.NewMessages, ConversationMessage{
					Role:    "assistant",
					Content: joinedText,
				})
			}
			return result, nil
		}

		// The API refuses an empty text block, which a model may open and
		// leave before its tool call.
		echoed := slices.DeleteFunc(slices.Clone(blocks), func(b anthropicWireBlock) bool {
			return b.Type == "text" && b.Text == ""
		})
		if len(toolUses) > maxToolCallsPerRound {
			toolUses = toolUses[:maxToolCallsPerRound]
			kept := 0
			echoed = slices.DeleteFunc(echoed, func(b anthropicWireBlock) bool {
				if b.Type != "tool_use" {
					return false
				}
				kept++
				return kept > maxToolCallsPerRound
			})
		}
		recordedCalls := make([]ToolCall, 0, len(toolUses))
		badArguments := make([]bool, len(toolUses))
		for i, tu := range toolUses {
			badArguments[i] = tu.badInput
			args := tu.Input
			if len(args) == 0 || !json.Valid(args) {
				args = json.RawMessage(`{}`)
			}
			recordedCalls = append(recordedCalls, ToolCall{
				ID:        tu.ID,
				Name:      codec.decode(tu.Name),
				Arguments: args,
			})
		}
		messages = append(messages, anthropicWireMessage{Role: "assistant", Content: echoed})
		result.NewMessages = append(result.NewMessages, ConversationMessage{
			Role:      "assistant",
			Content:   joinedText,
			ToolCalls: recordedCalls,
		})

		toolResults := make([]anthropicWireBlock, 0, len(recordedCalls))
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
				toolResults = append(toolResults, anthropicWireBlock{
					Type: "tool_result", ToolUseID: tc.ID, Content: msg, IsError: true,
				})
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
			toolResults = append(toolResults, anthropicWireBlock{
				Type: "tool_result", ToolUseID: tc.ID, Content: clamped, IsError: outcome.IsError,
			})
			result.NewMessages = append(result.NewMessages, ConversationMessage{
				Role: "tool", ToolCallID: tc.ID, ToolName: tc.Name, Content: clamped, IsError: outcome.IsError,
			})
			if opts.OnEvent != nil {
				opts.OnEvent(ToolLoopEvent{Type: "tool_result", ToolCallID: tc.ID, ToolName: tc.Name, OK: !outcome.IsError, DurationMs: dur})
			}
		}
		messages = append(messages, anthropicWireMessage{Role: "user", Content: toolResults})
	}
	return result, nil
}

func (c *Client) callAnthropicRound(ctx context.Context, payload map[string]any, onEvent func(ToolLoopEvent)) ([]anthropicWireBlock, error) {
	if onEvent == nil {
		if err := c.allow(ctx); err != nil {
			return nil, err
		}
		body, err := json.Marshal(payload)
		if err != nil {
			return nil, err
		}
		raw, err := c.doPost(ctx, c.chatURL(), body)
		if err != nil {
			return nil, err
		}
		return c.decodeAnthropicRoundJSON(ctx, raw)
	}

	payload["stream"] = true
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	res, finish, err := c.doStreamPost(ctx, c.chatURL(), body)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()

	ct := strings.ToLower(res.Header.Get("Content-Type"))
	if !strings.Contains(ct, "text/event-stream") {
		raw, readErr := io.ReadAll(io.LimitReader(res.Body, maxUpstreamResponse+1))
		if readErr != nil || len(raw) > maxUpstreamResponse {
			finish(nil)
			if readErr != nil {
				return nil, readErr
			}
			return nil, fmt.Errorf("%w: %s answered over %d bytes", ErrResponseTooLarge, c.provider, maxUpstreamResponse)
		}
		finish(raw)
		blocks, decErr := c.decodeAnthropicRoundJSON(ctx, raw)
		if decErr == nil {
			hasTool := false
			for _, b := range blocks {
				if b.Type == "tool_use" {
					hasTool = true
				}
			}
			if !hasTool {
				for _, b := range blocks {
					if b.Type == "text" && b.Text != "" {
						onEvent(ToolLoopEvent{Type: "delta", Delta: b.Text})
					}
				}
			}
		}
		return blocks, decErr
	}

	type partialBlock struct {
		Type string
		ID   string
		Name string
		Text strings.Builder
		JSON strings.Builder
	}
	blocksByIdx := map[int]*partialBlock{}
	var inTokens, outTokens, cacheRead, cacheCreate int
	hasUsage := false

	scanner := bufio.NewScanner(res.Body)
	scanner.Buffer(make([]byte, 0, 64*1024), 1<<20)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if !strings.HasPrefix(line, "data:") {
			continue
		}
		data := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
		if data == "" {
			continue
		}
		var ev struct {
			Type         string `json:"type"`
			Index        int    `json:"index"`
			ContentBlock struct {
				Type string `json:"type"`
				ID   string `json:"id"`
				Name string `json:"name"`
				Text string `json:"text"`
			} `json:"content_block"`
			Delta struct {
				Type        string `json:"type"`
				Text        string `json:"text"`
				PartialJSON string `json:"partial_json"`
			} `json:"delta"`
			Message struct {
				Usage struct {
					InputTokens              int `json:"input_tokens"`
					CacheReadInputTokens     int `json:"cache_read_input_tokens"`
					CacheCreationInputTokens int `json:"cache_creation_input_tokens"`
				} `json:"usage"`
			} `json:"message"`
			Usage struct {
				OutputTokens int `json:"output_tokens"`
			} `json:"usage"`
		}
		if json.Unmarshal([]byte(data), &ev) != nil {
			continue
		}
		switch ev.Type {
		case "error":
			// Overload and server faults arrive mid-stream under a 200; what
			// came before them is not a finished reply.
			finish(nil)
			return nil, fmt.Errorf("%s returned an error response", c.provider)
		case "message_start":
			inTokens = ev.Message.Usage.InputTokens
			cacheRead = ev.Message.Usage.CacheReadInputTokens
			cacheCreate = ev.Message.Usage.CacheCreationInputTokens
			hasUsage = true
		case "message_delta":
			if ev.Usage.OutputTokens > 0 {
				outTokens = ev.Usage.OutputTokens
				hasUsage = true
			}
		case "content_block_start":
			pb := &partialBlock{Type: ev.ContentBlock.Type, ID: ev.ContentBlock.ID, Name: ev.ContentBlock.Name}
			if ev.ContentBlock.Text != "" {
				pb.Text.WriteString(ev.ContentBlock.Text)
			}
			blocksByIdx[ev.Index] = pb
		case "content_block_delta":
			pb := blocksByIdx[ev.Index]
			if pb == nil {
				continue
			}
			switch ev.Delta.Type {
			case "text_delta":
				pb.Text.WriteString(ev.Delta.Text)
				if ev.Delta.Text != "" {
					onEvent(ToolLoopEvent{Type: "delta", Delta: ev.Delta.Text})
				}
			case "input_json_delta":
				pb.JSON.WriteString(ev.Delta.PartialJSON)
			}
		}
	}
	if err := scanner.Err(); err != nil {
		finish(nil)
		return nil, err
	}
	if hasUsage {
		usageRaw, _ := json.Marshal(map[string]any{
			"usage": map[string]int{
				"input_tokens":                inTokens,
				"output_tokens":               outTokens,
				"cache_read_input_tokens":     cacheRead,
				"cache_creation_input_tokens": cacheCreate,
			},
		})
		finish(usageRaw)
		c.meterUsage(ctx, "chat", c.model, &usageBlock{
			PromptTokens:     inTokens + cacheRead + cacheCreate,
			CompletionTokens: outTokens,
		})
	} else {
		finish(nil)
	}
	indices := make([]int, 0, len(blocksByIdx))
	for idx := range blocksByIdx {
		indices = append(indices, idx)
	}
	sort.Ints(indices)
	out := make([]anthropicWireBlock, 0, len(indices))
	for _, idx := range indices {
		pb := blocksByIdx[idx]
		switch pb.Type {
		case "text":
			out = append(out, anthropicWireBlock{Type: "text", Text: pb.Text.String()})
		case "tool_use":
			rawArgs := json.RawMessage(strings.TrimSpace(pb.JSON.String()))
			badInput := len(rawArgs) > 0 && !json.Valid(rawArgs)
			if len(rawArgs) == 0 || badInput {
				rawArgs = json.RawMessage(`{}`)
			}
			out = append(out, anthropicWireBlock{Type: "tool_use", ID: pb.ID, Name: pb.Name, Input: rawArgs, badInput: badInput})
		}
	}
	return out, nil
}

func (c *Client) decodeAnthropicRoundJSON(ctx context.Context, raw []byte) ([]anthropicWireBlock, error) {
	var out struct {
		Content []anthropicWireBlock `json:"content"`
		Usage   struct {
			InputTokens              int `json:"input_tokens"`
			OutputTokens             int `json:"output_tokens"`
			CacheReadInputTokens     int `json:"cache_read_input_tokens"`
			CacheCreationInputTokens int `json:"cache_creation_input_tokens"`
		} `json:"usage"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("anthropic returned an invalid response")
	}
	c.meterUsage(ctx, "chat", c.model, &usageBlock{
		PromptTokens:     out.Usage.InputTokens + out.Usage.CacheReadInputTokens + out.Usage.CacheCreationInputTokens,
		CompletionTokens: out.Usage.OutputTokens,
	})
	return out.Content, nil
}
