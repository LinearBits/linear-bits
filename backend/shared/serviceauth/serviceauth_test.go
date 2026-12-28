package serviceauth

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestSignAndVerify(t *testing.T) {
	t.Parallel()
	const secret = "super-secret-signing-key-32bytes"
	signer, err := NewSigner(secret, "linear-jobs", time.Minute)
	if err != nil {
		t.Fatalf("NewSigner: %v", err)
	}
	verifier, err := NewVerifierWithIssuerScopes(secret, "linear-core", map[string][]string{
		"linear-jobs": {"jobs"},
		"linear-erp":  {"erp"},
	})
	if err != nil {
		t.Fatalf("NewVerifier: %v", err)
	}

	token, err := signer.Sign(IdentityClaims{
		Audience:       "linear-core",
		Scope:          "jobs",
		ActorProfileID: "prof-42",
		Email:          "alice@example.com",
		EmailVerified:  true,
		Roles:          []string{"member"},
	})
	if err != nil {
		t.Fatalf("Sign: %v", err)
	}
	claims, err := verifier.Verify(token)
	if err != nil {
		t.Fatalf("Verify: %v", err)
	}
	if claims.Issuer != "linear-jobs" || claims.ActorProfileID != "prof-42" || !claims.EmailVerified {
		t.Fatalf("unexpected claims: %+v", claims)
	}

	// Cross-issuer scope forgery must fail closed with ErrScopeMismatch.
	forgedScope, _ := signer.Sign(IdentityClaims{Audience: "linear-core", Scope: "erp"})
	if _, err := verifier.Verify(forgedScope); !errors.Is(err, ErrScopeMismatch) {
		t.Errorf("forged scope: want ErrScopeMismatch, got %v", err)
	}

	// Empty trustedIssuers must fail closed.
	if _, err := NewVerifier(secret, "linear-core", nil); err == nil {
		t.Errorf("expected error for empty trustedIssuers")
	}

	// Wrong audience
	wrongAud, err := NewVerifier(secret, "other", []string{"linear-jobs"})
	if err != nil {
		t.Fatalf("NewVerifier wrongAud: %v", err)
	}
	if _, err := wrongAud.Verify(token); !errors.Is(err, ErrAudienceMismatch) {
		t.Errorf("want ErrAudienceMismatch, got %v", err)
	}

	// Expired token
	expired, err := signer.Sign(IdentityClaims{
		Audience:  "linear-core",
		Scope:     "jobs",
		IssuedAt:  time.Now().Add(-5 * time.Minute).Unix(),
		ExpiresAt: time.Now().Add(-2 * time.Minute).Unix(),
	})
	if err != nil {
		t.Fatalf("Sign expired: %v", err)
	}
	if _, err := verifier.Verify(expired); !errors.Is(err, ErrExpiredToken) {
		t.Errorf("want ErrExpiredToken, got %v", err)
	}

	// Future iat & excessive TTL & empty scope rejected
	future, _ := signer.Sign(IdentityClaims{
		Audience:  "linear-core",
		Scope:     "jobs",
		IssuedAt:  time.Now().Add(5 * time.Minute).Unix(),
		ExpiresAt: time.Now().Add(6 * time.Minute).Unix(),
	})
	if _, err := verifier.Verify(future); !errors.Is(err, ErrInvalidToken) {
		t.Errorf("future iat: want ErrInvalidToken, got %v", err)
	}
	longTTL, _ := signer.Sign(IdentityClaims{
		Audience:  "linear-core",
		Scope:     "jobs",
		IssuedAt:  time.Now().Unix(),
		ExpiresAt: time.Now().Add(2 * time.Hour).Unix(),
	})
	if _, err := verifier.Verify(longTTL); !errors.Is(err, ErrInvalidToken) {
		t.Errorf("long TTL: want ErrInvalidToken, got %v", err)
	}
	noScope, _ := signer.Sign(IdentityClaims{Audience: "linear-core"})
	if _, err := verifier.Verify(noScope); !errors.Is(err, ErrScopeMismatch) {
		t.Errorf("empty scope: want ErrScopeMismatch, got %v", err)
	}
}

func TestMiddlewareRejectsMissingAndAcceptsValid(t *testing.T) {
	t.Parallel()
	const secret = "super-secret-signing-key-32bytes"
	signer, _ := NewSigner(secret, "linear-erp", time.Minute)
	verifier, _ := NewVerifier(secret, "linear-core", []string{"linear-erp", "linear-jobs"})

	var gotProfile string
	h := Middleware(verifier, func(w http.ResponseWriter, _ *http.Request, _ error) {
		w.WriteHeader(http.StatusUnauthorized)
	})(RequireIssuers([]string{"linear-erp"}, func(w http.ResponseWriter, _ *http.Request, _ error) {
		w.WriteHeader(http.StatusForbidden)
	})(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, ok := ClaimsFromContext(r.Context())
		if !ok {
			t.Error("missing claims on context")
		}
		gotProfile = c.ActorProfileID
		w.WriteHeader(http.StatusOK)
	})))

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/internal", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}

	// Scope header mismatch rejected.
	tok, _ := signer.Sign(IdentityClaims{Audience: "linear-core", Scope: "erp", ActorProfileID: "p-1"})
	reqMismatch := httptest.NewRequest(http.MethodGet, "/internal", nil)
	reqMismatch.Header.Set(AuthorizationHeader, BearerPrefix+tok)
	reqMismatch.Header.Set(ScopeHeader, "jobs")
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, reqMismatch)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("scope mismatch status = %d, want 401", rec.Code)
	}

	// Valid token passes both Middleware and RequireIssuers.
	req := httptest.NewRequest(http.MethodGet, "/internal", nil)
	req.Header.Set(AuthorizationHeader, BearerPrefix+tok)
	req.Header.Set(ScopeHeader, "erp")
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || gotProfile != "p-1" {
		t.Fatalf("status=%d profile=%q", rec.Code, gotProfile)
	}

	// Disallowed issuer gets 403 from RequireIssuers.
	jobsSigner, _ := NewSigner(secret, "linear-jobs", time.Minute)
	jobsTok, _ := jobsSigner.Sign(IdentityClaims{Audience: "linear-core", Scope: "jobs"})
	reqForbidden := httptest.NewRequest(http.MethodGet, "/internal", nil)
	reqForbidden.Header.Set(AuthorizationHeader, BearerPrefix+jobsTok)
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, reqForbidden)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("disallowed issuer status = %d, want 403", rec.Code)
	}
}
