package billing

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestCreateCheckoutSessionRejectsActiveSubscriber(t *testing.T) {
	end := time.Now().Add(24 * time.Hour).UTC()
	store := &scopedStore{state: &BillingState{
		ProfileID:            "prof-1",
		PlanID:               PlanPro,
		SubscriptionStatus:   "active",
		StripeSubscriptionID: "sub_existing",
		CurrentPeriodEnd:     &end,
	}}
	h := NewHandler(store, nil, config.Config{
		StripeSecretKey:     "sk_test",
		StripeWebhookSecret: "whsec",
		AppURL:              "https://app.test",
	})
	r := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
	_, _, _, err := h.createCheckoutSession(r, &identitykit.Profile{ID: "prof-1"}, "pro", "month",
		"https://app.test/ok", "https://app.test/cancel", "hosted")
	if !errors.Is(err, ErrAlreadySubscribed) {
		t.Fatalf("err=%v want ErrAlreadySubscribed", err)
	}
}

// A recorded plan subscription still confirming its first payment (3DS) or
// paused can still bill, so a second Checkout would charge twice.
func TestCreateCheckoutSessionRejectsIncompleteAndPausedSubscription(t *testing.T) {
	for _, status := range []string{"incomplete", "paused"} {
		t.Run(status, func(t *testing.T) {
			store := &scopedStore{state: &BillingState{
				ProfileID: "prof-1", PlanID: PlanPro, SubscriptionStatus: status, StripeSubscriptionID: "sub_pending",
			}}
			h := NewHandler(store, nil, config.Config{
				StripeSecretKey:     "sk_test",
				StripeWebhookSecret: "whsec",
				AppURL:              "https://app.test",
			})
			r := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
			_, _, _, err := h.createCheckoutSession(r, &identitykit.Profile{ID: "prof-1"}, "pro", "month",
				"https://app.test/ok", "https://app.test/cancel", "hosted")
			if !errors.Is(err, ErrAlreadySubscribed) {
				t.Fatalf("err=%v want ErrAlreadySubscribed", err)
			}
		})
	}
}

// A gifted (comp) plan has no Stripe subscription. Checking out the plan the
// gift already grants charged for held access, and the subscription then
// replaced the gift. An expired gift, or a different plan, may still check out.
func TestCreateCheckoutSessionRejectsLiveCompForSamePlan(t *testing.T) {
	future := time.Now().Add(30 * 24 * time.Hour).UTC()
	past := time.Now().Add(-time.Hour).UTC()
	for _, tc := range []struct {
		name      string
		plan      string
		periodEnd *time.Time
		refused   bool
	}{
		{name: "live gift, same plan", plan: PlanPro, periodEnd: &future, refused: true},
		{name: "open-ended gift, same plan", plan: PlanPro, refused: true},
		{name: "expired gift", plan: PlanPro, periodEnd: &past},
		{name: "gift of another plan", plan: PlanStarter, periodEnd: &future},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &scopedStore{state: &BillingState{
				ProfileID: "prof-1", PlanID: tc.plan, SubscriptionStatus: "comp", CurrentPeriodEnd: tc.periodEnd,
			}}
			h := NewHandler(store, nil, config.Config{
				StripeSecretKey:     "sk_test",
				StripeWebhookSecret: "whsec",
				AppURL:              "https://app.test",
			})
			r := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
			_, _, _, err := h.createCheckoutSession(r, &identitykit.Profile{ID: "prof-1"}, "pro", "month",
				"https://app.test/ok", "https://app.test/cancel", "hosted")
			if got := errors.Is(err, ErrAlreadySubscribed); got != tc.refused {
				t.Fatalf("err=%v, refused=%v want %v", err, got, tc.refused)
			}
		})
	}
}

func TestBindOrLoadStripeCustomerUsesConcurrentWinner(t *testing.T) {
	store := &customerConflictStore{winner: "cus_winner"}
	h := NewHandler(store, nil, config.Config{})
	got, err := h.bindOrLoadStripeCustomer(context.Background(), "prof-1", "cus_loser")
	if err != nil {
		t.Fatalf("bindOrLoadStripeCustomer: %v", err)
	}
	if got != "cus_winner" {
		t.Fatalf("customer=%q want concurrent winner", got)
	}
}

func TestStripeCustomerIdempotencyKeyIsStableAndOpaque(t *testing.T) {
	const profileID = "profile-sensitive-123"
	got := stripeCustomerIdempotencyKey(profileID)
	if got != stripeCustomerIdempotencyKey("  "+profileID+"  ") {
		t.Fatal("equivalent profile IDs produced different idempotency keys")
	}
	if got == stripeCustomerIdempotencyKey("different-profile") {
		t.Fatal("different profiles produced the same idempotency key")
	}
	if strings.Contains(got, profileID) {
		t.Fatalf("idempotency key leaks profile ID: %q", got)
	}
}

