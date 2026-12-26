package billing

import (
	"context"
	"fmt"
	"log/slog"
	"strconv"
	"strings"
	"time"

	"github.com/stripe/stripe-go/v82"
)

func (h *Handler) chargeGrantRefs(ctx context.Context, ch *stripe.Charge) ([]string, error) {
	if ch.PaymentIntent == nil || ch.PaymentIntent.ID == "" {
		return nil, nil
	}
	sctx, cancel := boundStripeContext(ctx)
	defer cancel()
	refs := []string{}
	listParams := &stripe.CheckoutSessionListParams{
		PaymentIntent: stripe.String(ch.PaymentIntent.ID),
	}
	listParams.Context = sctx
	iter := h.stripe.checkoutSessions.List(listParams)
	for iter.Next() {
		if s := iter.CheckoutSession(); s != nil && s.ID != "" {
			refs = append(refs, s.ID)
		}
	}
	if err := iter.Err(); err != nil {
		return nil, fmt.Errorf("list checkout sessions for charge %s: %w", ch.ID, err)
	}
	return refs, nil
}

// recordWebhookRefundMovements idempotently writes Stripe-initiated refunds
// (full or partial) and chargeback disputes to billing.refunds so the ERP
// revenue poster books credit notes for off-dashboard money movements as well
// as support-issued refunds.
func (h *Handler) recordWebhookRefundMovements(ctx context.Context, profileID string, ch *stripe.Charge, refs []string, reason, movementID string, movementAmount int64) {
	if h.support == nil || ch == nil || ch.ID == "" {
		return
	}
	customerID := ""
	if ch.Customer != nil {
		customerID = ch.Customer.ID
	}
	sessionID := ""
	if len(refs) > 0 {
		sessionID = refs[0]
	}
	currency := strings.ToLower(string(ch.Currency))
	if currency == "" {
		currency = "usd"
	}
	write := func(rec RefundRecord) {
		writeCtx, cancel := detachedWriteContext(ctx)
		defer cancel()
		if err := h.support.RecordRefund(writeCtx, rec); err != nil {
			slog.Error("billing: webhook refund ledger write failed",
				"refund", rec.StripeRefundID, "charge", rec.StripeChargeID, "profile", profileID, "error", err)
		}
	}
	if reason == "dispute" {
		id := strings.TrimSpace(movementID)
		if id == "" {
			id = ch.ID + ":dispute"
		}
		amount := movementAmount
		if amount <= 0 {
			amount = ch.Amount
		}
		if amount <= 0 {
			return
		}
		write(RefundRecord{
			ProfileID:        profileID,
			StripeChargeID:   ch.ID,
			StripeSessionID:  sessionID,
			StripeRefundID:   id,
			StripeCustomerID: customerID,
			AmountCents:      amount,
			Currency:         currency,
			Reason:           "dispute",
			Note:             "Stripe chargeback dispute",
			Status:           "succeeded",
			CreatedAt:        time.Now().UTC(),
		})
		return
	}
	wrote := false
	if ch.Refunds != nil {
		for _, rf := range ch.Refunds.Data {
			if rf == nil || rf.ID == "" || rf.Amount <= 0 || string(rf.Status) != "succeeded" {
				continue
			}
			wrote = true
			rfCurrency := strings.ToLower(string(rf.Currency))
			if rfCurrency == "" {
				rfCurrency = currency
			}
			write(RefundRecord{
				ProfileID:        profileID,
				StripeChargeID:   ch.ID,
				StripeSessionID:  sessionID,
				StripeRefundID:   rf.ID,
				StripeCustomerID: customerID,
				AmountCents:      rf.Amount,
				Currency:         rfCurrency,
				Reason:           string(rf.Reason),
				Note:             "Stripe webhook refund",
				Status:           "succeeded",
				CreatedAt:        time.Now().UTC(),
			})
		}
	}
	if !wrote && ch.AmountRefunded > 0 {
		write(RefundRecord{
			ProfileID:        profileID,
			StripeChargeID:   ch.ID,
			StripeSessionID:  sessionID,
			StripeRefundID:   ch.ID + ":refund:" + strconv.FormatInt(ch.AmountRefunded, 10),
			StripeCustomerID: customerID,
			AmountCents:      ch.AmountRefunded,
			Currency:         currency,
			Reason:           "refund",
			Note:             "Stripe webhook refund",
			Status:           "succeeded",
			CreatedAt:        time.Now().UTC(),
		})
	}
}
