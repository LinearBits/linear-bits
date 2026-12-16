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
		if _, ok := e.(UserError); ok && reply.Result.Content[0].Text != e.Error() {
			t.Fatal(w.Body)
		}
	}
}
