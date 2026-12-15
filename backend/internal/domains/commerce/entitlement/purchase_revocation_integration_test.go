package entitlement

import (
	"context"
	"fmt"
	"sync"
	"testing"
	"time"
)

// offerRevocationCatalog seeds a private service with two meters, a one-time
// offer that credits both, and a recurring add-on, all keyed by the test
// profile so parallel runs cannot collide.
type offerRevocationCatalog struct {
	meterA, meterB       string
	oneTimeOffer, addon  string
	oneTimeSession       string
	addonCheckoutSession string
}

func seedOfferRevocationCatalog(t *testing.T, e *Engine, ctx context.Context, profileID string) offerRevocationCatalog {
	t.Helper()
	c := offerRevocationCatalog{
		meterA:               "revocation_meter_a_" + profileID,
		meterB:               "revocation_meter_b_" + profileID,
		oneTimeOffer:         "revocation-pack-" + profileID,
		addon:                "revocation-addon-" + profileID,
		oneTimeSession:       "cs_pack_" + profileID,
		addonCheckoutSession: "cs_addon_" + profileID,
	}
	serviceID := "revocation-service-" + profileID
	pool := e.db.Pool()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	t.Cleanup(func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from public.profiles where id = $1::uuid`, profileID)
		_, _ = pool.Exec(bg, `delete from billing.grant_rules where source_kind = 'offer' and source_id = $1`, c.oneTimeOffer)
		_, _ = pool.Exec(bg, `delete from billing.offers where id = any($1::text[])`, []string{c.oneTimeOffer, c.addon})
		_, _ = pool.Exec(bg, `delete from billing.entitlements where key = any($1::text[])`, []string{c.meterA, c.meterB})
		_, _ = pool.Exec(bg, `delete from billing.services where id = $1`, serviceID)
	})
	exec(`insert into billing.services (id, name) values ($1, 'Revocation test')`, serviceID)
	for _, key := range []string{c.meterA, c.meterB} {
		exec(`
insert into billing.entitlements (key, service_id, kind, reset_period, display_name)
values ($1, $2, 'meter', 'never', 'Revocation meter')`, key, serviceID)
	}
	exec(`insert into billing.offers (id, kind, title, active) values ($1, 'pack_one_time', 'Revocation pack', false)`, c.oneTimeOffer)
	exec(`insert into billing.offers (id, kind, title, active) values ($1, 'addon_recurring', 'Revocation add-on', false)`, c.addon)
	exec(`
insert into billing.grant_rules (source_kind, source_id, entitlement_key, amount)
values ('offer', $1, $2, 10), ('offer', $1, $3, 4)`, c.oneTimeOffer, c.meterA, c.meterB)
	e.Registry.Invalidate()
	return c
}

func purchaseStatus(t *testing.T, e *Engine, ctx context.Context, sessionID string) string {
	t.Helper()
	var status string
	if err := e.db.Pool().QueryRow(ctx,
		`select status from billing.purchases where stripe_session_id = $1`, sessionID,
	).Scan(&status); err != nil {
		t.Fatal(err)
	}
	return status
}

// A refunded one-time purchase kept its access forever: revoking the grants left
// the purchase row 'completed', and HasOfferAccess reads the purchase row.
func TestRefundedOneTimePurchaseLosesOfferAccessPostgres(t *testing.T) {
	e, profileID, ctx := tokenIntegrationEngine(t)
	c := seedOfferRevocationCatalog(t, e, ctx, profileID)

	record := func() {
		t.Helper()
		if _, err := e.RecordPurchase(ctx, Purchase{
			ProfileID: profileID, OfferID: c.oneTimeOffer, StripeSessionID: c.oneTimeSession, Status: "completed",
		}); err != nil {
			t.Fatal(err)
		}
	}
	record()
	if !e.HasOfferAccess(ctx, profileID, c.oneTimeOffer) {
		t.Fatal("a completed one-time purchase must grant its offer")
	}

	// Another profile's refund cannot close this purchase.
	var stranger string
	if err := e.db.Pool().QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous) values ('revocation stranger', false)
returning id::text`).Scan(&stranger); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = e.db.Pool().Exec(context.Background(), `delete from public.profiles where id = $1::uuid`, stranger)
	})
	if n, err := e.MarkPurchasesRefunded(ctx, stranger, c.oneTimeSession); err != nil || n != 0 {
		t.Fatalf("stranger refund closed %d rows (err=%v)", n, err)
	}
	if !e.HasOfferAccess(ctx, profileID, c.oneTimeOffer) {
		t.Fatal("a stranger's refund revoked this profile's purchase")
	}

	n, err := e.MarkPurchasesRefunded(ctx, profileID, c.oneTimeSession)
	if err != nil || n != 1 {
		t.Fatalf("MarkPurchasesRefunded = (%d, %v), want (1, nil)", n, err)
	}
	if e.HasOfferAccess(ctx, profileID, c.oneTimeOffer) {
		t.Fatal("refunded purchase still grants its offer")
	}
	if n, err := e.MarkPurchasesRefunded(ctx, profileID, c.oneTimeSession); err != nil || n != 0 {
		t.Fatalf("re-delivered refund = (%d, %v), want a no-op", n, err)
	}

	// A replayed checkout.session.completed must not reopen it.
	record()
	if got := purchaseStatus(t, e, ctx, c.oneTimeSession); got != PurchaseRefunded {
		t.Fatalf("replayed checkout rewrote status to %q", got)
	}
	if e.HasOfferAccess(ctx, profileID, c.oneTimeOffer) {
		t.Fatal("replayed checkout reopened a refunded offer")
	}
}

