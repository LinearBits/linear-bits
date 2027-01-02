package mcp

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/shared/clientip"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

func pkceMatches(verifier, challenge string) bool {
	if !pkceRe.MatchString(verifier) {
		return false
	}
	sum := sha256.Sum256([]byte(verifier))
	got := base64.RawURLEncoding.EncodeToString(sum[:])
	return subtle.ConstantTimeCompare([]byte(got), []byte(challenge)) == 1
}

func (h *Handler) handleOAuthToken(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	now := time.Now()
	if !h.oauthLimiter.allow("token_ip|"+clientip.LimitKey(r), 240, time.Minute, now) {
		writeOAuthError(w, http.StatusTooManyRequests, "invalid_request", "too many token requests; try later")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16*1024)
	if err := r.ParseForm(); err != nil {
		writeOAuthError(w, http.StatusBadRequest, "invalid_request", "send a form-encoded body")
		return
	}
	if targets := r.PostForm["resource"]; len(targets) != 0 && (len(targets) != 1 || !matchesMCPResource(targets[0], h.apiBaseURL(r))) {
		writeOAuthError(w, http.StatusBadRequest, "invalid_target", "use the advertised MCP resource")
		return
	}
	clientID, clientSecret, credConflict := extractClientCredentials(r)
	if credConflict || strings.TrimSpace(clientID) == "" || !utf8.ValidString(clientID) || strings.ContainsRune(clientID, 0) {
		writeOAuthError(w, http.StatusUnauthorized, "invalid_client", "invalid or missing client credentials")
		return
	}
	if !h.oauthLimiter.allow("token|"+clientRateKey(r, clientID), 60, time.Minute, now) {
		writeOAuthError(w, http.StatusTooManyRequests, "invalid_request", "too many token requests for this client; try later")
		return
	}
	client, err := h.svc.resolveExistingOAuthClient(ctx, clientID)
	if err != nil && !errors.Is(err, errInvalidCIMD) {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "client verification temporarily unavailable")
		return
	}
	if err != nil {
		writeOAuthError(w, http.StatusUnauthorized, "invalid_client", "unable to verify client")
		return
	}
	if client == nil {
		writeOAuthError(w, http.StatusUnauthorized, "invalid_client", "unknown client")
		return
	}
	confidential := isConfidentialAuthMethod(client.TokenEndpointAuthMethod)
	if confidential {
		if clientSecret == "" || client.ClientSecretHash == "" || subtle.ConstantTimeCompare([]byte(hashSecret(clientSecret)), []byte(client.ClientSecretHash)) != 1 {
			w.Header().Set("WWW-Authenticate", `Basic realm="LinearBits OAuth"`)
			writeOAuthError(w, http.StatusUnauthorized, "invalid_client", "invalid client secret")
			return
		}
	}
	switch r.PostForm.Get("grant_type") {
	case "authorization_code":
		gotClient, profileID, redirectURI, challenge, scope, found, err := h.svc.store.TakeOAuthCode(ctx, hashSecret(r.PostForm.Get("code")))
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token failed")
			return
		}
		pkceOK := false
		if challenge != "" {
			pkceOK = pkceMatches(r.PostForm.Get("code_verifier"), challenge)
		} else {
			pkceOK = confidential
		}
		if !found || gotClient != clientID || redirectURI != r.PostForm.Get("redirect_uri") || !pkceOK {
			writeOAuthError(w, http.StatusBadRequest, "invalid_grant", "the authorization code is unknown, used, expired, or does not match redirect_uri/code_verifier; restart authorization in your assistant")
			return
		}
		if h.profiles == nil {
			writeOAuthError(w, http.StatusBadRequest, "invalid_grant", "account unavailable")
			return
		}
		member, err := h.profiles.ProfileByID(ctx, profileID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "account verification temporarily unavailable")
			return
		}
		if member == nil || member.IsAnonymous || member.AccountStatus == "suspended" {
			writeOAuthError(w, http.StatusBadRequest, "invalid_grant", "account is inactive or suspended")
			return
		}
		access, err := randomToken(mcpTokenPrefix)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token failed")
			return
		}
		refresh, err := randomToken("lbr_")
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token failed")
			return
		}
		if err := h.svc.store.IssueOAuthTokens(ctx, clientID, profileID, scope, hashSecret(access), hashSecret(refresh), now.Add(accessTokenTTL), now.Add(refreshTokenTTL)); err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token failed")
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		httputil.WriteJSON(w, http.StatusOK, issuedTokens{
			AccessToken:  access,
			TokenType:    "Bearer",
			ExpiresIn:    int(accessTokenTTL.Seconds()),
			RefreshToken: refresh,
			Scope:        scope,
		})
	case "refresh_token":
		if h.profiles == nil {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "token service unavailable")
			return
		}
		refreshHash := hashSecret(r.PostForm.Get("refresh_token"))
		// Check account status BEFORE rotating so transient profile-lookup failures
		// return 503 without consuming the client's refresh token.
		ownerID, _, ownerFound, err := h.svc.store.LookupRefreshToken(ctx, refreshHash, clientID)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token failed")
			return
		}
		if ownerFound {
			member, err := h.profiles.ProfileByID(ctx, ownerID)
			if err != nil {
				httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "account verification temporarily unavailable")
				return
			}
			if member == nil || member.IsAnonymous || member.AccountStatus == "suspended" {
				if _, revokeErr := h.svc.store.RevokeConnectedApp(ctx, ownerID, clientID); revokeErr != nil {
					httputil.LogAndWriteErrForRequest(w, r, revokeErr, http.StatusInternalServerError, "token revocation failed")
					return
				}
				writeOAuthError(w, http.StatusBadRequest, "invalid_grant", "account is inactive or suspended")
				return
			}
		}
		access, err := randomToken(mcpTokenPrefix)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token failed")
			return
		}
		refresh, err := randomToken("lbr_")
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token failed")
			return
		}
		_, scope, rotated, _, err := h.svc.store.RotateRefreshToken(ctx, refreshHash, clientID, hashSecret(access), hashSecret(refresh), now.Add(accessTokenTTL), now.Add(refreshTokenTTL))
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "token failed")
			return
		}
		if !rotated {
			writeOAuthError(w, http.StatusBadRequest, "invalid_grant", "the refresh token is unknown, used, expired, or revoked; reconnect LinearBits in your assistant settings")
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		httputil.WriteJSON(w, http.StatusOK, issuedTokens{
			AccessToken:  access,
			TokenType:    "Bearer",
			ExpiresIn:    int(accessTokenTTL.Seconds()),
			RefreshToken: refresh,
			Scope:        scope,
		})
	default:
		writeOAuthError(w, http.StatusBadRequest, "unsupported_grant_type", "use authorization_code or refresh_token")
	}
}

