package billing

import (
	"context"
	"errors"
	"testing"

	"github.com/stripe/stripe-go/v82"
)

type failingRefundSupportSpy struct {
	supportOpsStoreSpy
	recordErr error
}

func (s *failingRefundSupportSpy) RecordRefund(ctx context.Context, rec RefundRecord) error {
	if s.recordErr != nil {
		return s.recordErr
	}
	return s.supportOpsStoreSpy.RecordRefund(ctx, rec)
}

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
	if err := h.recordWebhookRefundMovements(context.Background(), "prof-1", full, []string{"cs_full_1"}, "refund", "", 0); err != nil {
		t.Fatal(err)
	}

	// Partial refund without expanded Refunds list synthesizes a deterministic idempotent key.
	partial := &stripe.Charge{
		ID:             "ch_part_1",
		Amount:         4900,
		AmountRefunded: 1500,
		Currency:       stripe.CurrencyUSD,
		Customer:       &stripe.Customer{ID: "cus_1"},
	}
	if err := h.recordWebhookRefundMovements(context.Background(), "prof-1", partial, []string{"cs_part_1"}, "refund", "", 0); err != nil {
		t.Fatal(err)
	}

	// A second cumulative partial refund records only the delta (1000), not the full 2500.
	partial2 := &stripe.Charge{
		ID:             "ch_part_1",
		Amount:         4900,
		AmountRefunded: 2500,
		Currency:       stripe.CurrencyUSD,
		Customer:       &stripe.Customer{ID: "cus_1"},
	}
	if err := h.recordWebhookRefundMovements(context.Background(), "prof-1", partial2, []string{"cs_part_1"}, "refund", "", 0); err != nil {
		t.Fatal(err)
	}

	// Chargeback dispute records dispute id and session id.
	disputeCharge := &stripe.Charge{
		ID:       "ch_disp_1",
		Amount:   4900,
		Currency: stripe.CurrencyUSD,
		Customer: &stripe.Customer{ID: "cus_1"},
	}
	if err := h.recordWebhookRefundMovements(context.Background(), "prof-1", disputeCharge, []string{"cs_disp_1"}, "dispute", "dp_1", 4900); err != nil {
		t.Fatal(err)
	}

	if len(spy.refunds) != 4 {
		t.Fatalf("got %d recorded movements, want 4: %+v", len(spy.refunds), spy.refunds)
	}
	if r := spy.refunds[0]; r.StripeRefundID != "re_full_1" || r.StripeSessionID != "cs_full_1" || r.AmountCents != 4900 || r.Status != "succeeded" {
		t.Fatalf("unexpected full refund record: %+v", r)
	}
	if r := spy.refunds[1]; r.StripeRefundID != "ch_part_1:refund:1500" || r.StripeSessionID != "cs_part_1" || r.AmountCents != 1500 || r.Status != "succeeded" {
		t.Fatalf("unexpected partial refund record: %+v", r)
	}
	if r := spy.refunds[2]; r.StripeRefundID != "ch_part_1:refund:2500" || r.AmountCents != 1000 || r.Status != "succeeded" {
		t.Fatalf("expected delta refund of 1000, got: %+v", r)
	}
	if r := spy.refunds[3]; r.StripeRefundID != "dp_1" || r.StripeSessionID != "cs_disp_1" || r.AmountCents != 4900 || r.Reason != "dispute" {
		t.Fatalf("unexpected dispute record: %+v", r)
	}
}

func TestRecordWebhookRefundMovementsReturnsDBError(t *testing.T) {
	want := errors.New("db down")
	h := &Handler{support: &failingRefundSupportSpy{recordErr: want}}
	ch := &stripe.Charge{ID: "ch_err", Amount: 4900, AmountRefunded: 4900, Currency: stripe.CurrencyUSD}
	err := h.recordWebhookRefundMovements(context.Background(), "prof-1", ch, nil, "refund", "", 0)
	if !errors.Is(err, want) {
		t.Fatalf("got err=%v, want %v", err, want)
	}
}
