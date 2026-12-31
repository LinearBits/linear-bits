package httpport

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/hiringcontract"
	"github.com/LinearBits/linear-bits/shared/logging"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

func TestHiringHTTPPortRoundTrips(t *testing.T) {
	t.Parallel()
	const secret = "hiring-httpport-signing-secret-01"
	verifier, err := serviceauth.NewVerifierWithIssuerScopes(secret, "linear-erp", map[string][]string{
		"linear-jobs": {logging.ScopeJobs},
	})
	if err != nil {
		t.Fatal(err)
	}

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth := r.Header.Get(serviceauth.AuthorizationHeader)
		if _, err := verifier.Verify(auth[len(serviceauth.BearerPrefix):]); err != nil {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		switch r.URL.Path {
		case "/api/internal/v1/hiring/status":
			w.WriteHeader(http.StatusNoContent)
		case "/api/internal/v1/hiring/companies":
			_ = json.NewEncoder(w).Encode([]hiringcontract.CompanyChoice{
				{TenantID: "t1", CompanyID: "c1", CompanyName: "Acme", Role: "owner", RecruitmentEnabled: true},
			})
		case "/api/internal/v1/hiring/postings":
			w.WriteHeader(http.StatusNoContent)
		case "/api/internal/v1/hiring/applications":
			_ = json.NewEncoder(w).Encode(hiringcontract.ApplicationState{
				ApplicationID: "app-1", Status: "review", Created: true,
			})
		case "/api/internal/v1/hiring/hired":
			_ = json.NewEncoder(w).Encode([]string{"sub-1"})
		case "/api/internal/v1/hiring/event-application":
			_ = json.NewEncoder(w).Encode(hiringcontract.EventApplicationLookup{
				SubmissionID: "sub-1", Hired: true,
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	signer, err := serviceauth.NewSigner(secret, "linear-jobs", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	c, err := NewClient(Config{BaseURL: srv.URL, Signer: signer})
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	if !c.Available(ctx) {
		t.Fatal("expected hiring bridge available")
	}
	companies, err := c.AdministeredCompanies(ctx, "owner@acme.test")
	if err != nil || len(companies) != 1 || companies[0].CompanyID != "c1" {
		t.Fatalf("companies = %+v, err=%v", companies, err)
	}
	if err := c.UpsertPosting(ctx, hiringcontract.PostingMirror{TenantID: "t1", CompanyID: "c1", ExternalID: "job-1"}); err != nil {
		t.Fatal(err)
	}
	st, err := c.UpsertApplication(ctx, hiringcontract.ApplicationMirror{ExternalID: "sub-1"})
	if err != nil || !st.Created || st.ApplicationID != "app-1" {
		t.Fatalf("state = %+v, err=%v", st, err)
	}
	hired, err := c.HiredApplications(ctx, "t1", []string{"sub-1"})
	if err != nil || len(hired) != 1 || hired[0] != "sub-1" {
		t.Fatalf("hired = %v, err=%v", hired, err)
	}
	subID, isHired, err := c.ApplicationForEvent(ctx, "t1", "app-1")
	if err != nil || subID != "sub-1" || !isHired {
		t.Fatalf("event app = %q %v err=%v", subID, isHired, err)
	}
}
