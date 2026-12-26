package llm

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestRunToolLoopOpenAIStreamDynamicToolsAndResume(t *testing.T) {
	round := 0
	var seenToolNames [][]string
	var seenRoles []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		round++
		var req struct {
			Stream        bool `json:"stream"`
			StreamOptions *struct {
				IncludeUsage bool `json:"include_usage"`
			} `json:"stream_options"`
			Messages []struct {
				Role       string `json:"role"`
				ToolCallID string `json:"tool_call_id"`
			} `json:"messages"`
			Tools []struct {
				Function struct {
					Name string `json:"name"`
				} `json:"function"`
			} `json:"tools"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Errorf("decode request: %v", err)
		}
		var names []string
		for _, tool := range req.Tools {
			names = append(names, tool.Function.Name)
		}
		seenToolNames = append(seenToolNames, names)
		if round == 3 {
			for _, m := range req.Messages {
				seenRoles = append(seenRoles, m.Role)
			}
		}

		w.Header().Set("Content-Type", "text/event-stream")
		flusher := w.(http.Flusher)
		switch round {
		case 1:
			fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"call_1\",\"type\":\"function\",\"function\":{\"name\":\"discover_mcp_tools\",\"arguments\":\"{\\\"query\\\":\\\"jobs\\\"}\"}}]}}]}\n\n")
			fmt.Fprint(w, "data: [DONE]\n\n")
		case 2:
			fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"Checking \"}}]}\n\n")
			fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"call_2\",\"type\":\"function\",\"function\":{\"name\":\"ext_server_uuid_1234567890_very_long_tool_name_exceeding_64_char_e496741e\",\"arguments\":\"\"}}]}}]}\n\n")
			// Wait: echo the actual encoded name discovered from seenToolNames[1]
			fmt.Fprint(w, "data: [DONE]\n\n")
		default:
			fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"Done!\"}}]}\n\n")
			fmt.Fprint(w, "data: [DONE]\n\n")
		}
		flusher.Flush()
	}))
	defer srv.Close()

	// Use deterministic short alias verification via exact codec output
	longName := "11111111-2222-3333-4444-555555555555__very_long_external_mcp_tool_name_exceeding_64_characters"
	codec := newToolNameCodec()
	wireLong := codec.encode(longName)
	if len(wireLong) > 64 {
		t.Fatalf("encoded wire name too long: %d (%s)", len(wireLong), wireLong)
	}

	srv2Round := 0
	var seenIncludeUsage bool
	srv2 := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		srv2Round++
		var req struct {
			StreamOptions *struct {
				IncludeUsage bool `json:"include_usage"`
			} `json:"stream_options"`
			Messages []struct {
				Role       string `json:"role"`
				ToolCallID string `json:"tool_call_id"`
			} `json:"messages"`
			Tools []struct {
				Function struct {
					Name string `json:"name"`
				} `json:"function"`
			} `json:"tools"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		if req.StreamOptions != nil && req.StreamOptions.IncludeUsage {
			seenIncludeUsage = true
		}
		if srv2Round == 2 {
			found := false
			for _, tl := range req.Tools {
				if tl.Function.Name == wireLong {
					found = true
				}
			}
			if !found {
				t.Errorf("expected dynamic tool %s in round 2 tools: %+v", wireLong, req.Tools)
			}
		}
		if srv2Round == 3 {
			hasToolMsg := false
			for _, m := range req.Messages {
				if m.Role == "tool" && m.ToolCallID == "call_write" {
					hasToolMsg = true
				}
			}
			if !hasToolMsg {
				t.Errorf("expected resumed tool result for call_write, got %+v", req.Messages)
			}
		}
		w.Header().Set("Content-Type", "text/event-stream")
		switch srv2Round {
		case 1:
			fmt.Fprintf(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"call_disc\",\"type\":\"function\",\"function\":{\"name\":\"discover_mcp_tools\",\"arguments\":\"{\\\"q\\\":\\\"ext\\\"}\"}}]}}]}\n\n")
			fmt.Fprint(w, "data: [DONE]\n\n")
		case 2:
			fmt.Fprintf(w, "data: {\"choices\":[{\"delta\":{\"tool_calls\":[{\"index\":0,\"id\":\"call_write\",\"type\":\"function\",\"function\":{\"name\":%q,\"arguments\":\"{\\\"ok\\\":true}\"}}]}}]}\n\n", wireLong)
			fmt.Fprint(w, "data: [DONE]\n\n")
		default:
			fmt.Fprint(w, "data: {\"choices\":[{\"delta\":{\"content\":\"Approved and completed.\"}}]}\n\n")
			fmt.Fprint(w, "data: [DONE]\n\n")
		}
	}))
	defer srv2.Close()

	t.Setenv("OPENAI_BASE_URL", srv2.URL)
	client := NewClientWithKey("sk-test")

	unlocked := false
	var events []string
	res, err := client.RunToolLoop(context.Background(), ToolLoopOptions{
		SystemPrompt: "coach",
		Messages:     []ConversationMessage{{Role: "user", Content: "run external tool"}},
		DynamicTools: func() []ToolDefinition {
			defs := []ToolDefinition{{Name: "discover_mcp_tools", Description: "discover"}}
			if unlocked {
				defs = append(defs, ToolDefinition{Name: longName, Description: "external"})
			}
			return defs
		},
		MaxRounds: 5,
		MaxTokens: 512,
		OnEvent: func(ev ToolLoopEvent) {
			events = append(events, ev.Type)
		},
		Exec: func(_ context.Context, call ToolCallRequest) (ToolCallOutcome, error) {
			if call.Name == "discover_mcp_tools" {
				unlocked = true
				return ToolCallOutcome{Content: `{"loaded":["` + longName + `"]}`}, nil
			}
			if call.Name == longName {
				return ToolCallOutcome{
					PendingConfirmation: &PendingToolConfirmation{
						ToolCallID: call.ID,
						Name:       call.Name,
						Arguments:  call.Arguments,
					},
				}, nil
			}
			return ToolCallOutcome{Content: "unknown", IsError: true}, nil
		},
	})
	if err != nil {
		t.Fatalf("RunToolLoop pause failed: %v", err)
	}
	if res.PendingConfirmation == nil || res.PendingConfirmation.Name != longName {
		t.Fatalf("expected PendingConfirmation for decoded longName, got %+v", res.PendingConfirmation)
	}
	if len(res.NewMessages) == 0 {
		t.Fatal("expected NewMessages to capture assistant+tool history before pause")
	}

	// Resume cleanly with the tool result appended for call_write
	history := append([]ConversationMessage{{Role: "user", Content: "run external tool"}}, res.NewMessages...)
	history = append(history, ConversationMessage{
		Role:       "tool",
		ToolCallID: res.PendingConfirmation.ToolCallID,
		ToolName:   res.PendingConfirmation.Name,
		Content:    `{"ran":true}`,
	})
	res2, err := client.RunToolLoop(context.Background(), ToolLoopOptions{
		SystemPrompt: "coach",
		Messages:     history,
		Tools:        []ToolDefinition{{Name: longName, Description: "external"}},
		MaxRounds:    4,
		MaxTokens:    512,
		OnEvent: func(ev ToolLoopEvent) {
			events = append(events, ev.Type)
		},
		Exec: func(_ context.Context, _ ToolCallRequest) (ToolCallOutcome, error) {
			return ToolCallOutcome{}, nil
		},
	})
	if err != nil {
		t.Fatalf("RunToolLoop resume failed: %v", err)
	}
	if res2.Text != "Approved and completed." {
		t.Fatalf("unexpected resumed text: %q", res2.Text)
	}
	if !strings.Contains(strings.Join(events, ","), "pending_confirmation") || !strings.Contains(strings.Join(events, ","), "delta") {
		t.Fatalf("expected streaming events, got %v", events)
	}
	if !seenIncludeUsage {
		t.Fatal("expected OpenAI streaming request to send stream_options.include_usage=true")
	}
	_ = seenToolNames
	_ = seenRoles
}

