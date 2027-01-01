package billing

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestCreatePlanCheckoutSessionBlocksPlatformStaff(t *testing.T) {
	t.Parallel()
	h := &Handler{appURL: "http://localhost:4321"}
	req := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
	for _, role := range []string{
		identitykit.RoleOwner,
		identitykit.RoleAdmin,
		identitykit.RoleSupport,
		identitykit.RoleEditor,
	} {
		t.Run(role, func(t *testing.T) {
			p := &identitykit.Profile{
				ID:            "11111111-1111-4111-8111-111111111111",
				Email:         role + "@linearbits.com",
				AdminRole:     role,
				AccountStatus: "active",
				PlanID:        PlanFree,
			}
			_, _, _, err := h.createPlanCheckoutSession(
				req, p, PlanPro, IntervalMonth, "", "", "hosted", PriceBookStandard, "US", "", nil, nil,
			)
			if !errors.Is(err, ErrStaffAccessIncluded) {
				t.Fatalf("role %s: err = %v, want ErrStaffAccessIncluded", role, err)
			}
			_, _, offerErr := h.createOfferCheckoutSession(req, p, "pack-1", 1, "", "")
			if !errors.Is(offerErr, ErrStaffAccessIncluded) {
				t.Fatalf("role %s offer: err = %v, want ErrStaffAccessIncluded", role, offerErr)
			}
		})
	}
}
