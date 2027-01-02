package auth

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/httputil"
)

const (
	siweChallengeTTL  = 10 * time.Minute
	walletBindingKey  = "auth_wallet_binding"
	maxSIWEMessageLen = 4000
	siweAccountSuffix = " wants you to sign in with your Ethereum account:"
)

func (s *Handler) siweLimiters() (*keyedLimiter, *keyedLimiter) {
	s.siweLimitOnce.Do(func() {
		s.limiterMu.Lock()
		defer s.limiterMu.Unlock()
		if s.siweNonceLimit == nil {
			s.siweNonceLimit = newKeyedLimiter(PerReplicaLimit(10), time.Hour)
		}
		if s.siweVerifyLimit == nil {
			s.siweVerifyLimit = newKeyedLimiter(PerReplicaLimit(30), time.Hour)
		}
	})
	return s.siweNonceLimit, s.siweVerifyLimit
}

// walletEnabled gates SIWE behind an explicit opt-in, since it adds a new auth
// surface. It also requires a configured app origin to bind the SIWE domain to.
func (s *Handler) walletEnabled() bool {
	if _, ok := s.authProviderStore(); !ok {
		return false
	}
	if _, ok := s.siweExpectedDomain(); !ok {
		return false
	}
	return s.SessionsEnabled() && config.Enabled("WALLET_AUTH_ENABLED")
}

// siweExpectedDomain is the host the SIWE message must name — derived server-side
// from the app origin, never from a request parameter.
func (s *Handler) siweExpectedDomain() (string, bool) {
	origin, ok := allowedReturnOrigin(s.origins, "")
	if !ok {
		return "", false
	}
	parsed, err := url.Parse(origin)
	if err != nil || parsed.Host == "" {
		return "", false
	}
	return parsed.Host, true
}

func randomHex(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func (s *Handler) handleWalletNonce(w http.ResponseWriter, r *http.Request) {
	if !s.walletEnabled() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "wallet sign-in unavailable")
		return
	}
	if s.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "sign-in unavailable while impersonating")
		return
	}
	nonceLimit, _ := s.siweLimiters()
	if !nonceLimit.allow(clientIP(r)) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "sign-in temporarily unavailable")
		return
	}
	domain, ok := s.siweExpectedDomain()
	if !ok {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "wallet sign-in unavailable")
		return
	}
	binding := s.sessionString(r.Context(), walletBindingKey)
	if binding == "" {
		var err error
		binding, err = randomURLToken(32)
		if err != nil {
			httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "sign-in unavailable")
			return
		}
		s.sessions.Put(r.Context(), walletBindingKey, binding)
	}
	// SIWE nonce charset is [a-zA-Z0-9]; hex satisfies it (base64url would not).
	nonce, err := randomHex(16)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "sign-in unavailable")
		return
	}
	store, _ := s.authProviderStore()
	if err := store.ReserveSIWEChallenge(
		r.Context(), s.currentAuthenticatedProfileID(r),
		hashAuthToken(nonce), hashAuthToken(binding), domain, time.Now().UTC().Add(siweChallengeTTL),
	); err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "sign-in unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, walletNonceResponse{
		Nonce:     nonce,
		Domain:    domain,
		ExpiresIn: int(siweChallengeTTL.Seconds()),
	})
}

type walletNonceResponse struct {
	Nonce     string `json:"nonce"`
	Domain    string `json:"domain"`
	ExpiresIn int    `json:"expires_in"`
}

