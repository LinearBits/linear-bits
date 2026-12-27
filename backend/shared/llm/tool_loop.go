package llm

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
)

// ToolDefinition describes a callable tool passed to CompleteWithTools or RunToolLoop.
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

// ToolCall is a persisted assistant-requested tool call within ConversationMessage.
type ToolCall struct {
	ID        string          `json:"id"`
	Name      string          `json:"name"`
	Arguments json.RawMessage `json:"arguments"`
}

// ConversationMessage represents a single turn in a multi-turn tool-capable chat.
type ConversationMessage struct {
	Role       string     `json:"role"` // "user", "assistant", "tool"
	Content    string     `json:"content,omitempty"`
	ToolCallID string     `json:"toolCallId,omitempty"`
	ToolName   string     `json:"toolName,omitempty"`
	ToolCalls  []ToolCall `json:"toolCalls,omitempty"`
	IsError    bool       `json:"isError,omitempty"`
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

// ToolLoopEvent carries live progress updates when streaming is active.
type ToolLoopEvent struct {
	Type                string                   `json:"type"` // "delta", "tool_start", "tool_result", "pending_confirmation"
	Delta               string                   `json:"delta,omitempty"`
	ToolCallID          string                   `json:"toolCallId,omitempty"`
	ToolName            string                   `json:"toolName,omitempty"`
	Arguments           json.RawMessage          `json:"arguments,omitempty"`
	OK                  bool                     `json:"ok,omitempty"`
	DurationMs          int                      `json:"durationMs,omitempty"`
	PendingConfirmation *PendingToolConfirmation `json:"pendingConfirmation,omitempty"`
}

// ToolLoopOptions configures a stateful, optionally streaming tool-calling turn.
type ToolLoopOptions struct {
	SystemPrompt string
	Messages     []ConversationMessage
	Tools        []ToolDefinition
	// DynamicTools, if set, is polled before each model round so meta-tools
	// (such as discover_mcp_tools) can inject newly requested tool schemas
	// into subsequent rounds without bloating round 1.
	DynamicTools func() []ToolDefinition
	MaxRounds    int
	MaxTokens    int
	Temperature  *float64
	Exec         func(context.Context, ToolCallRequest) (ToolCallOutcome, error)
	OnEvent      func(ToolLoopEvent)
}

// ToolTurnResult is the outcome of CompleteWithTools or RunToolLoop.
type ToolTurnResult struct {
	Text                string                   `json:"text"`
	ToolTrace           []ExecutedToolStep       `json:"toolTrace,omitempty"`
	PendingConfirmation *PendingToolConfirmation `json:"pendingConfirmation,omitempty"`
	NewMessages         []ConversationMessage    `json:"newMessages,omitempty"`
	Rounds              int                      `json:"rounds"`
}

const (
	maxToolOutputBytes   = 12 * 1024
	maxToolCallsPerRound = 8
	maxWireToolNameLen   = 64
)

var validToolNameRe = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)

// execTool runs one requested call. Arguments that did not parse (a reply cut
// at the token limit ends mid-JSON) go back to the model as an error: run with
// {} instead, a filter it meant to pass was silently dropped.
func execTool(ctx context.Context, opts ToolLoopOptions, call ToolCall, badArguments bool) (ToolCallOutcome, error) {
	if badArguments {
		return ToolCallOutcome{IsError: true, Content: "Error: the arguments were not valid JSON, so the tool was not run. Send the call again with complete arguments."}, nil
	}
	return opts.Exec(ctx, ToolCallRequest(call))
}

func clampToolOutput(s string) string {
	s = strings.TrimSpace(s)
	if len(s) <= maxToolOutputBytes {
		return s
	}
	return truncate(s, maxToolOutputBytes) + "\n...[truncated]"
}

type toolNameCodec struct {
	toWire   map[string]string
	fromWire map[string]string
}

