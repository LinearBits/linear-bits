package billing

import (
	"context"
	"testing"

	"github.com/stripe/stripe-go/v82"
)

func TestRecordWebhookRefundMovementsLinksSessionIDForFullPartialAndDispute(t *testing.T) {
	spy := &supportOpsStoreSpy{}
	h := &Handler{support: spy}

	// Full/expanded refund records StripeRefundID and StripeSessionID.
	full := &stripe.Charge{
		ID:             "ch_full_1",
		Amount:         4900,
		AmountRefunded: 4900,
		Currency:       stripe.CurrencyUSD,
		Customer:       &stripe.Customer{ID: "cus_1"},
		Refunds: &stripe.RefundList{Data: []*stripe.Refund{
			{ID: "re_full_1", Amount: 4900, Currency: stripe.CurrencyUSD, Status: stripe.RefundStatusSucceeded, Reason: stripe.RefundReasonRequestedByCustomer},
		}},
	}
	h.recordWebhookRefundMovements(context.Background(), "prof-1", full, []string{"cs_full_1"}, "refund", "", 0)

	// Partial refund without expanded Refunds list synthesizes a deterministic idempotent key.
	partial := &stripe.Charge{
		ID:             "ch_part_1",
		Amount:         4900,
		AmountRefunded: 1500,
		Currency:       stripe.CurrencyUSD,
		Customer:       &stripe.Customer{ID: "cus_1"},
	}
	h.recordWebhookRefundMovements(context.Background(), "prof-1", partial, []string{"cs_part_1"}, "refund", "", 0)

	// Chargeback dispute records dispute id and session id.
	disputeCharge := &stripe.Charge{
		ID:       "ch_disp_1",
		Amount:   4900,
		Currency: stripe.CurrencyUSD,
		Customer: &stripe.Customer{ID: "cus_1"},
	}
	h.recordWebhookRefundMovements(context.Background(), "prof-1", disputeCharge, []string{"cs_disp_1"}, "dispute", "dp_1", 4900)

	if len(spy.refunds) != 3 {
		t.Fatalf("got %d recorded movements, want 3: %+v", len(spy.refunds), spy.refunds)
	}
	if r := spy.refunds[0]; r.StripeRefundID != "re_full_1" || r.StripeSessionID != "cs_full_1" || r.AmountCents != 4900 || r.Status != "succeeded" {
		t.Fatalf("unexpected full refund record: %+v", r)
	}
	if r := spy.refunds[1]; r.StripeRefundID != "ch_part_1:refund:1500" || r.StripeSessionID != "cs_part_1" || r.AmountCents != 1500 || r.Status != "succeeded" {
		t.Fatalf("unexpected partial refund record: %+v", r)
	}
	if r := spy.refunds[2]; r.StripeRefundID != "dp_1" || r.StripeSessionID != "cs_disp_1" || r.AmountCents != 4900 || r.Reason != "dispute" {
		t.Fatalf("unexpected dispute record: %+v", r)
	}
}
