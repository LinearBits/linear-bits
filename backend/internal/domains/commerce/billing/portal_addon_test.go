package billing

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type addonOnlyPortalStore struct {
	*scopedStore
	addonSubs []string
}

func (s addonOnlyPortalStore) ListBillableAddonSubscriptionIDs(context.Context, string) ([]string, error) {
	return s.addonSubs, nil
}

// A member whose plan ended while a Checkout add-on still bills had no way to
// update the card or see invoices: the portal demanded a plan subscription.
func TestPortalOpensForACustomerBilledOnlyForAnAddon(t *testing.T) {
	var configuration string
	opened := 0
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/v1/billing_portal/configurations") {
			t.Fatal("add-on-only portal fetched a Pro price-book configuration")
		}
		if err := r.ParseForm(); err != nil {
			t.Fatal(err)
		}
		opened++
		configuration = r.Form.Get("configuration")
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"bps_addon","url":"https://billing.stripe.test/portal"}`))
	}))
	state := &BillingState{
		ProfileID: "profile-1", PlanID: PlanPro, SubscriptionStatus: "canceled",
		StripeCustomerID: "cus_1", PriceBook: PriceBookAccess,
	}
	req := httptest.NewRequest(http.MethodPost, "/api/billing/portal", nil)
	viewer := &identitykit.Profile{ID: "profile-1"}

	none := NewHandler(addonOnlyPortalStore{scopedStore: &scopedStore{state: state}}, nil, checkoutEnabledConfig())
	if _, err := none.createPortalSession(req, viewer, ""); !errors.Is(err, ErrNoBillingAccount) {
		t.Fatalf("no plan and no add-on: err=%v, want ErrNoBillingAccount", err)
	}

	h := NewHandler(addonOnlyPortalStore{scopedStore: &scopedStore{state: state}, addonSubs: []string{"sub_addon"}}, nil, checkoutEnabledConfig())
	url, err := h.createPortalSession(req, viewer, "")
	if err != nil || url == "" {
		t.Fatalf("add-on-only portal = %q, %v", url, err)
	}
	if opened != 1 || configuration != "" {
		t.Fatalf("opened=%d configuration=%q, want one Stripe-default (non-Pro) portal", opened, configuration)
	}
}
