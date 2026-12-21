package llm

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
)

func TestCompleteWithToolsOpenAIAndConfirmationPause(t *testing.T) {
	round := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		round++
		w.Header().Set("Content-Type", "application/json")
		if round == 1 {
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"","tool_calls":[{"id":"c1","type":"function","function":{"name":"search_learning","arguments":"{\"query\":\"trees\"}"}}]}}]}`))
			return
		}
		if round == 2 {
			_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"Try reviewing binary trees next."}}]}`))
			return
		}
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"","tool_calls":[{"id":"c2","type":"function","function":{"name":"save_note","arguments":"{\"text\":\"hi\"}"}}]}}]}`))
	}))
	defer srv.Close()

	client := NewClientWithKey("sk-test")
	client.baseURL = srv.URL

	tools := []ToolDefinition{
		{Name: "search_learning", Description: "Search courses", Parameters: json.RawMessage(`{"type":"object","properties":{"query":{"type":"string"}}}`)},
	}
	res, err := client.CompleteWithTools(context.Background(), "system", "help me study", tools, 4, 512, func(_ context.Context, call ToolCallRequest) (ToolCallOutcome, error) {
		return ToolCallOutcome{Content: `{"results":["Binary Trees"]}`}, nil
	})
	if err != nil {
		t.Fatalf("CompleteWithTools failed: %v", err)
	}
	if res.Text != "Try reviewing binary trees next." || len(res.ToolTrace) != 1 || res.ToolTrace[0].Name != "search_learning" || !res.ToolTrace[0].OK {
		t.Fatalf("unexpected result: %+v", res)
	}

	// Verify confirmation pause stops loop immediately
	res2, err := client.CompleteWithTools(context.Background(), "system", "save this", tools, 4, 512, func(_ context.Context, call ToolCallRequest) (ToolCallOutcome, error) {
		return ToolCallOutcome{
			PendingConfirmation: &PendingToolConfirmation{ToolCallID: call.ID, Name: call.Name, Arguments: call.Arguments},
		}, nil
	})
	if err != nil || res2.PendingConfirmation == nil || res2.PendingConfirmation.Name != "save_note" {
		t.Fatalf("expected confirmation pause, got %+v %v", res2, err)
	}
}

func TestCompleteWithToolsAnthropic(t *testing.T) {
	round := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		round++
		w.Header().Set("Content-Type", "application/json")
		if round == 1 {
			_, _ = w.Write([]byte(`{"content":[{"type":"tool_use","id":"tu1","name":"get_progress","input":{"limit":5}}],"usage":{"input_tokens":10,"output_tokens":5}}`))
			return
		}
		_, _ = w.Write([]byte(`{"content":[{"type":"text","text":"You are 50% done."}],"usage":{"input_tokens":20,"output_tokens":8}}`))
	}))
	defer srv.Close()

	client, err := NewClientForProvider("anthropic", "sk-ant-test", "claude-sonnet-4-6")
	if err != nil {
		t.Fatal(err)
	}
	client.baseURL = srv.URL

	res, err := client.CompleteWithTools(context.Background(), "sys", "progress?", []ToolDefinition{
		{Name: "get_progress", Description: "progress"},
	}, 4, 512, func(_ context.Context, call ToolCallRequest) (ToolCallOutcome, error) {
		if call.Name != "get_progress" || !strings.Contains(string(call.Arguments), "5") {
			t.Fatalf("unexpected call: %+v", call)
		}
		return ToolCallOutcome{Content: `{"progress":0.5}`}, nil
	})
	if err != nil || res.Text != "You are 50% done." || len(res.ToolTrace) != 1 {
		t.Fatalf("anthropic tool loop failed: %+v %v", res, err)
	}
}

// Anthropic refuses a turn whose tool_use blocks have no matching tool_result,
// so calls past the per-round cap must not be echoed back.
func TestCompleteWithToolsAnthropicEchoesOnlyAnsweredCalls(t *testing.T) {
	const asked = 11
	round := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		round++
		w.Header().Set("Content-Type", "application/json")
		if round == 1 {
			blocks := []string{`{"type":"text","text":"Looking."}`}
			for i := range asked {
				blocks = append(blocks, fmt.Sprintf(`{"type":"tool_use","id":"tu%d","name":"get_progress","input":{}}`, i))
			}
			_, _ = fmt.Fprintf(w, `{"content":[%s],"usage":{"input_tokens":10,"output_tokens":5}}`, strings.Join(blocks, ","))
			return
		}
		var body struct {
			Messages []struct {
				Role    string          `json:"role"`
				Content json.RawMessage `json:"content"`
			} `json:"messages"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Errorf("decode: %v", err)
		}
		var used, answered []string
		texts := 0
		for _, m := range body.Messages {
			var blocks []struct {
				Type      string `json:"type"`
				ID        string `json:"id"`
				ToolUseID string `json:"tool_use_id"`
			}
			if json.Unmarshal(m.Content, &blocks) != nil {
				continue
			}
			for _, b := range blocks {
				switch b.Type {
				case "tool_use":
					used = append(used, b.ID)
				case "tool_result":
					answered = append(answered, b.ToolUseID)
				case "text":
					if m.Role == "assistant" {
						texts++
					}
				}
			}
		}
		if len(used) == 0 || !slices.Equal(used, answered) || texts != 1 {
			t.Errorf("echoed calls %v, answered %v, assistant texts %d", used, answered, texts)
		}
		_, _ = w.Write([]byte(`{"content":[{"type":"text","text":"Done."}],"usage":{"input_tokens":20,"output_tokens":8}}`))
	}))
	defer srv.Close()

	client, err := NewClientForProvider("anthropic", "sk-ant-test", "claude-sonnet-4-6")
	if err != nil {
		t.Fatal(err)
	}
	client.baseURL = srv.URL
	res, err := client.CompleteWithTools(context.Background(), "sys", "progress?", []ToolDefinition{
		{Name: "get_progress", Description: "progress"},
	}, 4, 512, func(context.Context, ToolCallRequest) (ToolCallOutcome, error) {
		return ToolCallOutcome{Content: `{}`}, nil
	})
	if err != nil || res.Text != "Done." {
		t.Fatalf("got %+v %v", res, err)
	}
}
