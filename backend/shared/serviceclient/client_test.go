package serviceclient

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

func TestClientSignsVerifiesAndMapsProblems(t *testing.T) {
	t.Parallel()
	const secret = "super-secret-signing-key-012345"
	verifier, err := serviceauth.NewVerifierWithIssuerScopes(secret, "linear-core", map[string][]string{
		"linear-jobs": {logging.ScopeJobs},
	})
	if err != nil {
		t.Fatal(err)
	}
	errSentinel := errors.New("mapped sentinel")

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth := r.Header.Get(serviceauth.AuthorizationHeader)
		tok := auth[len(serviceauth.BearerPrefix):]
		claims, verr := verifier.Verify(tok)
		if verr != nil {
			http.Error(w, verr.Error(), http.StatusUnauthorized)
			return
		}
		if claims.ActorProfileID != "profile-1" {
			t.Errorf("actor_profile_id = %q", claims.ActorProfileID)
		}
		if r.URL.Path == "/ok" {
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
			return
		}
		httputil.WriteProblem(w, r, httputil.Problem{
			Status: http.StatusConflict,
			Code:   "sentinel_code",
			Detail: "conflict detail",
		})
	}))
	defer srv.Close()

	signer, err := serviceauth.NewSigner(secret, "linear-jobs", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	client, err := New(Config{
		BaseURL:  srv.URL,
		Signer:   signer,
		Audience: "linear-core",
		Scope:    logging.ScopeJobs,
		ProblemMapper: func(_ int, p httputil.Problem) error {
			if p.Code == "sentinel_code" {
				return errSentinel
			}
			return nil
		},
	})
	if err != nil {
		t.Fatal(err)
	}

	ctx := logging.WithAuditScope(context.Background(), "t1", "c1", "profile-1")
	var out map[string]string
	status, err := client.DoJSON(ctx, http.MethodGet, "/ok", nil, &out)
	if err != nil || status != http.StatusOK || out["status"] != "ok" {
		t.Fatalf("unexpected result status=%d out=%v err=%v", status, out, err)
	}

	_, err = client.DoJSON(ctx, http.MethodGet, "/fail", nil, nil)
	if !errors.Is(err, errSentinel) {
		t.Fatalf("expected mapped sentinel, got %v", err)
	}
}
