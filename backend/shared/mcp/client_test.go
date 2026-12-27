package mcp

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/http/httptrace"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
)

func TestValidateExternalURLBlocksSSRF(t *testing.T) {
	ctx := context.Background()
	bad := []string{
		"",
		"http://example.com/mcp",
		"ftp://example.com/mcp",
		"https://user:pass@example.com/mcp",
		"https://127.0.0.1/mcp",
		"https://10.0.0.5/mcp",
		"https://169.254.169.254/latest/meta-data",
		"https://172.16.0.1/mcp",
		"https://192.168.1.1/mcp",
		"https://[::1]/mcp",
		"https://[fe80::1]/mcp",
		"https://100.64.0.1/mcp",
		"https://example.com/mcp#frag",
	}
	for _, u := range bad {
		if _, err := ValidateExternalURL(ctx, u, false); err == nil {
			t.Errorf("expected ValidateExternalURL(%q) to fail", u)
		}
	}
	if _, err := ValidateExternalURL(ctx, "http://127.0.0.1:8080/mcp", true); err != nil {
		t.Errorf("expected loopback allowed when allowLoopback=true: %v", err)
	}
}

func TestClientDiscoverCallReadAndSSE(t *testing.T) {
	srv := Server{
		Scopes: []string{"learn:read"},
		Tools: []Tool{
			{
				Name:        "search_learning",
				Title:       "Search learning",
				Description: "Search courses",
				Scope:       "learn:read",
				Annotations: ReadOnly(),
				InputSchema: Input(Fields{"query": Text("query", 100)}, "query"),
				Run: func(ctx context.Context, args map[string]any) (any, error) {
					ReportProgress(ctx, 1, 2, "searching")
					return map[string]any{"items": []string{args["query"].(string)}}, nil
				},
			},
		},
		Resources: []Resource{
			{
				URI:      "linearbits://catalog",
				Name:     "catalog",
				MIMEType: "application/json",
				Scope:    "learn:read",
				Read: func(ctx context.Context, uri string) (*ResourceContents, error) {
					return &ResourceContents{URI: uri, MIMEType: "application/json", Text: `{"courses":10}`}, nil
				},
			},
		},
		Prompts: []Prompt{
			{
				Name:      "study",
				Title:     "Study guide",
				Arguments: []PromptArgument{{Name: "topic", Required: true}},
				Requires:  []string{"search_learning"},
				Render: func(ctx context.Context, args map[string]string) (string, error) {
					return "Study " + args["topic"], nil
				},
			},
		},
	}

	ts := httptest.NewServer(srv)
	defer ts.Close()

	client := &Client{
		Endpoint:      ts.URL,
		AllowLoopback: true,
		ClientName:    "test-client",
		ClientVersion: "1.0",
	}
	disc, err := client.Discover(context.Background())
	if err != nil {
		t.Fatalf("Discover failed: %v", err)
	}
	if len(disc.Tools) != 1 || disc.Tools[0].Name != "search_learning" {
		t.Fatalf("unexpected tools: %+v", disc.Tools)
	}
	if len(disc.Resources) != 1 || disc.Resources[0].URI != "linearbits://catalog" {
		t.Fatalf("unexpected resources: %+v", disc.Resources)
	}
	if len(disc.Prompts) != 1 || disc.Prompts[0].Name != "study" {
		t.Fatalf("unexpected prompts: %+v", disc.Prompts)
	}

	callRes, err := client.CallTool(context.Background(), "search_learning", map[string]any{"query": "graphs"})
	if err != nil || callRes.IsError || !strings.Contains(string(callRes.StructuredContent), "graphs") {
		t.Fatalf("CallTool failed: %v %+v", err, callRes)
	}

	contents, err := client.ReadResource(context.Background(), "linearbits://catalog")
	if err != nil || len(contents) != 1 || contents[0].Text != `{"courses":10}` {
		t.Fatalf("ReadResource failed: %v %+v", err, contents)
	}

	promptRes, err := client.GetPrompt(context.Background(), "study", map[string]string{"topic": "heaps"})
	if err != nil || len(promptRes.Messages) != 1 || promptRes.Messages[0].Content.Text != "Study heaps" {
		t.Fatalf("GetPrompt failed: %v %+v", err, promptRes)
	}

	// Verify SSE response parsing when a remote server streams progress + response.
	sseSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			ID     int    `json:"id"`
			Method string `json:"method"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		if req.Method == "notifications/initialized" {
			w.WriteHeader(http.StatusAccepted)
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		if req.Method == "initialize" {
			_, _ = w.Write([]byte("event: message\ndata: {\"jsonrpc\":\"2.0\",\"id\":1,\"result\":{\"protocolVersion\":\"2025-11-25\",\"capabilities\":{}}}\n\n"))
			return
		}
		_, _ = w.Write([]byte("event: message\ndata: {\"jsonrpc\":\"2.0\",\"method\":\"notifications/progress\",\"params\":{\"progress\":1}}\n\n"))
		_, _ = w.Write([]byte("event: message\ndata: {\"jsonrpc\":\"2.0\",\"id\":10,\"result\":{\"isError\":false,\"content\":[{\"type\":\"text\",\"text\":\"done\"}]}}\n\n"))
	}))
	defer sseSrv.Close()

	sseClient := &Client{Endpoint: sseSrv.URL, AllowLoopback: true}
	res, err := sseClient.CallTool(context.Background(), "anything", nil)
	if err != nil || res.IsError || len(res.Content) != 1 || res.Content[0].Text != "done" {
		t.Fatalf("SSE CallTool failed: %v %+v", err, res)
	}
}

func TestValidateCustomHeaderAndClientTransportGuards(t *testing.T) {
	if err := ValidateCustomHeader("X-Api-Key", "abc123"); err != nil {
		t.Fatalf("expected valid header, got %v", err)
	}
	for _, tc := range []struct {
		name  string
		value string
	}{
		{"", "v"},
		{"Bad Header", "v"},
		{"Host", "evil.test"},
		{"Content-Type", "text/plain"},
		{"Transfer-Encoding", "chunked"},
		{"Mcp-Session-Id", "forged"},
		{"X-Test", "val\r\nInjected: 1"},
	} {
		if err := ValidateCustomHeader(tc.name, tc.value); err == nil {
			t.Fatalf("expected error for %q=%q", tc.name, tc.value)
		}
	}

	c := &Client{
		Endpoint:      "http://127.0.0.1:9999/mcp",
		BearerToken:   "tok\r\nX-Evil: 1",
		AllowLoopback: true,
	}
	if _, err := c.doRPC(context.Background(), 1, "initialize", map[string]any{}); err == nil || !strings.Contains(err.Error(), "bearer") {
		t.Fatalf("expected bearer CRLF rejection, got %v", err)
	}
}

func TestClientReusesDefaultHTTPClientAndRunsConcurrentCallToolRaceFree(t *testing.T) {
	var initCount atomic.Int32
	var toolCalls atomic.Int32

	ts := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			ID     int    `json:"id"`
			Method string `json:"method"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		w.Header().Set("Content-Type", "application/json")
		switch req.Method {
		case "initialize":
			initCount.Add(1)
			w.Header().Set("Mcp-Session-Id", "sess-reuse-123")
			_, _ = w.Write([]byte(`{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2025-11-25","capabilities":{"tools":{}}}}`))
		case "notifications/initialized":
			w.WriteHeader(http.StatusAccepted)
		case "tools/call":
			n := toolCalls.Add(1)
			if got := r.Header.Get("Mcp-Session-Id"); got != "sess-reuse-123" {
				t.Errorf("missing/wrong Mcp-Session-Id header: %q", got)
			}
			if got := r.Header.Get("MCP-Protocol-Version"); got != "2025-11-25" {
				t.Errorf("missing/wrong MCP-Protocol-Version header: %q", got)
			}
			w.Header().Set("Mcp-Session-Id", fmt.Sprintf("sess-reuse-123"))
			_, _ = fmt.Fprintf(w, `{"jsonrpc":"2.0","id":10,"result":{"isError":false,"content":[{"type":"text","text":"ok-%d"}]}}`, n)
		default:
			w.WriteHeader(http.StatusBadRequest)
		}
	}))
	defer ts.Close()

	client := &Client{
		Endpoint:      ts.URL,
		AllowLoopback: true,
	}

	// 1. Concurrent cold CallTool calls must initialize once and stay race-free.
	const workers = 16
	var wg sync.WaitGroup
	errs := make(chan error, workers)
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			res, err := client.CallTool(context.Background(), "echo", map[string]any{"i": idx})
			if err != nil {
				errs <- err
				return
			}
			if res == nil || res.IsError || len(res.Content) != 1 || !strings.HasPrefix(res.Content[0].Text, "ok-") {
				errs <- fmt.Errorf("unexpected result: %+v", res)
			}
		}(i)
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatalf("concurrent CallTool failed: %v", err)
	}
	if got := initCount.Load(); got != 1 {
		t.Fatalf("expected 1 initialize handshake, got %d", got)
	}
	if got := toolCalls.Load(); got != workers {
		t.Fatalf("expected %d tool calls, got %d", workers, got)
	}

	// 2. Sequential follow-up RPCs must reuse the same default *http.Client and keep-alive connection.
	firstDefault, isCustom := client.httpClient()
	if isCustom || firstDefault == nil {
		t.Fatalf("expected cached defaultClient, got custom=%v client=%v", isCustom, firstDefault)
	}
	// Ask the client which connection each call got. The server's count of new
	// connections also includes spare ones dialed during step 1 that arrive late.
	dialed := 0
	ctx := httptrace.WithClientTrace(context.Background(), &httptrace.ClientTrace{
		GotConn: func(info httptrace.GotConnInfo) {
			if !info.Reused && !info.WasIdle {
				dialed++
			}
		},
	})
	for i := 0; i < 10; i++ {
		if _, err := client.CallTool(ctx, "echo", map[string]any{"seq": i}); err != nil {
			t.Fatalf("sequential CallTool %d failed: %v", i, err)
		}
	}
	secondDefault, _ := client.httpClient()
	if firstDefault != secondDefault {
		t.Fatal("expected defaultClient instance to be reused across RPCs")
	}
	if dialed > 1 {
		t.Fatalf("expected TCP keep-alive reuse across 10 sequential RPCs, %d of them dialed a new connection", dialed)
	}

	// 3. Toggling AllowLoopback rebuilds defaultClient with updated dial policy.
	client.AllowLoopback = false
	rebuiltDefault, _ := client.httpClient()
	if rebuiltDefault == firstDefault {
		t.Fatal("expected defaultClient to rebuild when AllowLoopback changes")
	}
}

