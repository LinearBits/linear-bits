package mcp

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

// Deps supplies all host dependencies required to construct the MCP Handler.
type Deps struct {
	Store         mcpStore
	Auth          identitykit.Authenticator
	Profiles      ProfileResolver
	Flags         featureflags.Gate
	Catalog       CatalogProvider
	CanAccess     ConnectorAccessChecker
	AppURL        string
	APIPublicURL  string
	RegistryAuth  string
	AllowLoopback bool
	CIMDClient    *http.Client
	ExternalHTTP  *http.Client
}

// ProfileResolver resolves a profile by ID for bearer-token MCP requests.
type ProfileResolver interface {
	ProfileByID(ctx context.Context, profileID string) (*identitykit.Profile, error)
}

type rateWindow struct {
	mu   sync.Mutex
	seen map[string][]time.Time
}

func newRateWindow() *rateWindow {
	return &rateWindow{seen: map[string][]time.Time{}}
}

func (rw *rateWindow) allow(key string, limit int, window time.Duration, now time.Time) bool {
	rw.mu.Lock()
	defer rw.mu.Unlock()
	if len(rw.seen) > 5000 {
		for k, times := range rw.seen {
			kept := times[:0]
			for _, at := range times {
				if now.Sub(at) < window {
					kept = append(kept, at)
				}
			}
			if len(kept) == 0 {
				delete(rw.seen, k)
			} else {
				rw.seen[k] = kept
			}
		}
		if len(rw.seen) > 5000 {
			if _, exists := rw.seen[key]; !exists {
				// Use a shared overflow bucket instead of clearing active limits globally.
				key = "__overflow__"
			}
		}
	}
	recent := rw.seen[key][:0]
	for _, at := range rw.seen[key] {
		if now.Sub(at) < window {
			recent = append(recent, at)
		}
	}
	if len(recent) >= limit {
		rw.seen[key] = recent
		return false
	}
	rw.seen[key] = append(recent, now)
	return true
}

// Handler serves the LinearBits MCP server, OAuth 2.1 + CIMD endpoints,
// Personal Access Tokens, External MCP Server Hub, Playground, and Audit APIs.
type Handler struct {
	svc          *Service
	auth         identitykit.Authenticator
	profiles     ProfileResolver
	flags        featureflags.Gate
	regLimiter   *rateWindow
	oauthLimiter *rateWindow
	hubLimiter   *rateWindow
}

// New constructs a configured MCP Handler.
func New(deps Deps) *Handler {
	store := deps.Store
	cimdHTTP := deps.CIMDClient
	if cimdHTTP == nil {
		cimdHTTP = mcp.NewSafeHTTPClient(false, 8*time.Second)
	}
	extHTTP := deps.ExternalHTTP
	if extHTTP == nil {
		extHTTP = mcp.NewSafeHTTPClient(deps.AllowLoopback, 20*time.Second)
	}
	svc := &Service{
		store:         store,
		catalog:       deps.Catalog,
		canAccess:     deps.CanAccess,
		cimdHTTP:      cimdHTTP,
		externalHTTP:  extHTTP,
		allowLoopback: deps.AllowLoopback,
		appURL:        strings.TrimRight(strings.TrimSpace(deps.AppURL), "/"),
		apiPublicURL:  strings.TrimRight(strings.TrimSpace(deps.APIPublicURL), "/"),
		registryAuth:  strings.TrimSpace(deps.RegistryAuth),
	}
	return &Handler{
		svc:          svc,
		auth:         deps.Auth,
		profiles:     deps.Profiles,
		flags:        deps.Flags,
		regLimiter:   newRateWindow(),
		oauthLimiter: newRateWindow(),
		hubLimiter:   newRateWindow(),
	}
}

// Service returns the underlying MCP Hub & Coach service for composition root wiring.
func (h *Handler) Service() *Service { return h.svc }

