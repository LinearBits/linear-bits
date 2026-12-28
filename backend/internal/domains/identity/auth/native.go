package auth

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const nativeClientID = "linearbits-mobile"
const nativeRedirectURI = "com.linearbits.learn:/auth/callback"
const nativeExchangeTTL = 2 * time.Minute

var nativeStatePattern = regexp.MustCompile(`^[A-Za-z0-9_-]{43,128}$`)
var nativeVerifierPattern = regexp.MustCompile(`^[A-Za-z0-9._~-]{43,128}$`)
var nativeSchemePattern = regexp.MustCompile(`^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$`)

func configuredNativeRedirectURI() string {
	scheme := config.String("NATIVE_AUTH_SCHEME")
	if scheme == "" {
		return nativeRedirectURI
	}
	if len(scheme) > 100 || !nativeSchemePattern.MatchString(scheme) {
		return ""
	}
	return scheme + ":/auth/callback"
}

type nativeOAuthStore interface {
	SaveNativeOAuthCode(context.Context, []byte, NativeOAuthCode) error
	ConsumeNativeOAuthCode(context.Context, []byte, []byte, string) (NativeOAuthCode, bool, error)
}

func (s *Handler) nativeAuthEnabled() bool {
	_, ok := s.profiles.(nativeOAuthStore)
	return s.SessionsEnabled() && ok && configuredNativeRedirectURI() != ""
}

func (s *Handler) ensureNativeAuthLimiters() {
	s.limiterMu.Lock()
	defer s.limiterMu.Unlock()
	if s.nativeStartLimit == nil {
		s.nativeStartLimit = newKeyedLimiter(PerReplicaLimit(30), 15*time.Minute)
	}
	if s.nativeExchangeLimit == nil {
		s.nativeExchangeLimit = newKeyedLimiter(PerReplicaLimit(60), 15*time.Minute)
	}
}

func parseNativeOAuthRequest(r *http.Request) (*NativeOAuthRequest, error) {
	query := r.URL.Query()
	keys := []string{"client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "state"}
	present := false
	for _, key := range keys {
		if _, exists := query[key]; exists {
			present = true
		}
	}
	if !present {
		return nil, nil
	}
	for _, key := range keys {
		if len(query[key]) != 1 {
			return nil, fmt.Errorf("invalid native sign-in request")
		}
	}
	redirectURI := configuredNativeRedirectURI()
	if redirectURI == "" || query.Get("client_id") != nativeClientID || query.Get("redirect_uri") != redirectURI ||
		query.Get("response_type") != "code" || query.Get("code_challenge_method") != "S256" ||
		!nativeStatePattern.MatchString(query.Get("state")) ||
		query.Get("return_to") != "" || query.Get("return_origin") != "" {
		return nil, fmt.Errorf("invalid native sign-in request")
	}
	rawChallenge := query.Get("code_challenge")
	challenge, err := base64.RawURLEncoding.DecodeString(rawChallenge)
	if err != nil || len(challenge) != 32 || base64.RawURLEncoding.EncodeToString(challenge) != rawChallenge {
		return nil, fmt.Errorf("invalid native PKCE challenge")
	}
	return &NativeOAuthRequest{
		ClientID: nativeClientID, State: query.Get("state"), CodeChallenge: challenge,
	}, nil
}

func (s *Handler) nativeOAuthStart(w http.ResponseWriter, r *http.Request) (*NativeOAuthRequest, bool) {
	request, err := parseNativeOAuthRequest(r)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, err.Error())
		return nil, false
	}
	if request == nil {
		return nil, true
	}
	if !s.nativeAuthEnabled() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "native sign-in unavailable")
		return nil, false
	}
	s.ensureNativeAuthLimiters()
	if !s.nativeStartLimit.allow(clientIP(r)) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "rate limit exceeded")
		return nil, false
	}
	return request, true
}

func oauthLinkProfileID(state OAuthState) string {
	if state.Native != nil {
		return ""
	}
	return state.ProfileID
}

