package erpbridge

import (
	"context"
	"errors"
	"slices"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

type companyHiresStub struct{ stubRuntime }

func (s *companyHiresStub) HiredJobsApplicationsForCompany(_ context.Context, tenantID, companyID string, submissionIDs []string) ([]string, error) {
	if tenantID == "tenant" && companyID == "company" {
		return submissionIDs, nil
	}
	return nil, nil
}

func (s *companyHiresStub) JobsApplicationCompanyForEvent(_ context.Context, tenantID, entityID string) (string, string, bool, error) {
	if tenantID == "tenant" && entityID == "application" {
		return "submission", "company", true, nil
	}
	return "", "", false, nil
}

func TestCompanyHireReadbackRequiresScopedRuntime(t *testing.T) {
	ctx := context.Background()
	h := &Handler{runtime: &stubRuntime{}, flags: stubGate{featureflags.Erp: true}}
	ids := []string{"submission"}
	if _, err := h.HiredJobsApplicationsForCompany(ctx, "tenant", "company", ids); !errors.Is(err, ErrUnavailable) {
		t.Fatalf("legacy runtime lookup error = %v, want %v", err, ErrUnavailable)
	}
	if _, _, _, err := h.JobsApplicationCompanyForEvent(ctx, "tenant", "application"); !errors.Is(err, ErrUnavailable) {
		t.Fatalf("legacy runtime event error = %v, want %v", err, ErrUnavailable)
	}

	h.runtime = &companyHiresStub{}
	if got, err := h.HiredJobsApplicationsForCompany(ctx, "tenant", "company", ids); err != nil || !slices.Equal(got, ids) {
		t.Fatalf("scoped runtime lookup = %v, %v", got, err)
	}
	if _, err := h.HiredJobsApplicationsForCompany(ctx, "tenant", "", ids); !errors.Is(err, ErrUnavailable) {
		t.Fatalf("missing company lookup error = %v, want %v", err, ErrUnavailable)
	}
	submissionID, companyID, hired, err := h.JobsApplicationCompanyForEvent(ctx, "tenant", "application")
	if err != nil || !hired || submissionID != "submission" || companyID != "company" {
		t.Fatalf("scoped runtime event = %q, %q, %t, %v", submissionID, companyID, hired, err)
	}
}
