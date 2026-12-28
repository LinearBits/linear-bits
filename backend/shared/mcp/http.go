package mcp

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"slices"
	"strings"
	"sync"
	"unicode/utf8"
)

const current = "2026-07-28"
const handshake = "2025-11-25"

var versions = []string{current, handshake, "2025-06-18", "2025-03-26", "2024-11-05"}

type request struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params"`
}

type completionRef struct {
	Type string `json:"type"`
	Name string `json:"name,omitempty"`
	URI  string `json:"uri,omitempty"`
}

type completionArg struct {
	Name  string `json:"name"`
	Value string `json:"value"`
}

type parameters struct {
	Name      string          `json:"name"`
	URI       string          `json:"uri"`
	Level     string          `json:"level"`
	Version   string          `json:"protocolVersion"`
	Cursor    string          `json:"cursor"`
	Arguments json.RawMessage `json:"arguments"`
	Ref       *completionRef  `json:"ref"`
	Argument  *completionArg  `json:"argument"`
	Meta      struct {
		Version       string `json:"io.modelcontextprotocol/protocolVersion"`
		ProgressToken any    `json:"progressToken"`
		Client        *struct {
			Name    string `json:"name"`
			Version string `json:"version"`
		} `json:"io.modelcontextprotocol/clientInfo"`
		Capabilities map[string]any `json:"io.modelcontextprotocol/clientCapabilities"`
	} `json:"_meta"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    any    `json:"data,omitempty"`
}
type response struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Result  any             `json:"result,omitempty"`
	Error   *rpcError       `json:"error,omitempty"`
}

type notification struct {
	JSONRPC string `json:"jsonrpc"`
	Method  string `json:"method"`
	Params  any    `json:"params,omitempty"`
}

func write(w http.ResponseWriter, status int, body response) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		slog.Debug("mcp http response encode failed", "status", status, "error", err)
	}
}

func validID(id json.RawMessage) bool {
	trimmed := bytes.TrimSpace(id)
	if len(trimmed) == 0 || trimmed[0] == '"' {
		return true
	}
	var n int64
	return !bytes.Equal(trimmed, []byte("null")) && json.Unmarshal(trimmed, &n) == nil
}

func nameMatches(header, name string) bool {
	if strings.HasPrefix(header, "=?base64?") && strings.HasSuffix(header, "?=") {
		v, err := base64.StdEncoding.DecodeString(strings.TrimSuffix(strings.TrimPrefix(header, "=?base64?"), "?="))
		return err == nil && string(v) == name
	}
	return header == name
}

// Validate the mirrored HTTP metadata before dispatch. Older clients negotiate
// via initialize and do not send per-request client metadata.
func (p parameters) validateTransport(headers http.Header, method string) *rpcError {
	version := headers.Get("MCP-Protocol-Version")
	mismatch := &rpcError{Code: -32020, Message: "MCP request headers do not match the request body"}
	for _, key := range []string{"MCP-Protocol-Version", "Mcp-Method", "Mcp-Name"} {
		if len(headers.Values(key)) > 1 {
			return mismatch
		}
	}
	if version != "" && !slices.Contains(versions, version) {
		return &rpcError{Code: -32022, Message: "Unsupported protocol version", Data: map[string]any{"supported": versions, "requested": version}}
	}
	if (p.Meta.Version != "" || version == current) && version != p.Meta.Version {
		return mismatch
	}
	if version == current || headers.Get("Mcp-Method") != "" {
		if headers.Get("Mcp-Method") != method {
			return mismatch
		}
	}
	if version == current || headers.Get("Mcp-Name") != "" {
		var name string
		switch method {
		case "tools/call", "prompts/get":
			name = p.Name
		case "resources/read":
			name = p.URI
		case "completion/complete":
			if p.Ref != nil {
				if p.Ref.Name != "" {
					name = p.Ref.Name
				} else {
					name = p.Ref.URI
				}
			}
		}
		if !nameMatches(headers.Get("Mcp-Name"), name) {
			return mismatch
		}
	}
	if version == current && (p.Meta.Capabilities == nil || p.Meta.Client != nil && (p.Meta.Client.Name == "" || p.Meta.Client.Version == "")) {
		return &rpcError{Code: -32602, Message: "Include clientCapabilities and, if supplied, complete clientInfo in _meta"}
	}
	return nil
}

func wantsSSE(accept string) (acceptsSSE bool, prefersOnlySSE bool) {
	if accept == "" {
		return false, false
	}
	hasJSON := false
	for _, part := range strings.Split(accept, ",") {
		media, _, err := mime.ParseMediaType(part)
		if err != nil {
			continue
		}
		switch strings.ToLower(media) {
		case "text/event-stream":
			acceptsSSE = true
		case "application/json":
			hasJSON = true
		}
	}
	return acceptsSSE, acceptsSSE && !hasJSON
}

type sseProgressSink struct {
	mu            sync.Mutex
	w             http.ResponseWriter
	flusher       http.Flusher
	progressToken any
	started       bool
	forceSSE      bool
	done          bool
}

func (s *sseProgressSink) ensureStarted() {
	if s.started {
		return
	}
	s.started = true
	s.w.Header().Set("Content-Type", "text/event-stream")
	s.w.Header().Set("X-Accel-Buffering", "no")
	s.w.WriteHeader(http.StatusOK)
	if s.flusher != nil {
		s.flusher.Flush()
	}
}

func (s *sseProgressSink) writeEvent(payload any) {
	raw, err := json.Marshal(payload)
	if err != nil {
		return
	}
	_, _ = fmt.Fprintf(s.w, "event: message\ndata: %s\n\n", raw)
	if s.flusher != nil {
		s.flusher.Flush()
	}
}

func (s *sseProgressSink) ReportProgress(progress, total float64, message string) {
	if s.progressToken == nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.done {
		return
	}
	s.ensureStarted()
	params := map[string]any{
		"progressToken": s.progressToken,
		"progress":      progress,
	}
	if total > 0 {
		params["total"] = total
	}
	if message != "" {
		params["message"] = message
	}
	s.writeEvent(notification{
		JSONRPC: "2.0",
		Method:  "notifications/progress",
		Params:  params,
	})
}

func (s *sseProgressSink) Log(level, logger string, data any) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.done || (!s.forceSSE && !s.started) {
		return
	}
	s.ensureStarted()
	s.writeEvent(notification{
		JSONRPC: "2.0",
		Method:  "notifications/message",
		Params: map[string]any{
			"level":  level,
			"logger": logger,
			"data":   data,
		},
	})
}

// ServeHTTP handles one authenticated, origin-checked Streamable HTTP request.
// Supports dual-mode responses: fast application/json by default, or
// text/event-stream SSE progress streaming when Accept: text/event-stream is negotiated.
func (s Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "POST")
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	resp := response{JSONRPC: "2.0"}
	fail := func(status, code int, message string) {
		resp.Error = &rpcError{Code: code, Message: message}
		write(w, status, resp)
	}
	if ct := r.Header.Get("Content-Type"); ct != "" {
		if media, _, err := mime.ParseMediaType(ct); err != nil || media != "application/json" {
			fail(http.StatusUnsupportedMediaType, -32600, "Send application/json")
			return
		}
	}
	const maxRequest = 256 << 10
	raw, err := io.ReadAll(io.LimitReader(r.Body, maxRequest+1))
	if len(raw) > maxRequest {
		fail(http.StatusRequestEntityTooLarge, -32600, "Request exceeds 256 KiB")
		return
	}
	if err != nil || !utf8.Valid(raw) {
		fail(http.StatusBadRequest, -32700, "Send one UTF-8 JSON-RPC request")
		return
	}
	var req request
	if err := json.Unmarshal(raw, &req); err != nil {
		var syntaxErr *json.SyntaxError
		if errors.As(err, &syntaxErr) {
			fail(http.StatusBadRequest, -32700, "Send one UTF-8 JSON-RPC request")
			return
		}
		fail(http.StatusBadRequest, -32600, "Invalid JSON-RPC request")
		return
	}
	if req.JSONRPC != "2.0" || req.Method == "" || !validID(req.ID) {
		fail(http.StatusBadRequest, -32600, "Invalid JSON-RPC request")
		return
	}
	resp.ID = req.ID
	var p parameters
	trimmedParams := bytes.TrimSpace(req.Params)
	if len(trimmedParams) > 0 && (trimmedParams[0] != '{' || json.Unmarshal(trimmedParams, &p) != nil) {
		fail(http.StatusBadRequest, -32602, "Expected a params object")
		return
	}
	if err := p.validateTransport(r.Header, req.Method); err != nil {
		resp.Error = err
		write(w, http.StatusBadRequest, resp)
		return
	}
	if len(bytes.TrimSpace(req.ID)) == 0 {
		w.WriteHeader(http.StatusAccepted)
		return
	}

	protoVersion := r.Header.Get("MCP-Protocol-Version")
	if protoVersion == "" {
		protoVersion = p.Meta.Version
	}
	if protoVersion == "" {
		protoVersion = p.Version
	}

	acceptsSSE, onlySSE := wantsSSE(r.Header.Get("Accept"))
	ctx := r.Context()
	var sink *sseProgressSink
	if acceptsSSE && req.Method == "tools/call" && (p.Meta.ProgressToken != nil || onlySSE) {
		flusher, _ := w.(http.Flusher)
		sink = &sseProgressSink{
			w:             w,
			flusher:       flusher,
			progressToken: p.Meta.ProgressToken,
			forceSSE:      onlySSE,
		}
		defer func() {
			sink.mu.Lock()
			sink.done = true
			sink.mu.Unlock()
		}()
		ctx = WithProgressNotifier(ctx, sink)
	}

	modern := p.Meta.Version == current
	result, rpcErr := s.dispatch(ctx, req.Method, p, protoVersion)
	resp.Error = rpcErr
	if rpcErr == nil {
		resp.Result = result
	}
	status := http.StatusOK
	if modern {
		if resp.Error == nil {
			result["resultType"] = "complete"
			result["_meta"] = map[string]any{"io.modelcontextprotocol/serverInfo": s.serverInfo()}
			switch req.Method {
			case "server/discover", "tools/list", "prompts/list", "resources/list", "resources/templates/list":
				result["ttlMs"] = 0
				result["cacheScope"] = "private"
			}
		} else if resp.Error.Code == -32601 {
			status = http.StatusNotFound
		} else {
			status = http.StatusBadRequest
		}
	}

	if sink != nil {
		sink.mu.Lock()
		streamed := sink.started || sink.forceSSE
		if streamed {
			sink.ensureStarted()
			sink.writeEvent(resp)
		}
		sink.done = true
		sink.mu.Unlock()
		if streamed {
			return
		}
	}

	write(w, status, resp)
}
