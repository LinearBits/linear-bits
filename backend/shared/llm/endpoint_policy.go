package llm

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"sync/atomic"
	"time"

	"github.com/LinearBits/linear-bits/shared/egress"
	"github.com/LinearBits/linear-bits/shared/netguard"
)

// DefaultBaseURLs for local OpenAI-compatible runtimes. They are reachable
// only when ALLOW_LOCAL_LLM_ENDPOINTS is explicitly enabled (local dev or
// self-hosted deployments).
const (
	DefaultOllamaBaseURL   = "http://localhost:11434"
	DefaultLMStudioBaseURL = "http://localhost:1234"
)

var (
	errLocalEndpointDisabled = errors.New("local or private LLM endpoints are disabled on this server; use a public HTTPS endpoint")
	errUnsafeEndpointURL     = errors.New("endpoint URL is invalid or points to a blocked address")
)

// metadataPrefixes stay blocked even where local endpoints are allowed. The
// other private ranges are netguard's.
var metadataPrefixes = []netip.Prefix{
	netip.MustParsePrefix("169.254.0.0/16"), // IPv4 link-local & cloud metadata
	netip.MustParsePrefix("fe80::/10"),      // IPv6 link-local
	netip.MustParsePrefix("fd00:ec2::/32"),  // AWS EC2 IPv6 metadata
}

var localEndpointsAllowed atomic.Bool

// ConfigureLocalEndpoints sets whether this runtime permits loopback and
// private-network LLM base URLs (ALLOW_LOCAL_LLM_ENDPOINTS). Call once at boot
// from typed config; defaults to false so multi-tenant cloud deployments are
// never exposed to SSRF.
func ConfigureLocalEndpoints(allowed bool) {
	localEndpointsAllowed.Store(allowed)
}

// LocalEndpointsAllowed reports whether this runtime permits loopback and
// private-network LLM base URLs (for Ollama, LM Studio, or LAN servers).
func LocalEndpointsAllowed() bool {
	return localEndpointsAllowed.Load()
}

// validateCustomBaseURLSyntax validates URL scheme, syntax, IP literals, and
// local-host policy without performing a blocking DNS lookup (safe for per-request
// client construction because newSafeCustomHTTPClient re-checks DNS/IP at dial time).
func validateCustomBaseURLSyntax(raw string, allowLocal bool) (baseURL, chatPath, host string, err error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "", "", "", fmt.Errorf("%w: base URL is required", errUnsafeEndpointURL)
	}
	if len(trimmed) > 500 {
		return "", "", "", fmt.Errorf("%w: base URL is too long", errUnsafeEndpointURL)
	}
	parsed, parseErr := url.Parse(trimmed)
	if parseErr != nil {
		return "", "", "", fmt.Errorf("%w: malformed URL", errUnsafeEndpointURL)
	}
	scheme := strings.ToLower(parsed.Scheme)
	if scheme != "https" && scheme != "http" {
		return "", "", "", fmt.Errorf("%w: scheme must be https", errUnsafeEndpointURL)
	}
	if parsed.User != nil {
		return "", "", "", fmt.Errorf("%w: embedded credentials are not allowed", errUnsafeEndpointURL)
	}
	if parsed.RawQuery != "" || parsed.ForceQuery {
		return "", "", "", fmt.Errorf("%w: query strings are not allowed", errUnsafeEndpointURL)
	}
	if parsed.Fragment != "" {
		return "", "", "", fmt.Errorf("%w: fragments are not allowed", errUnsafeEndpointURL)
	}
	host = strings.TrimSpace(parsed.Hostname())
	if host == "" {
		return "", "", "", fmt.Errorf("%w: hostname is required", errUnsafeEndpointURL)
	}
	if scheme == "http" && !allowLocal {
		return "", "", "", errLocalEndpointDisabled
	}
	if ip, ipErr := netip.ParseAddr(host); ipErr == nil {
		if ipErr := checkEndpointIP(ip.Unmap(), allowLocal); ipErr != nil {
			return "", "", "", ipErr
		}
	} else {
		lower := strings.ToLower(host)
		if !allowLocal && (lower == "localhost" || strings.HasSuffix(lower, ".localhost") || strings.HasSuffix(lower, ".local") || strings.HasSuffix(lower, ".internal")) {
			return "", "", "", errLocalEndpointDisabled
		}
	}
	baseURL, chatPath = splitOpenAICompatPath(parsed)
	return baseURL, chatPath, host, nil
}

// ValidateCustomBaseURL validates a user-supplied OpenAI-compatible base URL
// (including DNS resolution) and splits it into a normalized origin+prefix baseURL
// and chat completion path.
func ValidateCustomBaseURL(raw string, allowLocal bool) (string, string, error) {
	baseURL, chatPath, host, err := validateCustomBaseURLSyntax(raw, allowLocal)
	if err != nil {
		return "", "", err
	}
	if err := validateEndpointHost(context.Background(), host, allowLocal); err != nil {
		return "", "", err
	}
	return baseURL, chatPath, nil
}

