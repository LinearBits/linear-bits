package mcp

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/mcp"
	"github.com/LinearBits/linear-bits/shared/safe"
)

type personalTokensResponse struct {
	Tokens []PersonalToken `json:"tokens"`
}

type createPersonalTokenResponse struct {
	Token     PersonalToken `json:"token"`
	Plaintext string        `json:"plaintext"`
}

type externalServersResponse struct {
	Servers []ExternalServer `json:"servers"`
}

type externalServerResponse struct {
	Server ExternalServer `json:"server"`
}

type overviewResponse struct {
	MCPURL           string           `json:"mcpUrl"`
	SupportedScopes  []string         `json:"supportedScopes"`
	ScopeCatalog     []ScopeInfo      `json:"scopeCatalog"`
	ConnectedApps    []ConnectedApp   `json:"connectedApps"`
	PersonalTokens   []PersonalToken  `json:"personalTokens"`
	ExternalServers  []ExternalServer `json:"externalServers"`
	RecentAuditCount int              `json:"recentAuditCount"`
}

func (h *Handler) handleListPersonalTokens(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, ok := h.requireSignedIn(w, r)
	if !ok {
		return
	}
	tokens, err := h.svc.store.ListPersonalTokens(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, personalTokensResponse{Tokens: tokens})
}

func (h *Handler) handleCreatePersonalToken(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, ok := h.requireSignedIn(w, r)
	if !ok || h.refuseWhileImpersonating(w, r) {
		return
	}
	if !h.hubLimiter.allow("pat|"+p.ID, 30, time.Hour, time.Now()) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "too many tokens created; try later")
		return
	}
	var body struct {
		Name          string   `json:"name"`
		Scopes        []string `json:"scopes"`
		ExpiresInDays int      `json:"expiresInDays"`
	}
	if !decodeLimitedJSON(r, &body, 8*1024) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	name := sanitizeClientText(body.Name, "", 80)
	if name == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "token name is required")
		return
	}
	supported := h.svc.memberScopes(r.Context(), p)
	normalized, valid := normalizeScopes(strings.Join(body.Scopes, " "), supported)
	if !valid || normalized == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "select at least one valid scope")
		return
	}
	scopes := strings.Fields(normalized)
	var expiresAt *time.Time
	if body.ExpiresInDays < 0 {
		httputil.WriteErr(w, http.StatusBadRequest, "expiration cannot be negative")
		return
	}
	if body.ExpiresInDays > 0 {
		if body.ExpiresInDays > 365 {
			httputil.WriteErr(w, http.StatusBadRequest, "expiration cannot exceed 365 days")
			return
		}
		t := time.Now().UTC().Add(time.Duration(body.ExpiresInDays) * 24 * time.Hour)
		expiresAt = &t
	}
	plaintext, err := randomToken(mcpPATPrefix)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not create token")
		return
	}
	prefix := plaintext
	if len(prefix) > 16 {
		prefix = prefix[:16] + "…"
	}
	tok, err := h.svc.store.CreatePersonalToken(r.Context(), p.ID, name, prefix, hashSecret(plaintext), scopes, expiresAt)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not create token")
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, createPersonalTokenResponse{
		Token:     *tok,
		Plaintext: plaintext,
	})
}

