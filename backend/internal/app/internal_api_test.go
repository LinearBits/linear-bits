package app

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/erpcontract"
	erphttp "github.com/LinearBits/linear-bits/shared/erpcontract/httpport"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	jobhttp "github.com/LinearBits/linear-bits/shared/jobcontract/httpport"
	"github.com/LinearBits/linear-bits/shared/serviceauth"
)

type stubInternalProfiles struct{}

func (stubInternalProfiles) ProfileSummaryByID(_ context.Context, id string) (*jobcontract.ProfileSummary, error) {
	if id == "missing" {
		return nil, nil
	}
	return &jobcontract.ProfileSummary{ID: id, DisplayName: "Ada Lovelace"}, nil
}
func (stubInternalProfiles) ProfileSummariesByIDs(_ context.Context, ids []string) (map[string]jobcontract.ProfileSummary, error) {
	out := make(map[string]jobcontract.ProfileSummary, len(ids))
	for _, id := range ids {
		out[id] = jobcontract.ProfileSummary{ID: id, DisplayName: "Ada"}
	}
	return out, nil
}
func (stubInternalProfiles) ProfileSummaryByVerifiedEmail(context.Context, string) (*jobcontract.ProfileSummary, error) {
	return &jobcontract.ProfileSummary{ID: "u-1", Email: "ada@example.com"}, nil
}
func (stubInternalProfiles) ListProfileSummariesWithEmail(context.Context, string, int) ([]jobcontract.ProfileSummary, error) {
	return []jobcontract.ProfileSummary{{ID: "u-1", Email: "ada@example.com"}}, nil
}
func (stubInternalProfiles) ListProfileIDsMatchingNameOrEmail(context.Context, string, int) ([]string, error) {
	return []string{"u-1"}, nil
}
func (stubInternalProfiles) ListProfileIDsMatchingEmail(context.Context, string, int) ([]string, error) {
	return []string{"u-1"}, nil
}

func TestInternalAPIAuthAndRoundTrip(t *testing.T) {
	const secret = "super-secret-internal-jwt-key-123456"
	verifier, err := serviceauth.NewVerifier(secret, "linear-core", []string{"linear-jobs", "linear-erp"})
	if err != nil {
		t.Fatal(err)
	}
	var gotEvent string
	mux := http.NewServeMux()
	newInternalAPIHandler(InternalCoreDeps{
		Verifier: verifier,
		Profiles: stubInternalProfiles{},
		ResolveSession: func(_ context.Context, cookie string) (*erpcontract.PadIdentity, error) {
			if cookie == "" {
				return nil, nil
			}
			return &erpcontract.PadIdentity{ProfileID: "u-1", Email: "ada@example.com"}, nil
		},
		PublishERPEvent: func(_ context.Context, eventType, _, _ string, _ map[string]any) error {
			gotEvent = eventType
			return nil
		},
	}).Mount(mux)

	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)

	// Missing token fails closed with 401.
	resp, err := http.Get(srv.URL + "/api/internal/v1/profiles/u-1/summary")
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("unauthenticated status = %d, want 401", resp.StatusCode)
	}

	// Jobs HTTP port round-trip.
	jobsSigner, err := serviceauth.NewSigner(secret, "linear-jobs", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	jobsClient, err := jobhttp.NewClient(jobhttp.Config{BaseURL: srv.URL, Signer: jobsSigner})
	if err != nil {
		t.Fatal(err)
	}
	sum, err := jobsClient.ProfileSummaryByID(t.Context(), "u-1")
	if err != nil || sum == nil || sum.DisplayName != "Ada Lovelace" {
		t.Fatalf("ProfileSummaryByID = (%+v, %v)", sum, err)
	}
	missing, err := jobsClient.ProfileSummaryByID(t.Context(), "missing")
	if err != nil || missing != nil {
		t.Fatalf("missing ProfileSummaryByID = (%+v, %v), want (nil, nil)", missing, err)
	}

	// ERP HTTP port round-trip.
	erpSigner, err := serviceauth.NewSigner(secret, "linear-erp", time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	erpClient, err := erphttp.NewClient(erphttp.Config{BaseURL: srv.URL, Signer: erpSigner})
	if err != nil {
		t.Fatal(err)
	}
	ident, err := erpClient.ResolveSession(t.Context(), "sid=abc")
	if err != nil || ident == nil || ident.ProfileID != "u-1" {
		t.Fatalf("ResolveSession = (%+v, %v)", ident, err)
	}
	if err := erpClient.PublishDomainEvent(t.Context(), "sale.posted", "t-1", "s-1", nil); err != nil {
		t.Fatalf("PublishDomainEvent: %v", err)
	}
	if gotEvent != "sale.posted" {
		t.Fatalf("gotEvent = %q, want sale.posted", gotEvent)
	}
}