func TestDiscoverReadsEveryPageOfPromptsAndTemplates(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			ID     int    `json:"id"`
			Method string `json:"method"`
			Params struct {
				Cursor string `json:"cursor"`
			} `json:"params"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		result := map[string]any{}
		switch req.Method {
		case "initialize":
			result = map[string]any{"protocolVersion": "2025-11-25", "capabilities": map[string]any{"resources": map[string]any{}, "prompts": map[string]any{}}}
		case "notifications/initialized":
			w.WriteHeader(http.StatusAccepted)
			return
		case "prompts/list":
			result = map[string]any{"prompts": []any{map[string]any{"name": "one" + req.Params.Cursor}}}
		case "resources/templates/list":
			result = map[string]any{"resourceTemplates": []any{map[string]any{"name": "t", "uriTemplate": "x://{a}"}}}
		}
		if req.Params.Cursor == "" && req.Method != "initialize" {
			result["nextCursor"] = "2"
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{"jsonrpc": "2.0", "id": req.ID, "result": result})
	}))
	defer srv.Close()
	disc, err := (&Client{Endpoint: srv.URL, AllowLoopback: true}).Discover(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if len(disc.Prompts) != 2 || disc.Prompts[1].Name != "one2" || len(disc.ResourceTemplates) != 2 {
		t.Fatalf("later pages were dropped: prompts=%+v templates=%+v", disc.Prompts, disc.ResourceTemplates)
	}
}
