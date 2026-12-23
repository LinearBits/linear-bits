package billing

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82"
)

type capturingAlertSink struct {
	keys     []string
	severity []string
	messages []string
}

func (s *capturingAlertSink) Alert(_ context.Context, key, severity, _, message string) {
	s.keys = append(s.keys, key)
	s.severity = append(s.severity, severity)
	s.messages = append(s.messages, message)
}

// A failed renewal pages the operator even when the customer has no mailable
// address — that is the case most likely to become a chargeback.
func TestPaymentFailedAlertsOperatorWithoutARecipient(t *testing.T) {
	h := newTestHandler()
	sink := &capturingAlertSink{}
	WithAlertSink(sink)(h)
	h.notifyPaymentFailed(context.Background(), &stripe.Invoice{
		ID:        "in_123",
		Customer:  &stripe.Customer{ID: "cus_123"},
		AmountDue: 1700,
		Currency:  stripe.CurrencyUSD,
	})
	if len(sink.keys) != 1 || sink.keys[0] != "billing.payment_failed.in_123" || sink.severity[0] != "warning" {
		t.Fatalf("alerts = %v / %v", sink.keys, sink.severity)
	}
	if !strings.Contains(sink.messages[0], "in_123") || !strings.Contains(sink.messages[0], "cus_123") {
		t.Fatalf("message lacks identifiers: %q", sink.messages[0])
	}
}

// A dispute is acknowledged to Stripe and paged as critical, keyed per dispute.
func TestDisputeWebhookAlertsOperatorAfterRevocation(t *testing.T) {
	h := newTestHandler()
	sink := &capturingAlertSink{}
	WithAlertSink(sink)(h)
	r := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil)
	event := stripe.Event{ID: "evt_dispute", Type: "charge.dispute.created", Data: &stripe.EventData{
		Raw: []byte(`{"id":"dp_1","amount":1700,"currency":"usd","reason":"fraudulent","charge":{"id":"ch_1"}}`),
	}}
	code, err := h.applyWebhookEvent(r, event)
	if err != nil || code != 0 {
		t.Fatalf("applyWebhookEvent = (%d, %v)", code, err)
	}
	if len(sink.keys) != 1 || sink.keys[0] != "billing.dispute.dp_1" || sink.severity[0] != "critical" {
		t.Fatalf("alerts = %v / %v", sink.keys, sink.severity)
	}
	if !strings.Contains(sink.messages[0], "fraudulent") || !strings.Contains(sink.messages[0], "ch_1") {
		t.Fatalf("message %q", sink.messages[0])
	}
}

// With no sink wired the handler stays silent and never panics.
func TestAlertsAreOptional(t *testing.T) {
	h := newTestHandler()
	h.notifyPaymentFailed(context.Background(), &stripe.Invoice{ID: "in_1", Customer: &stripe.Customer{ID: "cus_1"}})
	h.alertDispute(context.Background(), "dp", "ch", 0, "usd", "")
}

// Smart Retries fire invoice.payment_failed per attempt, days apart: one
// dunning cycle pages once and mails only on the first and the final attempt.
func TestPaymentFailedRetriesPageOnceAndMailFirstAndFinal(t *testing.T) {
	h := NewHandler(resolvingBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
	WithSupportOpsStore(&supportOpsStoreSpy{email: "billing@example.com"})(h)
	mailer := &capturingMailer{}
	WithLifecycleMailer(mailer)(h)
	sink := &capturingAlertSink{}
	WithAlertSink(sink)(h)
	next := time.Now().Add(72 * time.Hour).Unix()
	for attempt, nextAttempt := range []int64{next, next, next, 0} {
		h.notifyPaymentFailed(context.Background(), &stripe.Invoice{
			ID: "in_retry", Customer: &stripe.Customer{ID: "cus_retry"}, AmountDue: 1700, Currency: stripe.CurrencyUSD,
			AttemptCount: int64(attempt + 1), NextPaymentAttempt: nextAttempt,
		})
	}
	if len(sink.keys) != 1 {
		t.Fatalf("pages = %v, want one per dunning cycle", sink.keys)
	}
	if len(mailer.sent) != 2 {
		t.Fatalf("mails = %d, want first and final only", len(mailer.sent))
	}
}
