package billing

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"testing"
)

// installAddonRemovalBackend serves one subscription item si_addon on sub_x
// whose subscription carries itemCount items, and records every mutating call.
func installAddonRemovalBackend(t *testing.T, itemCount int) func() []string {
	t.Helper()
	var mu sync.Mutex
	var calls []string
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/v1/subscription_items/si_addon":
			_, _ = w.Write([]byte(`{"id":"si_addon","object":"subscription_item","subscription":"sub_x"}`))
		case r.Method == http.MethodGet && r.URL.Path == "/v1/subscriptions/sub_x":
			items := []string{`{"id":"si_addon","object":"subscription_item"}`}
			for i := 1; i < itemCount; i++ {
				items = append(items, fmt.Sprintf(`{"id":"si_other_%d","object":"subscription_item"}`, i))
			}
			_, _ = fmt.Fprintf(w, `{"id":"sub_x","object":"subscription","status":"active","items":{"object":"list","has_more":false,"data":[%s]}}`,
				strings.Join(items, ","))
		case r.Method == http.MethodPost && r.URL.Path == "/v1/subscriptions/sub_x":
			if err := r.ParseForm(); err != nil {
				t.Error(err)
			}
			mu.Lock()
			calls = append(calls, "POST "+r.URL.Path+" cancel_at_period_end="+r.Form.Get("cancel_at_period_end"))
			mu.Unlock()
			_, _ = w.Write([]byte(`{"id":"sub_x","object":"subscription","status":"active","cancel_at_period_end":true}`))
		case r.Method == http.MethodDelete:
			mu.Lock()
			calls = append(calls, "DELETE "+r.URL.Path)
			mu.Unlock()
			_, _ = w.Write([]byte(`{"id":"si_addon","object":"subscription_item","deleted":true}`))
		default:
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	return func() []string {
		mu.Lock()
		defer mu.Unlock()
		return append([]string(nil), calls...)
	}
}

// An add-on bought through Checkout is its own subscription with one item, and
// Stripe refuses to delete a subscription's last item, so removal ends the
// subscription instead of failing forever — with its paid period, not now.
func TestRemoveStripeAddonItemEndsSoleItemSubscriptionAtPeriodEnd(t *testing.T) {
	calls := installAddonRemovalBackend(t, 1)
	atPeriodEnd, err := newStripeAPI("sk_test").removeStripeAddonItem(context.Background(), "si_addon")
	if err != nil || !atPeriodEnd {
		t.Fatalf("atPeriodEnd=%v err=%v", atPeriodEnd, err)
	}
	if got := calls(); len(got) != 1 || got[0] != "POST /v1/subscriptions/sub_x cancel_at_period_end=true" {
		t.Fatalf("calls = %v, want the add-on subscription set to cancel at period end", got)
	}
}

// An add-on attached to the plan subscription is one item among several: only
// that item goes, never the plan.
func TestRemoveStripeAddonItemDeletesItemOnSharedSubscription(t *testing.T) {
	calls := installAddonRemovalBackend(t, 2)
	atPeriodEnd, err := newStripeAPI("sk_test").removeStripeAddonItem(context.Background(), "si_addon")
	if err != nil || atPeriodEnd {
		t.Fatalf("atPeriodEnd=%v err=%v", atPeriodEnd, err)
	}
	if got := calls(); len(got) != 1 || got[0] != "DELETE /v1/subscription_items/si_addon" {
		t.Fatalf("calls = %v, want only the add-on item deleted", got)
	}
}