// Register mounts all MCP, OAuth, PAT, External Server Hub, Playground, and Audit routes.
func (h *Handler) Register(mux httproute.Router) {
	routes := httproute.With(mux, httproute.Free())
	fixedTimeout := httproute.With(mux, httproute.Free(), httproute.Timeout(30*time.Second))

	// Public OAuth discovery, MCP Server Card, Registry Auth & token lifecycle
	routes.HandleFunc("GET /.well-known/oauth-protected-resource", h.handleProtectedResourceMetadata)
	routes.HandleFunc("GET /.well-known/oauth-protected-resource/api/mcp", h.handleProtectedResourceMetadata)
	routes.HandleFunc("GET /.well-known/oauth-authorization-server", h.handleAuthorizationServerMetadata)
	routes.HandleFunc("GET /.well-known/oauth-authorization-server/api/mcp", h.handleAuthorizationServerMetadata)
	routes.HandleFunc("GET /.well-known/openid-configuration", h.handleAuthorizationServerMetadata)
	routes.HandleFunc("GET /.well-known/mcp/server-card.json", h.handleServerCard)
	routes.HandleFunc("GET /.well-known/mcp.json", h.handleServerCard)
	routes.HandleFunc("GET /.well-known/mcp-registry-auth", h.handleRegistryAuth)
	routes.HandleFunc("POST /api/oauth/register", h.handleOAuthRegister)
	routes.HandleFunc("POST /api/oauth/token", h.handleOAuthToken)
	routes.HandleFunc("POST /api/oauth/revoke", h.handleOAuthRevoke)

	// Streamable HTTP MCP server endpoint (bearer-authenticated per request)
	routes.HandleFunc("POST /api/mcp", h.handleMCP)
	routes.HandleFunc("GET /api/mcp", h.handleMCPMethodNotAllowed)
	routes.HandleFunc("DELETE /api/mcp", h.handleMCPMethodNotAllowed)

	// OAuth consent & connected apps (canonical + legacy /api/jobs/* aliases + query-param forms for CIMD URLs)
	routes.HandleFunc("GET /api/mcp/oauth/client", h.handleOAuthClientInfo)
	routes.HandleFunc("GET /api/mcp/oauth/clients/{id}", h.handleOAuthClientInfo)
	fixedTimeout.HandleFunc("POST /api/mcp/oauth/authorize", h.handleOAuthAuthorize)
	routes.HandleFunc("GET /api/mcp/connected-apps", h.handleListConnectedApps)
	routes.HandleFunc("DELETE /api/mcp/connected-apps", h.handleRevokeConnectedApp)
	routes.HandleFunc("DELETE /api/mcp/connected-apps/{id}", h.handleRevokeConnectedApp)

	routes.HandleFunc("GET /api/jobs/oauth/client", h.handleOAuthClientInfo)
	routes.HandleFunc("GET /api/jobs/oauth/clients/{id}", h.handleOAuthClientInfo)
	fixedTimeout.HandleFunc("POST /api/jobs/oauth/authorize", h.handleOAuthAuthorize)
	routes.HandleFunc("GET /api/jobs/connected-apps", h.handleListConnectedApps)
	routes.HandleFunc("DELETE /api/jobs/connected-apps", h.handleRevokeConnectedApp)
	routes.HandleFunc("DELETE /api/jobs/connected-apps/{id}", h.handleRevokeConnectedApp)

	// Personal Access Tokens
	routes.HandleFunc("GET /api/mcp/tokens", h.handleListPersonalTokens)
	routes.HandleFunc("POST /api/mcp/tokens", h.handleCreatePersonalToken)
	routes.HandleFunc("DELETE /api/mcp/tokens/{id}", h.handleRevokePersonalToken)

	// Hub overview, External MCP servers, Playground & Audit log
	routes.HandleFunc("GET /api/mcp/overview", h.handleOverview)
	routes.HandleFunc("GET /api/mcp/servers", h.handleListExternalServers)
	fixedTimeout.HandleFunc("POST /api/mcp/servers", h.handleCreateExternalServer)
	routes.HandleFunc("PATCH /api/mcp/servers/{id}", h.handleUpdateExternalServer)
	routes.HandleFunc("POST /api/mcp/servers/{id}/sync", h.handleSyncExternalServer)
	routes.HandleFunc("DELETE /api/mcp/servers/{id}", h.handleDeleteExternalServer)
	routes.HandleFunc("GET /api/mcp/playground/catalog", h.handlePlaygroundCatalog)
	fixedTimeout.HandleFunc("POST /api/mcp/playground/call", h.handlePlaygroundCall)
	fixedTimeout.HandleFunc("POST /api/mcp/playground/resource", h.handlePlaygroundReadResource)
	fixedTimeout.HandleFunc("POST /api/mcp/playground/prompt", h.handlePlaygroundGetPrompt)
	routes.HandleFunc("GET /api/mcp/audit", h.handleListAuditLogs)
}

func (h *Handler) apiBaseURL(r *http.Request) string {
	if h.svc != nil && h.svc.apiPublicURL != "" {
		return h.svc.apiPublicURL
	}
	if h.svc != nil && h.svc.appURL != "" {
		return h.svc.appURL
	}
	scheme := "https"
	if r.TLS == nil && (strings.HasPrefix(r.Host, "localhost") || strings.HasPrefix(r.Host, "127.0.0.1")) {
		scheme = "http"
	}
	return scheme + "://" + r.Host
}

func (h *Handler) appBaseURL(r *http.Request) string {
	if h.svc != nil && h.svc.appURL != "" {
		return h.svc.appURL
	}
	return h.apiBaseURL(r)
}

