package profile

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	sharedcrypto "github.com/LinearBits/linear-bits/shared/crypto"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	storageOAuthStateTTL = 10 * time.Minute
	storageHTTPTimeout   = 20 * time.Second
	maxStorageBodyBytes  = 32 * 1024
)

// storageOAuthStatePattern matches randomURLToken(32): 43 base64url characters.
var storageOAuthStatePattern = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)

type storageIntegrationStore interface {
	ListStorageIntegrations(ctx context.Context, profileID string) ([]StorageIntegrationStatus, error)
	GetStorageIntegration(ctx context.Context, profileID, provider string) (storedStorageIntegration, bool, error)
	ReplaceStorageOAuthIntegration(ctx context.Context, profileID string, integration storedStorageIntegration, activate bool) (oauthCredentialPayload, bool, error)
	RefreshStorageOAuthCredential(ctx context.Context, profileID, provider string, force bool) (storedStorageIntegration, oauthCredentialPayload, error)
	SaveActiveStorageIntegration(ctx context.Context, profileID, provider string) error
	SaveStorageOAuthState(ctx context.Context, stateHash []byte, state storageOAuthState) error
	ConsumeStorageOAuthState(ctx context.Context, stateHash []byte, provider string) (storageOAuthState, bool, error)
}

type secureStorageIntegrationDeleter interface {
	DeleteStorageIntegrationSecure(ctx context.Context, profileID, provider string) error
}

type secureStorageIntegrationReplacer interface {
	ReplaceStorageIntegrationSecure(ctx context.Context, profileID string, integration storedStorageIntegration, activate bool) error
}

// writeStorageOperationBusy answers 409 when another reconnect, refresh, or
// delete holds the provider's operation lease. That is a retryable race, not a
// server fault.
func writeStorageOperationBusy(w http.ResponseWriter, err error) bool {
	if !errors.Is(err, ErrStorageUploadConflict) && !errors.Is(err, errStorageCredentialChanged) {
		return false
	}
	httputil.WriteErr(w, http.StatusConflict, "storage connection is changing; retry")
	return true
}

func (h *Handler) storageStore(w http.ResponseWriter) (storageIntegrationStore, bool) {
	store, ok := h.repo.(storageIntegrationStore)
	if !ok {
		httputil.WriteErr(w, http.StatusNotImplemented, "storage integrations unavailable")
	}
	return store, ok
}

func (h *Handler) handleStorageOAuthStart(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedInIntegrationProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.storageStore(w)
	if !ok {
		return
	}
	provider := strings.ToLower(strings.TrimSpace(r.PathValue("provider")))
	config, available := storageOAuthConfig(provider)
	if !available {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "storage OAuth provider is not configured")
		return
	}
	var body struct {
		Activate bool `json:"activate"`
	}
	if r.ContentLength != 0 {
		if err := decodeIntegrationJSON(w, r, &body); err != nil {
			writeBodyDecodeError(w, err, "invalid JSON")
			return
		}
	}
	state, err := randomURLToken(32)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "OAuth start failed")
		return
	}
	verifier, err := randomURLToken(48)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "OAuth start failed")
		return
	}
	verifierEnc, err := sharedcrypto.EncryptSecretScoped(verifier, storageOAuthStateScope(p.ID, provider, state))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "secret encryption not configured")
		return
	}
	expiresAt := time.Now().UTC().Add(storageOAuthStateTTL)
	if err := store.SaveStorageOAuthState(r.Context(), storageStateHash(state), storageOAuthState{
		ProfileID: p.ID, Provider: provider, VerifierEnc: verifierEnc, Activate: body.Activate, ExpiresAt: expiresAt,
	}); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "OAuth start failed", "profile_id", p.ID, "provider", provider)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusCreated, storageOAuthStartResponse{
		AuthorizationURL: storageAuthorizationURL(config, state, verifier),
		ExpiresAt:        expiresAt,
	})
}

