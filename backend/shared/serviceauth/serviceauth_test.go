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
	signer, err := NewSigner(secret, "linear-job", time.Minute)
	if err != nil {
		t.Fatalf("NewSigner: %v", err)
	}
	verifier, err := NewVerifier(secret, "linear-core", []string{"linear-job", "linear-erp"})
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
	if claims.Issuer != "linear-job" || claims.ActorProfileID != "prof-42" || !claims.EmailVerified {
		t.Fatalf("unexpected claims: %+v", claims)
	}

	// Wrong audience
	wrongAud, _ := NewVerifier(secret, "other", nil)
	if _, err := wrongAud.Verify(token); !errors.Is(err, ErrAudienceMismatch) {
		t.Errorf("want ErrAudienceMismatch, got %v", err)
	}

	// Expired token
	expired, err := signer.Sign(IdentityClaims{
		Audience:  "linear-core",
		IssuedAt:  time.Now().Add(-5 * time.Minute).Unix(),
		ExpiresAt: time.Now().Add(-2 * time.Minute).Unix(),
	})
	if err != nil {
		t.Fatalf("Sign expired: %v", err)
	}
	if _, err := verifier.Verify(expired); !errors.Is(err, ErrExpiredToken) {
		t.Errorf("want ErrExpiredToken, got %v", err)
	}
}

func TestMiddlewareRejectsMissingAndAcceptsValid(t *testing.T) {
	t.Parallel()
	const secret = "super-secret-signing-key-32bytes"
	signer, _ := NewSigner(secret, "linear-erp", time.Minute)
	verifier, _ := NewVerifier(secret, "linear-core", []string{"linear-erp"})

	var gotProfile string
	h := Middleware(verifier, func(w http.ResponseWriter, _ *http.Request, _ error) {
		w.WriteHeader(http.StatusUnauthorized)
	})(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, ok := ClaimsFromContext(r.Context())
		if !ok {
			t.Error("missing claims on context")
		}
		gotProfile = c.ActorProfileID
		w.WriteHeader(http.StatusOK)
	}))

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/internal", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}

	tok, _ := signer.Sign(IdentityClaims{Audience: "linear-core", ActorProfileID: "p-1"})
	req := httptest.NewRequest(http.MethodGet, "/internal", nil)
	req.Header.Set(AuthorizationHeader, BearerPrefix+tok)
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || gotProfile != "p-1" {
		t.Fatalf("status=%d profile=%q", rec.Code, gotProfile)
	}
}
