package mcp

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"slices"
	"strings"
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

type parameters struct {
	Name      string          `json:"name"`
	URI       string          `json:"uri"`
	Version   string          `json:"protocolVersion"`
	Cursor    string          `json:"cursor"`
	Arguments json.RawMessage `json:"arguments"`
	Meta      struct {
		Version string `json:"io.modelcontextprotocol/protocolVersion"`
		Client  *struct {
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

func write(w http.ResponseWriter, status int, body response) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func validID(id json.RawMessage) bool {
	if len(id) == 0 || id[0] == '"' {
		return true
	}
	var n int64
	return !bytes.Equal(id, []byte("null")) && json.Unmarshal(id, &n) == nil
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

// ServeHTTP handles one authenticated, origin-checked Streamable HTTP request.
// No browser session, resumable stream, or per-connection state is retained.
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
	if err != nil || !utf8.Valid(raw) || !json.Valid(raw) {
		fail(http.StatusBadRequest, -32700, "Send one UTF-8 JSON-RPC request")
		return
	}
	var req request
	if json.Unmarshal(raw, &req) != nil || req.JSONRPC != "2.0" || req.Method == "" || !validID(req.ID) {
		fail(http.StatusBadRequest, -32600, "Invalid JSON-RPC request")
		return
	}
	resp.ID = req.ID
	var p parameters
	if len(req.Params) > 0 && (req.Params[0] != '{' || json.Unmarshal(req.Params, &p) != nil) {
		fail(http.StatusBadRequest, -32602, "Expected a params object")
		return
	}
	if err := p.validateTransport(r.Header, req.Method); err != nil {
		resp.Error = err
		write(w, http.StatusBadRequest, resp)
		return
	}
	if len(req.ID) == 0 {
		w.WriteHeader(http.StatusAccepted)
		return
	}
	modern := p.Meta.Version == current
	result, rpcErr := s.dispatch(r.Context(), req.Method, p)
	resp.Error = rpcErr
	if rpcErr == nil {
		resp.Result = result
	}
	status := http.StatusOK
	if modern {
		if resp.Error == nil {
			result["resultType"] = "complete"
			result["_meta"] = map[string]any{"io.modelcontextprotocol/serverInfo": serverInfo}
			switch req.Method {
			case "server/discover", "tools/list", "prompts/list":
				result["ttlMs"] = 0
				result["cacheScope"] = "private"
			}
		} else if resp.Error.Code == -32601 {
			status = http.StatusNotFound
		} else {
			status = http.StatusBadRequest
		}
	}
	write(w, status, resp)
}
