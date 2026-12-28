// Package serviceauth provides short-lived HMAC-SHA256 signed service-to-service
// JWTs and user identity propagation for standalone Learn, ERP, and Jobs backends.
package serviceauth

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
)

// Header names used on internal service-to-service calls.
const (
	AuthorizationHeader = "Authorization"
	ScopeHeader         = "X-Linear-Scope"
	BearerPrefix        = "Bearer "
)

// DefaultMaxTokenTTL bounds the maximum allowed lifetime of a verified service JWT.
const DefaultMaxTokenTTL = 10 * time.Minute

var (
	// ErrInvalidToken indicates a malformed, unsigned, or bad-signature token.
	ErrInvalidToken = errors.New("serviceauth: invalid service token")
	// ErrExpiredToken indicates the token exp claim is in the past.
	ErrExpiredToken = errors.New("serviceauth: token expired")
	// ErrAudienceMismatch indicates the token aud does not match this service.
	ErrAudienceMismatch = errors.New("serviceauth: token audience mismatch")
	// ErrIssuerMismatch indicates the token iss is not trusted.
	ErrIssuerMismatch = errors.New("serviceauth: token issuer mismatch")
	// ErrScopeMismatch indicates the token scope is missing or conflicts with X-Linear-Scope.
	ErrScopeMismatch = errors.New("serviceauth: token scope mismatch")
)

// IdentityClaims carries authenticated caller and service scope identity
// across HTTP calls between Core Platform, Learn, ERP, and Jobs.
type IdentityClaims struct {
	Issuer         string   `json:"iss"`
	Audience       string   `json:"aud"`
	Subject        string   `json:"sub"`
	Scope          string   `json:"scope"`
	ActorProfileID string   `json:"actor_profile_id,omitempty"`
	Email          string   `json:"email,omitempty"`
	EmailVerified  bool     `json:"email_verified,omitempty"`
	Roles          []string `json:"roles,omitempty"`
	TenantID       string   `json:"tenant_id,omitempty"`
	CompanyID      string   `json:"company_id,omitempty"`
	IssuedAt       int64    `json:"iat"`
	ExpiresAt      int64    `json:"exp"`
}

// Signer signs short-lived HS256 service tokens.
type Signer struct {
	secret []byte
	issuer string
	ttl    time.Duration
	now    func() time.Time
}

// NewSigner returns a Signer with a minimum TTL default of 2 minutes.
func NewSigner(secret, issuer string, ttl time.Duration) (*Signer, error) {
	if len(secret) < 16 {
		return nil, errors.New("serviceauth: signing secret must be at least 16 bytes")
	}
	if strings.TrimSpace(issuer) == "" {
		return nil, errors.New("serviceauth: issuer is required")
	}
	if ttl <= 0 {
		ttl = 2 * time.Minute
	}
	return &Signer{
		secret: []byte(secret),
		issuer: strings.TrimSpace(issuer),
		ttl:    ttl,
		now:    time.Now,
	}, nil
}

