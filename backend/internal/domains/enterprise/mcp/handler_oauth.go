package mcp

import (
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	oauthCodeTTL    = 10 * time.Minute
	accessTokenTTL  = time.Hour
	refreshTokenTTL = 30 * 24 * time.Hour
	maxRedirectURIs = 5
	mcpTokenPrefix  = "lbj_"
	mcpPATPrefix    = "lb_pat_"
)

var (
	pkceRe         = regexp.MustCompile(`^[A-Za-z0-9._~-]{43,128}$`)
	customSchemeRe = regexp.MustCompile(`^[a-z][a-z0-9+.-]{1,63}$`)
)

var blockedRedirectSchemes = map[string]struct{}{
	"javascript":       {},
	"data":             {},
	"vbscript":         {},
	"file":             {},
	"blob":             {},
	"about":            {},
	"mailto":           {},
	"tel":              {},
	"ftp":              {},
	"ftps":             {},
	"ws":               {},
	"wss":              {},
	"view-source":      {},
	"chrome":           {},
	"chrome-extension": {},
	"moz-extension":    {},
	"edge":             {},
	"safari":           {},
	"http":             {},
	"https":            {},
}

var passthroughOAuthScopes = map[string]struct{}{
	"openid":         {},
	"profile":        {},
	"email":          {},
	"offline_access": {},
	"mcp":            {},
	"mcp:tools":      {},
	"claudeai":       {},
}

type protectedResourceMetadataResponse struct {
	Resource               string   `json:"resource"`
	AuthorizationServers   []string `json:"authorization_servers"`
	ScopesSupported        []string `json:"scopes_supported"`
	BearerMethodsSupported []string `json:"bearer_methods_supported"`
	ResourceName           string   `json:"resource_name"`
	ResourceDocumentation  string   `json:"resource_documentation,omitempty"`
}

type authorizationServerMetadataResponse struct {
	Issuer                            string   `json:"issuer"`
	AuthorizationEndpoint             string   `json:"authorization_endpoint"`
	TokenEndpoint                     string   `json:"token_endpoint"`
	RegistrationEndpoint              string   `json:"registration_endpoint"`
	RevocationEndpoint                string   `json:"revocation_endpoint"`
	ResponseTypesSupported            []string `json:"response_types_supported"`
	GrantTypesSupported               []string `json:"grant_types_supported"`
	CodeChallengeMethodsSupported     []string `json:"code_challenge_methods_supported"`
	TokenEndpointAuthMethodsSupported []string `json:"token_endpoint_auth_methods_supported"`
	ScopesSupported                   []string `json:"scopes_supported"`
	ClientIDMetadataDocumentSupported bool     `json:"client_id_metadata_document_supported"`
	ServiceDocumentation              string   `json:"service_documentation,omitempty"`
}

type oauthErrorResponse struct {
	Error            string `json:"error"`
	ErrorDescription string `json:"error_description"`
}

type oauthRegisterResponse struct {
	ClientID                string   `json:"client_id"`
	ClientSecret            string   `json:"client_secret,omitempty"`
	ClientSecretExpiresAt   *int64   `json:"client_secret_expires_at,omitempty"`
	ClientName              string   `json:"client_name"`
	RedirectURIs            []string `json:"redirect_uris"`
	TokenEndpointAuthMethod string   `json:"token_endpoint_auth_method"`
	GrantTypes              []string `json:"grant_types"`
	ResponseTypes           []string `json:"response_types"`
	ClientIDIssuedAt        int64    `json:"client_id_issued_at"`
}

type oauthClientInfoResponse struct {
	Client OAuthClient `json:"client"`
}

type oauthAuthorizeResponse struct {
	Redirect string `json:"redirect"`
}

type issuedTokens struct {
	AccessToken  string `json:"access_token"`
	TokenType    string `json:"token_type"`
	ExpiresIn    int    `json:"expires_in"`
	RefreshToken string `json:"refresh_token"`
	Scope        string `json:"scope"`
}

type connectedAppsResponse struct {
	Apps   []ConnectedApp `json:"apps"`
	MCPURL string         `json:"mcpUrl"`
}

func writeOAuthError(w http.ResponseWriter, status int, code, description string) {
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, status, oauthErrorResponse{Error: code, ErrorDescription: description})
}

