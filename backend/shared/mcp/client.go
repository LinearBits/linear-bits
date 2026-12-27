package mcp

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"
)

const (
	maxRemoteResponseBytes = 2 << 20 // 2 MiB
	maxDiscoveryPages      = 20
)

// RemoteTool describes a tool discovered from an external MCP server.
type RemoteTool struct {
	Name         string          `json:"name"`
	Title        string          `json:"title,omitempty"`
	Description  string          `json:"description,omitempty"`
	InputSchema  json.RawMessage `json:"inputSchema"`
	OutputSchema json.RawMessage `json:"outputSchema,omitempty"`
	Annotations  Hints           `json:"annotations"`
}

// DiscoverResult captures the capabilities and catalog of a remote MCP server.
type DiscoverResult struct {
	ProtocolVersion   string             `json:"protocolVersion"`
	ServerName        string             `json:"serverName,omitempty"`
	ServerTitle       string             `json:"serverTitle,omitempty"`
	ServerVersion     string             `json:"serverVersion,omitempty"`
	Instructions      string             `json:"instructions,omitempty"`
	Capabilities      map[string]any     `json:"capabilities,omitempty"`
	Tools             []RemoteTool       `json:"tools"`
	Resources         []Resource         `json:"resources"`
	ResourceTemplates []ResourceTemplate `json:"resourceTemplates"`
	Prompts           []Prompt           `json:"prompts"`
}

// PromptResult holds the rendered messages returned by prompts/get.
type PromptResult struct {
	Description string `json:"description,omitempty"`
	Messages    []struct {
		Role    string       `json:"role"`
		Content ContentBlock `json:"content"`
	} `json:"messages"`
}

// Client speaks Streamable HTTP MCP (JSON-RPC 2.0 + SSE) to an external server.
type Client struct {
	Endpoint      string
	BearerToken   string
	Headers       map[string]string
	ClientName    string
	ClientVersion string
	AllowLoopback bool
	HTTPClient    *http.Client

	mu                         sync.Mutex
	initMu                     sync.Mutex
	defaultClient              *http.Client
	defaultClientAllowLoopback bool
	initialized                bool
	sessionID                  string
	protocolVersion            string
}

func (c *Client) httpClient() (*http.Client, bool) {
	if c.HTTPClient != nil {
		return c.HTTPClient, true
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.defaultClient == nil || c.defaultClientAllowLoopback != c.AllowLoopback {
		c.defaultClient = NewSafeHTTPClient(c.AllowLoopback, 20*time.Second)
		c.defaultClientAllowLoopback = c.AllowLoopback
	}
	return c.defaultClient, false
}

func (c *Client) sessionHeaders() (sessionID, protocolVersion string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.sessionID, c.protocolVersion
}

func (c *Client) setSessionID(sid string) {
	c.mu.Lock()
	c.sessionID = sid
	c.mu.Unlock()
}

func (c *Client) setProtocolVersion(ver string) {
	c.mu.Lock()
	c.protocolVersion = ver
	c.mu.Unlock()
}

func (c *Client) isInitialized() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.initialized || c.protocolVersion != ""
}

func (c *Client) markInitialized() {
	c.mu.Lock()
	c.initialized = true
	c.mu.Unlock()
}

func (c *Client) clientInfo() map[string]string {
	name := strings.TrimSpace(c.ClientName)
	if name == "" {
		name = "LinearBits"
	}
	ver := strings.TrimSpace(c.ClientVersion)
	if ver == "" {
		ver = ServerVersion
	}
	return map[string]string{"name": name, "version": ver}
}

