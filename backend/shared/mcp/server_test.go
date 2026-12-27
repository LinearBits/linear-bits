package mcp

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func send(t *testing.T, s Server, body string, headers map[string]string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest("POST", "/api/mcp", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	s.ServeHTTP(w, req)
	if w.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("response can be cached")
	}
	if w.Body.Len() > 0 && !json.Valid(w.Body.Bytes()) {
		t.Fatalf("invalid response %q", w.Body.String())
	}
	return w
}

func testServer(run func(context.Context, map[string]any) (any, error)) Server {
	return Server{Scopes: []string{"learn:read"}, Tools: []Tool{{
		Name: "lookup", Scope: "learn:read", Run: run, Annotations: ReadOnly(),
		InputSchema: Input(Fields{"id": Text("id", 5), "limit": Integer(0, 10), "active": Bool("Filter"), "kind": Choice("a", "b")}, "id"),
	}, {Name: "other", Scope: "another:read", InputSchema: Input(nil), Run: run}},
		Prompts: []Prompt{{Name: "plan", Text: "Review the next step.", Requires: []string{"lookup"}}, {Name: "private", Text: "hidden", Requires: []string{"lookup", "other"}}}}
}

func TestLegacyHandshake(t *testing.T) {
	s := testServer(nil)
	for _, v := range versions[1:] {
		w := send(t, s, `{"jsonrpc":"2.0","id":"init","method":"initialize","params":{"protocolVersion":"`+v+`"}}`, nil)
		if w.Code != 200 || !strings.Contains(w.Body.String(), `"protocolVersion":"`+v+`"`) || !strings.Contains(w.Body.String(), `"name":"linearbits"`) {
			t.Fatal(w.Body)
		}
	}
	w := send(t, s, `{"jsonrpc":"2.0","id":0,"method":"ping"}`, nil)
	if !strings.Contains(w.Body.String(), `"result":{}`) {
		t.Fatal(w.Body)
	}
	w = send(t, s, `{"jsonrpc":"2.0","method":"notifications/initialized"}`, nil)
	if w.Code != 202 || w.Body.Len() != 0 {
		t.Fatal(w.Code, w.Body)
	}
}

func TestStatelessDiscoveryAndMirroredHeaders(t *testing.T) {
	calls := 0
	s := testServer(func(ctx context.Context, args map[string]any) (any, error) {
		calls++
		return map[string]string{"ok": "yes"}, nil
	})
	meta := `"_meta":{"io.modelcontextprotocol/protocolVersion":"` + current + `","io.modelcontextprotocol/clientInfo":{"name":"test","version":"1"},"io.modelcontextprotocol/clientCapabilities":{}}`
	headers := map[string]string{"MCP-Protocol-Version": current, "Mcp-Method": "server/discover"}
	w := send(t, s, `{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{`+meta+`}}`, headers)
	for _, want := range []string{`"resultType":"complete"`, `"supportedVersions"`, `"io.modelcontextprotocol/serverInfo"`, `"tools":{}`, `"prompts":{}`, `"ttlMs":0`, `"cacheScope":"private"`} {
		if w.Code != 200 || !strings.Contains(w.Body.String(), want) {
			t.Fatalf("missing %s in %s", want, w.Body)
		}
	}
	for _, method := range []string{"tools/list", "prompts/list"} {
		headers["Mcp-Method"] = method
		body := `{"jsonrpc":"2.0","id":1,"method":"` + method + `","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"` + current + `","io.modelcontextprotocol/clientCapabilities":{}}}}`
		w = send(t, s, body, headers)
		if w.Code != 200 || !strings.Contains(w.Body.String(), `"cacheScope":"private"`) || !strings.Contains(w.Body.String(), `"ttlMs":0`) {
			t.Fatal(w.Code, w.Body)
		}
	}
	body := `{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"lookup","arguments":{"id":"a"},` + meta + `}}`
	for _, tc := range []struct {
		version, method, name string
		code                  int
		fragment              string
	}{
		{"", "tools/call", "lookup", 400, "-32020"},
		{handshake, "tools/call", "lookup", 400, "-32020"},
		{"2099-01-01", "tools/call", "lookup", 400, "-32022"},
		{current, "tools/list", "lookup", 400, "-32020"},
		{current, "tools/call", "", 400, "-32020"},
		{current, "tools/call", "other", 400, "-32020"},
		{current, "tools/call", "=?base64?bG9va3Vw?=", 200, `"structuredContent":{"ok":"yes"}`},
	} {
		headers["MCP-Protocol-Version"], headers["Mcp-Method"], headers["Mcp-Name"] = tc.version, tc.method, tc.name
		w = send(t, s, body, headers)
		if w.Code != tc.code || !strings.Contains(w.Body.String(), tc.fragment) {
			t.Errorf("headers %v returned %d %s", headers, w.Code, w.Body)
		}
	}
	if calls != 1 {
		t.Fatal("request executed with invalid headers")
	}
}