func (h *Handler) handleRevokePersonalToken(w http.ResponseWriter, r *http.Request) {
	p, ok := h.requireSignedIn(w, r)
	if !ok || h.refuseWhileImpersonating(w, r) {
		return
	}
	revoked, err := h.svc.store.RevokePersonalToken(r.Context(), p.ID, r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "revoke failed")
		return
	}
	if !revoked {
		httputil.WriteErr(w, http.StatusNotFound, "token not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) handleOverview(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, ok := h.requireSignedIn(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	var (
		apps             []ConnectedApp
		tokens           []PersonalToken
		servers          []ExternalServer
		recentAuditCount int
	)
	g, _ := safe.NewErrGroup(ctx)
	g.Go("mcp.overview.apps", func(gCtx context.Context) error {
		var err error
		apps, err = h.svc.store.ListConnectedApps(gCtx, p.ID)
		return err
	})
	g.Go("mcp.overview.tokens", func(gCtx context.Context) error {
		var err error
		tokens, err = h.svc.store.ListPersonalTokens(gCtx, p.ID)
		return err
	})
	g.Go("mcp.overview.servers", func(gCtx context.Context) error {
		var err error
		servers, err = h.svc.store.ListExternalServers(gCtx, p.ID)
		return err
	})
	g.Go("mcp.overview.audit_count", func(gCtx context.Context) error {
		if counter, ok := h.svc.store.(interface {
			CountRecentAuditLogs(ctx context.Context, profileID string, limit int) (int, error)
		}); ok {
			if n, err := counter.CountRecentAuditLogs(gCtx, p.ID, 50); err == nil {
				recentAuditCount = n
			}
			return nil
		}
		if audits, err := h.svc.store.ListAuditLogs(gCtx, p.ID, 50); err == nil {
			recentAuditCount = len(audits)
		}
		return nil
	})
	if err := g.Wait(); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	supported := h.svc.memberScopes(ctx, p)
	catalog := make([]ScopeInfo, 0, len(supported))
	for _, info := range ScopeCatalog() {
		if slices.Contains(supported, info.Scope) {
			catalog = append(catalog, info)
		}
	}
	httputil.WriteJSON(w, http.StatusOK, overviewResponse{
		MCPURL:           h.apiBaseURL(r) + "/api/mcp",
		SupportedScopes:  supported,
		ScopeCatalog:     catalog,
		ConnectedApps:    apps,
		PersonalTokens:   tokens,
		ExternalServers:  servers,
		RecentAuditCount: recentAuditCount,
	})
}

func (h *Handler) handleListExternalServers(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, ok := h.requireSignedIn(w, r)
	if !ok {
		return
	}
	servers, err := h.svc.store.ListExternalServers(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, externalServersResponse{Servers: servers})
}

func (h *Handler) handleCreateExternalServer(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, ok := h.requireSignedIn(w, r)
	if !ok || h.refuseWhileImpersonating(w, r) {
		return
	}
	if !h.hubLimiter.allow("srv_create|"+p.ID, 30, time.Hour, time.Now()) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "too many server changes; try later")
		return
	}
	var body struct {
		Name         string `json:"name"`
		EndpointURL  string `json:"endpointUrl"`
		AuthType     string `json:"authType"`
		Secret       string `json:"secret"`
		AllowInCoach *bool  `json:"allowInCoach"`
	}
	if !decodeLimitedJSON(r, &body, 16*1024) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	allowCoach := true
	if body.AllowInCoach != nil {
		allowCoach = *body.AllowInCoach
	}
	srv, err := h.svc.CreateExternalServer(r.Context(), p.ID, body.Name, body.EndpointURL, body.AuthType, body.Secret, allowCoach)
	if err != nil {
		switch {
		case errors.Is(err, errInvalidServerInput):
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		case errors.Is(err, errSecretsUnavailable):
			httputil.WriteErr(w, http.StatusServiceUnavailable, "secret encryption is unavailable")
		default:
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not create server")
		}
		return
	}
	httputil.WriteJSON(w, http.StatusCreated, externalServerResponse{Server: *srv})
}