// Sign encodes and signs claims as an HS256 JWT.
func (s *Signer) Sign(claims IdentityClaims) (string, error) {
	now := s.now().UTC()
	claims.Issuer = s.issuer
	if claims.Subject == "" {
		claims.Subject = s.issuer
	}
	if claims.IssuedAt == 0 {
		claims.IssuedAt = now.Unix()
	}
	if claims.ExpiresAt == 0 {
		claims.ExpiresAt = now.Add(s.ttl).Unix()
	}
	header := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"HS256","typ":"JWT"}`))
	payloadRaw, err := json.Marshal(claims)
	if err != nil {
		return "", fmt.Errorf("serviceauth: marshal claims: %w", err)
	}
	payload := base64.RawURLEncoding.EncodeToString(payloadRaw)
	unsigned := header + "." + payload
	sig := computeHS256(unsigned, s.secret)
	return unsigned + "." + base64.RawURLEncoding.EncodeToString(sig), nil
}

// Verifier validates HS256 service tokens.
type Verifier struct {
	secret         []byte
	audience       string
	trustedIssuers map[string]struct{}
	issuerScopes   map[string]map[string]struct{}
	clockSkew      time.Duration
	maxTTL         time.Duration
	now            func() time.Time
}

// NewVerifier returns a Verifier enforcing signature, issued-at, expiry,
// max-TTL, audience, and trusted issuer checks. At least one trusted issuer is
// required so misconfigured verifiers fail closed.
func NewVerifier(secret, audience string, trustedIssuers []string) (*Verifier, error) {
	if len(secret) < 16 {
		return nil, errors.New("serviceauth: signing secret must be at least 16 bytes")
	}
	if strings.TrimSpace(audience) == "" {
		return nil, errors.New("serviceauth: audience is required")
	}
	issuers := make(map[string]struct{}, len(trustedIssuers))
	for _, iss := range trustedIssuers {
		if trimmed := strings.TrimSpace(iss); trimmed != "" {
			issuers[trimmed] = struct{}{}
		}
	}
	if len(issuers) == 0 {
		return nil, errors.New("serviceauth: at least one trusted issuer is required")
	}
	return &Verifier{
		secret:         []byte(secret),
		audience:       strings.TrimSpace(audience),
		trustedIssuers: issuers,
		clockSkew:      15 * time.Second,
		maxTTL:         DefaultMaxTokenTTL,
		now:            time.Now,
	}, nil
}

// NewVerifierWithIssuerScopes returns a Verifier that binds each trusted issuer
// to the exact set of scopes it is permitted to mint, preventing cross-scope
// claim forgery between services sharing one signing secret.
func NewVerifierWithIssuerScopes(secret, audience string, issuerScopes map[string][]string) (*Verifier, error) {
	issuers := make([]string, 0, len(issuerScopes))
	bound := make(map[string]map[string]struct{}, len(issuerScopes))
	for rawIss, scopes := range issuerScopes {
		iss := strings.TrimSpace(rawIss)
		if iss == "" {
			continue
		}
		set := make(map[string]struct{}, len(scopes))
		for _, rawScope := range scopes {
			if sc := strings.TrimSpace(rawScope); sc != "" {
				set[sc] = struct{}{}
			}
		}
		if len(set) == 0 {
			return nil, fmt.Errorf("serviceauth: issuer %q must allow at least one scope", iss)
		}
		issuers = append(issuers, iss)
		bound[iss] = set
	}
	v, err := NewVerifier(secret, audience, issuers)
	if err != nil {
		return nil, err
	}
	v.issuerScopes = bound
	return v, nil
}

// Verify parses and validates an HS256 JWT token string.
func (v *Verifier) Verify(token string) (IdentityClaims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return IdentityClaims{}, ErrInvalidToken
	}
	headerBytes, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return IdentityClaims{}, ErrInvalidToken
	}
	var hdr struct {
		Alg string `json:"alg"`
	}
	if err := json.Unmarshal(headerBytes, &hdr); err != nil || hdr.Alg != "HS256" {
		return IdentityClaims{}, ErrInvalidToken
	}
	gotSig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		return IdentityClaims{}, ErrInvalidToken
	}
	expectedSig := computeHS256(parts[0]+"."+parts[1], v.secret)
	if !hmac.Equal(gotSig, expectedSig) {
		return IdentityClaims{}, ErrInvalidToken
	}
	payloadBytes, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return IdentityClaims{}, ErrInvalidToken
	}
	var claims IdentityClaims
	if err := json.Unmarshal(payloadBytes, &claims); err != nil {
		return IdentityClaims{}, ErrInvalidToken
	}
	now := v.now().UTC()
	if claims.IssuedAt <= 0 || claims.IssuedAt > now.Add(v.clockSkew).Unix() {
		return IdentityClaims{}, ErrInvalidToken
	}
	if claims.ExpiresAt <= now.Add(-v.clockSkew).Unix() {
		return IdentityClaims{}, ErrExpiredToken
	}
	if claims.ExpiresAt <= claims.IssuedAt || (v.maxTTL > 0 && claims.ExpiresAt-claims.IssuedAt > int64(v.maxTTL/time.Second)) {
		return IdentityClaims{}, ErrInvalidToken
	}
	if claims.Audience != v.audience {
		return IdentityClaims{}, ErrAudienceMismatch
	}
	if _, ok := v.trustedIssuers[claims.Issuer]; !ok {
		return IdentityClaims{}, ErrIssuerMismatch
	}
	if strings.TrimSpace(claims.Scope) == "" {
		return IdentityClaims{}, ErrScopeMismatch
	}
	if len(v.issuerScopes) > 0 {
		if _, ok := v.issuerScopes[claims.Issuer][claims.Scope]; !ok {
			return IdentityClaims{}, ErrScopeMismatch
		}
	}
	return claims, nil
}

type claimsCtxKey struct{}

// WithClaims stores verified service identity claims on ctx.
func WithClaims(ctx context.Context, claims IdentityClaims) context.Context {
	return context.WithValue(ctx, claimsCtxKey{}, claims)
}

// ClaimsFromContext retrieves verified service identity claims from ctx.
func ClaimsFromContext(ctx context.Context) (IdentityClaims, bool) {
	if ctx == nil {
		return IdentityClaims{}, false
	}
	c, ok := ctx.Value(claimsCtxKey{}).(IdentityClaims)
	return c, ok
}

// Middleware verifies the Bearer service JWT and attaches claims to r.Context().
// onUnauthorized writes the error response (allowing callers to supply Problem JSON).
func Middleware(v *Verifier, onUnauthorized func(http.ResponseWriter, *http.Request, error)) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			auth := strings.TrimSpace(r.Header.Get(AuthorizationHeader))
			if !strings.HasPrefix(auth, BearerPrefix) {
				onUnauthorized(w, r, ErrInvalidToken)
				return
			}
			token := strings.TrimSpace(strings.TrimPrefix(auth, BearerPrefix))
			claims, err := v.Verify(token)
			if err != nil {
				onUnauthorized(w, r, err)
				return
			}
			if hdrScope := strings.TrimSpace(r.Header.Get(ScopeHeader)); hdrScope != "" && hdrScope != claims.Scope {
				onUnauthorized(w, r, ErrScopeMismatch)
				return
			}
			next.ServeHTTP(w, r.WithContext(WithClaims(r.Context(), claims)))
		})
	}
}

// RequireIssuers enforces that the verified serviceauth token's issuer is one
// of allowed. Callers must already have passed through Middleware.
func RequireIssuers(allowed []string, onForbidden func(http.ResponseWriter, *http.Request, error)) func(http.Handler) http.Handler {
	set := make(map[string]struct{}, len(allowed))
	for _, iss := range allowed {
		if trimmed := strings.TrimSpace(iss); trimmed != "" {
			set[trimmed] = struct{}{}
		}
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, ok := ClaimsFromContext(r.Context())
			if !ok {
				onForbidden(w, r, ErrInvalidToken)
				return
			}
			if _, permitted := set[claims.Issuer]; !permitted {
				onForbidden(w, r, ErrIssuerMismatch)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func computeHS256(unsigned string, secret []byte) []byte {
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(unsigned))
	return mac.Sum(nil)
}
