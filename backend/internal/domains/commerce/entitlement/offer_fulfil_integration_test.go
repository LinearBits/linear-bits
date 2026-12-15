package entitlement

import (
	"errors"
	"testing"
)

// An offer whose entitlement an operator switched off (or that lost its grant
// rules) committed nothing and let the webhook ACK: the customer paid and
// received nothing, with no trace anywhere.
func TestFulfillOfferThatGrantsNothingFailsPostgres(t *testing.T) {
	e, profileID, ctx := tokenIntegrationEngine(t)
	c := seedOfferRevocationCatalog(t, e, ctx, profileID)

	if _, err := e.db.Pool().Exec(ctx,
		`update billing.entitlements set active = false where key = any($1::text[])`,
		[]string{c.meterA, c.meterB}); err != nil {
		t.Fatal(err)
	}
	e.Registry.Invalidate()
	if err := e.FulfillOffer(ctx, profileID, c.oneTimeOffer, c.oneTimeSession, 1); !errors.Is(err, ErrOfferGrantsNothing) {
		t.Fatalf("offer with every entitlement off: err=%v, want ErrOfferGrantsNothing", err)
	}
	if err := e.FulfillOffer(ctx, profileID, "no-such-offer-"+profileID, c.oneTimeSession, 1); !errors.Is(err, ErrOfferGrantsNothing) {
		t.Fatalf("offer with no rules: err=%v, want ErrOfferGrantsNothing", err)
	}

	if _, err := e.db.Pool().Exec(ctx,
		`update billing.entitlements set active = true where key = any($1::text[])`,
		[]string{c.meterA, c.meterB}); err != nil {
		t.Fatal(err)
	}
	e.Registry.Invalidate()
	if err := e.FulfillOffer(ctx, profileID, c.oneTimeOffer, c.oneTimeSession, 1); err != nil {
		t.Fatalf("restored offer: %v", err)
	}
	if got, err := e.Balance(ctx, profileID, c.meterA, 0); err != nil || got != 10 {
		t.Fatalf("meter A after restore = %d, %v; want 10", got, err)
	}
}
