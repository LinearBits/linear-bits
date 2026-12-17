package mcp

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"syscall"
	"time"
)

const (
	maxRemoteResponseBytes = 2 << 20 // 2 MiB
	maxDiscoveryPages      = 20
)

var (
	ErrUnsafeURL        = errors.New("external MCP URL must use HTTPS and a public host")
	ErrRemoteProtocol   = errors.New("remote MCP server returned an invalid response")
	ErrRemoteCallFailed = errors.New("remote MCP server returned an error")

	reservedOutboundHeaders = map[string]bool{
		"host":                 true,
		"content-length":       true,
		"content-type":         true,
		"accept":               true,
		"connection":           true,
		"keep-alive":           true,
		"proxy-authenticate":   true,
		"proxy-authorization":  true,
		"te":                   true,
		"trailer":              true,
		"transfer-encoding":    true,
		"upgrade":              true,
		"mcp-session-id":       true,
		"mcp-protocol-version": true,
	}
)

// ValidateCustomHeader ensures user-supplied outbound HTTP headers cannot smuggle
// requests or override protocol/hop-by-hop framing headers.
func ValidateCustomHeader(name, value string) error {
	name = strings.TrimSpace(name)
	if name == "" || len(name) > 128 {
		return fmt.Errorf("invalid header name")
	}
	for i := 0; i < len(name); i++ {
		c := name[i]
		if !isHTTPTokenByte(c) {
			return fmt.Errorf("invalid header name %q", name)
		}
	}
	if reservedOutboundHeaders[strings.ToLower(name)] {
		return fmt.Errorf("header %q is managed by the MCP transport", name)
	}
	if len(value) > 4096 || strings.ContainsAny(value, "\r\n\x00") {
		return fmt.Errorf("invalid value for header %q", name)
	}
	return nil
}

func isHTTPTokenByte(c byte) bool {
	if (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') {
		return true
	}
	switch c {
	case '!', '#', '$', '%', '&', '\'', '*', '+', '-', '.', '^', '_', '`', '|', '~':
		return true
	default:
		return false
	}
}

// isBlockedAddr checks whether addr is private, loopback, link-local, CGNAT, multicast, or unspecified.
func isBlockedAddr(addr netip.Addr) bool {
	addr = addr.Unmap()
	if !addr.IsValid() || addr.IsLoopback() || addr.IsPrivate() || addr.IsLinkLocalUnicast() ||
		addr.IsLinkLocalMulticast() || addr.IsMulticast() || addr.IsUnspecified() || addr.IsInterfaceLocalMulticast() {
		return true
	}
	if addr.Is4() {
		b := addr.As4()
		// CGNAT 100.64.0.0/10
		if b[0] == 100 && b[1] >= 64 && b[1] <= 127 {
			return true
		}
		// 0.0.0.0/8 ("this network")
		if b[0] == 0 {
			return true
		}
		// Benchmarking 198.18.0.0/15
		if b[0] == 198 && (b[1] == 18 || b[1] == 19) {
			return true
		}
	}
	return false
}

// ValidateExternalURL validates that rawURL is a safe external MCP endpoint.
// In production (allowLoopback=false), only HTTPS URLs targeting public hosts are allowed.
func ValidateExternalURL(ctx context.Context, rawURL string, allowLoopback bool) (*url.URL, error) {
	rawURL = strings.TrimSpace(rawURL)
	if rawURL == "" || len(rawURL) > 2048 {
		return nil, ErrUnsafeURL
	}
	u, err := url.Parse(rawURL)
	if err != nil || u.User != nil || u.Hostname() == "" || u.Fragment != "" {
		return nil, ErrUnsafeURL
	}
	scheme := strings.ToLower(u.Scheme)
	if scheme != "https" && !(allowLoopback && scheme == "http") {
		return nil, ErrUnsafeURL
	}
	host := u.Hostname()
	if allowLoopback && (host == "127.0.0.1" || host == "::1" || host == "localhost") {
		return u, nil
	}
	if ip, err := netip.ParseAddr(host); err == nil {
		if isBlockedAddr(ip) {
			return nil, ErrUnsafeURL
		}
		return u, nil
	}
	ips, err := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
	if err != nil || len(ips) == 0 {
		return nil, fmt.Errorf("%w: unable to resolve host", ErrUnsafeURL)
	}
	for _, ip := range ips {
		if isBlockedAddr(ip) {
			return nil, ErrUnsafeURL
		}
	}
	return u, nil
}