func (h *Handler) handleStorageOAuthCallback(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	store, ok := h.storageStore(w)
	if !ok {
		return
	}
	provider := strings.ToLower(strings.TrimSpace(r.PathValue("provider")))
	config, available := storageOAuthConfig(provider)
	if !available {
		h.redirectStorageOAuthResult(w, r, provider, "unavailable")
		return
	}
	stateValue := strings.TrimSpace(r.URL.Query().Get("state"))
	if len(stateValue) != 43 || !storageOAuthStatePattern.MatchString(stateValue) {
		h.redirectStorageOAuthResult(w, r, provider, "invalid_state")
		return
	}
	state, found, err := store.ConsumeStorageOAuthState(r.Context(), storageStateHash(stateValue), provider)
	if err != nil {
		slog.ErrorContext(r.Context(), "profile: consume storage OAuth state failed", "provider", provider, "error", err)
	}
	if err != nil || !found {
		h.redirectStorageOAuthResult(w, r, provider, "invalid_state")
		return
	}
	callbackProfile, authCode, _ := h.auth.ProfileFromRequest(r.Context(), r)
	if authCode != 0 || callbackProfile == nil || callbackProfile.IsAnonymous || callbackProfile.ID != state.ProfileID {
		h.redirectStorageOAuthResult(w, r, provider, "invalid_session")
		return
	}
	if imp, ok := h.auth.(interface{ IsImpersonating(context.Context) bool }); ok && imp.IsImpersonating(r.Context()) {
		h.redirectStorageOAuthResult(w, r, provider, "invalid_session")
		return
	}
	if r.URL.Query().Get("error") != "" {
		h.redirectStorageOAuthResult(w, r, provider, "denied")
		return
	}
	code := strings.TrimSpace(r.URL.Query().Get("code"))
	if code == "" || len(code) > 4096 || strings.IndexFunc(code, unicode.IsControl) >= 0 {
		h.redirectStorageOAuthResult(w, r, provider, "invalid_code")
		return
	}
	_, hadExistingIntegration, err := store.GetStorageIntegration(r.Context(), state.ProfileID, provider)
	if err != nil {
		slog.ErrorContext(r.Context(), "profile: storage OAuth callback lookup failed", "profile_id", state.ProfileID, "provider", provider, "error", err)
		h.redirectStorageOAuthResult(w, r, provider, "server_error")
		return
	}
	verifier, err := sharedcrypto.DecryptSecretScoped(state.VerifierEnc, storageOAuthStateScope(state.ProfileID, provider, stateValue))
	if err != nil {
		h.redirectStorageOAuthResult(w, r, provider, "server_error")
		return
	}
	credential, err := exchangeStorageOAuthCode(r.Context(), config, code, verifier)
	if err != nil {
		h.redirectStorageOAuthResult(w, r, provider, "exchange_failed")
		return
	}
	credentialSaved := false
	defer func() {
		if credentialSaved {
			return
		}
		cleanupCtx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		defer cancel()
		if provider == "google_drive" {
			if hadExistingIntegration {
				return
			}
			_, existingNow, lookupErr := store.GetStorageIntegration(cleanupCtx, state.ProfileID, provider)
			if lookupErr != nil || existingNow {
				return
			}
		}
		_ = revokeStorageOAuthToken(cleanupCtx, provider, credential)
	}()
	grantedScopes, err := grantedStorageScopes(credential, config.Scopes)
	if err != nil {
		h.redirectStorageOAuthResult(w, r, provider, "insufficient_scope")
		return
	}
	if err := testOAuthStorageConnection(r.Context(), provider, credential.AccessToken); err != nil {
		h.redirectStorageOAuthResult(w, r, provider, "connection_failed")
		return
	}
	encrypted, err := encryptJSONSecret(credential, storageCredentialScope(state.ProfileID, provider))
	if err != nil {
		h.redirectStorageOAuthResult(w, r, provider, "server_error")
		return
	}
	_, _, err = store.ReplaceStorageOAuthIntegration(r.Context(), state.ProfileID, storedStorageIntegration{
		Provider: provider, AuthKind: "oauth", CredentialsEnc: encrypted,
		Config: json.RawMessage(`{}`), Scopes: grantedScopes, TokenExpiresAt: &credential.ExpiresAt,
	}, state.Activate)
	if err != nil {
		slog.ErrorContext(r.Context(), "profile: storage OAuth integration save failed", "profile_id", state.ProfileID, "provider", provider, "error", err)
		h.redirectStorageOAuthResult(w, r, provider, "save_failed")
		return
	}
	credentialSaved = true
	h.redirectStorageOAuthResult(w, r, provider, "connected")
}

func sameStorageOAuthGrant(left, right oauthCredentialPayload) bool {
	if left.RefreshToken != "" || right.RefreshToken != "" {
		return left.RefreshToken != "" && left.RefreshToken == right.RefreshToken
	}
	return left.AccessToken != "" && left.AccessToken == right.AccessToken
}