func (s *Handler) handleWalletVerify(w http.ResponseWriter, r *http.Request) {
	if !s.walletEnabled() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "wallet sign-in unavailable")
		return
	}
	if s.IsImpersonating(r.Context()) {
		httputil.WriteErr(w, http.StatusForbidden, "sign-in unavailable while impersonating")
		return
	}
	_, verifyLimit := s.siweLimiters()
	if !verifyLimit.allow(clientIP(r)) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "sign-in temporarily unavailable")
		return
	}
	var body struct {
		Message   string `json:"message"`
		Signature string `json:"signature"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	if len(body.Message) == 0 || len(body.Message) > maxSIWEMessageLen {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid message")
		return
	}
	sig, err := hex.DecodeString(strings.TrimPrefix(strings.TrimSpace(body.Signature), "0x"))
	if err != nil || len(sig) != 65 {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid signature")
		return
	}
	fields, err := parseSIWE(body.Message)
	if err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid SIWE message")
		return
	}
	if fields.ExpiresAt != nil && time.Now().UTC().After(*fields.ExpiresAt) {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign-in request expired")
		return
	}
	if fields.NotBefore != nil && time.Now().UTC().Before(*fields.NotBefore) {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign-in request not yet valid")
		return
	}
	binding := s.sessionString(r.Context(), walletBindingKey)
	if binding == "" {
		httputil.WriteErr(w, http.StatusUnauthorized, "invalid or expired sign-in")
		return
	}

	// Recover the signer and require it to match the address the message claims.
	recovered, err := recoverEthAddress(body.Message, sig)
	if err != nil {
		httputil.WriteErr(w, http.StatusUnauthorized, "signature did not verify")
		return
	}
	if recovered != fields.Address {
		httputil.WriteErr(w, http.StatusUnauthorized, "signature address mismatch")
		return
	}

	store, _ := s.authProviderStore()
	domain, challengeProfileID, ok, err := store.ConsumeSIWEChallenge(r.Context(), hashAuthToken(fields.Nonce), hashAuthToken(binding))
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "sign-in unavailable")
		return
	}
	if !ok {
		httputil.WriteErr(w, http.StatusUnauthorized, "invalid or expired sign-in")
		return
	}
	// The signed message must name the exact domain we issued the nonce for.
	if fields.Domain != domain {
		httputil.WriteErr(w, http.StatusUnauthorized, "sign-in domain mismatch")
		return
	}

	currentProfileID := s.currentAuthenticatedProfileID(r)
	if currentProfileID != challengeProfileID {
		s.sessions.Remove(r.Context(), walletBindingKey)
		httputil.WriteErr(w, http.StatusUnauthorized, "invalid or expired sign-in")
		return
	}
	p, created, err := store.AuthenticateExternalIdentity(s.signupContext(r), ExternalIdentity{
		Provider: "wallet", Subject: recovered, DisplayName: shortWalletName(recovered),
		Claims: map[string]any{"chain_id": fields.ChainID},
	}, currentProfileID)
	if errors.Is(err, identitykit.ErrSignupsPaused) {
		writeSignupsPaused(w)
		return
	}
	if errors.Is(err, ErrAccountLinkRequired) {
		httputil.WriteErr(w, http.StatusConflict, "account_link_required")
		return
	}
	if errors.Is(err, ErrIdentityConflict) {
		httputil.WriteErr(w, http.StatusConflict, "identity already linked")
		return
	}
	if err != nil || p == nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "could not complete sign-in")
		return
	}
	s.announceCreatedAccount(r.Context(), p, created)
	if p.IsSuspended() {
		httputil.WriteErr(w, http.StatusUnauthorized, "could not sign in")
		return
	}
	s.sessions.Remove(r.Context(), walletBindingKey)
	s.provisionApplyInbox(r.Context(), p)
	refreshed, err := s.issueSessionWithProfile(r.Context(), p.ID, erpcontract.SignInWallet, nil)
	if err != nil {
		s.writeSessionsUnavailable(w)
		return
	}
	p = refreshed
	s.welcomeCreatedAccount(r.Context(), p, created)
	httputil.WriteJSON(w, http.StatusOK, identitykit.GuestSession{ProfileID: p.ID, Profile: *p, AccountCreated: created})
}

func shortWalletName(addr string) string {
	if len(addr) < 12 {
		return "Wallet"
	}
	return "Wallet " + addr[:6] + "…" + addr[len(addr)-4:]
}

// siweFields is the subset of an EIP-4361 message we validate.
type siweFields struct {
	Domain    string
	Address   string
	Nonce     string
	ChainID   string
	ExpiresAt *time.Time
	NotBefore *time.Time
}

// parseSIWE extracts the fields we check from an EIP-4361 message. It tolerates
// the optional statement/resource lines by scanning labelled fields by prefix.
func parseSIWE(message string) (siweFields, error) {
	lines := strings.Split(message, "\n")
	if len(lines) < 2 {
		return siweFields{}, errors.New("too few lines")
	}
	var f siweFields
	if !strings.HasSuffix(lines[0], siweAccountSuffix) {
		return siweFields{}, errors.New("bad preamble")
	}
	f.Domain = strings.TrimSuffix(lines[0], siweAccountSuffix)
	if f.Domain == "" {
		return siweFields{}, errors.New("empty domain")
	}
	addr, ok := normalizeEthAddress(lines[1])
	if !ok {
		return siweFields{}, errors.New("bad address line")
	}
	f.Address = addr

	for _, line := range lines[2:] {
		switch {
		case strings.HasPrefix(line, "Nonce: "):
			f.Nonce = strings.TrimSpace(strings.TrimPrefix(line, "Nonce: "))
		case strings.HasPrefix(line, "Chain ID: "):
			cid := strings.TrimSpace(strings.TrimPrefix(line, "Chain ID: "))
			if cid == "" || len(cid) > 32 || strings.IndexFunc(cid, func(r rune) bool { return r < '0' || r > '9' }) >= 0 {
				return siweFields{}, errors.New("bad chain id")
			}
			f.ChainID = cid
		case strings.HasPrefix(line, "Expiration Time: "):
			// An unparseable expiry must not read as "never expires".
			t, err := time.Parse(time.RFC3339Nano, strings.TrimSpace(strings.TrimPrefix(line, "Expiration Time: ")))
			if err != nil {
				return siweFields{}, errors.New("bad expiration time")
			}
			u := t.UTC()
			f.ExpiresAt = &u
		case strings.HasPrefix(line, "Not Before: "):
			t, err := time.Parse(time.RFC3339Nano, strings.TrimSpace(strings.TrimPrefix(line, "Not Before: ")))
			if err != nil {
				return siweFields{}, errors.New("bad not-before time")
			}
			u := t.UTC()
			f.NotBefore = &u
		}
	}
	if !siweNonceValid(f.Nonce) {
		return siweFields{}, errors.New("bad nonce")
	}
	return f, nil
}

// siweNonceValid enforces the EIP-4361 nonce charset [a-zA-Z0-9], min length 8.
func siweNonceValid(nonce string) bool {
	if len(nonce) < 8 || len(nonce) > 128 {
		return false
	}
	for _, r := range nonce {
		if !(r >= '0' && r <= '9' || r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z') {
			return false
		}
	}
	return true
}
