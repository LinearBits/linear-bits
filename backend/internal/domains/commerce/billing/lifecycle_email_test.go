package billing

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// resolvingBillingStore answers GetByStripeCustomerID with a fixed profile so
// billingEmailFor's lookup succeeds — noopBillingStore always returns nil,
// which is right for tests that want the "no recipient" path but wrong for a
// test that needs to inspect what actually gets sent.
type resolvingBillingStore struct{ noopBillingStore }

func (resolvingBillingStore) GetByStripeCustomerID(context.Context, string) (*BillingState, error) {
	return &BillingState{ProfileID: "profile-cancelled"}, nil
}

// capturingMailer records every send instead of touching the network, so a
// test can assert on the actual copy a customer would read.
type capturingMailer struct{ sent []LifecycleMail }

func (*capturingMailer) Available() bool { return true }

func (m *capturingMailer) SendNotification(_ context.Context, _ string, data LifecycleMail) error {
	m.sent = append(m.sent, data)
	return nil
}

func TestTrialEndingEmailDirectsCustomerToExactBillingTerms(t *testing.T) {
	h := NewHandler(resolvingBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
	WithSupportOpsStore(&supportOpsStoreSpy{email: "trial@example.com"})(h)
	mailer := &capturingMailer{}
	WithLifecycleMailer(mailer)(h)
	listedAmount := formatMoney(12345, string(stripe.CurrencyUSD))

	h.notifyTrialWillEnd(context.Background(), &stripe.Subscription{
		Customer: &stripe.Customer{ID: "cus_trial"},
		TrialEnd: time.Now().Add(72 * time.Hour).Unix(),
		Items: &stripe.SubscriptionItemList{Data: []*stripe.SubscriptionItem{{
			Price: &stripe.Price{UnitAmount: 12345, Currency: stripe.CurrencyUSD},
		}}},
	})

	if len(mailer.sent) != 1 {
		t.Fatalf("sent %d lifecycle mails, want 1", len(mailer.sent))
	}
	mail := mailer.sent[0]
	for _, want := range []string{"scheduled to continue", "billing page", "exact renewal price", "plan terms", "keep trial access"} {
		if !strings.Contains(mail.Message, want) {
			t.Errorf("message missing %q: %q", want, mail.Message)
		}
	}
	if strings.Contains(mail.Message, listedAmount) || strings.Contains(strings.ToLower(mail.Message), "will be charged") {
		t.Fatalf("message presents a catalog item price as the exact charge: %q", mail.Message)
	}
	if !strings.Contains(mail.Title, "in 3 days") {
		t.Fatalf("title should round the 72-hour reminder up to 3 days: %q", mail.Title)
	}
	if mail.ActionText != "Review billing details" || mail.ActionURL != "https://app.example.com/profile#billing" {
		t.Fatalf("action = (%q, %q)", mail.ActionText, mail.ActionURL)
	}
}

func TestTrialEndingEmailToCancelledTrialSaysNoCharge(t *testing.T) {
	trialEnd := time.Now().Add(72 * time.Hour).Unix()
	for name, sub := range map[string]*stripe.Subscription{
		"cancel at period end": {Status: stripe.SubscriptionStatusTrialing, CancelAtPeriodEnd: true, TrialEnd: trialEnd},
		"cancel at trial end":  {Status: stripe.SubscriptionStatusTrialing, CancelAt: trialEnd, TrialEnd: trialEnd},
	} {
		t.Run(name, func(t *testing.T) {
			h := NewHandler(resolvingBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
			WithSupportOpsStore(&supportOpsStoreSpy{email: "trial@example.com"})(h)
			mailer := &capturingMailer{}
			WithLifecycleMailer(mailer)(h)
			sub.Customer = &stripe.Customer{ID: "cus_trial"}

			h.notifyTrialWillEnd(context.Background(), sub)

			if len(mailer.sent) != 1 {
				t.Fatalf("sent %d lifecycle mails, want 1", len(mailer.sent))
			}
			mail := mailer.sent[0]
			if strings.Contains(mail.Message, "scheduled to continue") {
				t.Fatalf("a cancelled trial was told it will continue: %q", mail.Message)
			}
			if !strings.Contains(mail.Message, "will not be charged") {
				t.Fatalf("message must confirm no charge: %q", mail.Message)
			}
		})
	}

	h := NewHandler(resolvingBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
	WithSupportOpsStore(&supportOpsStoreSpy{email: "trial@example.com"})(h)
	mailer := &capturingMailer{}
	WithLifecycleMailer(mailer)(h)
	h.notifyTrialWillEnd(context.Background(), &stripe.Subscription{
		Customer: &stripe.Customer{ID: "cus_trial"}, Status: stripe.SubscriptionStatusCanceled, TrialEnd: trialEnd,
	})
	if len(mailer.sent) != 0 {
		t.Fatalf("an ended subscription got a trial reminder: %+v", mailer.sent)
	}
}

func TestPaymentFailedEmailAvoidsSpeculationAndRestorationGuarantees(t *testing.T) {
	h := NewHandler(resolvingBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
	WithSupportOpsStore(&supportOpsStoreSpy{email: "billing@example.com"})(h)
	mailer := &capturingMailer{}
	WithLifecycleMailer(mailer)(h)

	h.notifyPaymentFailed(context.Background(), &stripe.Invoice{
		Customer:           &stripe.Customer{ID: "cus_failed"},
		AmountDue:          4900,
		Currency:           stripe.CurrencyUSD,
		NextPaymentAttempt: time.Now().Add(24 * time.Hour).Unix(),
		HostedInvoiceURL:   "https://invoice.stripe.test/i_123",
	})

	if len(mailer.sent) != 1 {
		t.Fatalf("sent %d lifecycle mails, want 1", len(mailer.sent))
	}
	mail := mailer.sent[0]
	for _, want := range []string{"Review the invoice", "current payment and access status", "account data has not been deleted"} {
		if !strings.Contains(mail.Message, want) {
			t.Errorf("message missing %q: %q", want, mail.Message)
		}
	}
	for _, forbidden := range []string{"expired card", "bank hold", "restores everything immediately"} {
		if strings.Contains(strings.ToLower(mail.Message), forbidden) {
			t.Errorf("message contains unsupported claim %q: %q", forbidden, mail.Message)
		}
	}
	if mail.ActionURL != "https://invoice.stripe.test/i_123" || mail.ActionText != "Update payment method" {
		t.Fatalf("action = (%q, %q)", mail.ActionText, mail.ActionURL)
	}
}

// The cancellation email must never promise that solve history keeps a
// problem free: access has never depended on solve history, only on current
// free-tier membership (paywall_positional.go freeSetPracticeable), so a
// customer who reopens a solved problem after reading that promise would find
// it locked. What IS true — nothing is deleted, practice reverts to the free
// tier — is what the copy should say instead.
func TestSubscriptionCanceledEmailDoesNotPromiseSolvedProblemsStayFree(t *testing.T) {
	h := NewHandler(resolvingBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
	WithSupportOpsStore(&supportOpsStoreSpy{email: "cancelled@example.com"})(h)
	mailer := &capturingMailer{}
	WithLifecycleMailer(mailer)(h)

	h.notifySubscriptionCanceled(context.Background(), &stripe.Subscription{
		Customer: &stripe.Customer{ID: "cus_cancelled"},
	})

	if len(mailer.sent) != 1 {
		t.Fatalf("sent %d lifecycle mails, want 1", len(mailer.sent))
	}
	mail := mailer.sent[0]
	message := mail.Message
	if strings.Contains(message, "every problem you have solved") {
		t.Fatalf("message still promises solved problems stay free: %q", message)
	}
	if strings.Contains(strings.ToLower(message), "the free tier keeps all of it") {
		t.Fatalf("message still claims the free tier keeps everything solved: %q", message)
	}
	if strings.Contains(strings.ToLower(message), "will not be billed again") {
		t.Fatalf("message ignores possible outstanding billing: %q", message)
	}
	for _, want := range []string{"recurring access is no longer active", "invoice or balance already issued", "remain saved", "free tier"} {
		if !strings.Contains(strings.ToLower(message), strings.ToLower(want)) {
			t.Errorf("message missing %q: %q", want, message)
		}
	}
	if mail.ActionText != "Review billing and access" {
		t.Fatalf("action text = %q", mail.ActionText)
	}
}

// recordedPlanStore holds one profile's plan row. Both lookups answer it, and
// ClearSubscription drops the plan the way the ClearSubscription query does.
type recordedPlanStore struct {
	noopBillingStore
	state BillingState
}

func (s *recordedPlanStore) GetByStripeCustomerID(context.Context, string) (*BillingState, error) {
	state := s.state
	return &state, nil
}

func (s *recordedPlanStore) GetByProfileID(context.Context, string) (*BillingState, error) {
	state := s.state
	return &state, nil
}

func (s *recordedPlanStore) ClearSubscription(context.Context, string) error {
	s.state.PlanID, s.state.SubscriptionStatus, s.state.StripeSubscriptionID = PlanFree, "none", ""
	s.state.CurrentPeriodEnd = nil
	return nil
}

// A recurring add-on bought through Checkout is its own Stripe subscription.
// Its deletion must not mail a still-paying plan subscriber that their plan
// has ended and practice has dropped to the free tier. Neither may a
// duplicate plan subscription's while the recorded one keeps billing.
func TestSubscriptionDeletedWebhookMailsOnlyForPlanSubscriptions(t *testing.T) {
	cases := []struct {
		name     string
		metadata map[string]string
		recorded string
		wantMail int
	}{
		{name: "plan", metadata: map[string]string{"profile_id": "p1", "plan_id": "pro"}, recorded: "sub_plan", wantMail: 1},
		{name: "addon", metadata: map[string]string{"profile_id": "p1", "kind": "addon_recurring", "offer_id": "offer_x"}, recorded: "sub_plan", wantMail: 0},
		{name: "duplicate", metadata: map[string]string{"profile_id": "p1", "plan_id": "pro"}, recorded: "sub_kept", wantMail: 0},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			store := &recordedPlanStore{state: BillingState{
				ProfileID: "p1", PlanID: PlanPro, SubscriptionStatus: "active",
				StripeCustomerID: "cus_member", StripeSubscriptionID: tc.recorded,
			}}
			h := NewHandler(store, addonTestAuth{}, config.Config{})
			WithSupportOpsStore(&supportOpsStoreSpy{email: "member@example.com"})(h)
			mailer := &capturingMailer{}
			WithLifecycleMailer(mailer)(h)
			raw, err := json.Marshal(map[string]any{
				"id": "sub_" + tc.name, "object": "subscription", "status": "canceled",
				"customer": "cus_member", "metadata": tc.metadata,
			})
			if err != nil {
				t.Fatal(err)
			}
			code, applyErr := h.applyWebhookEvent(httptest.NewRequest(http.MethodPost, "/", nil), stripe.Event{
				ID: "evt_" + tc.name, Type: "customer.subscription.deleted",
				Created: time.Now().Unix(), Data: &stripe.EventData{Raw: raw},
			})
			if code != 0 || applyErr != nil {
				t.Fatalf("applyWebhookEvent = (%d, %v)", code, applyErr)
			}
			if len(mailer.sent) != tc.wantMail {
				t.Fatalf("sent %d cancellation mails, want %d", len(mailer.sent), tc.wantMail)
			}
		})
	}
}

// A bank debit that failed after Checkout completed was only logged: the
// customer was never told their purchase did not go through.
func TestAsyncCheckoutPaymentFailureMailsTheCustomer(t *testing.T) {
	h := NewHandler(resolvingBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
	WithSupportOpsStore(&supportOpsStoreSpy{email: "billing@example.com"})(h)
	mailer := &capturingMailer{}
	WithLifecycleMailer(mailer)(h)
	raw, err := json.Marshal(map[string]any{
		"id": "cs_async", "object": "checkout.session", "customer": "cus_async", "payment_status": "unpaid",
	})
	if err != nil {
		t.Fatal(err)
	}
	code, err := h.applyWebhookEvent(httptest.NewRequest(http.MethodPost, "/", nil), stripe.Event{
		ID: "evt_async_failed", Type: "checkout.session.async_payment_failed", Data: &stripe.EventData{Raw: raw},
	})
	if code != 0 || err != nil {
		t.Fatalf("applyWebhookEvent = (%d, %v)", code, err)
	}
	if len(mailer.sent) != 1 || mailer.sent[0].Tone != "warning" ||
		!strings.Contains(mailer.sent[0].Message, "purchase was not completed") {
		t.Fatalf("sent = %+v, want one warning mail saying the purchase did not complete", mailer.sent)
	}
}
