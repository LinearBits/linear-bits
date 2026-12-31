package billing

import (
	"context"
	"errors"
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
	for s, err := range h.stripe.client.V1CheckoutSessions.List(sctx, listParams) {
		if err != nil {
			return nil, fmt.Errorf("list checkout sessions for charge %s: %w", ch.ID, err)
		}
		if s != nil && s.ID != "" {
			refs = append(refs, s.ID)
		}
	}
	return refs, nil
}

// recordWebhookRefundMovements idempotently writes Stripe-initiated refunds
// (full or partial) and chargeback disputes to billing.refunds so the ERP
// revenue poster books credit notes for off-dashboard money movements as well
// as support-issued refunds. Returns an error when ledger writes or Stripe
// refund listing fail so Stripe retries instead of dropping rows.
func (h *Handler) recordWebhookRefundMovements(ctx context.Context, profileID string, ch *stripe.Charge, refs []string, reason, movementID string, movementAmount int64) error {
	if h.support == nil || ch == nil || ch.ID == "" {
		return nil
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
	var writeErrs []error
	write := func(rec RefundRecord) {
		writeCtx, cancel := detachedWriteContext(ctx)
		defer cancel()
		if err := h.support.RecordRefund(writeCtx, rec); err != nil {
			slog.ErrorContext(ctx, "billing: webhook refund ledger write failed",
				"refund", rec.StripeRefundID, "charge", rec.StripeChargeID, "profile", profileID, "error", err)
			writeErrs = append(writeErrs, err)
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
			return nil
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
		return errors.Join(writeErrs...)
	}
	wrote := false
	writeRefund := func(rf *stripe.Refund) {
		if rf == nil || rf.ID == "" || rf.Amount <= 0 || string(rf.Status) != "succeeded" {
			return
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
	if ch.Refunds != nil && !ch.Refunds.HasMore && len(ch.Refunds.Data) > 0 {
		for _, rf := range ch.Refunds.Data {
			writeRefund(rf)
		}
	} else if ch.AmountRefunded > 0 && h.secret != "" && h.stripe != nil && h.stripe.client != nil {
		sctx, cancel := boundStripeContext(ctx)
		listParams := &stripe.RefundListParams{Charge: stripe.String(ch.ID)}
		for rf, err := range h.stripe.client.V1Refunds.List(sctx, listParams) {
			if err != nil {
				cancel()
				return fmt.Errorf("list refunds for charge %s: %w", ch.ID, err)
			}
			writeRefund(rf)
		}
		cancel()
	}
	if !wrote && ch.AmountRefunded > 0 {
		syntheticID := ch.ID + ":refund:" + strconv.FormatInt(ch.AmountRefunded, 10)
		amount := ch.AmountRefunded
		if profileID != "" {
			existing, err := h.support.ListRefunds(ctx, profileID, 200)
			if err != nil {
				return fmt.Errorf("list recorded refunds for charge %s: %w", ch.ID, err)
			}
			var alreadyRecorded int64
			for _, rec := range existing {
				if rec.StripeChargeID != ch.ID || rec.Status != "succeeded" {
					continue
				}
				if rec.StripeRefundID == syntheticID {
					return errors.Join(writeErrs...)
				}
				alreadyRecorded += rec.AmountCents
			}
			amount = ch.AmountRefunded - alreadyRecorded
			if amount <= 0 {
				return errors.Join(writeErrs...)
			}
		}
		write(RefundRecord{
			ProfileID:        profileID,
			StripeChargeID:   ch.ID,
			StripeSessionID:  sessionID,
			StripeRefundID:   syntheticID,
			StripeCustomerID: customerID,
			AmountCents:      amount,
			Currency:         currency,
			Reason:           "refund",
			Note:             "Stripe webhook refund",
			Status:           "succeeded",
			CreatedAt:        time.Now().UTC(),
		})
	}
	return errors.Join(writeErrs...)
}
