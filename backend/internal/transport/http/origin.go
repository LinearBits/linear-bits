package server

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

func originAllowed(origin string, allowed []string) bool {
	if len(allowed) == 0 {
		return true
	}
	if origin == "" {
		return false
	}
	for _, a := range allowed {
		if origin == a || strings.EqualFold(origin, a) {
			return true
		}
	}
	return localLoopbackOrigin(origin)
}

// localLoopbackOrigin lets Learn (:4321) and its local dev or preview servers
// call the API even when ALLOWED_ORIGINS was written before that port
// existed. A rejected Origin on /healthz is what paints "Server unavailable"
// while the process is up. Hosted deploys set RAILWAY_ENVIRONMENT_ID (or an
// explicit production env) and stay on the allowlist only.
func localLoopbackOrigin(origin string) bool {
	if config.IsProduction() || origin == "" {
		return false
	}
	// Fast path common loopback origins without url.Parse allocation
	if strings.HasPrefix(origin, "http://localhost:") ||
		strings.HasPrefix(origin, "http://127.0.0.1:") ||
		strings.HasPrefix(origin, "http://[::1]:") ||
		origin == "http://localhost" || origin == "http://127.0.0.1" || origin == "http://[::1]" {
		return true
	}
	parsed, err := url.Parse(origin)
	if err != nil || parsed.User != nil || parsed.Host == "" {
		return false
	}
	switch strings.ToLower(parsed.Scheme) {
	case "http", "https":
	default:
		return false
	}
	switch strings.ToLower(parsed.Hostname()) {
	case "localhost", "127.0.0.1", "::1":
		return true
	default:
		return false
	}
}

// wsOriginAllowed gates WebSocket upgrades. Without an ALLOWED_ORIGINS allowlist
// only Origin-less clients may connect (CLI/probes); browser tabs always send
// Origin and must match a configured host — fail-closed vs cross-site sockets.
// Outside hosted deploys a loopback origin is admitted either way, the same rule
// the collab relay applies (createOriginGuard allowLoopback), so a local Learn
// tab that mints a token can also open its socket.
func wsOriginAllowed(origin string, allowed []string) bool {
	if len(allowed) == 0 {
		return origin == "" || localLoopbackOrigin(origin)
	}
	return originAllowed(origin, allowed)
}

// skipsBrowserOrigin is the server-to-server POSTs that authenticate with a
// shared secret rather than a cookie session: the Stripe webhook, the collab
// relay's live authorization check, and the Resend inbound-mail webhook that
// feeds the Jobs apply inbox (Svix-signed, sent without an Origin).
func skipsBrowserOrigin(path string) bool {
	switch path {
	case "/api/billing/webhook", "/api/collab/authz", "/api/mail/inbound/webhook":
		return true
	// The Jobs MCP server and its OAuth endpoints authenticate with a bearer
	// token or a PKCE code, never the cookie, and their callers (AI assistants'
	// servers) send no Origin. The Telegram webhook carries its secret header.
	case "/api/mcp", "/api/oauth/token", "/api/oauth/register", "/api/oauth/revoke", "/api/telegram/webhook":
		return true
	default:
		return false
	}
}

// extensionBearerRequest is a Job Companion call authenticated by its own
// bearer token (ljx_…). Its handlers read only that token, never the cookie,
// so the request carries no session authority to forge; and its Origin is
// chrome-extension://<id> or a per-install moz-extension://<uuid> that no
// allowlist can name. It therefore skips the Origin check. The
// token-management routes under /tokens are cookie-authenticated and keep it.
func extensionBearerRequest(r *http.Request) bool {
	path := r.URL.Path
	if !strings.HasPrefix(path, "/api/extension/v1/") ||
		path == "/api/extension/v1/tokens" || strings.HasPrefix(path, "/api/extension/v1/tokens/") {
		return false
	}
	parts := strings.Fields(r.Header.Get("Authorization"))
	return len(parts) == 2 && strings.EqualFold(parts[0], "Bearer") && strings.HasPrefix(parts[1], "ljx_")
}

func safeMethod(method string) bool {
	switch method {
	case http.MethodGet, http.MethodHead, http.MethodOptions:
		return true
	default:
		return false
	}
}

// apiOriginAllowed decides whether an /api request may proceed under the
// configured allowlist. Same-origin browser GETs (and SPAs that proxy /api on
// the page origin so the session cookie stays first-party) often omit Origin
// entirely — rejecting those would 403 the whole app. Unsafe methods always
// need an allowlisted Origin so cross-site posts cannot CSRF cookie sessions
// (SameSite=Lax plus this check is the CSRF control; no synchronizer token),
// and a deploy that forgot ALLOWED_ORIGINS therefore serves reads only rather
// than becoming the widest CSRF surface in the system. Secret-authenticated
// server posts bypass this check entirely (see skipsBrowserOrigin).
func apiOriginAllowed(method, origin string, allowed []string) bool {
	if origin == "" || len(allowed) == 0 {
		return safeMethod(method)
	}
	return originAllowed(origin, allowed)
}

func setCORS(w http.ResponseWriter, origin string, allowed []string) {
	// Credentialed requests (SCS cookies) require a reflected origin — never "*".
	// Without an explicit ALLOWED_ORIGINS allowlist we refuse to reflect any
	// Origin or set Allow-Credentials (G007). Non-browser clients that send no
	// Origin still get a wildcard for simple unauthenticated probes.
	if len(allowed) == 0 {
		if origin == "" {
			w.Header().Set("Access-Control-Allow-Origin", "*")
		}
		return
	}
	// Caches must keep responses for different browser origins separate even
	// when this particular origin is rejected and receives no allow header.
	w.Header().Add("Vary", "Origin")
	if originAllowed(origin, allowed) {
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		// Retry-After lets the SPA back off a 429/503; X-Request-ID is what a
		// support report quotes.
		w.Header().Set("Access-Control-Expose-Headers", "X-Total-Count, Retry-After, X-Request-ID")
	}
}
