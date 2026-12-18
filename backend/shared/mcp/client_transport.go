package mcp

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"syscall"
	"time"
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

// validateExternalURLSyntax validates URL structure, scheme, and literal IP/localhost rules
// without performing a DNS lookup. Returns (url, needsDNSLookup, error).
func validateExternalURLSyntax(rawURL string, allowLoopback bool) (*url.URL, bool, error) {
	rawURL = strings.TrimSpace(rawURL)
	if rawURL == "" || len(rawURL) > 2048 {
		return nil, false, ErrUnsafeURL
	}
	u, err := url.Parse(rawURL)
	if err != nil || u.User != nil || u.Hostname() == "" || u.Fragment != "" {
		return nil, false, ErrUnsafeURL
	}
	scheme := strings.ToLower(u.Scheme)
	if scheme != "https" && !(allowLoopback && scheme == "http") {
		return nil, false, ErrUnsafeURL
	}
	host := u.Hostname()
	if strings.EqualFold(host, "localhost") {
		if !allowLoopback {
			return nil, false, ErrUnsafeURL
		}
		return u, false, nil
	}
	if allowLoopback && (host == "127.0.0.1" || host == "::1") {
		return u, false, nil
	}
	if ip, err := netip.ParseAddr(host); err == nil {
		if isBlockedAddr(ip) {
			return nil, false, ErrUnsafeURL
		}
		return u, false, nil
	}
	return u, true, nil
}

// ValidateExternalURL validates that rawURL is a safe external MCP endpoint.
// In production (allowLoopback=false), only HTTPS URLs targeting public hosts are allowed.
func ValidateExternalURL(ctx context.Context, rawURL string, allowLoopback bool) (*url.URL, error) {
	u, needsDNS, err := validateExternalURLSyntax(rawURL, allowLoopback)
	if err != nil || !needsDNS {
		return u, err
	}
	ips, err := net.DefaultResolver.LookupNetIP(ctx, "ip", u.Hostname())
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
