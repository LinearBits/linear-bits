package billing

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// Removal ran outside the per-profile lock webhooks apply under, so a webhook
// holding a pre-removal snapshot wrote the add-on back as active after DELETE.
func TestHandleRemoveAddonSerializesWithSubscriptionWebhooks(t *testing.T) {
	store := &serializingAddonStore{addonSubStore: addonSubStore{subID: "sub_active"}}
	h := NewHandler(store, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, checkoutEnabledConfig())
	WithEngine(stubAddonEngine{Engine: entitlement.NewMemoryEngine(nil, nil, nil)})(h)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, "/api/billing/addons/addon_ai", nil))

	if store.calls != 1 || store.profileID != "profile-1" {
		t.Fatalf("serializer calls=%d profile=%q, want one serialized removal for profile-1 (status %d)",
			store.calls, store.profileID, rec.Code)
	}
	if !store.eventAt.IsZero() {
		t.Fatalf("add-on removal must not advance webhook freshness: eventAt=%s", store.eventAt)
	}
}
