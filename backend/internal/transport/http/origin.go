package server

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

func originAllowed(origin string, allowed []string) bool {
	return originAllowedFor(origin, allowed, config.IsProduction())
}

func originAllowedFor(origin string, allowed []string, isProd bool) bool {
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
	return localLoopbackOriginFor(origin, isProd)
}

// localLoopbackOrigin lets Learn (:4321) and its local dev or preview servers
// call the API even when ALLOWED_ORIGINS was written before that port
// existed. A rejected Origin on /healthz is what paints "Server unavailable"
// while the process is up. Hosted deploys set RAILWAY_ENVIRONMENT_ID (or an
// explicit production env) and stay on the allowlist only.
func localLoopbackOrigin(origin string) bool {
	return localLoopbackOriginFor(origin, config.IsProduction())
}

func localLoopbackOriginFor(origin string, isProd bool) bool {
	if isProd || origin == "" {
		return false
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
	return wsOriginAllowedFor(origin, allowed, config.IsProduction())
}

func wsOriginAllowedFor(origin string, allowed []string, isProd bool) bool {
	if len(allowed) == 0 {
		return origin == "" || localLoopbackOriginFor(origin, isProd)
	}
	return originAllowedFor(origin, allowed, isProd)
}

// MCP clients on a server or CLI omit Origin. Browser-based MCP clients (such
// as MCP Inspector, Claude.ai, ChatGPT, Smithery, and web IDEs) send a browser
// Origin header. Because /api/mcp, /api/oauth/*, and /.well-known/* MCP
// discovery endpoints never use cookie authentication or Allow-Credentials,
// any single well-formed HTTP(S) origin is permitted while opaque ("null"),
// empty, multi-valued, or malformed origins are rejected.
func mcpOriginAllowed(r *http.Request) bool {
	origins := r.Header.Values("Origin")
	if len(origins) == 0 {
		return true
	}
	if len(origins) != 1 {
		return false
	}
	origin := origins[0]
	if origin == "" || strings.EqualFold(origin, "null") {
		return false
	}
	u, err := url.Parse(origin)
	return err == nil && (u.Scheme == "https" || u.Scheme == "http") &&
		u.User == nil && u.Hostname() != "" && !strings.HasSuffix(u.Host, ":") &&
		strings.EqualFold(origin, u.Scheme+"://"+u.Host)
}

func isMCPDiscoveryPath(path string) bool {
	switch path {
	case "/.well-known/oauth-protected-resource",
		"/.well-known/oauth-protected-resource/api/mcp",
		"/.well-known/oauth-authorization-server",
		"/.well-known/oauth-authorization-server/api/mcp",
		"/.well-known/openid-configuration",
		"/.well-known/mcp/server-card.json",
		"/.well-known/mcp.json",
		"/.well-known/mcp-registry-auth":
		return true
	default:
		return false
	}
}

func isMCPOAuthPublicPath(path string) bool {
	switch path {
	case "/api/oauth/token", "/api/oauth/register", "/api/oauth/revoke":
		return true
	default:
		return false
	}
}

// skipsBrowserOrigin is the server-to-server POSTs that authenticate with a
// shared secret rather than a cookie session: the Stripe webhook, the collab
// relay's live authorization check, and the Resend inbound-mail webhook that
// feeds the Jobs apply inbox (Svix-signed, sent without an Origin).
func skipsBrowserOrigin(path string) bool {
	switch path {
	case "/api/billing/webhook", "/api/collab/authz", "/api/mail/inbound/webhook":
		return true
	// The Jobs OAuth endpoints do not rely on a browser session. The Telegram
	// webhook carries its secret header. MCP has its own Origin check above.
	case "/api/oauth/token", "/api/oauth/register", "/api/oauth/revoke", "/api/telegram/webhook":
		return true
	default:
		return false
	}
}

// Before the browser has a token, it exchanges a one-time code without a
// session. Only that exchange can come from an unlisted extension origin.
func extensionCodeExchange(r *http.Request) bool {
	if r.Method != http.MethodPost || r.URL.Path != "/api/extension/v1/tokens/redeem" ||
		len(r.Header.Values("Cookie")) != 0 || len(r.Header.Values("Origin")) != 1 {
		return false
	}
	origin := r.Header.Get("Origin")
	u, err := url.Parse(origin)
	return err == nil && (u.Scheme == "chrome-extension" || u.Scheme == "moz-extension") &&
		u.Hostname() != "" && origin == u.Scheme+"://"+u.Hostname()
}

// extensionBearerRequest is a Job Companion call authenticated by its own
// bearer token (ljx_…). Its handlers read only that token, never the cookie,
// so the request carries no session authority to forge; and its Origin is
// chrome-extension://<id> or a per-install moz-extension://<uuid> that no
// allowlist can name. It therefore skips the Origin check. The
// browser may rotate or disconnect its own token. Creating a code and
// managing other devices require the allowlisted site's session.
func extensionBearerRequest(r *http.Request) bool {
	path := r.URL.Path
	const base = "/api/extension/v1/"
	if !strings.HasPrefix(path, base) || path == base+"pairing-codes" {
		return false
	}
	if strings.HasPrefix(path, base+"tokens") &&
		!(r.Method == http.MethodPost && path == base+"tokens/rotate") &&
		!(r.Method == http.MethodDelete && path == base+"tokens/current") {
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
	return apiOriginAllowedFor(method, origin, allowed, config.IsProduction())
}

func apiOriginAllowedFor(method, origin string, allowed []string, isProd bool) bool {
	if origin == "" || len(allowed) == 0 {
		return safeMethod(method)
	}
	return originAllowedFor(origin, allowed, isProd)
}

func setCORS(w http.ResponseWriter, origin string, allowed []string) {
	setCORSFor(w, origin, allowed, config.IsProduction())
}

func setCORSFor(w http.ResponseWriter, origin string, allowed []string, isProd bool) {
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
	if originAllowedFor(origin, allowed, isProd) {
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		// Retry-After lets the SPA back off a 429/503; X-Request-ID is what a
		// support report quotes.
		w.Header().Set("Access-Control-Expose-Headers", "X-Total-Count, Retry-After, X-Request-ID")
	}
}