func (h *Handler) requireSignedIn(w http.ResponseWriter, r *http.Request) (*identitykit.Profile, bool) {
	if h.auth == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "unauthorized")
		return nil, false
	}
	p, code, msg := h.auth.ProfileFromRequest(r.Context(), r)
	if p == nil {
		if code == 0 {
			code = http.StatusUnauthorized
		}
		if msg == "" {
			msg = "sign in required"
		}
		httputil.WriteErr(w, code, msg)
		return nil, false
	}
	if p.IsAnonymous {
		httputil.WriteErr(w, http.StatusForbidden, "create a full account to connect AI assistants")
		return nil, false
	}
	if p.AccountStatus == "suspended" {
		httputil.WriteErr(w, http.StatusForbidden, "account suspended")
		return nil, false
	}
	return p, true
}

func (h *Handler) refuseWhileImpersonating(w http.ResponseWriter, r *http.Request) bool {
	if h.auth == nil {
		return false
	}
	if imp, ok := h.auth.(interface {
		IsImpersonating(context.Context) bool
	}); ok && imp.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "connect or modify AI assistants from your own account, not while impersonating")
		return true
	}
	return false
}

func (h *Handler) handleMCPMethodNotAllowed(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Allow", "POST")
	w.WriteHeader(http.StatusMethodNotAllowed)
}

func (h *Handler) handleMCP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	grant, ok := h.bearerGrant(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	if h.profiles == nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	p, err := h.profiles.ProfileByID(ctx, grant.ProfileID)
	if err != nil || p == nil || p.ID != grant.ProfileID || p.IsAnonymous || p.AccountStatus == "suspended" {
		httputil.WriteErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	if h.svc.canAccess != nil && !h.svc.canAccess(ctx, p) {
		httputil.WriteErr(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	server := h.svc.memberServer(ctx, p, grant.Scopes, "inbound", grant.ActorName)
	server.ServeHTTP(w, r)
}

func (h *Handler) bearerGrant(w http.ResponseWriter, r *http.Request) (*TokenGrant, bool) {
	metadataURL := h.apiBaseURL(r) + "/.well-known/oauth-protected-resource/api/mcp"
	challenge := func(withError bool, desc string) {
		// Compute supported scopes lazily: only needed on 401 challenge headers,
		// avoiding a duplicate full MCP catalog build on every authenticated request.
		scopes := ""
		if h.svc != nil {
			scopes = strings.Join(h.svc.memberScopes(r.Context(), nil), " ")
		}
		var b strings.Builder
		b.WriteString(`Bearer resource_metadata="`)
		b.WriteString(metadataURL)
		b.WriteString(`"`)
		if scopes != "" {
			b.WriteString(`, scope="`)
			b.WriteString(scopes)
			b.WriteString(`"`)
		}
		if withError {
			b.WriteString(`, error="invalid_token", error_description="`)
			b.WriteString(desc)
			b.WriteString(`"`)
		}
		w.Header().Set("WWW-Authenticate", b.String())
		httputil.WriteErr(w, http.StatusUnauthorized, desc)
	}
	if h.svc == nil || h.svc.store == nil {
		challenge(false, "connected apps are not available")
		return nil, false
	}
	rawAuth := strings.TrimSpace(r.Header.Get("Authorization"))
	if rawAuth == "" {
		// RFC 6750 §3.1: omit error="invalid_token" when no credentials were sent
		// so OAuth-capable MCP clients cleanly enter discovery/authorization.
		challenge(false, "sign in to connect LinearBits")
		return nil, false
	}
	parts := strings.Fields(rawAuth)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
		challenge(true, "sign in to connect LinearBits")
		return nil, false
	}
	tok := parts[1]
	var grant *TokenGrant
	var err error
	switch {
	case strings.HasPrefix(tok, mcpPATPrefix):
		grant, err = h.svc.store.LookupPersonalToken(r.Context(), hashSecret(tok))
	case strings.HasPrefix(tok, mcpTokenPrefix):
		grant, err = h.svc.store.LookupAccessToken(r.Context(), hashSecret(tok))
	default:
		challenge(true, "sign in to connect LinearBits")
		return nil, false
	}
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "token lookup failed")
		return nil, false
	}
	if grant == nil {
		challenge(true, "the token is expired or revoked")
		return nil, false
	}
	return grant, true
}

func randomToken(prefix string) (string, error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return prefix + base64.RawURLEncoding.EncodeToString(buf), nil
}

func decodeLimitedJSON(r *http.Request, dst any, maxBytes int64) bool {
	if maxBytes <= 0 {
		maxBytes = 32 * 1024
	}
	dec := json.NewDecoder(http.MaxBytesReader(nil, r.Body, maxBytes))
	return dec.Decode(dst) == nil
}

func clientRateKey(r *http.Request, clientID string) string {
	ip := clientip.LimitKey(r)
	if clientID == "" {
		return ip
	}
	if len(clientID) > 128 {
		clientID = clientID[:128]
	}
	return ip + "|" + clientID
}