func (c *Client) doRPC(ctx context.Context, id int, method string, params any) (json.RawMessage, error) {
	httpCli, isCustomClient := c.httpClient()
	if isCustomClient {
		if _, err := ValidateExternalURL(ctx, c.Endpoint, c.AllowLoopback); err != nil {
			return nil, err
		}
	} else {
		if _, _, err := validateExternalURLSyntax(c.Endpoint, c.AllowLoopback); err != nil {
			return nil, err
		}
	}
	payload := map[string]any{
		"jsonrpc": "2.0",
		"method":  method,
	}
	if id > 0 {
		payload["id"] = id
	}
	if params != nil {
		payload["params"] = params
	}
	rawBody, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.Endpoint, bytes.NewReader(rawBody))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json, text/event-stream")
	if c.BearerToken != "" {
		if strings.ContainsAny(c.BearerToken, "\r\n\x00") {
			return nil, fmt.Errorf("invalid bearer token")
		}
		req.Header.Set("Authorization", "Bearer "+c.BearerToken)
	}
	sessionID, protocolVersion := c.sessionHeaders()
	if sessionID != "" {
		req.Header.Set("Mcp-Session-Id", sessionID)
	}
	if protocolVersion != "" {
		req.Header.Set("MCP-Protocol-Version", protocolVersion)
	}
	for k, v := range c.Headers {
		if err := ValidateCustomHeader(k, v); err != nil {
			return nil, err
		}
		if c.BearerToken != "" && strings.EqualFold(k, "Authorization") {
			continue
		}
		req.Header.Set(strings.TrimSpace(k), v)
	}

	resp, err := httpCli.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if sid := strings.TrimSpace(resp.Header.Get("Mcp-Session-Id")); sid != "" {
		c.setSessionID(sid)
	}
	if id == 0 {
		// Drain small response bodies so HTTP/1.1 keep-alive connections stay reusable.
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
		if resp.StatusCode >= 400 {
			return nil, fmt.Errorf("%w: status %d", ErrRemoteCallFailed, resp.StatusCode)
		}
		return nil, nil
	}

	rawResp, err := io.ReadAll(io.LimitReader(resp.Body, maxRemoteResponseBytes+1))
	if err != nil {
		return nil, err
	}
	if len(rawResp) > maxRemoteResponseBytes {
		return nil, fmt.Errorf("%w: response exceeds 2 MiB", ErrRemoteProtocol)
	}
	if resp.StatusCode >= 400 {
		var rpcResp struct {
			Error *rpcError `json:"error"`
		}
		if json.Unmarshal(rawResp, &rpcResp) == nil && rpcResp.Error != nil && rpcResp.Error.Message != "" {
			return nil, fmt.Errorf("%w: %s", ErrRemoteCallFailed, rpcResp.Error.Message)
		}
		return nil, fmt.Errorf("%w: HTTP %d", ErrRemoteCallFailed, resp.StatusCode)
	}

	ct := strings.ToLower(resp.Header.Get("Content-Type"))
	var msgBytes []byte
	if strings.Contains(ct, "text/event-stream") {
		msgBytes, err = extractSSEJSONRPC(rawResp, id)
		if err != nil {
			return nil, err
		}
	} else {
		msgBytes = rawResp
	}

	var envelope struct {
		Result json.RawMessage `json:"result"`
		Error  *rpcError       `json:"error"`
	}
	if err := json.Unmarshal(msgBytes, &envelope); err != nil {
		return nil, fmt.Errorf("%w: invalid JSON-RPC payload", ErrRemoteProtocol)
	}
	if envelope.Error != nil {
		return nil, fmt.Errorf("%w: %s", ErrRemoteCallFailed, envelope.Error.Message)
	}
	return envelope.Result, nil
}

func extractSSEJSONRPC(raw []byte, targetID int) ([]byte, error) {
	scanner := bufio.NewScanner(bytes.NewReader(raw))
	scanner.Buffer(make([]byte, 0, 64*1024), maxRemoteResponseBytes)
	var dataBuf bytes.Buffer

	flushEvent := func() []byte {
		if dataBuf.Len() == 0 {
			return nil
		}
		payload := bytes.TrimSpace(dataBuf.Bytes())
		defer dataBuf.Reset()
		if len(payload) == 0 || bytes.Equal(payload, []byte("[DONE]")) {
			return nil
		}
		var probe struct {
			ID     json.RawMessage `json:"id"`
			Result json.RawMessage `json:"result"`
			Error  *rpcError       `json:"error"`
		}
		if json.Unmarshal(payload, &probe) == nil && (len(probe.Result) > 0 || probe.Error != nil) {
			var n int
			if json.Unmarshal(probe.ID, &n) == nil && n == targetID {
				out := make([]byte, len(payload))
				copy(out, payload)
				return out
			}
		}
		return nil
	}

	for scanner.Scan() {
		line := scanner.Text()
		if line == "" {
			if match := flushEvent(); match != nil {
				return match, nil
			}
			continue
		}
		if strings.HasPrefix(line, "data:") {
			if dataBuf.Len() > 0 {
				dataBuf.WriteByte('\n')
			}
			dataBuf.WriteString(strings.TrimSpace(strings.TrimPrefix(line, "data:")))
		}
	}
	if match := flushEvent(); match != nil {
		return match, nil
	}
	return nil, fmt.Errorf("%w: no JSON-RPC response matching id %d in SSE stream", ErrRemoteProtocol, targetID)
}

