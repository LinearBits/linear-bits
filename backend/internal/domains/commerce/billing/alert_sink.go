package billing

import (
	"context"
	"fmt"
	"strings"
)

// AlertSink pages an operator about a billing event that needs a person
// today, not in tomorrow's report: a renewal that failed, a chargeback. It is
// the slice of opsalert the billing handler needs; the app wires the adapter.
//
// Every call is best-effort by the same rule as lifecycle mail: a paging
// failure must never fail the Stripe webhook that carried the event.
type AlertSink interface {
	Alert(ctx context.Context, key, severity, title, message string)
}

// SetAlertSink wires operator alerts. Nil disables them.
func (h *Handler) SetAlertSink(sink AlertSink) { h.alerts = sink }

func (h *Handler) alert(ctx context.Context, key, severity, title, message string) {
	if h == nil || h.alerts == nil {
		return
	}
	h.alerts.Alert(ctx, key, severity, title, message)
}

// alertPaymentFailed is the operator side of notifyPaymentFailed. Keyed per
// invoice so one customer's dunning cycle pages once, and a second customer's
// failure the same hour still pages.
func (h *Handler) alertPaymentFailed(ctx context.Context, invoiceID, customerID string, amountDue int64, currency string) {
	h.alert(ctx, "billing.payment_failed."+strings.TrimSpace(invoiceID), "warning",
		"A renewal payment failed",
		fmt.Sprintf("Invoice %s for customer %s: %s could not be collected. Stripe is retrying; the customer has been mailed.",
			invoiceID, customerID, formatMoney(amountDue, currency)))
}

// alertDuplicatePlanSubscription fires when a second plan subscription took
// over a profile whose first one was still billing. Keyed per profile so the
// flip-flop of later events pages once per debounce window, not per event.
func (h *Handler) alertDuplicatePlanSubscription(ctx context.Context, profileID, customerID, previous, current string) {
	h.alert(ctx, "billing.duplicate_subscription."+strings.TrimSpace(profileID), "critical",
		"A customer may be paying for two plan subscriptions",
		fmt.Sprintf("Profile %s (customer %s) moved from subscription %s to %s while both were billing. "+
			"Check both in the Stripe dashboard, then cancel and refund the duplicate.",
			profileID, firstNonEmpty(customerID, "unknown"), previous, current))
}

// alertDispute fires on charge.dispute.created. A dispute is money already
// gone plus a fee, with a response deadline, so it is critical.
func (h *Handler) alertDispute(ctx context.Context, disputeID, chargeID string, amount int64, currency, reason string) {
	h.alert(ctx, "billing.dispute."+strings.TrimSpace(disputeID), "critical",
		"A charge was disputed",
		fmt.Sprintf("Dispute %s on charge %s for %s (reason: %s). Entitlements were revoked; respond in the Stripe dashboard before the evidence deadline.",
			disputeID, chargeID, formatMoney(amount, currency), firstNonEmpty(reason, "unspecified")))
}