func validRedirectURI(raw string) bool {
	if len(raw) > 500 {
		return false
	}
	u, err := url.Parse(raw)
	if err != nil || strings.Contains(raw, "#") || u.Scheme == "" || u.User != nil || strings.Contains(raw, "\\") {
		return false
	}
	scheme := strings.ToLower(u.Scheme)
	switch scheme {
	case "https":
		return u.Host != ""
	case "http":
		host := u.Hostname()
		return host == "localhost" || host == "127.0.0.1" || host == "::1"
	}
	if _, blocked := blockedRedirectSchemes[scheme]; blocked {
		return false
	}
	return customSchemeRe.MatchString(scheme)
}

func matchesMCPResource(raw, apiBase string) bool {
	if raw == "" {
		return true
	}
	return strings.TrimRight(strings.TrimSpace(raw), "/") == strings.TrimRight(apiBase, "/")+"/api/mcp"
}

func isConfidentialAuthMethod(method string) bool {
	return method == "client_secret_post" || method == "client_secret_basic"
}

func extractClientCredentials(r *http.Request) (clientID, clientSecret string, conflict bool) {
	formID := r.PostForm.Get("client_id")
	formSecret := r.PostForm.Get("client_secret")
	if authz := r.Header.Get("Authorization"); strings.HasPrefix(strings.ToLower(authz), "basic ") {
		raw, err := base64.StdEncoding.DecodeString(strings.TrimSpace(authz[6:]))
		if err != nil {
			return "", "", true
		}
		parts := strings.SplitN(string(raw), ":", 2)
		if len(parts) != 2 {
			return "", "", true
		}
		basicID, err1 := url.QueryUnescape(parts[0])
		basicSecret, err2 := url.QueryUnescape(parts[1])
		if err1 != nil || err2 != nil {
			basicID, basicSecret = parts[0], parts[1]
		}
		if (formID != "" && formID != basicID) || (formSecret != "" && formSecret != basicSecret) {
			return "", "", true
		}
		return basicID, basicSecret, false
	}
	return formID, formSecret, false
}

func matchesRegisteredRedirectURI(registered []string, requested string) bool {
	if slices.Contains(registered, requested) {
		return true
	}
	req, err := url.Parse(requested)
	if err != nil || req.Scheme != "http" || req.User != nil || req.RawFragment != "" || strings.Contains(requested, "#") {
		return false
	}
	host := req.Hostname()
	if host != "127.0.0.1" && host != "localhost" && host != "::1" {
		return false
	}
	for _, cand := range registered {
		reg, err := url.Parse(cand)
		if err != nil {
			continue
		}
		if reg.Scheme == "http" && strings.EqualFold(reg.Hostname(), host) && reg.Path == req.Path && reg.RawQuery == req.RawQuery && reg.User == nil {
			return true
		}
	}
	return false
}

func (h *Handler) handleProtectedResourceMetadata(w http.ResponseWriter, r *http.Request) {
	base := h.apiBaseURL(r)
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Cache-Control", "public, max-age=300")
	httputil.WriteJSON(w, http.StatusOK, protectedResourceMetadataResponse{
		Resource:               base + "/api/mcp",
		AuthorizationServers:   []string{base},
		ScopesSupported:        h.svc.memberScopes(r.Context(), nil),
		BearerMethodsSupported: []string{"header"},
		ResourceName:           "LinearBits",
		ResourceDocumentation:  h.appBaseURL(r) + "/mcp",
	})
}

func (h *Handler) handleAuthorizationServerMetadata(w http.ResponseWriter, r *http.Request) {
	base := h.apiBaseURL(r)
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Cache-Control", "public, max-age=300")
	httputil.WriteJSON(w, http.StatusOK, authorizationServerMetadataResponse{
		Issuer:                            base,
		AuthorizationEndpoint:             h.appBaseURL(r) + "/connect",
		TokenEndpoint:                     base + "/api/oauth/token",
		RegistrationEndpoint:              base + "/api/oauth/register",
		RevocationEndpoint:                base + "/api/oauth/revoke",
		ResponseTypesSupported:            []string{"code"},
		GrantTypesSupported:               []string{"authorization_code", "refresh_token"},
		CodeChallengeMethodsSupported:     []string{"S256"},
		TokenEndpointAuthMethodsSupported: []string{"none", "client_secret_post", "client_secret_basic"},
		ScopesSupported:                   h.svc.memberScopes(r.Context(), nil),
		ClientIDMetadataDocumentSupported: true,
		ServiceDocumentation:              h.appBaseURL(r) + "/mcp",
	})
}

