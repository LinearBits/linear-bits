package billing

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"reflect"
	"strings"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// withdrawalStore is a scopedStore that also knows which Stripe subscriptions
// carry the profile's recurring add-ons, the way the production Repository does.
type withdrawalStore struct {
	*scopedStore
	addonSubs []string
	listErr   error
}

func (s *withdrawalStore) ListBillableAddonSubscriptionIDs(context.Context, string) ([]string, error) {
	return s.addonSubs, s.listErr
}

// installSubscriptionCancelBackend records every subscription Stripe is asked
// to cancel, in order, and fails the ones named in failing.
func installSubscriptionCancelBackend(t *testing.T, failing ...string) func() []string {
	return installSubscriptionCancelBackendWithEnded(t, nil, failing...)
}

// installSubscriptionCancelBackendWithEnded is installSubscriptionCancelBackend
// whose GET of a failed subscription reports it canceled when ended names it,
// and active otherwise (the follow-up read cancelStripeSubscription makes).
func installSubscriptionCancelBackendWithEnded(t *testing.T, ended map[string]bool, failing ...string) func() []string {
	t.Helper()
	var mu sync.Mutex
	var canceled []string
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := strings.TrimPrefix(r.URL.Path, "/v1/subscriptions/")
		if r.Method == http.MethodGet && id != r.URL.Path && id != "" {
			w.Header().Set("Content-Type", "application/json")
			status := "active"
			if ended[id] {
				status = "canceled"
			}
			_, _ = fmt.Fprintf(w, `{"id":%q,"object":"subscription","status":%q,"customer":"cus_1"}`, id, status)
			return
		}
		if r.Method != http.MethodDelete || id == r.URL.Path || id == "" {
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
			return
		}
		mu.Lock()
		canceled = append(canceled, id)
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		for _, bad := range failing {
			if bad == id {
				w.WriteHeader(http.StatusInternalServerError)
				_, _ = w.Write([]byte(`{"error":{"type":"api_error","message":"boom"}}`))
				return
			}
		}
		_, _ = w.Write(canceledSubscriptionJSON(id, "profile-1"))
	}))
	return func() []string {
		mu.Lock()
		defer mu.Unlock()
		return append([]string(nil), canceled...)
	}
}

func addonOnlyState() *BillingState {
	return &BillingState{
		ProfileID: "profile-1", PlanID: PlanFree, SubscriptionStatus: "none", StripeCustomerID: "cus_1",
	}
}

// A recurring add-on bought through Checkout is its own Stripe subscription and
// is never written to the plan row. Closing or suspending the account cancelled
// only the plan subscription, so these customers kept being charged.
func TestAccessWithdrawalCancelsEveryAddonSubscription(t *testing.T) {
	cases := []struct {
		name      string
		state     *BillingState
		addonSubs []string
		want      []string
	}{
		{"add-on only customer", addonOnlyState(), []string{"sub_addon"}, []string{"sub_addon"}},
		{"plan and a separate add-on", proSubscriberState(), []string{"sub_addon"}, []string{"sub_addon", "sub_plan"}},
		{
			"add-on items on the plan subscription are not cancelled twice",
			proSubscriberState(), []string{"sub_plan", "sub_addon", " sub_addon ", ""},
			[]string{"sub_addon", "sub_plan"},
		},
		{"plan only", proSubscriberState(), nil, []string{"sub_plan"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			canceled := installSubscriptionCancelBackend(t)
			store := &withdrawalStore{scopedStore: &scopedStore{state: tc.state}, addonSubs: tc.addonSubs}
			h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

			for name, withdraw := range map[string]func(context.Context, string) (bool, error){
				"closure":    h.CancelForAccountClosure,
				"suspension": h.CancelForAccountSuspension,
			} {
				before := len(canceled())
				cleared := store.clearedCalls
				// Each path starts from the same live state.
				restored := *tc.state
				store.state = &restored

				ended, err := withdraw(context.Background(), "profile-1")
				if err != nil || !ended {
					t.Fatalf("%s: ended=%v err=%v, want true/nil", name, ended, err)
				}
				if got := canceled()[before:]; !reflect.DeepEqual(got, tc.want) {
					t.Fatalf("%s: canceled %v, want %v", name, got, tc.want)
				}
				if store.clearedCalls != cleared+1 {
					t.Fatalf("%s: local plan was not cleared", name)
				}
			}
		})
	}
}

func TestAccessWithdrawalFailsWhenAnAddonSubscriptionCannotBeCancelled(t *testing.T) {
	canceled := installSubscriptionCancelBackend(t, "sub_addon")
	store := &withdrawalStore{scopedStore: &scopedStore{state: proSubscriberState()}, addonSubs: []string{"sub_addon"}}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	ended, err := h.CancelForAccountClosure(context.Background(), "profile-1")
	if err == nil || ended {
		t.Fatalf("ended=%v err=%v, want a failure: the add-on would keep billing an erased account", ended, err)
	}
	if !strings.Contains(err.Error(), "sub_addon") {
		t.Fatalf("error does not name the subscription: %v", err)
	}
	if store.clearedCalls != 0 {
		t.Fatal("local plan cleared although the operation failed")
	}
	if got := canceled(); !reflect.DeepEqual(got, []string{"sub_addon"}) {
		t.Fatalf("Stripe calls = %v; the plan must stay recorded for the retry", got)
	}
}