func (h *Handler) handleOAuthRevoke(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	now := time.Now()
	if !h.oauthLimiter.allow("revoke_ip|"+clientip.LimitKey(r), 240, time.Minute, now) {
		writeOAuthError(w, http.StatusTooManyRequests, "invalid_request", "too many revocation requests; try later")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 16*1024)
	if r.ParseForm() != nil {
		w.WriteHeader(http.StatusOK)
		return
	}
	clientID, clientSecret, credConflict := extractClientCredentials(r)
	if credConflict || (clientID != "" && (!utf8.ValidString(clientID) || strings.ContainsRune(clientID, 0))) {
		writeOAuthError(w, http.StatusUnauthorized, "invalid_client", "invalid client credentials")
		return
	}
	if !h.oauthLimiter.allow("revoke|"+clientRateKey(r, clientID), 60, time.Minute, now) {
		writeOAuthError(w, http.StatusTooManyRequests, "invalid_request", "too many revocation requests; try later")
		return
	}
	if clientID != "" {
		client, err := h.svc.resolveExistingOAuthClient(ctx, clientID)
		if err != nil && !errors.Is(err, errInvalidCIMD) {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "client verification temporarily unavailable")
			return
		}
		if err != nil || client == nil {
			w.WriteHeader(http.StatusOK)
			return
		}
		if isConfidentialAuthMethod(client.TokenEndpointAuthMethod) {
			if clientSecret == "" || client.ClientSecretHash == "" || subtle.ConstantTimeCompare([]byte(hashSecret(clientSecret)), []byte(client.ClientSecretHash)) != 1 {
				w.Header().Set("WWW-Authenticate", `Basic realm="LinearBits OAuth"`)
				writeOAuthError(w, http.StatusUnauthorized, "invalid_client", "invalid client secret")
				return
			}
		}
	}
	token := strings.TrimSpace(r.PostForm.Get("token"))
	if token == "" {
		w.WriteHeader(http.StatusOK)
		return
	}
	if err := h.svc.revokeToken(ctx, token, clientID); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "the token was not revoked; try again")
		return
	}
	w.WriteHeader(http.StatusOK)
}