func (h *Handler) redirectStorageOAuthResult(w http.ResponseWriter, r *http.Request, provider, status string) {
	appURL, validAppURL := trustedStorageOrigin(config.LoadOrigins().AppURL)
	if !validAppURL {
		httputil.WriteJSON(w, http.StatusOK, map[string]string{"provider": provider, "status": status})
		return
	}
	target, err := url.Parse(appURL)
	if err != nil || target.Scheme == "" || target.Host == "" {
		httputil.WriteJSON(w, http.StatusOK, map[string]string{"provider": provider, "status": status})
		return
	}
	// The connection lives in Learn's Profile → Integrations section.
	target.Path = strings.TrimRight(target.Path, "/") + "/profile"
	query := url.Values{}
	query.Set("storageProvider", provider)
	query.Set("storageStatus", status)
	target.RawQuery = query.Encode()
	target.Fragment = "integrations"
	http.Redirect(w, r, target.String(), http.StatusSeeOther)
}

func (h *Handler) handleS3StorageIntegration(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedInIntegrationProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.storageStore(w)
	if !ok {
		return
	}
	var body struct {
		Endpoint        string `json:"endpoint"`
		Region          string `json:"region"`
		Bucket          string `json:"bucket"`
		Prefix          string `json:"prefix"`
		AccessKeyID     string `json:"accessKeyId"`
		SecretAccessKey string `json:"secretAccessKey"`
		SessionToken    string `json:"sessionToken"`
		Activate        bool   `json:"activate"`
	}
	if err := decodeIntegrationJSON(w, r, &body); err != nil {
		writeBodyDecodeError(w, err, "invalid JSON")
		return
	}
	config, err := normalizeS3StorageConfig(s3StorageConfig{Endpoint: body.Endpoint, Region: body.Region, Bucket: body.Bucket, Prefix: body.Prefix})
	if err != nil {
		httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid S3 configuration")
		return
	}
	credential := s3CredentialPayload{AccessKeyID: strings.TrimSpace(body.AccessKeyID), SecretAccessKey: strings.TrimSpace(body.SecretAccessKey), SessionToken: strings.TrimSpace(body.SessionToken)}
	if err := validateS3Credential(credential); err != nil {
		httputil.WriteClientErr(w, err, http.StatusBadRequest, "invalid S3 credentials")
		return
	}
	if !sharedcrypto.SecretsEncryptionConfigured() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "secret encryption not configured")
		return
	}
	if err := testS3Connection(r.Context(), config, credential); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusUnprocessableEntity, s3TestProblem(err))
		return
	}
	encrypted, err := encryptJSONSecret(credential, storageCredentialScope(p.ID, "s3"))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "secret encryption not configured")
		return
	}
	publicConfig, _ := json.Marshal(config)
	replacer, secure := store.(secureStorageIntegrationReplacer)
	if !secure {
		httputil.WriteErr(w, http.StatusNotImplemented, "storage configuration unavailable")
		return
	}
	if err := replacer.ReplaceStorageIntegrationSecure(r.Context(), p.ID, storedStorageIntegration{
		Provider: "s3", AuthKind: "s3", CredentialsEnc: encrypted,
		Hint: sharedcrypto.SecretHint(credential.AccessKeyID), AccountLabel: config.Bucket,
		Config: publicConfig,
	}, body.Activate); err != nil {
		if writeStorageOperationBusy(w, err) {
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "save failed", "profile_id", p.ID, "provider", "s3")
		return
	}
	_ = h.writeProfileIntegrationsV2(w, r, p)
}

func (h *Handler) handleDeleteStorageIntegration(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedInIntegrationProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.storageStore(w)
	if !ok {
		return
	}
	provider := strings.ToLower(strings.TrimSpace(r.PathValue("provider")))
	if _, supported := StorageProviderByID(provider); !supported {
		httputil.WriteErr(w, http.StatusNotFound, "unsupported storage provider")
		return
	}
	deleter, secure := store.(secureStorageIntegrationDeleter)
	if !secure {
		httputil.WriteErr(w, http.StatusNotImplemented, "storage deletion unavailable")
		return
	}
	if err := deleter.DeleteStorageIntegrationSecure(r.Context(), p.ID, provider); err != nil {
		if errors.Is(err, ErrStorageProviderUnavailable) {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "storage authorization could not be revoked")
			return
		}
		if IsSecretsEncryptionUnavailable(err) {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "secret encryption not configured")
			return
		}
		if writeStorageOperationBusy(w, err) {
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "delete failed", "profile_id", p.ID, "provider", provider)
		return
	}
	_ = h.writeProfileIntegrationsV2(w, r, p)
}