// NewSafeHTTPClient builds an HTTP client that re-checks resolved IPs at dial time
// (mitigating DNS rebinding) and refuses redirects.
func NewSafeHTTPClient(allowLoopback bool, timeout time.Duration) *http.Client {
	if timeout <= 0 {
		timeout = 20 * time.Second
	}
	dialer := &net.Dialer{
		Timeout:   8 * time.Second,
		KeepAlive: 30 * time.Second,
		Control: func(network, address string, c syscall.RawConn) error {
			host, _, err := net.SplitHostPort(address)
			if err != nil {
				return ErrUnsafeURL
			}
			addr, err := netip.ParseAddr(host)
			if err != nil {
				return ErrUnsafeURL
			}
			if allowLoopback && addr.Unmap().IsLoopback() {
				return nil
			}
			if isBlockedAddr(addr) {
				return ErrUnsafeURL
			}
			return nil
		},
	}
	return &http.Client{
		Timeout: timeout,
		Transport: &http.Transport{
			DialContext:           dialer.DialContext,
			TLSHandshakeTimeout:   8 * time.Second,
			ResponseHeaderTimeout: 15 * time.Second,
			MaxIdleConns:          10,
			IdleConnTimeout:       30 * time.Second,
		},
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}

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

	sessionID       string
	protocolVersion string
}

func (c *Client) httpClient() *http.Client {
	if c.HTTPClient != nil {
		return c.HTTPClient
	}
	return NewSafeHTTPClient(c.AllowLoopback, 20*time.Second)
}

func (c *Client) clientInfo() map[string]string {
	name := strings.TrimSpace(c.ClientName)
	if name == "" {
		name = "LinearBits"
	}
	ver := strings.TrimSpace(c.ClientVersion)
	if ver == "" {
		ver = "2.1.0"
	}
	return map[string]string{"name": name, "version": ver}
}

func (c *Client) doRPC(ctx context.Context, id int, method string, params any) (json.RawMessage, error) {
	if _, err := ValidateExternalURL(ctx, c.Endpoint, c.AllowLoopback); err != nil {
		return nil, err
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
	if c.sessionID != "" {
		req.Header.Set("Mcp-Session-Id", c.sessionID)
	}
	if c.protocolVersion != "" {
		req.Header.Set("MCP-Protocol-Version", c.protocolVersion)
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

	resp, err := c.httpClient().Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if sid := strings.TrimSpace(resp.Header.Get("Mcp-Session-Id")); sid != "" {
		c.sessionID = sid
	}
	if id == 0 {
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
	var dataBuf strings.Builder
	var lastJSON []byte

	flushEvent := func() []byte {
		if dataBuf.Len() == 0 {
			return nil
		}
		payload := strings.TrimSpace(dataBuf.String())
		dataBuf.Reset()
		if payload == "" || payload == "[DONE]" {
			return nil
		}
		var probe struct {
			ID     json.RawMessage `json:"id"`
			Result json.RawMessage `json:"result"`
			Error  *rpcError       `json:"error"`
		}
		if json.Unmarshal([]byte(payload), &probe) == nil && (len(probe.Result) > 0 || probe.Error != nil) {
			var n int
			if json.Unmarshal(probe.ID, &n) == nil && n == targetID {
				return []byte(payload)
			}
			lastJSON = []byte(payload)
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
	if len(lastJSON) > 0 {
		return lastJSON, nil
	}
	return nil, fmt.Errorf("%w: no JSON-RPC result in SSE stream", ErrRemoteProtocol)
}

func (c *Client) ensureInitialized(ctx context.Context) (*DiscoverResult, error) {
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
		c.protocolVersion = initOut.ProtocolVersion
	}
	_, _ = c.doRPC(ctx, 0, "notifications/initialized", map[string]any{})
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
		cursor := ""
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
			if out.NextCursor == "" {
				break
			}
			cursor = out.NextCursor
		}
	}
	if _, hasRes := res.Capabilities["resources"]; hasRes {
		cursor := ""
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
			if out.NextCursor == "" {
				break
			}
			cursor = out.NextCursor
		}
		if raw, err := c.doRPC(ctx, nextID, "resources/templates/list", map[string]any{}); err == nil {
			nextID++
			var out struct {
				ResourceTemplates []ResourceTemplate `json:"resourceTemplates"`
			}
			if json.Unmarshal(raw, &out) == nil {
				res.ResourceTemplates = out.ResourceTemplates
			}
		}
	}
	if _, hasPrompts := res.Capabilities["prompts"]; hasPrompts {
		if raw, err := c.doRPC(ctx, nextID, "prompts/list", map[string]any{}); err == nil {
			var out struct {
				Prompts []Prompt `json:"prompts"`
			}
			if json.Unmarshal(raw, &out) == nil {
				res.Prompts = out.Prompts
			}
		}
	}
	return res, nil
}

// CallTool initializes (if needed) and calls a single tool on the remote MCP server.
func (c *Client) CallTool(ctx context.Context, name string, args map[string]any) (*CallResult, error) {
	if c.protocolVersion == "" {
		if _, err := c.ensureInitialized(ctx); err != nil {
			return nil, err
		}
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
	if c.protocolVersion == "" {
		if _, err := c.ensureInitialized(ctx); err != nil {
			return nil, err
		}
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
	if c.protocolVersion == "" {
		if _, err := c.ensureInitialized(ctx); err != nil {
			return nil, err
		}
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