func TestRunToolLoopAnthropicStream(t *testing.T) {
	round := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		round++
		w.Header().Set("Content-Type", "text/event-stream")
		if round == 1 {
			fmt.Fprint(w, "data: {\"type\":\"message_start\",\"message\":{\"usage\":{\"input_tokens\":10}}}\n\n")
			fmt.Fprint(w, "data: {\"type\":\"content_block_start\",\"index\":0,\"content_block\":{\"type\":\"tool_use\",\"id\":\"tu_1\",\"name\":\"get_my_profile\"}}\n\n")
			fmt.Fprint(w, "data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"input_json_delta\",\"partial_json\":\"{}\"}}\n\n")
			fmt.Fprint(w, "data: {\"type\":\"message_delta\",\"usage\":{\"output_tokens\":5}}\n\n")
			return
		}
		fmt.Fprint(w, "data: {\"type\":\"content_block_start\",\"index\":0,\"content_block\":{\"type\":\"text\",\"text\":\"\"}}\n\n")
		fmt.Fprint(w, "data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"Hello \"}}\n\n")
		fmt.Fprint(w, "data: {\"type\":\"content_block_delta\",\"index\":0,\"delta\":{\"type\":\"text_delta\",\"text\":\"Ahmed!\"}}\n\n")
		fmt.Fprint(w, "data: {\"type\":\"message_delta\",\"usage\":{\"output_tokens\":4}}\n\n")
	}))
	defer srv.Close()

	t.Setenv("ANTHROPIC_API_KEY", "sk-ant-test")
	t.Setenv("ANTHROPIC_BASE_URL", srv.URL)
	t.Setenv("OPENAI_API_KEY", "")
	t.Setenv("GEMINI_API_KEY", "")

	clients := NewPlatformChatClients()
	if len(clients) != 1 || clients[0].Provider() != "anthropic" {
		t.Fatalf("expected anthropic platform client, got %+v", clients)
	}
	var deltas strings.Builder
	res, err := clients[0].RunToolLoop(context.Background(), ToolLoopOptions{
		SystemPrompt: "coach",
		Messages:     []ConversationMessage{{Role: "user", Content: "who am I?"}},
		Tools:        []ToolDefinition{{Name: "get_my_profile", Description: "profile"}},
		MaxRounds:    4,
		MaxTokens:    256,
		OnEvent: func(ev ToolLoopEvent) {
			if ev.Type == "delta" {
				deltas.WriteString(ev.Delta)
			}
		},
		Exec: func(_ context.Context, call ToolCallRequest) (ToolCallOutcome, error) {
			return ToolCallOutcome{Content: `{"name":"Ahmed"}`}, nil
		},
	})
	if err != nil {
		t.Fatalf("anthropic stream failed: %v", err)
	}
	if res.Text != "Hello Ahmed!" || deltas.String() != "Hello Ahmed!" || len(res.ToolTrace) != 1 {
		t.Fatalf("unexpected anthropic result: text=%q deltas=%q trace=%+v", res.Text, deltas.String(), res.ToolTrace)
	}
}