func TestAccessWithdrawalFailsClosedWhenAddonSubscriptionsCannotBeRead(t *testing.T) {
	canceled := installSubscriptionCancelBackend(t)
	store := &withdrawalStore{scopedStore: &scopedStore{state: addonOnlyState()}, listErr: errors.New("db down")}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	ended, err := h.CancelForAccountSuspension(context.Background(), "profile-1")
	if err == nil || ended {
		t.Fatalf("ended=%v err=%v, want a failure", ended, err)
	}
	if len(canceled()) != 0 || store.clearedCalls != 0 {
		t.Fatalf("acted without knowing what is billing: canceled=%v cleared=%d", canceled(), store.clearedCalls)
	}
}

func TestWithdrawalKeepsRecordedSubscriptionsWhenBillingUnavailable(t *testing.T) {
	for _, tc := range []struct {
		label  string
		state  *BillingState
		addons []string
	}{{"plan", proSubscriberState(), nil}, {"addon", addonOnlyState(), []string{"sub_live"}}} {
		t.Run(tc.label, func(t *testing.T) {
			store := &withdrawalStore{scopedStore: &scopedStore{state: tc.state}, addonSubs: tc.addons}
			h := NewHandler(store, nil, config.Config{})
			ended, err := h.CancelForAccountClosure(t.Context(), "profile-1")
			if err == nil || ended || store.clearedCalls != 0 {
				t.Fatalf("lost provider references with billing unavailable: ended=%v cleared=%d err=%v", ended, store.clearedCalls, err)
			}
		})
	}
}

func TestWithdrawalDoesNotAcceptMissingSubscriptionFromWrongAccount(t *testing.T) {
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusNotFound)
		_, _ = w.Write([]byte(`{"error":{"type":"invalid_request_error","code":"resource_missing","message":"not on this account"}}`))
	}))
	store := &withdrawalStore{scopedStore: &scopedStore{state: proSubscriberState()}}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})
	ended, err := h.CancelForAccountClosure(t.Context(), "profile-1")
	if err == nil || ended || store.clearedCalls != 0 {
		t.Fatalf("closure accepted an unverified missing subscription: ended=%v cleared=%d err=%v", ended, store.clearedCalls, err)
	}
}

func TestAccessWithdrawalWithNothingBillingIsNotAnError(t *testing.T) {
	canceled := installSubscriptionCancelBackend(t)
	store := &withdrawalStore{scopedStore: &scopedStore{state: addonOnlyState()}}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	ended, err := h.CancelForAccountClosure(context.Background(), "profile-1")
	if err != nil || ended {
		t.Fatalf("ended=%v err=%v, want false/nil for a free account", ended, err)
	}
	if len(canceled()) != 0 {
		t.Fatalf("called Stripe for a free account: %v", canceled())
	}
	if store.clearedCalls != 1 {
		t.Fatal("stale local entitlements must still be cleared")
	}
}

// A subscription that already ended at Stripe (its deletion webhook lost, or a
// retried closure after a partial run) answers a second cancel with an error.
// Treating that as a failure made such an account impossible to close.
func TestAccessWithdrawalTreatsAlreadyEndedSubscriptionAsCancelled(t *testing.T) {
	installSubscriptionCancelBackendWithEnded(t, map[string]bool{"sub_addon": true}, "sub_addon")
	store := &withdrawalStore{scopedStore: &scopedStore{state: proSubscriberState()}, addonSubs: []string{"sub_addon"}}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	ended, err := h.CancelForAccountClosure(context.Background(), "profile-1")
	if err != nil || !ended {
		t.Fatalf("ended=%v err=%v, want true/nil: the add-on had already stopped billing", ended, err)
	}
	if store.clearedCalls != 1 {
		t.Fatal("local plan was not cleared")
	}
}

func TestCancelStripeSubscriptionTreatsMissingAsCancelled(t *testing.T) {
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.Method == http.MethodGet && r.URL.Path == "/v1/customers/cus_known" {
			_, _ = w.Write([]byte(`{"id":"cus_known","object":"customer"}`))
			return
		}
		w.WriteHeader(http.StatusNotFound)
		_, _ = w.Write([]byte(`{"error":{"type":"invalid_request_error","code":"resource_missing","message":"No such subscription"}}`))
	}))
	if err := newStripeAPI("sk_test").cancelStripeSubscription(context.Background(), "sub_gone", "cus_known"); err != nil {
		t.Fatalf("err=%v, want nil for a subscription Stripe no longer has", err)
	}
}