func (h *Handler) handleUpdateExternalServer(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, ok := h.requireSignedIn(w, r)
	if !ok || h.refuseWhileImpersonating(w, r) {
		return
	}
	var body struct {
		Name         *string `json:"name"`
		EndpointURL  *string `json:"endpointUrl"`
		AuthType     *string `json:"authType"`
		Secret       *string `json:"secret"`
		Enabled      *bool   `json:"enabled"`
		AllowInCoach *bool   `json:"allowInCoach"`
	}
	if !decodeLimitedJSON(r, &body, 16*1024) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	serverID := r.PathValue("id")
	if body.Name != nil {
		clean := sanitizeClientText(*body.Name, "", 80)
		if clean == "" {
			httputil.WriteErr(w, http.StatusBadRequest, "name cannot be empty")
			return
		}
		body.Name = &clean
	}
	if body.EndpointURL != nil {
		if _, err := mcp.ValidateExternalURL(r.Context(), *body.EndpointURL, h.svc.allowLoopback); err != nil {
			httputil.WriteErr(w, http.StatusBadRequest, err.Error())
			return
		}
		trimmed := strings.TrimSpace(*body.EndpointURL)
		body.EndpointURL = &trimmed
	}
	var secretEnc []byte
	var secretHint *string
	clearSecret := false
	if body.AuthType != nil || body.Secret != nil || body.EndpointURL != nil {
		existing, err := h.svc.store.GetExternalServer(r.Context(), p.ID, serverID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
			return
		}
		if existing == nil {
			httputil.WriteErr(w, http.StatusNotFound, "server not found")
			return
		}
		nextAuth := existing.AuthType
		if body.AuthType != nil {
			normalized, err := normalizeExternalAuthType(*body.AuthType)
			if err != nil {
				httputil.WriteErr(w, http.StatusBadRequest, err.Error())
				return
			}
			body.AuthType = &normalized
			nextAuth = normalized
		}
		if body.EndpointURL != nil && nextAuth != "none" && body.Secret == nil {
			oldU, oldErr := url.Parse(existing.EndpointURL)
			newU, newErr := url.Parse(*body.EndpointURL)
			if oldErr != nil || newErr != nil || !strings.EqualFold(oldU.Scheme, newU.Scheme) || !strings.EqualFold(oldU.Host, newU.Host) {
				httputil.WriteErr(w, http.StatusBadRequest, "re-enter or clear credentials when changing endpoint host")
				return
			}
		}
		if nextAuth == "none" {
			if body.Secret != nil && strings.TrimSpace(*body.Secret) != "" {
				httputil.WriteErr(w, http.StatusBadRequest, "select authType bearer or headers before setting a credential")
				return
			}
			clearSecret = true
		} else {
			secretProvided := body.Secret != nil
			trimmedSecret := ""
			if secretProvided {
				trimmedSecret = strings.TrimSpace(*body.Secret)
			}
			if existing.AuthType != nextAuth && trimmedSecret == "" {
				httputil.WriteErr(w, http.StatusBadRequest, "credential is required when switching authType to "+nextAuth)
				return
			}
			if secretProvided && trimmedSecret == "" {
				httputil.WriteErr(w, http.StatusBadRequest, "credential cannot be empty for authType "+nextAuth)
				return
			}
			if trimmedSecret != "" {
				enc, hint, err := encryptExternalSecret(p.ID, nextAuth, trimmedSecret)
				if err != nil {
					if errors.Is(err, errSecretsUnavailable) {
						httputil.WriteErr(w, http.StatusServiceUnavailable, "secret encryption is unavailable")
						return
					}
					httputil.WriteErr(w, http.StatusBadRequest, err.Error())
					return
				}
				secretEnc = enc
				secretHint = &hint
			}
		}
	}
	updated, err := h.svc.store.UpdateExternalServer(r.Context(), p.ID, serverID, body.Name, body.EndpointURL, body.AuthType, secretEnc, secretHint, clearSecret, body.Enabled, body.AllowInCoach)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "update failed")
		return
	}
	if !updated {
		httputil.WriteErr(w, http.StatusNotFound, "server not found")
		return
	}
	if body.EndpointURL != nil || body.Secret != nil || body.AuthType != nil {
		if h.hubLimiter.allow("srv_sync|"+p.ID, 60, time.Hour, time.Now()) {
			srv, _ := h.svc.SyncExternalServer(r.Context(), p.ID, serverID)
			if srv != nil {
				httputil.WriteJSON(w, http.StatusOK, externalServerResponse{Server: *srv})
				return
			}
		}
	}
	rec, err := h.svc.store.GetExternalServer(r.Context(), p.ID, serverID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "the server was saved but could not be reloaded; refresh the page")
		return
	}
	if rec == nil {
		httputil.WriteErr(w, http.StatusNotFound, "server not found")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, externalServerResponse{Server: rec.ExternalServer})
}

func (h *Handler) handleSyncExternalServer(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, ok := h.requireSignedIn(w, r)
	if !ok || h.refuseWhileImpersonating(w, r) {
		return
	}
	if !h.hubLimiter.allow("srv_sync|"+p.ID, 60, time.Hour, time.Now()) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "too many sync requests; try later")
		return
	}
	srv, err := h.svc.SyncExternalServer(r.Context(), p.ID, r.PathValue("id"))
	if errors.Is(err, errServerNotFound) {
		httputil.WriteErr(w, http.StatusNotFound, "server not found")
		return
	}
	if srv == nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "unable to reach external MCP server")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, externalServerResponse{Server: *srv})
}

func (h *Handler) handleDeleteExternalServer(w http.ResponseWriter, r *http.Request) {
	p, ok := h.requireSignedIn(w, r)
	if !ok || h.refuseWhileImpersonating(w, r) {
		return
	}
	deleted, err := h.svc.store.DeleteExternalServer(r.Context(), p.ID, r.PathValue("id"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed")
		return
	}
	if !deleted {
		httputil.WriteErr(w, http.StatusNotFound, "server not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