func (s *Handler) redirectOAuthResult(w http.ResponseWriter, r *http.Request, state OAuthState, authError string) {
	if state.Native != nil {
		redirectNativeResult(w, r, configuredNativeRedirectURI(), state.Native.State, "", authError)
		return
	}
	s.redirectAuthResult(w, r, state.ReturnOrigin, state.ReturnTo, authError)
}

func redirectNativeResult(w http.ResponseWriter, r *http.Request, redirectURI, state, code, authError string) {
	query := url.Values{"state": {state}}
	if authError != "" {
		query.Set("error", authError)
	} else {
		query.Set("code", code)
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	http.Redirect(w, r, redirectURI+"?"+query.Encode(), http.StatusSeeOther)
}

func (s *Handler) completeNativeOAuth(w http.ResponseWriter, r *http.Request, request *NativeOAuthRequest, p *identitykit.Profile, provider string, created bool) error {
	store, ok := s.profiles.(nativeOAuthStore)
	redirectURI := configuredNativeRedirectURI()
	if redirectURI == "" || !ok || request == nil || request.ClientID != nativeClientID || !nativeStatePattern.MatchString(request.State) || len(request.CodeChallenge) != 32 {
		return errors.New("native sign-in unavailable")
	}
	epoch, err := s.profiles.SessionEpoch(r.Context(), p.ID)
	if err != nil {
		return err
	}
	code, err := randomURLToken(32)
	if err != nil {
		return err
	}
	if err := store.SaveNativeOAuthCode(r.Context(), hashAuthToken(code), NativeOAuthCode{
		ProfileID: p.ID, ClientID: nativeClientID, CodeChallenge: request.CodeChallenge,
		SessionEpoch: epoch, SignInMethod: provider, AccountCreated: created, ExpiresAt: time.Now().UTC().Add(nativeExchangeTTL),
	}); err != nil {
		return err
	}
	redirectNativeResult(w, r, redirectURI, request.State, code, "")
	return nil
}

func (s *Handler) handleNativeOAuthExchange(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if !s.nativeAuthEnabled() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "native sign-in unavailable")
		return
	}
	if s.refuseIfImpersonating(w, r) {
		return
	}
	s.ensureNativeAuthLimiters()
	if !s.nativeExchangeLimit.allow(clientIP(r)) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "rate limit exceeded")
		return
	}
	if strings.TrimSpace(strings.Split(r.Header.Get("Content-Type"), ";")[0]) != "application/json" {
		httputil.WriteErr(w, http.StatusUnsupportedMediaType, "application/json required")
		return
	}
	var body struct {
		ClientID     string `json:"client_id"`
		RedirectURI  string `json:"redirect_uri"`
		GrantType    string `json:"grant_type"`
		Code         string `json:"code"`
		CodeVerifier string `json:"code_verifier"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 8192)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&body); err != nil || body.ClientID != nativeClientID || body.RedirectURI != configuredNativeRedirectURI() ||
		body.GrantType != "authorization_code" || !oauthStatePattern.MatchString(body.Code) || !nativeVerifierPattern.MatchString(body.CodeVerifier) {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid native sign-in request")
		return
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid native sign-in request")
		return
	}
	store := s.profiles.(nativeOAuthStore)
	code, found, err := store.ConsumeNativeOAuthCode(r.Context(), hashAuthToken(body.Code), hashAuthToken(body.CodeVerifier), body.ClientID)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "native sign-in failed")
		return
	}
	if !found {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid or expired sign-in code")
		return
	}
	p, err := s.issueSessionWithProfile(r.Context(), code.ProfileID, code.SignInMethod, &code.SessionEpoch)
	if err != nil {
		if errors.Is(err, errAccountSuspended) || errors.Is(err, errSessionRevoked) {
			httputil.WriteErr(w, http.StatusBadRequest, "invalid or expired sign-in code")
		} else {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "native sign-in failed")
		}
		return
	}
	session := identitykit.GuestSession{ProfileID: code.ProfileID, Profile: *p, AccountCreated: code.AccountCreated}
	httputil.WriteJSON(w, http.StatusOK, session)
}
