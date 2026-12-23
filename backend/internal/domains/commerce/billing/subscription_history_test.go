package billing

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

// Subscription history feeds the trial-conversion number and nothing else, so
// the properties that matter are: it records real transitions, it stays quiet
// on no-op webhooks, and it can never fail a webhook.

type historyStore struct {
	noopBillingStore
	state *BillingState
}

func (s historyStore) GetByProfileID(context.Context, string) (*BillingState, error) {
	return s.state, nil
}

func historyHandler(t *testing.T, state *BillingState) (*Handler, *supportOpsStoreSpy) {
	t.Helper()
	h := NewHandler(historyStore{state: state}, addonTestAuth{}, checkoutEnabledConfig())
	spy := &supportOpsStoreSpy{}
	WithSupportOpsStore(spy)(h)
	return h, spy
}

func TestSubscriptionTransitionRecordsTheChange(t *testing.T) {
	h, spy := historyHandler(t, &BillingState{
		ProfileID: "p1", PlanID: "pro", SubscriptionStatus: "trialing",
	})
	r := httptest.NewRequest(http.MethodPost, "/", nil)

	h.recordSubscriptionTransition(r, "p1", "pro", "active", "sub_1")

	if len(spy.subEvents) != 1 {
		t.Fatalf("recorded %d events, want 1", len(spy.subEvents))
	}
	ev := spy.subEvents[0]
	// A trial converting is the whole point of the table; both ends of the
	// transition have to be there or the funnel query cannot pair them up.
	if ev.PreviousStatus != "trialing" || ev.Status != "active" {
		t.Fatalf("transition = %q → %q, want trialing → active", ev.PreviousStatus, ev.Status)
	}
	if ev.ProfileID != "p1" || ev.StripeSubscriptionID != "sub_1" {
		t.Fatalf("event lost its identity: %+v", ev)
	}
}

func TestUnchangedSubscriptionRecordsNothing(t *testing.T) {
	// Stripe re-sends customer.subscription.updated for changes this service
	// does not model (default payment method, metadata). Recording those would
	// bury the real transitions.
	h, spy := historyHandler(t, &BillingState{
		ProfileID: "p1", PlanID: "pro", SubscriptionStatus: "active",
	})
	h.recordSubscriptionTransition(httptest.NewRequest(http.MethodPost, "/", nil),
		"p1", "pro", "active", "sub_1")

	if len(spy.subEvents) != 0 {
		t.Fatalf("recorded %d events for an unchanged subscription", len(spy.subEvents))
	}
}

func TestPlanChangeAtTheSameStatusIsRecorded(t *testing.T) {
	h, spy := historyHandler(t, &BillingState{
		ProfileID: "p1", PlanID: "starter", SubscriptionStatus: "active",
	})
	h.recordSubscriptionTransition(httptest.NewRequest(http.MethodPost, "/", nil),
		"p1", "pro", "active", "sub_1")

	if len(spy.subEvents) != 1 {
		t.Fatalf("an upgrade at the same status was not recorded")
	}
	if ev := spy.subEvents[0]; ev.PreviousPlan != "starter" || ev.PlanID != "pro" {
		t.Fatalf("plan change = %q → %q", ev.PreviousPlan, ev.PlanID)
	}
}

func TestFirstEverSubscriptionRecordsAnEmptyPrevious(t *testing.T) {
	h, spy := historyHandler(t, nil)
	h.recordSubscriptionTransition(httptest.NewRequest(http.MethodPost, "/", nil),
		"p1", "pro", "trialing", "sub_1")

	if len(spy.subEvents) != 1 {
		t.Fatalf("a first subscription was not recorded")
	}
	if got := spy.subEvents[0].PreviousStatus; got != "" {
		t.Fatalf("previous status = %q, want empty for a first subscription", got)
	}
}

func TestHistoryWriteFailureIsSwallowed(t *testing.T) {
	// A 5xx from the webhook makes Stripe retry the whole event and re-run its
	// entitlement effects. Losing a metrics row is the cheaper failure by far.
	h := NewHandler(historyStore{state: &BillingState{ProfileID: "p1", SubscriptionStatus: "trialing"}},
		addonTestAuth{}, checkoutEnabledConfig())
	WithSupportOpsStore(failingHistoryStore{})(h)

	// The assertion is simply that this does not panic and returns normally;
	// recordSubscriptionTransition has no error to return by design.
	h.recordSubscriptionTransition(httptest.NewRequest(http.MethodPost, "/", nil),
		"p1", "pro", "active", "sub_1")
}

func TestHistoryIsSkippedWithoutAStore(t *testing.T) {
	h := NewHandler(historyStore{}, addonTestAuth{}, checkoutEnabledConfig())
	h.recordSubscriptionTransition(httptest.NewRequest(http.MethodPost, "/", nil),
		"p1", "pro", "active", "sub_1")
}

type failingHistoryStore struct{}

func (failingHistoryStore) RecordRefund(context.Context, RefundRecord) error { return nil }
func (failingHistoryStore) ListRefunds(context.Context, string, int) ([]RefundRecord, error) {
	return nil, nil
}
func (failingHistoryStore) RecordSupportAudit(context.Context, SupportAuditEntry) error { return nil }
func (failingHistoryStore) ProfileEmail(context.Context, string) (string, error)        { return "", nil }
func (failingHistoryStore) RecordSubscriptionEvent(context.Context, SubscriptionEvent) error {
	return errors.New("history table is on fire")
}