func (h *Handler) handleStorageRuntime(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedInIntegrationProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.storageStore(w)
	if !ok {
		return
	}
	var body struct {
		Provider string `json:"provider"`
	}
	if err := decodeIntegrationJSON(w, r, &body); err != nil {
		writeBodyDecodeError(w, err, "invalid JSON")
		return
	}
	body.Provider = strings.ToLower(strings.TrimSpace(body.Provider))
	if _, supported := StorageProviderByID(body.Provider); !supported {
		httputil.WriteErr(w, http.StatusBadRequest, "unsupported storage provider")
		return
	}
	if err := store.SaveActiveStorageIntegration(r.Context(), p.ID, body.Provider); err != nil {
		if errors.Is(err, errStorageIntegrationNotConfigured) {
			httputil.WriteErr(w, http.StatusUnprocessableEntity, "storage provider is not configured")
			return
		}
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "save failed", "profile_id", p.ID, "provider", body.Provider)
		return
	}
	_ = h.writeProfileIntegrationsV2(w, r, p)
}

func (h *Handler) handleTestStorageIntegration(w http.ResponseWriter, r *http.Request) {
	p, ok := h.signedInIntegrationProfile(w, r)
	if !ok {
		return
	}
	store, ok := h.storageStore(w)
	if !ok {
		return
	}
	provider := strings.ToLower(strings.TrimSpace(r.PathValue("provider")))
	if _, supported := StorageProviderByID(provider); !supported {
		httputil.WriteErr(w, http.StatusNotFound, "unsupported storage provider")
		return
	}
	integration, configured, err := store.GetStorageIntegration(r.Context(), p.ID, provider)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed", "profile_id", p.ID, "provider", provider)
		return
	}
	if !configured {
		httputil.WriteErr(w, http.StatusNotFound, "storage provider is not configured")
		return
	}
	if provider == "s3" {
		var config s3StorageConfig
		var credential s3CredentialPayload
		if json.Unmarshal(integration.Config, &config) != nil || decryptJSONSecret(integration.CredentialsEnc, storageCredentialScope(p.ID, provider), &credential) != nil {
			httputil.WriteErr(w, http.StatusInternalServerError, "stored storage configuration invalid")
			return
		}
		normalizedConfig, normErr := normalizeS3StorageConfig(config)
		if normErr != nil || validateS3Credential(credential) != nil {
			httputil.WriteErr(w, http.StatusInternalServerError, "stored storage configuration invalid")
			return
		}
		if err := testS3Connection(r.Context(), normalizedConfig, credential); err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusUnprocessableEntity, s3TestProblem(err))
			return
		}
	} else {
		_, available := storageOAuthConfig(provider)
		if !available {
			httputil.WriteErr(w, http.StatusServiceUnavailable, "storage OAuth provider is not configured")
			return
		}
		var credential oauthCredentialPayload
		if err := decryptJSONSecret(integration.CredentialsEnc, storageCredentialScope(p.ID, provider), &credential); err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "stored storage credential invalid")
			return
		}
		if credential.ExpiresAt.IsZero() && integration.TokenExpiresAt != nil {
			credential.ExpiresAt = integration.TokenExpiresAt.UTC()
		}
		if !credential.ExpiresAt.IsZero() && credential.ExpiresAt.Before(time.Now().UTC().Add(time.Minute)) {
			_, credential, err = store.RefreshStorageOAuthCredential(r.Context(), p.ID, provider, false)
			if err != nil {
				switch {
				case errors.Is(err, context.DeadlineExceeded), errors.Is(err, context.Canceled):
					httputil.WriteErr(w, http.StatusGatewayTimeout, "storage provider timed out")
				case errors.Is(err, ErrStorageAuthorizationRequired):
					httputil.WriteErr(w, http.StatusUnprocessableEntity, "storage authorization must be reconnected")
				case errors.Is(err, ErrStorageProviderUnavailable):
					httputil.WriteErr(w, http.StatusServiceUnavailable, "storage OAuth provider is unavailable")
				default:
					if writeStorageOperationBusy(w, err) {
						return
					}
					httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "refresh failed", "profile_id", p.ID, "provider", provider)
				}
				return
			}
		}
		if err := testOAuthStorageConnection(r.Context(), provider, credential.AccessToken); err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusUnprocessableEntity, "storage connection test failed", "provider", provider)
			return
		}
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, storageTestResponse{OK: true, Provider: provider, TestedAt: time.Now().UTC()})
}

type storageOAuthStartResponse struct {
	AuthorizationURL string    `json:"authorizationUrl"`
	ExpiresAt        time.Time `json:"expiresAt"`
}

type storageTestResponse struct {
	OK       bool      `json:"ok"`
	Provider string    `json:"provider"`
	TestedAt time.Time `json:"testedAt"`
}