func (c *Client) ensureInitialized(ctx context.Context) (*DiscoverResult, error) {
	c.initMu.Lock()
	defer c.initMu.Unlock()
	return c.initializeLocked(ctx)
}

func (c *Client) ensureReady(ctx context.Context) error {
	if c.isInitialized() {
		return nil
	}
	c.initMu.Lock()
	defer c.initMu.Unlock()
	if c.isInitialized() {
		return nil
	}
	_, err := c.initializeLocked(ctx)
	return err
}

func (c *Client) initializeLocked(ctx context.Context) (*DiscoverResult, error) {
	raw, err := c.doRPC(ctx, 1, "initialize", map[string]any{
		"protocolVersion": handshake,
		"capabilities":    map[string]any{},
		"clientInfo":      c.clientInfo(),
	})
	if err != nil {
		return nil, err
	}
	var initOut struct {
		ProtocolVersion string         `json:"protocolVersion"`
		Capabilities    map[string]any `json:"capabilities"`
		Instructions    string         `json:"instructions"`
		ServerInfo      struct {
			Name    string `json:"name"`
			Title   string `json:"title"`
			Version string `json:"version"`
		} `json:"serverInfo"`
	}
	if err := json.Unmarshal(raw, &initOut); err != nil {
		return nil, fmt.Errorf("%w: invalid initialize response", ErrRemoteProtocol)
	}
	if initOut.ProtocolVersion != "" {
		c.setProtocolVersion(initOut.ProtocolVersion)
	}
	_, _ = c.doRPC(ctx, 0, "notifications/initialized", map[string]any{})
	c.markInitialized()
	return &DiscoverResult{
		ProtocolVersion:   initOut.ProtocolVersion,
		ServerName:        initOut.ServerInfo.Name,
		ServerTitle:       initOut.ServerInfo.Title,
		ServerVersion:     initOut.ServerInfo.Version,
		Instructions:      initOut.Instructions,
		Capabilities:      initOut.Capabilities,
		Tools:             []RemoteTool{},
		Resources:         []Resource{},
		ResourceTemplates: []ResourceTemplate{},
		Prompts:           []Prompt{},
	}, nil
}

// Discover initializes a session with the remote server and enumerates its tools,
// resources, resource templates, and prompts.
func (c *Client) Discover(ctx context.Context) (*DiscoverResult, error) {
	res, err := c.ensureInitialized(ctx)
	if err != nil {
		return nil, err
	}
	nextID := 2
	if _, hasTools := res.Capabilities["tools"]; hasTools || len(res.Capabilities) == 0 {
		const maxDiscoveryItems = 1000
		cursor := ""
		seenCursors := map[string]struct{}{}
		for page := 0; page < maxDiscoveryPages; page++ {
			params := map[string]any{}
			if cursor != "" {
				params["cursor"] = cursor
			}
			raw, err := c.doRPC(ctx, nextID, "tools/list", params)
			nextID++
			if err != nil {
				return nil, err
			}
			var out struct {
				Tools      []RemoteTool `json:"tools"`
				NextCursor string       `json:"nextCursor"`
			}
			if err := json.Unmarshal(raw, &out); err != nil {
				return nil, fmt.Errorf("%w: invalid tools/list response", ErrRemoteProtocol)
			}
			res.Tools = append(res.Tools, out.Tools...)
			if len(res.Tools) > maxDiscoveryItems {
				res.Tools = res.Tools[:maxDiscoveryItems]
				break
			}
			if out.NextCursor == "" {
				break
			}
			if _, dup := seenCursors[out.NextCursor]; dup {
				break
			}
			seenCursors[out.NextCursor] = struct{}{}
			cursor = out.NextCursor
		}
	}
	if _, hasRes := res.Capabilities["resources"]; hasRes {
		const maxDiscoveryItems = 1000
		cursor := ""
		seenCursors := map[string]struct{}{}
		for page := 0; page < maxDiscoveryPages; page++ {
			params := map[string]any{}
			if cursor != "" {
				params["cursor"] = cursor
			}
			raw, err := c.doRPC(ctx, nextID, "resources/list", params)
			nextID++
			if err != nil {
				break
			}
			var out struct {
				Resources  []Resource `json:"resources"`
				NextCursor string     `json:"nextCursor"`
			}
			if json.Unmarshal(raw, &out) != nil {
				break
			}
			res.Resources = append(res.Resources, out.Resources...)
			if len(res.Resources) > maxDiscoveryItems {
				res.Resources = res.Resources[:maxDiscoveryItems]
				break
			}
			if out.NextCursor == "" {
				break
			}
			if _, dup := seenCursors[out.NextCursor]; dup {
				break
			}
			seenCursors[out.NextCursor] = struct{}{}
			cursor = out.NextCursor
		}
		res.ResourceTemplates = listOptional[ResourceTemplate](ctx, c, &nextID, "resources/templates/list", "resourceTemplates")
	}
	if _, hasPrompts := res.Capabilities["prompts"]; hasPrompts {
		res.Prompts = listOptional[Prompt](ctx, c, &nextID, "prompts/list", "prompts")
	}
	return res, nil
}

