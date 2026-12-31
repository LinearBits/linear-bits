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
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

func TestJobHTTPPortAIAndBridgeRoundTrips(t *testing.T) {
	t.Parallel()
	const secret = "job-httpport-signing-secret-0123"
	coreVerifier, err := serviceauth.NewVerifierWithIssuerScopes(secret, "linear-core", map[string][]string{
		"linear-jobs": {logging.ScopeJobs},
	})
	if err != nil {
		t.Fatal(err)
	}
	jobsVerifier, err := serviceauth.NewVerifierWithIssuerScopes(secret, "linear-jobs", map[string][]string{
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
		case "/api/internal/v1/ai/byok-resolve":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"configured": true,
				"credential": jobcontract.AIProviderCredential{Provider: "openai", APIKey: "sk-test", HasAPIKey: true},
			})
		case "/api/internal/v1/ai/reserve-spend":
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusTooManyRequests)
			_ = json.NewEncoder(w).Encode(map[string]any{
				"code":   "account_daily_ceiling",
				"detail": "ceiling reached",
			})
		case "/api/internal/v1/storage/active-upload":
			_ = json.NewEncoder(w).Encode(jobcontract.StorageUploadResult{Provider: "gdrive", Filename: "cv.pdf", Size: 4})
		case "/api/internal/v1/audit", "/api/internal/v1/notifications":
			w.WriteHeader(http.StatusNoContent)
		default:
			http.NotFound(w, r)
		}
	}))
	defer coreSrv.Close()

	jobsSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth := r.Header.Get(serviceauth.AuthorizationHeader)
		if _, err := jobsVerifier.Verify(auth[len(serviceauth.BearerPrefix):]); err != nil {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		switch r.URL.Path {
		case "/api/internal/v1/billing/career-value/u1":
			_ = json.NewEncoder(w).Encode(jobcontract.CareerValue{TrackedApplications: 5, Resumes: 2})
		case "/api/internal/v1/calendly/ownership-check":
			_ = json.NewEncoder(w).Encode(map[string]bool{"owns": true})
		case "/api/internal/v1/events/erp":
			w.WriteHeader(http.StatusNoContent)
		default:
			http.NotFound(w, r)
		}
	}))
	defer jobsSrv.Close()

	jobsSigner, err := serviceauth.NewSigner(secret, "linear-jobs", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	coreSigner, err := serviceauth.NewSigner(secret, "linear-core", time.Minute)
	if err != nil {
		t.Fatal(err)
	}

	c, err := NewClient(Config{BaseURL: coreSrv.URL, Signer: jobsSigner})
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	cred, ok, err := c.GetActiveAIProviderForProfile(ctx, "u1")
	if err != nil || !ok || cred.Provider != "openai" {
		t.Fatalf("cred = %+v ok=%v err=%v", cred, ok, err)
	}
	if _, err := c.ReserveAccountReservation(ctx, "u1", time.Now(), 5, 100); !errors.Is(err, aispend.ErrAccountDailyCeiling) {
		t.Fatalf("expected ErrAccountDailyCeiling, got %v", err)
	}
	up, err := c.UploadToActiveStorage(ctx, "u1", "cv.pdf", "application/pdf", []byte("test"))
	if err != nil || up.Provider != "gdrive" {
		t.Fatalf("upload = %+v err=%v", up, err)
	}

	bc, err := NewBridgeClient(BridgeConfig{BaseURL: jobsSrv.URL, Signer: coreSigner})
	if err != nil {
		t.Fatal(err)
	}
	val, err := bc.CareerValue(ctx, "u1")
	if err != nil || val.TrackedApplications != 5 {
		t.Fatalf("career value = %+v err=%v", val, err)
	}
	owns, err := bc.OwnsJob(ctx, "u1", "job-1")
	if err != nil || !owns {
		t.Fatalf("owns = %v err=%v", owns, err)
	}
	if err := bc.NotifyERPEvent(ctx, "erp.application.hired", "t1", "app-1"); err != nil {
		t.Fatal(err)
	}
}