// A recurring add-on's checkout also records a purchase row. That row is
// history, not access: once the subscription item is no longer active the
// add-on is gone, whatever the purchase row says.
func TestRecurringAddonPurchaseRowNeverGrantsAccessPostgres(t *testing.T) {
	e, profileID, ctx := tokenIntegrationEngine(t)
	c := seedOfferRevocationCatalog(t, e, ctx, profileID)

	if _, err := e.RecordPurchase(ctx, Purchase{
		ProfileID: profileID, OfferID: c.addon, StripeSessionID: c.addonCheckoutSession, Status: "completed",
	}); err != nil {
		t.Fatal(err)
	}
	if e.HasOfferAccess(ctx, profileID, c.addon) {
		t.Fatal("a purchase row alone opened a recurring add-on with no subscription item")
	}
	periodEnd := time.Now().UTC().Add(24 * time.Hour)
	if err := e.UpsertSubscriptionItem(ctx, SubscriptionItem{
		ProfileID: profileID, OfferID: c.addon, Quantity: 1,
		StripeSubscriptionItemID: "si_" + profileID, StripeSubscriptionID: "sub_" + profileID, Status: "active",
		CurrentPeriodEnd: &periodEnd,
	}); err != nil {
		t.Fatal(err)
	}
	if !e.HasOfferAccess(ctx, profileID, c.addon) {
		t.Fatal("an active subscription item must grant the add-on")
	}
	if err := e.CancelSubscriptionItem(ctx, profileID, c.addon); err != nil {
		t.Fatal(err)
	}
	if e.HasOfferAccess(ctx, profileID, c.addon) {
		t.Fatal("cancelled add-on stayed open through its checkout's purchase row")
	}
	// The row is still there for purchase history.
	if got := purchaseStatus(t, e, ctx, c.addonCheckoutSession); got != "completed" {
		t.Fatalf("add-on purchase history status = %q", got)
	}
}

// Claw-back reversed job applies only, while FulfillOffer credits whichever
// meters the offer's grant rules name.
func TestReverseMeterGrantsByRefReversesEveryCreditedMeterPostgres(t *testing.T) {
	e, profileID, ctx := tokenIntegrationEngine(t)
	c := seedOfferRevocationCatalog(t, e, ctx, profileID)

	if err := e.FulfillOffer(ctx, profileID, c.oneTimeOffer, c.oneTimeSession, 1); err != nil {
		t.Fatal(err)
	}
	balance := func(key string) int {
		t.Helper()
		b, err := e.Balance(ctx, profileID, key, 0)
		if err != nil {
			t.Fatal(err)
		}
		return b
	}
	if a, b := balance(c.meterA), balance(c.meterB); a != 10 || b != 4 {
		t.Fatalf("fulfilled balances = %d/%d, want 10/4", a, b)
	}
	// Three of meter B's four credits are already spent: the reversal takes what
	// is left and never drives the balance below zero.
	if _, ok, err := e.adjust(ctx, profileID, c.meterB, -3, "spend", "spend-1", "", 0); err != nil || !ok {
		t.Fatalf("spend = (%v, %v)", ok, err)
	}
	// An unrelated credit on meter A is not part of this payment.
	if _, _, err := e.adjust(ctx, profileID, c.meterA, 5, "admin_grant", "other-ref", "", 0); err != nil {
		t.Fatal(err)
	}

	for attempt := 1; attempt <= 2; attempt++ {
		if err := e.ReverseMeterGrantsByRef(ctx, profileID, c.oneTimeSession, "refund"); err != nil {
			t.Fatal(err)
		}
		if a, b := balance(c.meterA), balance(c.meterB); a != 5 || b != 0 {
			t.Fatalf("attempt %d: balances = %d/%d, want 5/0", attempt, a, b)
		}
	}
	if err := e.ReverseMeterGrantsByRef(ctx, profileID, "cs_never_fulfilled", "refund"); err != nil {
		t.Fatal(err)
	}
	if a := balance(c.meterA); a != 5 {
		t.Fatalf("reversal for an unknown ref moved a balance to %d", a)
	}
}

