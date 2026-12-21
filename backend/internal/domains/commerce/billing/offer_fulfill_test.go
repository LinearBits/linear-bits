package billing

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

type recordingOfferEngine struct {
	entitlementEngine
	statuses   []string
	fulfillErr error
}

func (e *recordingOfferEngine) RecordPurchase(_ context.Context, p entitlementkit.Purchase) (string, error) {
	e.statuses = append(e.statuses, p.Status)
	return "pur_1", nil
}

func (e *recordingOfferEngine) FulfillOffer(context.Context, string, string, string, int) error {
	return e.fulfillErr
}

func TestFulfillOfferCheckoutRecordsPendingBeforeFulfilling(t *testing.T) {
	t.Parallel()
	req := httptest.NewRequest(http.MethodPost, "/", nil)
	sess := stripeCheckoutSession{id: "cs_1", metadata: map[string]string{"offer_id": "offer_pack"}, amountCents: 1200}

	failed := &recordingOfferEngine{fulfillErr: errors.New("nothing granted")}
	h := &Handler{engine: failed}
	if err := h.fulfillOfferCheckout(req, "p1", sess); err == nil {
		t.Fatal("expected fulfillOfferCheckout error")
	}
	if !slices.Equal(failed.statuses, []string{"pending"}) {
		t.Fatalf("failed statuses = %v, want [pending]", failed.statuses)
	}

	okEngine := &recordingOfferEngine{}
	h.engine = okEngine
	if err := h.fulfillOfferCheckout(req, "p1", sess); err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(okEngine.statuses, []string{"pending", "completed"}) {
		t.Fatalf("success statuses = %v, want [pending completed]", okEngine.statuses)
	}
}