func newToolNameCodec() *toolNameCodec {
	return &toolNameCodec{
		toWire:   map[string]string{},
		fromWire: map[string]string{},
	}
}

func (tc *toolNameCodec) encode(orig string) string {
	if w, ok := tc.toWire[orig]; ok {
		return w
	}
	wire := orig
	if !validToolNameRe.MatchString(wire) {
		sum := sha256.Sum256([]byte(orig))
		suffix := hex.EncodeToString(sum[:4])
		var clean strings.Builder
		for _, r := range orig {
			if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '_' || r == '-' {
				clean.WriteRune(r)
			} else {
				clean.WriteByte('_')
			}
			if clean.Len() >= maxWireToolNameLen-9 {
				break
			}
		}
		prefix := strings.Trim(clean.String(), "_-")
		if prefix == "" {
			prefix = "tool"
		}
		wire = prefix + "_" + suffix
	}
	if prev, taken := tc.fromWire[wire]; taken && prev != orig {
		sum := sha256.Sum256([]byte(orig))
		wire = "t_" + hex.EncodeToString(sum[:12])
	}
	tc.toWire[orig] = wire
	tc.fromWire[wire] = orig
	return wire
}

func (tc *toolNameCodec) decode(wire string) string {
	if orig, ok := tc.fromWire[wire]; ok {
		return orig
	}
	return wire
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
	return c.RunToolLoop(ctx, ToolLoopOptions{
		SystemPrompt: systemPrompt,
		Messages:     []ConversationMessage{{Role: "user", Content: userPrompt}},
		Tools:        tools,
		MaxRounds:    maxRounds,
		MaxTokens:    maxTokens,
		Exec:         exec,
	})
}

// RunToolLoop runs a stateful multi-turn tool-calling conversation with optional
// SSE streaming (when OnEvent is set) and dynamic tool injection across rounds.
func (c *Client) RunToolLoop(ctx context.Context, opts ToolLoopOptions) (ToolTurnResult, error) {
	if !c.Enabled() {
		return ToolTurnResult{}, errNotConfigured()
	}
	maxRounds := opts.MaxRounds
	if maxRounds <= 0 {
		maxRounds = 6
	}
	if maxRounds > 10 {
		maxRounds = 10
	}
	maxTokens := opts.MaxTokens
	if maxTokens < 128 {
		maxTokens = openAIMaxTokens
	}
	if maxTokens > openAIMaxTokens {
		maxTokens = openAIMaxTokens
	}
	if opts.Temperature == nil {
		t := 0.3
		opts.Temperature = &t
	}
	opts.MaxRounds = maxRounds
	opts.MaxTokens = maxTokens

	if len(opts.Messages) == 0 {
		return ToolTurnResult{}, fmt.Errorf("at least one conversation message is required")
	}

	codec := newToolNameCodec()
	initialTools := opts.Tools
	if opts.DynamicTools != nil {
		if dyn := opts.DynamicTools(); len(dyn) > 0 {
			initialTools = dyn
		}
	}
	for _, t := range initialTools {
		codec.encode(t.Name)
	}
	for _, m := range opts.Messages {
		for _, tc := range m.ToolCalls {
			codec.encode(tc.Name)
		}
	}

	if len(initialTools) == 0 || opts.Exec == nil {
		// Allow plain multi-turn chat (with optional streaming) when no tools are active.
		opts.Tools = nil
		opts.DynamicTools = nil
	}
	if c.provider == "anthropic" {
		return c.runToolLoopAnthropic(ctx, opts, codec)
	}
	return c.runToolLoopOpenAI(ctx, opts, codec)
}

func (c *Client) currentTools(opts ToolLoopOptions, codec *toolNameCodec) []ToolDefinition {
	tools := opts.Tools
	if opts.DynamicTools != nil {
		tools = opts.DynamicTools()
	}
	for _, t := range tools {
		codec.encode(t.Name)
	}
	return tools
}