// A refunded charge can still be disputed. The dispute reverses under its own
// reason, so it is not an idempotent replay of the refund; it must find the
// purchase already clawed back and leave credits other payments bought alone.
func TestDisputeAfterRefundDoesNotClawBackTwicePostgres(t *testing.T) {
	e, profileID, ctx := tokenIntegrationEngine(t)
	c := seedOfferRevocationCatalog(t, e, ctx, profileID)
	otherSession := c.oneTimeSession + "_second"

	if err := e.FulfillOffer(ctx, profileID, c.oneTimeOffer, c.oneTimeSession, 1); err != nil {
		t.Fatal(err)
	}
	if err := e.FulfillOffer(ctx, profileID, c.oneTimeOffer, otherSession, 1); err != nil {
		t.Fatal(err)
	}
	balance := func() int {
		t.Helper()
		b, err := e.Balance(ctx, profileID, c.meterA, 0)
		if err != nil {
			t.Fatal(err)
		}
		return b
	}
	if got := balance(); got != 20 {
		t.Fatalf("two fulfilled packs = %d, want 20", got)
	}
	if err := e.ReverseMeterGrantsByRef(ctx, profileID, c.oneTimeSession, "refund"); err != nil {
		t.Fatal(err)
	}
	if got := balance(); got != 10 {
		t.Fatalf("after refund = %d, want 10", got)
	}
	if err := e.ReverseMeterGrantsByRef(ctx, profileID, c.oneTimeSession, "dispute"); err != nil {
		t.Fatal(err)
	}
	if got := balance(); got != 10 {
		t.Fatalf("dispute after refund took the second pack's credits: balance = %d, want 10", got)
	}
}

// The refund clamp used to be read outside the balance lock, so a spend landing
// between the read and the debit made the clamped debit overdraw; the ledger
// refused it silently and the refund was acknowledged with nothing reversed.
// Racing spends must never cost the reversal, and the books must still add up.
func TestReverseMeterGrantSurvivesConcurrentSpendsPostgres(t *testing.T) {
	e, profileID, ctx := tokenIntegrationEngine(t)
	c := seedOfferRevocationCatalog(t, e, ctx, profileID)
	if err := e.FulfillOffer(ctx, profileID, c.oneTimeOffer, c.oneTimeSession, 1); err != nil {
		t.Fatal(err)
	}

	const spenders = 6
	var wg sync.WaitGroup
	errs := make(chan error, spenders+1)
	for i := range spenders {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := e.Spend(ctx, profileID, c.meterA, 1, "race_spend", fmt.Sprintf("spend-%d", i)); err != nil {
				errs <- err
			}
		}()
	}
	wg.Add(1)
	go func() {
		defer wg.Done()
		if err := e.ReverseMeterGrant(ctx, profileID, c.meterA, c.oneTimeSession, "refund"); err != nil {
			errs <- err
		}
	}()
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatal(err)
	}

	var clawed, spent int
	if err := e.db.Pool().QueryRow(ctx, `
select coalesce(-sum(delta) filter (where reason = 'refund'), 0)::int,
       coalesce(-sum(delta) filter (where reason = 'race_spend'), 0)::int
from billing.meter_ledger
where profile_id = $1::uuid and meter_key = $2`, profileID, c.meterA).Scan(&clawed, &spent); err != nil {
		t.Fatal(err)
	}
	balance, err := e.Balance(ctx, profileID, c.meterA, 0)
	if err != nil {
		t.Fatal(err)
	}
	// At most six of the ten credits can be spent before the reversal locks the
	// row, so it always finds something left to take back.
	if clawed == 0 {
		t.Fatalf("refund reversed nothing (spent %d, balance %d)", spent, balance)
	}
	if balance < 0 || balance+spent+clawed != 10 {
		t.Fatalf("books do not balance: balance %d + spent %d + clawed %d != 10", balance, spent, clawed)
	}
}
