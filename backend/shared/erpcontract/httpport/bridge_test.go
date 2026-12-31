package httpport

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

func TestERPClientAndBridgeHTTPPorts(t *testing.T) {
	t.Parallel()
	const secret = "erp-httpport-signing-secret-0123"
	coreVerifier, err := serviceauth.NewVerifierWithIssuerScopes(secret, "linear-core", map[string][]string{
		"linear-erp": {logging.ScopeERP},
	})
	if err != nil {
		t.Fatal(err)
	}
	erpVerifier, err := serviceauth.NewVerifierWithIssuerScopes(secret, "linear-erp", map[string][]string{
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
		case "/api/internal/v1/billing/revenue-postings/claim":
			_ = json.NewEncoder(w).Encode(RevenuePostingBatch{
				LeaseToken: "lease-1",
				Jobs:       []RevenuePostingJob{{ID: "job-1", Event: erpcontract.PlatformRevenueEvent{StripeObjectID: "ch_1", AmountMinor: 1900}}},
			})
		case "/api/internal/v1/billing/revenue-postings/ack", "/api/internal/v1/notifications", "/api/internal/v1/audit":
			w.WriteHeader(http.StatusNoContent)
		default:
			http.NotFound(w, r)
		}
	}))
	defer coreSrv.Close()

	erpSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth := r.Header.Get(serviceauth.AuthorizationHeader)
		if _, err := erpVerifier.Verify(auth[len(serviceauth.BearerPrefix):]); err != nil {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		switch r.URL.Path {
		case "/api/internal/v1/training/certifications":
			_ = json.NewEncoder(w).Encode(map[string]int{"synced": 2})
		case "/api/internal/v1/privacy/check":
			_ = json.NewEncoder(w).Encode(PrivacyCheckResult{BlockingWorkspaces: []string{"Acme"}})
		default:
			http.NotFound(w, r)
		}
	}))
	defer erpSrv.Close()

	erpSigner, err := serviceauth.NewSigner(secret, "linear-erp", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	coreSigner, err := serviceauth.NewSigner(secret, "linear-core", time.Minute)
	if err != nil {
		t.Fatal(err)
	}

	client, err := NewClient(Config{BaseURL: coreSrv.URL, Signer: erpSigner})
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	batch, err := client.ClaimPlatformRevenuePostings(ctx, "erp-worker-1", 10)
	if err != nil || batch.LeaseToken != "lease-1" || len(batch.Jobs) != 1 {
		t.Fatalf("batch = %+v err=%v", batch, err)
	}
	if err := client.AckPlatformRevenuePostings(ctx, batch.LeaseToken, []RevenuePostingAck{{ID: "job-1", Status: "posted"}}); err != nil {
		t.Fatal(err)
	}

	bridge, err := NewBridgeClient(BridgeConfig{BaseURL: erpSrv.URL, Signer: coreSigner})
	if err != nil {
		t.Fatal(err)
	}
	synced, err := bridge.SyncEmployeeCertification(ctx, erpcontract.EmployeeCertificationSync{ProfileID: "u1", CertificationSlug: "dsa"})
	if err != nil || synced != 2 {
		t.Fatalf("synced = %d err=%v", synced, err)
	}
	blocking, err := bridge.WorkspacesLeftWithoutAdmin(ctx, "u1", "u1@example.test")
	if err != nil || len(blocking) != 1 || blocking[0] != "Acme" {
		t.Fatalf("blocking = %v err=%v", blocking, err)
	}
}