// listOptional reads every page of an optional listing. A page that fails ends
// the listing with what was read so far: discovery still succeeds without it.
func listOptional[T any](ctx context.Context, c *Client, nextID *int, method, field string) []T {
	const maxItems = 1000
	items := []T{}
	params := map[string]any{}
	seen := map[string]bool{}
	for page := 0; page < maxDiscoveryPages; page++ {
		raw, err := c.doRPC(ctx, *nextID, method, params)
		*nextID++
		if err != nil {
			return items
		}
		var out map[string]json.RawMessage
		var batch []T
		if json.Unmarshal(raw, &out) != nil || json.Unmarshal(out[field], &batch) != nil {
			return items
		}
		items = append(items, batch...)
		if len(items) >= maxItems {
			return items[:maxItems]
		}
		var cursor string
		if json.Unmarshal(out["nextCursor"], &cursor) != nil || cursor == "" || seen[cursor] {
			return items
		}
		seen[cursor] = true
		params = map[string]any{"cursor": cursor}
	}
	return items
}

// CallTool initializes (if needed) and calls a single tool on the remote MCP server.
func (c *Client) CallTool(ctx context.Context, name string, args map[string]any) (*CallResult, error) {
	if err := c.ensureReady(ctx); err != nil {
		return nil, err
	}
	if args == nil {
		args = map[string]any{}
	}
	raw, err := c.doRPC(ctx, 10, "tools/call", map[string]any{
		"name":      name,
		"arguments": args,
	})
	if err != nil {
		return nil, err
	}
	var out CallResult
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("%w: invalid tools/call response", ErrRemoteProtocol)
	}
	return &out, nil
}

// ReadResource reads a resource URI from the remote MCP server.
func (c *Client) ReadResource(ctx context.Context, uri string) ([]ResourceContents, error) {
	if err := c.ensureReady(ctx); err != nil {
		return nil, err
	}
	raw, err := c.doRPC(ctx, 11, "resources/read", map[string]any{"uri": uri})
	if err != nil {
		return nil, err
	}
	var out struct {
		Contents []ResourceContents `json:"contents"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("%w: invalid resources/read response", ErrRemoteProtocol)
	}
	return out.Contents, nil
}

// GetPrompt resolves a prompt template on the remote MCP server.
func (c *Client) GetPrompt(ctx context.Context, name string, args map[string]string) (*PromptResult, error) {
	if err := c.ensureReady(ctx); err != nil {
		return nil, err
	}
	params := map[string]any{"name": name}
	if len(args) > 0 {
		params["arguments"] = args
	}
	raw, err := c.doRPC(ctx, 12, "prompts/get", params)
	if err != nil {
		return nil, err
	}
	var out PromptResult
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("%w: invalid prompts/get response", ErrRemoteProtocol)
	}
	return &out, nil
}