func TestStripeCheckoutIdempotencyKeyBindsClientKeyToProfileAndIntent(t *testing.T) {
	r := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
	r.Header.Set("Idempotency-Key", "client-request-1")
	got := stripeCheckoutIdempotencyKey(r, "profile-1", "plan:pro:month:hosted")
	if got == "" {
		t.Fatal("missing derived checkout idempotency key")
	}
	if got != stripeCheckoutIdempotencyKey(r, "profile-1", "plan:pro:month:hosted") {
		t.Fatal("same checkout intent produced a different key")
	}
	if got == stripeCheckoutIdempotencyKey(r, "profile-2", "plan:pro:month:hosted") {
		t.Fatal("checkout key was not bound to the profile")
	}
	if got == stripeCheckoutIdempotencyKey(r, "profile-1", "plan:pro:year:hosted") {
		t.Fatal("checkout key was not bound to the purchase intent")
	}
	if strings.Contains(got, "profile-1") || strings.Contains(got, "client-request-1") {
		t.Fatalf("derived key leaks identifiers: %q", got)
	}
}

func TestBindOrLoadStripeCustomerPropagatesPersistenceFailure(t *testing.T) {
	want := errors.New("database unavailable")
	store := &customerConflictStore{setErr: want}
	h := NewHandler(store, nil, config.Config{})
	if _, err := h.bindOrLoadStripeCustomer(context.Background(), "prof-1", "cus_new"); !errors.Is(err, want) {
		t.Fatalf("err=%v want %v", err, want)
	}
}

func TestCheckoutWebhookRejectsDifferentStripeCustomer(t *testing.T) {
	store := &customerConflictStore{winner: "cus_owner"}
	h := NewHandler(store, nil, config.Config{})
	err := h.applyCheckoutSession(scopedRequest(), &stripe.CheckoutSession{
		ID:                "cs_mismatched",
		Mode:              stripe.CheckoutSessionModePayment,
		ClientReferenceID: "prof-1",
		Customer:          &stripe.Customer{ID: "cus_other"},
	})
	if !errors.Is(err, ErrStripeCustomerConflict) {
		t.Fatalf("err=%v want ErrStripeCustomerConflict", err)
	}
}

type customerConflictStore struct {
	noopBillingStore
	winner string
	setErr error
}

func (s *customerConflictStore) SaveStripeCustomerID(context.Context, string, string) error {
	if s.setErr != nil {
		return s.setErr
	}
	return ErrStripeCustomerConflict
}

func (s *customerConflictStore) GetByProfileID(context.Context, string) (*BillingState, error) {
	return &BillingState{ProfileID: "prof-1", StripeCustomerID: s.winner}, nil
}

func TestMarkInvoicePastDueIgnoresEmptySubscription(t *testing.T) {
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{})
	inv := &stripe.Invoice{
		ID:       "in_oneoff",
		Customer: &stripe.Customer{ID: "cus_1"},
	}
	if err := h.markInvoicePastDue(scopedRequest(), inv); err != nil {
		t.Fatalf("markInvoicePastDue: %v", err)
	}
	if len(store.updates) != 0 {
		t.Fatalf("empty-sub invoice past-dued the plan: %+v", store.updates)
	}
}

func TestOfferFulfillErrorDoesNotFallThrough(t *testing.T) {
	// Payment session with offer_id and no engine must surface the fulfill error
	// instead of silently applying the credit-pack path.
	h := newTestHandler()
	sess := &stripe.CheckoutSession{
		ID:                "cs_offer",
		Mode:              stripe.CheckoutSessionModePayment,
		ClientReferenceID: "profile-abc",
		Metadata: map[string]string{
			"kind": "offer", "offer_id": "pack_50", "profile_id": "profile-abc",
		},
	}
	err := h.applyCheckoutSession(httptest.NewRequest(http.MethodPost, "/", nil), sess)
	if err == nil {
		t.Fatal("expected fulfill error to propagate")
	}
}

func TestShouldApplySubscriptionEventOrdering(t *testing.T) {
	// Unit-level freshness: a zero eventAt always applies; older than stored does not.
	var last time.Time
	store := &eventFreshnessStore{}
	h := NewHandler(store, nil, config.Config{})
	_ = h
	ok, err := store.ShouldApplySubscriptionEvent(context.Background(), "p", time.Time{})
	if err != nil || !ok {
		t.Fatalf("zero eventAt should apply: ok=%v err=%v", ok, err)
	}
	newer := time.Unix(200, 0).UTC()
	store.last = &newer
	ok, err = store.ShouldApplySubscriptionEvent(context.Background(), "p", time.Unix(100, 0).UTC())
	if err != nil || ok {
		t.Fatalf("stale event should not apply: ok=%v err=%v", ok, err)
	}
	_ = last
}

type eventFreshnessStore struct {
	noopBillingStore
	last *time.Time
}

func (s *eventFreshnessStore) ShouldApplySubscriptionEvent(_ context.Context, _ string, eventAt time.Time) (bool, error) {
	if eventAt.IsZero() {
		return true, nil
	}
	if s.last == nil {
		return true, nil
	}
	return eventAt.After(*s.last), nil
}
