package httpport

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/aispend"
	"github.com/LinearBits/linear-bits/shared/learncontract"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

func TestLearnHTTPPortAndBridgeRoundTrips(t *testing.T) {
	t.Parallel()
	const secret = "learn-httpport-signing-secret-01"
	coreVerifier, err := serviceauth.NewVerifierWithIssuerScopes(secret, "linear-core", map[string][]string{
		"linear-learn": {logging.ScopeLearn},
	})
	if err != nil {
		t.Fatal(err)
	}
	learnVerifier, err := serviceauth.NewVerifierWithIssuerScopes(secret, "linear-learn", map[string][]string{
		"linear-core": {logging.ScopePlatform},
	})
	if err != nil {
		t.Fatal(err)
	}

	coreSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth := r.Header.Get(serviceauth.AuthorizationHeader)
		if _, err := coreVerifier.Verify(auth[len(serviceauth.BearerPrefix):]); err != nil {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		switch r.URL.Path {
		case "/api/internal/v1/auth/resolve-session":
			_ = json.NewEncoder(w).Encode(learncontract.SessionIdentity{
				ProfileID: "u1", Email: "u1@example.test", EmailVerified: true,
			})
		case "/api/internal/v1/ai/reserve-spend":
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusTooManyRequests)
			_ = json.NewEncoder(w).Encode(map[string]any{
				"code":   "account_daily_ceiling",
				"detail": "ceiling exceeded",
			})
		case "/api/internal/v1/notifications", "/api/internal/v1/audit":
			w.WriteHeader(http.StatusNoContent)
		default:
			http.NotFound(w, r)
		}
	}))
	defer coreSrv.Close()

	learnSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth := r.Header.Get(serviceauth.AuthorizationHeader)
		if _, err := learnVerifier.Verify(auth[len(serviceauth.BearerPrefix):]); err != nil {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		switch r.URL.Path {
		case "/api/internal/v1/people/learn-presence":
			_ = json.NewEncoder(w).Encode(learncontract.LearnPresence{
				ProfileID: "u1", SolvedProblems: 42,
			})
		case "/api/internal/v1/learn/catalog-courses":
			_ = json.NewEncoder(w).Encode([]learncontract.CatalogCourse{
				{ID: "dsa", Title: "DSA Foundations", ItemCount: 12},
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer learnSrv.Close()

	learnSigner, err := serviceauth.NewSigner(secret, "linear-learn", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	coreSigner, err := serviceauth.NewSigner(secret, "linear-core", time.Minute)
	if err != nil {
		t.Fatal(err)
	}

	c, err := NewClient(Config{BaseURL: coreSrv.URL, Signer: learnSigner})
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	ident, status, _, err := c.ResolveSession(ctx, "sid=abc")
	if err != nil || status != 0 || ident.ProfileID != "u1" {
		t.Fatalf("ident = %+v status=%d err=%v", ident, status, err)
	}
	_, err = c.ReserveAccountReservation(ctx, "u1", time.Now(), 10, 50)
	if !errors.Is(err, aispend.ErrAccountDailyCeiling) {
		t.Fatalf("expected ErrAccountDailyCeiling, got %v", err)
	}
	if err := c.SendNotification(ctx, learncontract.NotificationInput{RecipientProfileID: "u1", Kind: "cred", Title: "Earned"}); err != nil {
		t.Fatal(err)
	}

	bc, err := NewBridgeClient(BridgeConfig{BaseURL: learnSrv.URL, Signer: coreSigner})
	if err != nil {
		t.Fatal(err)
	}
	pres, err := bc.Presence(ctx, "u1")
	if err != nil || pres.SolvedProblems != 42 {
		t.Fatalf("presence = %+v err=%v", pres, err)
	}
	courses, err := bc.CatalogCourses(ctx, []string{"dsa"})
	if err != nil || len(courses) != 1 || courses[0].ID != "dsa" {
		t.Fatalf("courses = %+v err=%v", courses, err)
	}
}