func (h *Handler) handleOAuthRegister(w http.ResponseWriter, r *http.Request) {
	if !h.regLimiter.allow(clientip.LimitKey(r), 20, time.Hour, time.Now()) {
		writeOAuthError(w, http.StatusTooManyRequests, "invalid_request", "too many registrations; try later")
		return
	}
	var body struct {
		ClientName              string   `json:"client_name"`
		RedirectURIs            []string `json:"redirect_uris"`
		TokenEndpointAuthMethod string   `json:"token_endpoint_auth_method"`
		ClientURI               string   `json:"client_uri"`
		LogoURI                 string   `json:"logo_uri"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 16*1024)).Decode(&body); err != nil {
		writeOAuthError(w, http.StatusBadRequest, "invalid_client_metadata", "body must be JSON")
		return
	}
	authMethod := strings.TrimSpace(body.TokenEndpointAuthMethod)
	if authMethod == "" {
		authMethod = "none"
	}
	switch authMethod {
	case "none", "client_secret_post", "client_secret_basic":
	default:
		writeOAuthError(w, http.StatusBadRequest, "invalid_client_metadata", "token_endpoint_auth_method must be none, client_secret_post, or client_secret_basic")
		return
	}
	name := sanitizeClientText(body.ClientName, "AI assistant", 100)
	if len(body.RedirectURIs) == 0 || len(body.RedirectURIs) > maxRedirectURIs {
		writeOAuthError(w, http.StatusBadRequest, "invalid_redirect_uri", "register 1 to 5 redirect URIs")
		return
	}
	for _, uri := range body.RedirectURIs {
		if !validRedirectURI(uri) {
			writeOAuthError(w, http.StatusBadRequest, "invalid_redirect_uri", "redirect URIs must be https, loopback http, or an app custom scheme")
			return
		}
	}
	clientID, err := randomToken("lbc_")
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "registration failed")
		return
	}
	var clientSecret string
	var clientSecretHash string
	var secretExpiresAt *int64
	if isConfidentialAuthMethod(authMethod) {
		clientSecret, err = randomToken("lbs_")
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "registration failed")
			return
		}
		clientSecretHash = hashSecret(clientSecret)
		zero := int64(0)
		secretExpiresAt = &zero
	}
	client := OAuthClient{
		ClientID:                clientID,
		ClientName:              name,
		RedirectURIs:            body.RedirectURIs,
		ClientKind:              "dcr",
		TokenEndpointAuthMethod: authMethod,
		ClientSecretHash:        clientSecretHash,
		ClientURI:               optionalHTTPSURL(body.ClientURI),
		LogoURI:                 optionalHTTPSURL(body.LogoURI),
	}
	if err := h.svc.store.CreateOAuthClient(r.Context(), client); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "registration failed")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusCreated, oauthRegisterResponse{
		ClientID:                client.ClientID,
		ClientSecret:            clientSecret,
		ClientSecretExpiresAt:   secretExpiresAt,
		ClientName:              client.ClientName,
		RedirectURIs:            client.RedirectURIs,
		TokenEndpointAuthMethod: authMethod,
		GrantTypes:              []string{"authorization_code", "refresh_token"},
		ResponseTypes:           []string{"code"},
		ClientIDIssuedAt:        time.Now().Unix(),
	})
}

func (h *Handler) handleOAuthClientInfo(w http.ResponseWriter, r *http.Request) {
	p, ok := h.requireSignedIn(w, r)
	if !ok {
		return
	}
	clientID := strings.TrimSpace(r.PathValue("id"))
	if clientID == "" {
		clientID = parseURLParam(r.URL.RawQuery, "client_id")
	}
	if clientID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "client_id is required")
		return
	}
	if !utf8.ValidString(clientID) || strings.ContainsRune(clientID, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid client_id")
		return
	}
	if isCIMDClientID(clientID) && !h.hubLimiter.allow("cimd|"+p.ID, 60, time.Hour, time.Now()) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "too many client metadata lookups; try later")
		return
	}
	client, err := h.svc.resolveOAuthClient(r.Context(), clientID)
	if err != nil {
		if isCIMDClientID(clientID) {
			httputil.WriteErr(w, http.StatusBadRequest, "unable to verify client metadata document")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if client == nil {
		httputil.WriteErr(w, http.StatusNotFound, "unknown app")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	info := *client
	info.ScopesSupported = h.svc.memberScopes(r.Context(), p)
	httputil.WriteJSON(w, http.StatusOK, oauthClientInfoResponse{Client: info})
}

func normalizeScopes(raw string, supported []string) (string, bool) {
	defaultScope := func() (string, bool) {
		if slices.Contains(supported, ScopeLearnRead) {
			return ScopeLearnRead, true
		}
		if len(supported) > 0 {
			return supported[0], true
		}
		return "", false
	}
	if strings.TrimSpace(raw) == "" {
		return defaultScope()
	}
	var out []string
	for _, s := range strings.Fields(raw) {
		if _, passthrough := passthroughOAuthScopes[s]; passthrough {
			continue
		}
		if !slices.Contains(supported, s) {
			return "", false
		}
		if !slices.Contains(out, s) {
			out = append(out, s)
		}
	}
	if len(out) == 0 {
		return defaultScope()
	}
	for _, writeScope := range []string{ScopeJobsWrite, ScopeLearnWrite, ScopeWorkspaceWrite, ScopeERPWrite} {
		readScope := strings.TrimSuffix(writeScope, ":write") + ":read"
		if slices.Contains(out, writeScope) && slices.Contains(supported, readScope) && !slices.Contains(out, readScope) {
			out = append([]string{readScope}, out...)
		}
	}
	return strings.Join(out, " "), true
}

func (h *Handler) handleOAuthAuthorize(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	p, ok := h.requireSignedIn(w, r)
	if !ok || h.refuseWhileImpersonating(w, r) {
		return
	}
	var body struct {
		ClientID            string `json:"clientId"`
		RedirectURI         string `json:"redirectUri"`
		CodeChallenge       string `json:"codeChallenge"`
		CodeChallengeMethod string `json:"codeChallengeMethod"`
		Scope               string `json:"scope"`
		Resource            string `json:"resource"`
		State               string `json:"state"`
	}
	if !decodeLimitedJSON(r, &body, 16*1024) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid request body")
		return
	}
	if !utf8.ValidString(body.ClientID) || strings.ContainsRune(body.ClientID, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid client_id")
		return
	}
	if isCIMDClientID(body.ClientID) && !h.hubLimiter.allow("cimd|"+p.ID, 60, time.Hour, time.Now()) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "too many client metadata lookups; try later")
		return
	}
	client, err := h.svc.resolveOAuthClient(ctx, body.ClientID)
	if err != nil {
		if isCIMDClientID(body.ClientID) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid client metadata document")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	if client == nil || !matchesRegisteredRedirectURI(client.RedirectURIs, body.RedirectURI) {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown app or redirect address")
		return
	}
	confidential := isConfidentialAuthMethod(client.TokenEndpointAuthMethod)
	if !confidential || body.CodeChallenge != "" || body.CodeChallengeMethod != "" {
		if body.CodeChallengeMethod != "S256" || !pkceRe.MatchString(body.CodeChallenge) {
			httputil.WriteErr(w, http.StatusBadRequest, "the app must use PKCE with S256")
			return
		}
	}
	if !matchesMCPResource(body.Resource, h.apiBaseURL(r)) {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown resource")
		return
	}
	scope, valid := normalizeScopes(body.Scope, h.svc.memberScopes(ctx, p))
	if !valid {
		httputil.WriteErr(w, http.StatusBadRequest, "unknown scope")
		return
	}
	code, err := randomToken("lbo_")
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not approve")
		return
	}
	if err := h.svc.store.CreateOAuthCode(ctx, hashSecret(code), client.ClientID, p.ID, body.RedirectURI, body.CodeChallenge, scope, time.Now().Add(oauthCodeTTL)); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not approve")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, oauthAuthorizeResponse{
		Redirect: buildAuthorizeRedirect(body.RedirectURI, code, body.State, h.apiBaseURL(r)),
	})
}