// revokeToken revokes the app behind an access or refresh token. A token that
// is unknown, or not the caller's to revoke, is no error (RFC 7009). Without
// client authentication only a public client's tokens can be revoked.
func (s *Service) revokeToken(ctx context.Context, token, clientID string) error {
	tokHash := hashSecret(token)
	grant, err := s.store.LookupAccessToken(ctx, tokHash)
	if err != nil {
		return err
	}
	if grant != nil {
		if clientID != "" && grant.ClientID != clientID {
			return nil
		}
		if clientID == "" {
			if public, err := s.ownedByPublicClient(ctx, grant.ClientID); err != nil || !public {
				return err
			}
		}
		_, err := s.store.RevokeConnectedApp(ctx, grant.ProfileID, grant.ClientID)
		return err
	}
	if clientID != "" {
		return s.store.RevokeByRefresh(ctx, tokHash, clientID)
	}
	_, owner, found, err := s.store.LookupRefreshToken(ctx, tokHash, "")
	if err != nil || !found {
		return err
	}
	if public, err := s.ownedByPublicClient(ctx, owner); err != nil || !public {
		return err
	}
	return s.store.RevokeByRefresh(ctx, tokHash, owner)
}

// ownedByPublicClient is false, without an error, for a client whose metadata
// document cannot be verified.
func (s *Service) ownedByPublicClient(ctx context.Context, clientID string) (bool, error) {
	client, err := s.resolveExistingOAuthClient(ctx, clientID)
	if errors.Is(err, errInvalidCIMD) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return client == nil || !isConfidentialAuthMethod(client.TokenEndpointAuthMethod), nil
}

func (h *Handler) handleListConnectedApps(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, ok := h.requireSignedIn(w, r)
	if !ok {
		return
	}
	apps, err := h.svc.store.ListConnectedApps(r.Context(), p.ID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, connectedAppsResponse{
		Apps:   apps,
		MCPURL: h.apiBaseURL(r) + "/api/mcp",
	})
}

func (h *Handler) handleRevokeConnectedApp(w http.ResponseWriter, r *http.Request) {
	p, ok := h.requireSignedIn(w, r)
	if !ok || h.refuseWhileImpersonating(w, r) {
		return
	}
	clientID := strings.TrimSpace(r.PathValue("id"))
	if clientID == "" {
		clientID = parseURLParam(r.URL.RawQuery, "client_id")
	}
	if clientID == "" {
		clientID = parseURLParam(r.URL.RawQuery, "clientId")
	}
	if clientID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "client_id is required")
		return
	}
	if !utf8.ValidString(clientID) || strings.ContainsRune(clientID, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid client_id")
		return
	}
	revoked, err := h.svc.store.RevokeConnectedApp(r.Context(), p.ID, clientID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "revoke failed")
		return
	}
	if !revoked {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