func TestMCPRejectsInvalidEnvelopesAndArgumentsBeforeDispatch(t *testing.T) {
	s := testServer(func(context.Context, map[string]any) (any, error) { t.Fatal("unexpected dispatch"); return nil, nil })
	base := `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"lookup","arguments":{"id":"abc"}}}`
	for _, bad := range []string{base + base, "[" + base + "]", "null", "{}", strings.Replace(base, `"id":1`, `"id":null`, 1), strings.Replace(base, `"id":1`, `"id":{}`, 1)} {
		if w := send(t, s, bad, nil); w.Code != 400 {
			t.Errorf("accepted %s", bad)
		}
	}
	if w := send(t, s, base+strings.Repeat(" ", 256<<10), nil); w.Code != 413 {
		t.Fatal(w.Code)
	}
	if w := send(t, s, base, map[string]string{"Content-Type": "text/plain"}); w.Code != 415 {
		t.Fatal(w.Code)
	}
	for _, args := range []string{`null`, `[]`, `{}`, `{"id":null}`, `{"id":"  "}`, `{"id":"abcdef"}`, `{"id":"a","profileId":"someone"}`, `{"id":"b","limit":1.2}`, `{"id":"b","limit":11}`, `{"id":"c","active":"false"}`, `{"id":"d","kind":"x"}`} {
		w := send(t, s, strings.Replace(base, `{"id":"abc"}`, args, 1), nil)
		if !strings.Contains(w.Body.String(), `"isError":true`) && !strings.Contains(w.Body.String(), "-32602") {
			t.Fatal(w.Body)
		}
	}
	if w := send(t, s, strings.Replace(base, `"id":1,`, "", 1), nil); w.Code != http.StatusAccepted {
		t.Fatal(w.Code)
	}
}

func TestScopedDiscoveryAndExecution(t *testing.T) {
	s := testServer(func(context.Context, map[string]any) (any, error) { t.Fatal("unauthorized dispatch"); return nil, nil })
	for _, test := range []struct{ method, params, want string }{
		{"tools/list", `{}`, `"name":"lookup"`},
		{"tools/call", `{"name":"other"}`, `-32602`},
		{"prompts/list", `{}`, `"name":"plan"`},
		{"prompts/get", `{"name":"plan"}`, "Review the next step."},
		{"prompts/get", `{"name":"private"}`, `-32602`},
		{"missing", `{}`, `-32601`},
	} {
		w := send(t, s, `{"jsonrpc":"2.0","id":"call","method":"`+test.method+`","params":`+test.params+`}`, nil)
		if got := w.Body.String(); !strings.Contains(got, test.want) || strings.Contains(got, "other") || strings.Contains(got, "private") || strings.Contains(got, "hidden") {
			t.Fatal(got)
		}
	}
}

func TestPrivateErrorAndStructuredOutput(t *testing.T) {
	const body = `{"jsonrpc":"2.0","id":"a","method":"tools/call","params":{"name":"lookup","arguments":{"id":"列"}}}`
	for _, e := range []error{errors.New("storage secret"), UserError("Choose another ID."), nil} {
		s := testServer(func(context.Context, map[string]any) (any, error) {
			return struct {
				Label string `json:"label"`
			}{"π"}, e
		})
		w := send(t, s, body, nil)
		if strings.Contains(w.Body.String(), "secret") {
			t.Fatal("leaked storage detail")
		}
		var reply struct {
			Result struct {
				Content           []struct{ Text string }
				StructuredContent json.RawMessage
				IsError           bool
			}
		}
		if err := json.Unmarshal(w.Body.Bytes(), &reply); err != nil || len(reply.Result.Content) != 1 || reply.Result.IsError != (e != nil) {
			t.Fatal(w.Body)
		}
		if e == nil && reply.Result.Content[0].Text != string(reply.Result.StructuredContent) {
			t.Fatal(w.Body)
		}
		var userErr UserError
		if errors.As(e, &userErr) && reply.Result.Content[0].Text != e.Error() {
			t.Fatal(w.Body)
		}
	}
}

