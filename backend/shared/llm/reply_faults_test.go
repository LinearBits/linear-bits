package llm

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func anthropicTestClient(url string) *Client {
	return &Client{apiKey: "k", model: "m", baseURL: url, chatPath: "/v1/messages", provider: "anthropic", http: http.DefaultClient}
}

func openAITestClient(url string) *Client {
	return &Client{apiKey: "k", model: "gpt-4o", baseURL: url, chatPath: "/v1/chat/completions", provider: "openai", structuredJSON: true, http: http.DefaultClient}
}

func TestAnthropicStreamErrorIsNotAFinishedReply(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		fmt.Fprint(w, `data: {"type":"content_block_start","index":0,"content_block":{"type":"text"}}`+"\n\n")
		fmt.Fprint(w, `data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Half an"}}`+"\n\n")
		fmt.Fprint(w, `data: {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}`+"\n\n")
	}))
	defer srv.Close()
	res, err := anthropicTestClient(srv.URL).RunToolLoop(context.Background(), ToolLoopOptions{
		Messages: []ConversationMessage{{Role: "user", Content: "hi"}},
		OnEvent:  func(ToolLoopEvent) {},
	})
	if err == nil {
		t.Fatalf("a stream that failed midway was returned as a reply: %q", res.Text)
	}
}

func TestToolIsNotRunWithUnparsedArguments(t *testing.T) {
	for _, provider := range []string{"openai", "anthropic"} {
		t.Run(provider, func(t *testing.T) {
			var second string
			round := 0
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				round++
				w.Header().Set("Content-Type", "text/event-stream")
				if round == 2 {
					body, _ := io.ReadAll(r.Body)
					second = string(body)
				}
				switch {
				case provider == "openai" && round == 1:
					fmt.Fprint(w, `data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"list","arguments":"{\"owner\":\"me"}}]}}]}`+"\n\n")
				case provider == "openai":
					fmt.Fprint(w, `data: {"choices":[{"delta":{"content":"ok"}}]}`+"\n\n")
				case round == 1:
					fmt.Fprint(w, `data: {"type":"content_block_start","index":0,"content_block":{"type":"text"}}`+"\n\n")
					fmt.Fprint(w, `data: {"type":"content_block_start","index":1,"content_block":{"type":"tool_use","id":"c1","name":"list"}}`+"\n\n")
					fmt.Fprint(w, `data: {"type":"content_block_delta","index":1,"delta":{"type":"input_json_delta","partial_json":"{\"owner\":\"me"}}`+"\n\n")
				default:
					fmt.Fprint(w, `data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":"ok"}}`+"\n\n")
				}
			}))
			defer srv.Close()
			client := openAITestClient(srv.URL)
			if provider == "anthropic" {
				client = anthropicTestClient(srv.URL)
			}
			ran := false
			res, err := client.RunToolLoop(context.Background(), ToolLoopOptions{
				Messages: []ConversationMessage{{Role: "user", Content: "hi"}},
				Tools:    []ToolDefinition{{Name: "list"}},
				Exec: func(context.Context, ToolCallRequest) (ToolCallOutcome, error) {
					ran = true
					return ToolCallOutcome{Content: "everything"}, nil
				},
				OnEvent: func(ToolLoopEvent) {},
			})
			if err != nil || res.Text != "ok" {
				t.Fatalf("text = %q, err = %v", res.Text, err)
			}
			if ran {
				t.Fatal("the tool ran with its arguments dropped")
			}
			if !strings.Contains(second, "not valid JSON") {
				t.Fatalf("the model was not told: %s", second)
			}
			if strings.Contains(second, `{"type":"text"}`) {
				t.Fatalf("an empty text block was echoed: %s", second)
			}
		})
	}
}

func TestTruncatedAndEmptyRepliesNameTheCause(t *testing.T) {
	reply := ""
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		fmt.Fprint(w, reply)
	}))
	defer srv.Close()
	schema := map[string]any{"type": "object"}
	ctx := context.Background()

	reply = `{"choices":[{"message":{"content":"{\"a\":"},"finish_reason":"length"}]}`
	if _, err := openAITestClient(srv.URL).CompleteJSON(ctx, "s", "u", "thing", schema, 500); err == nil || !strings.Contains(err.Error(), "500-token limit") {
		t.Fatalf("openai truncated: %v", err)
	}
	reply = `{"content":[{"type":"text","text":"{\"a\":"}],"stop_reason":"max_tokens"}`
	if _, err := anthropicTestClient(srv.URL).CompleteJSON(ctx, "s", "u", "thing", schema, 500); err == nil || !strings.Contains(err.Error(), "500-token limit") {
		t.Fatalf("anthropic truncated: %v", err)
	}
	reply = `{"choices":[{"message":{"content":""},"finish_reason":"length"}]}`
	if text, err := openAITestClient(srv.URL).Complete(ctx, "s", "u"); err == nil || !strings.Contains(err.Error(), "token limit") {
		t.Fatalf("empty reply = %q, %v", text, err)
	}
}

func TestRetryThatCannotStartKeepsTheUpstreamFailure(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Retry-After", "15")
		w.WriteHeader(http.StatusTooManyRequests)
		_ = json.NewEncoder(w).Encode(map[string]string{})
	}))
	defer srv.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	start := time.Now()
	_, err := openAITestClient(srv.URL).Complete(ctx, "s", "u")
	if err == nil || !strings.Contains(err.Error(), "429") {
		t.Fatalf("err = %v", err)
	}
	if took := time.Since(start); took > 3*time.Second {
		t.Fatalf("waited %s for a retry that could not run", took)
	}
}