func splitOpenAICompatPath(parsed *url.URL) (string, string) {
	origin := strings.ToLower(parsed.Scheme) + "://" + parsed.Host
	p := strings.TrimRight(parsed.EscapedPath(), "/")
	switch {
	case strings.HasSuffix(p, "/chat/completions"):
		prefix := strings.TrimSuffix(p, "/chat/completions")
		return origin + prefix, "/chat/completions"
	case strings.HasSuffix(p, "/v1"):
		return origin + p, "/chat/completions"
	case p == "":
		return origin, "/v1/chat/completions"
	default:
		// Accept custom OpenAI-compatible prefixes like /api/v1, /openai/v1,
		// /api/paas/v4, or /compatible-mode/v1.
		return origin + p, "/chat/completions"
	}
}

func validateEndpointHost(ctx context.Context, host string, allowLocal bool) error {
	if ip, err := netip.ParseAddr(host); err == nil {
		return checkEndpointIP(ip.Unmap(), allowLocal)
	}
	lower := strings.ToLower(host)
	if !allowLocal && (lower == "localhost" || strings.HasSuffix(lower, ".localhost") || strings.HasSuffix(lower, ".local") || strings.HasSuffix(lower, ".internal")) {
		return errLocalEndpointDisabled
	}
	lookupCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	addrs, err := net.DefaultResolver.LookupNetIP(lookupCtx, "ip", host)
	if err != nil {
		// Allow local DNS failures on test hostnames? No — reject unresolvable hosts
		// only when not explicitly local? Wait: when saving a live endpoint we dial it
		// immediately anyway; rejecting unresolvable hosts fails fast with a clean error.
		return fmt.Errorf("%w: could not resolve host %q", errUnsafeEndpointURL, host)
	}
	if len(addrs) == 0 {
		return fmt.Errorf("%w: host %q resolved to no addresses", errUnsafeEndpointURL, host)
	}
	for _, addr := range addrs {
		if err := checkEndpointIP(addr.Unmap(), allowLocal); err != nil {
			return err
		}
	}
	return nil
}

func checkEndpointIP(ip netip.Addr, allowLocal bool) error {
	if !ip.IsValid() || ip.IsMulticast() || ip.IsUnspecified() {
		return fmt.Errorf("%w: blocked address", errUnsafeEndpointURL)
	}
	for _, p := range metadataPrefixes {
		if p.Contains(ip) {
			return fmt.Errorf("%w: link-local and metadata addresses are blocked", errUnsafeEndpointURL)
		}
	}
	if !allowLocal {
		if netguard.IsBlockedAddr(ip) {
			return errLocalEndpointDisabled
		}
	}
	return nil
}

func newSafeCustomTransport(allowLocal bool) *http.Transport {
	dialer := &net.Dialer{
		Timeout:   10 * time.Second,
		KeepAlive: 30 * time.Second,
	}
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.MaxIdleConnsPerHost = 16
	tr.DialContext = func(ctx context.Context, network, addr string) (net.Conn, error) {
		host, port, err := net.SplitHostPort(addr)
		if err != nil {
			return nil, err
		}
		ips, err := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
		if err != nil {
			return nil, err
		}
		if len(ips) == 0 {
			return nil, fmt.Errorf("%w: host %q resolved to no addresses", errUnsafeEndpointURL, host)
		}
		for _, ip := range ips {
			if err := checkEndpointIP(ip.Unmap(), allowLocal); err != nil {
				return nil, err
			}
		}
		var lastErr error
		for _, ip := range ips {
			conn, dialErr := dialer.DialContext(ctx, network, net.JoinHostPort(ip.Unmap().String(), port))
			if dialErr == nil {
				return conn, nil
			}
			lastErr = dialErr
		}
		return nil, lastErr
	}
	return tr
}

var (
	safePublicTransport  = newSafeCustomTransport(false)
	safeLocalTransport   = newSafeCustomTransport(true)
	safePublicHTTPClient = egress.NewClient(egress.Options{
		Name:       "llm_custom",
		Timeout:    clientTimeout,
		NoRedirect: true,
		Transport:  safePublicTransport,
	})
	safeLocalHTTPClient = egress.NewClient(egress.Options{
		Name:       "llm_custom",
		Timeout:    clientTimeout,
		NoRedirect: true,
		Transport:  safeLocalTransport,
	})
	safePublicStreamHTTPClient = egress.NewClient(egress.Options{
		Name:       "llm_custom_stream",
		Timeout:    streamClientTimeout,
		NoRedirect: true,
		Transport:  safePublicTransport,
	})
	safeLocalStreamHTTPClient = egress.NewClient(egress.Options{
		Name:       "llm_custom_stream",
		Timeout:    streamClientTimeout,
		NoRedirect: true,
		Transport:  safeLocalTransport,
	})
)

func customLLMHTTPClient(allowLocal bool) *http.Client {
	if http.DefaultTransport != initialDefaultTransport {
		return egress.NewClient(egress.Options{
			Name:       "llm_custom",
			Timeout:    clientTimeout,
			NoRedirect: true,
		})
	}
	if allowLocal {
		return safeLocalHTTPClient
	}
	return safePublicHTTPClient
}

func customLLMStreamHTTPClient(allowLocal bool) *http.Client {
	if http.DefaultTransport != initialDefaultTransport {
		return egress.NewClient(egress.Options{
			Name:       "llm_custom_stream",
			Timeout:    streamClientTimeout,
			NoRedirect: true,
		})
	}
	if allowLocal {
		return safeLocalStreamHTTPClient
	}
	return safePublicStreamHTTPClient
}