func TestRunToolLoopAnthropicMergesConsecutiveUserMessages(t *testing.T) {
	var seenRoles []string
	var firstUserBlocks int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Messages []struct {
				Role    string `json:"role"`
				Content any    `json:"content"`
			} `json:"messages"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		for _, m := range req.Messages {
			seenRoles = append(seenRoles, m.Role)
		}
		if len(req.Messages) >= 3 {
			if blocks, ok := req.Messages[2].Content.([]any); ok {
				firstUserBlocks = len(blocks)
			}
		}
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `{"content":[{"type":"text","text":"Merged OK"}],"usage":{"input_tokens":5,"output_tokens":3}}`)
	}))
	defer srv.Close()

	t.Setenv("ANTHROPIC_API_KEY", "sk-ant-test")
	t.Setenv("ANTHROPIC_BASE_URL", srv.URL)
	t.Setenv("OPENAI_API_KEY", "")
	t.Setenv("GEMINI_API_KEY", "")
	clients := NewPlatformChatClients()
	res, err := clients[0].RunToolLoop(context.Background(), ToolLoopOptions{
		SystemPrompt: "coach",
		Messages: []ConversationMessage{
			{Role: "user", Content: "first"},
			{Role: "assistant", ToolCalls: []ToolCall{{ID: "tu_1", Name: "t", Arguments: json.RawMessage(`{}`)}}},
			{Role: "tool", ToolCallID: "tu_1", ToolName: "t", Content: "cancelled", IsError: true},
			{Role: "user", Content: "follow-up"},
		},
		MaxRounds: 2,
		MaxTokens: 128,
	})
	if err != nil {
		t.Fatalf("anthropic consecutive user merge failed: %v", err)
	}
	if res.Text != "Merged OK" {
		t.Fatalf("unexpected text: %q", res.Text)
	}
	if strings.Join(seenRoles, ",") != "user,assistant,user" || firstUserBlocks != 2 {
		t.Fatalf("expected alternating user,assistant,user with 2 merged blocks, got roles=%v blocks=%d", seenRoles, firstUserBlocks)
	}
}

func TestRunToolLoopOpenAINonStreamingBlankToolCallIDs(t *testing.T) {
	round := 0
	var seenToolIDs []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		round++
		var req struct {
			Messages []struct {
				Role       string `json:"role"`
				ToolCallID string `json:"tool_call_id"`
			} `json:"messages"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		if round == 3 {
			for _, m := range req.Messages {
				if m.Role == "tool" {
					seenToolIDs = append(seenToolIDs, m.ToolCallID)
				}
			}
		}
		w.Header().Set("Content-Type", "application/json")
		switch round {
		case 1:
			fmt.Fprint(w, `{"choices":[{"message":{"content":"","tool_calls":[{"id":"","type":"function","function":{"name":"ping","arguments":"{}"}}]}}]}`)
		case 2:
			fmt.Fprint(w, `{"choices":[{"message":{"content":"","tool_calls":[{"id":"","type":"function","function":{"name":"ping","arguments":"{}"}}]}}]}`)
		default:
			fmt.Fprint(w, `{"choices":[{"message":{"content":"done"}}]}`)
		}
	}))
	defer srv.Close()

	t.Setenv("OPENAI_BASE_URL", srv.URL)
	client := NewClientWithKey("sk-test")
	res, err := client.RunToolLoop(context.Background(), ToolLoopOptions{
		SystemPrompt: "coach",
		Messages:     []ConversationMessage{{Role: "user", Content: "ping twice"}},
		Tools:        []ToolDefinition{{Name: "ping", Description: "ping"}},
		MaxRounds:    4,
		MaxTokens:    128,
		Exec: func(_ context.Context, call ToolCallRequest) (ToolCallOutcome, error) {
			return ToolCallOutcome{Content: call.ID}, nil
		},
	})
	if err != nil {
		t.Fatalf("blank id test failed: %v", err)
	}
	if res.Text != "done" || len(seenToolIDs) != 2 || seenToolIDs[0] == "" || seenToolIDs[1] == "" || seenToolIDs[0] == seenToolIDs[1] {
		t.Fatalf("expected two unique non-empty synthesized tool call IDs, got %v (text=%q)", seenToolIDs, res.Text)
	}
}