func TestResourcesPromptsCompletionsPaginationAndSSE(t *testing.T) {
	var audits []AuditEvent
	outSchema := Input(Fields{"count": Integer(0, 100)}, "count")
	s := Server{
		Scopes:   []string{"learn:read"},
		PageSize: 1,
		OnAudit: func(_ context.Context, ev AuditEvent) {
			audits = append(audits, ev)
		},
		Tools: []Tool{
			{
				Name: "t1", Scope: "learn:read", Annotations: ReadOnly(),
				InputSchema: Input(Fields{
					"tags": Array("tags", Text("tag", 10), 1, 3),
					"opts": Object("opts", Fields{"score": Number("score", 0, 1)}, "score"),
				}, "tags"),
				OutputSchema: &outSchema,
				Run: func(ctx context.Context, args map[string]any) (any, error) {
					ReportProgress(ctx, 1, 2, "working")
					return CallResult{
						Content: []ContentBlock{
							{Type: "text", Text: `{"count":1}`},
							ResourceLink("linearbits://courses/dsa", "dsa", "DSA", "Course", "application/json"),
						},
						StructuredContent: json.RawMessage(`{"count":1}`),
					}, nil
				},
			},
			{
				Name: "t2", Scope: "learn:read", Annotations: ReadOnly(),
				InputSchema: Input(nil),
				Run:         func(context.Context, map[string]any) (any, error) { return map[string]any{"ok": true}, nil },
			},
		},
		Resources: []Resource{
			{
				URI: "linearbits://summary", Name: "summary", MIMEType: "application/json", Scope: "learn:read",
				Read: func(ctx context.Context, uri string) (*ResourceContents, error) {
					return &ResourceContents{URI: uri, MIMEType: "application/json", Text: `{"ok":true}`}, nil
				},
			},
			{
				URI: "linearbits://secret", Name: "secret", Scope: "erp:read",
				Read: func(context.Context, string) (*ResourceContents, error) { return nil, nil },
			},
		},
		ResourceTemplates: []ResourceTemplate{
			{
				URITemplate: "linearbits://courses/{id}", Name: "course", Scope: "learn:read",
				Match: func(uri string) bool { return strings.HasPrefix(uri, "linearbits://courses/") },
				Read: func(ctx context.Context, uri string) (*ResourceContents, error) {
					return &ResourceContents{URI: uri, MIMEType: "text/plain", Text: "course body"}, nil
				},
				Complete: func(ctx context.Context, arg, val string) ([]string, error) {
					return []string{"dsa", "systems"}, nil
				},
			},
		},
		Prompts: []Prompt{
			{
				Name:      "prep",
				Arguments: []PromptArgument{{Name: "role", Required: true}, {Name: "level", Required: false}},
				Requires:  []string{"t1"},
				Render: func(ctx context.Context, args map[string]string) (string, error) {
					return "Prep for " + args["role"], nil
				},
				Complete: func(ctx context.Context, arg, val string) ([]string, error) {
					return []string{"backend", "systems"}, nil
				},
			},
		},
	}

	// Pagination on tools/list (PageSize=1)
	w := send(t, s, `{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}`, nil)
	var page1 struct {
		Result struct {
			Tools      []Tool `json:"tools"`
			NextCursor string `json:"nextCursor"`
		} `json:"result"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &page1); err != nil || len(page1.Result.Tools) != 1 || page1.Result.NextCursor == "" || page1.Result.Tools[0].OutputSchema == nil {
		t.Fatalf("page1 unexpected: %s", w.Body.String())
	}
	w = send(t, s, `{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{"cursor":"`+page1.Result.NextCursor+`"}}`, nil)
	if !strings.Contains(w.Body.String(), `"name":"t2"`) || strings.Contains(w.Body.String(), `"nextCursor"`) {
		t.Fatalf("page2 unexpected: %s", w.Body.String())
	}

	// Resources list, templates list, and read (plus scope block)
	w = send(t, s, `{"jsonrpc":"2.0","id":3,"method":"resources/list","params":{}}`, nil)
	if !strings.Contains(w.Body.String(), "linearbits://summary") || strings.Contains(w.Body.String(), "linearbits://secret") {
		t.Fatalf("resources/list unexpected: %s", w.Body.String())
	}
	w = send(t, s, `{"jsonrpc":"2.0","id":4,"method":"resources/templates/list","params":{}}`, nil)
	if !strings.Contains(w.Body.String(), "linearbits://courses/{id}") {
		t.Fatalf("resources/templates/list unexpected: %s", w.Body.String())
	}
	w = send(t, s, `{"jsonrpc":"2.0","id":5,"method":"resources/read","params":{"uri":"linearbits://courses/dsa"}}`, nil)
	if !strings.Contains(w.Body.String(), "course body") {
		t.Fatalf("resources/read template failed: %s", w.Body.String())
	}
	w = send(t, s, `{"jsonrpc":"2.0","id":6,"method":"resources/read","params":{"uri":"linearbits://secret"}}`, nil)
	if !strings.Contains(w.Body.String(), "-32602") {
		t.Fatalf("resources/read cross-scope allowed: %s", w.Body.String())
	}

	// Prompt args and completions
	w = send(t, s, `{"jsonrpc":"2.0","id":7,"method":"prompts/get","params":{"name":"prep","arguments":{"role":"SWE"}}}`, nil)
	if !strings.Contains(w.Body.String(), "Prep for SWE") {
		t.Fatalf("prompts/get with args failed: %s", w.Body.String())
	}
	w = send(t, s, `{"jsonrpc":"2.0","id":8,"method":"prompts/get","params":{"name":"prep"}}`, nil)
	if !strings.Contains(w.Body.String(), "-32602") {
		t.Fatalf("prompts/get missing required arg succeeded: %s", w.Body.String())
	}
	w = send(t, s, `{"jsonrpc":"2.0","id":9,"method":"completion/complete","params":{"ref":{"type":"ref/prompt","name":"prep"},"argument":{"name":"role","value":"b"}}}`, nil)
	if !strings.Contains(w.Body.String(), `"backend"`) {
		t.Fatalf("completion/complete failed: %s", w.Body.String())
	}

	// SSE progress streaming on tools/call with progressToken
	req := httptest.NewRequest("POST", "/api/mcp", strings.NewReader(`{"jsonrpc":"2.0","id":10,"method":"tools/call","params":{"name":"t1","arguments":{"tags":["a"],"opts":{"score":0.5}},"_meta":{"progressToken":"tok1"}}}`))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json, text/event-stream")
	sseRec := httptest.NewRecorder()
	s.ServeHTTP(sseRec, req)
	if ct := sseRec.Header().Get("Content-Type"); !strings.Contains(ct, "text/event-stream") {
		t.Fatalf("expected text/event-stream, got %q (%s)", ct, sseRec.Body.String())
	}
	if !strings.Contains(sseRec.Body.String(), "notifications/progress") || !strings.Contains(sseRec.Body.String(), "resource_link") {
		t.Fatalf("SSE body missing progress or resource_link: %s", sseRec.Body.String())
	}

	// GET /api/mcp returns 405
	getRec := httptest.NewRecorder()
	s.ServeHTTP(getRec, httptest.NewRequest("GET", "/api/mcp", nil))
	if getRec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("GET /api/mcp = %d, want 405", getRec.Code)
	}

	if len(audits) == 0 {
		t.Fatal("expected audit events to be recorded")
	}
}

func TestPrettyPrintedJSONRPCParamsAndID(t *testing.T) {
	s := Server{
		Scopes: []string{"learn:read"},
		Tools: []Tool{
			{
				Name: "echo", Scope: "learn:read", Annotations: ReadOnly(),
				InputSchema: Input(Fields{"q": Text("q", 50)}, "q"),
				Run: func(_ context.Context, args map[string]any) (any, error) {
					return map[string]any{"echo": args["q"]}, nil
				},
			},
		},
	}
	// Leading spaces/newlines before id and params values must be accepted.
	body := "{\n  \"jsonrpc\": \"2.0\",\n  \"id\": \n    \"pretty-1\",\n  \"method\": \"tools/call\",\n  \"params\": \n    { \"name\": \"echo\", \"arguments\": { \"q\": \"ok\" } }\n}"
	w := send(t, s, body, nil)
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"echo":"ok"`) {
		t.Fatalf("pretty-printed JSON-RPC failed: %d %s", w.Code, w.Body.String())
	}
}
