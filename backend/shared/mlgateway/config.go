// Package mlgateway provides shared URL/API-key resolution and HTTP transport
// helpers for Go clients talking to LinearBits Python ML services (either
// individual local ports or the unified linearbits-ml gateway via LINEAR_ML_GATEWAY_URL).
package mlgateway

import (
	"io"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/config"
	"github.com/LinearBits/linear-bits/shared/textutil"
)

// FirstNonEmpty returns the first trimmed non-empty string in values.
//
// Deprecated: use textutil.FirstNonEmpty.
func FirstNonEmpty(values ...string) string {
	return textutil.FirstNonEmpty(values...)
}

// ResolveServiceURL resolves a Python ML service base URL from explicitEnv, then
// falls back to LINEAR_ML_GATEWAY_URL + gatewaySubpath, and finally localDefault.
func ResolveServiceURL(explicitEnv, gatewaySubpath, localDefault string) string {
	if explicit := config.String(explicitEnv); explicit != "" {
		return strings.TrimRight(explicit, "/")
	}
	if gateway := config.LoadMLGateway().GatewayURL; gateway != "" {
		return strings.TrimRight(gateway, "/") + gatewaySubpath
	}
	return strings.TrimRight(strings.TrimSpace(localDefault), "/")
}

// ResolveAPIKey resolves the bearer key from explicitEnv, falling back to the
// documented shared LINEAR_ML_API__API_KEY and legacy LINEAR_ML_API_KEY env vars.
func ResolveAPIKey(explicitEnv string) string {
	gw := config.LoadMLGateway()
	return FirstNonEmpty(
		config.Get(explicitEnv),
		gw.SharedAPIKey,
		gw.LegacyAPIKey,
	)
}

// HTTPClientOptions configures a pooled HTTP client for Python ML requests.
type HTTPClientOptions struct {
	Timeout               time.Duration
	ResponseHeaderTimeout time.Duration
	DisableRedirects      bool
}

// NewHTTPClient returns a bounded HTTP client with pooled keep-alive transport.
func NewHTTPClient(opts HTTPClientOptions) *http.Client {
	transport := &http.Transport{
		DialContext:           (&net.Dialer{Timeout: 5 * time.Second}).DialContext,
		TLSHandshakeTimeout:   5 * time.Second,
		ResponseHeaderTimeout: opts.ResponseHeaderTimeout,
		IdleConnTimeout:       90 * time.Second,
		MaxIdleConnsPerHost:   16,
	}
	client := &http.Client{
		Timeout:   opts.Timeout,
		Transport: transport,
	}
	if opts.DisableRedirects {
		client.CheckRedirect = func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		}
	}
	return client
}

// DrainAndClose drains up to 64 KiB of body so keep-alive connections reuse
// cleanly before closing the response body.
func DrainAndClose(body io.ReadCloser) {
	if body == nil {
		return
	}
	_, _ = io.Copy(io.Discard, io.LimitReader(body, 64<<10))
	_ = body.Close()
}
