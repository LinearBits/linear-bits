package billing

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// seedRefundableOffer adds a one-time offer that credits two private meters.
func seedRefundableOffer(t *testing.T, pool *pgxpool.Pool, profileID string) (offerID, meterA, meterB string) {
	t.Helper()
	ctx := context.Background()
	serviceID := "refund-service-" + profileID
	offerID = "refund-pack-" + profileID
	meterA, meterB = "refund_meter_a_"+profileID, "refund_meter_b_"+profileID
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = $1::uuid`, profileID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1::uuid`, profileID)
		_, _ = pool.Exec(ctx, `delete from billing.grant_rules where source_kind = 'offer' and source_id = $1`, offerID)
		_, _ = pool.Exec(ctx, `delete from billing.offers where id = $1`, offerID)
		_, _ = pool.Exec(ctx, `delete from billing.entitlements where key = any($1::text[])`, []string{meterA, meterB})
		_, _ = pool.Exec(ctx, `delete from billing.services where id = $1`, serviceID)
	})
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`insert into billing.services (id, name) values ($1, 'Refund test')`, serviceID)
	for _, key := range []string{meterA, meterB} {
		exec(`
insert into billing.entitlements (key, service_id, kind, reset_period, display_name)
values ($1, $2, 'meter', 'never', 'Refund meter')`, key, serviceID)
	}
	exec(`insert into billing.offers (id, kind, title, active) values ($1, 'pack_one_time', 'Refund pack', false)`, offerID)
	exec(`
insert into billing.grant_rules (source_kind, source_id, entitlement_key, amount)
values ('offer', $1, $2, 10), ('offer', $1, $3, 4)`, offerID, meterA, meterB)
	return offerID, meterA, meterB
}

// The whole refund path for a one-time offer: the webhook's revokeCharge has to
// close the purchase row HasOfferAccess reads and reverse every meter the offer
// credited, and a partial refund has to leave all of it alone.
func TestRefundedOneTimeOfferIsFullyRevokedPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	offerID, meterA, meterB := seedRefundableOffer(t, pool, profileID)
	sessionID := "cs_refund_" + profileID

	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v1/checkout/sessions":
			checkoutSessionsListHandler(sessionID, "").ServeHTTP(w, r)
		case "/v1/invoice_payments":
			emptyStripeListHandler("/v1/invoice_payments").ServeHTTP(w, r)
		default:
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	engine := newOwnedEngine(repo.db)
	h := NewHandler(repo, nil, config.Config{StripeSecretKey: "sk_test"})
	WithEngine(engine)(h)

	fulfill := func() {
		t.Helper()
		if err := h.fulfillOfferCheckout(scopedRequest(), profileID, stripeCheckoutSession{
			id: sessionID, metadata: map[string]string{"offer_id": offerID}, quantity: 1,
		}); err != nil {
			t.Fatal(err)
		}
	}
	balances := func() (int, int) {
		t.Helper()
		a, err := engine.Balance(ctx, profileID, meterA, 0)
		if err != nil {
			t.Fatal(err)
		}
		b, err := engine.Balance(ctx, profileID, meterB, 0)
		if err != nil {
			t.Fatal(err)
		}
		return a, b
	}
	charge := func(refunded int64) *stripe.Charge {
		return &stripe.Charge{
			ID: "ch_refund", Amount: 1700, AmountRefunded: refunded,
			PaymentIntent: &stripe.PaymentIntent{ID: "pi_refund"},
			Metadata:      map[string]string{"profile_id": profileID},
		}
	}

	fulfill()
	if a, b := balances(); a != 10 || b != 4 || !engine.HasOfferAccess(ctx, profileID, offerID) {
		t.Fatalf("fulfilled: balances %d/%d access=%v", a, b, engine.HasOfferAccess(ctx, profileID, offerID))
	}

	if err := h.revokeCharge(scopedRequest(), charge(500), "refund"); err != nil {
		t.Fatal(err)
	}
	if a, b := balances(); a != 10 || b != 4 || !engine.HasOfferAccess(ctx, profileID, offerID) {
		t.Fatalf("partial refund revoked the purchase: balances %d/%d access=%v",
			a, b, engine.HasOfferAccess(ctx, profileID, offerID))
	}

	if err := h.revokeCharge(scopedRequest(), charge(1700), "refund"); err != nil {
		t.Fatal(err)
	}
	if engine.HasOfferAccess(ctx, profileID, offerID) {
		t.Fatal("fully refunded one-time offer still grants access")
	}
	if a, b := balances(); a != 0 || b != 0 {
		t.Fatalf("refund left credits behind: %d/%d (only one meter was reversed before)", a, b)
	}
	var status string
	if err := pool.QueryRow(ctx,
		`select status from billing.purchases where profile_id = $1::uuid and stripe_session_id = $2`,
		profileID, sessionID).Scan(&status); err != nil {
		t.Fatal(err)
	}
	if status != entitlement.PurchaseRefunded {
		t.Fatalf("purchase status = %q, want refunded", status)
	}

	// Stripe re-delivering either event changes nothing.
	fulfill()
	if err := h.revokeCharge(scopedRequest(), charge(1700), "refund"); err != nil {
		t.Fatal(err)
	}
	if a, b := balances(); a != 0 || b != 0 || engine.HasOfferAccess(ctx, profileID, offerID) {
		t.Fatalf("replay reopened the purchase: balances %d/%d access=%v",
			a, b, engine.HasOfferAccess(ctx, profileID, offerID))
	}
}

// One watermark per profile let an add-on subscription's newer event make a
// retried plan event look stale. Each subscription is judged against its own.
func TestSubscriptionEventWatermarkIsPerSubscriptionPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	base := time.Now().UTC().Truncate(time.Second)

	apply := func(subscriptionID string, at time.Time) bool {
		t.Helper()
		applied, err := repo.WithSubscriptionEvent(ctx, profileID, subscriptionID, at, func(Store) error { return nil })
		if err != nil {
			t.Fatal(err)
		}
		return applied
	}
	if !apply("sub_plan", base) {
		t.Fatal("first plan event skipped")
	}
	if !apply("sub_addon", base.Add(10*time.Minute)) {
		t.Fatal("add-on event skipped")
	}
	if !apply("sub_plan", base.Add(time.Minute)) {
		t.Fatal("a plan event older than the add-on's newest event was treated as stale")
	}
	if apply("sub_plan", base.Add(30*time.Second)) {
		t.Fatal("a plan event older than the plan's own newest event was applied")
	}
	if apply("sub_addon", base.Add(5*time.Minute)) {
		t.Fatal("a stale add-on event was applied")
	}
	if !apply("sub_plan", base.Add(time.Minute)) {
		t.Fatal("an equal-second event must still apply")
	}

	var stamp, planMark, addonMark time.Time
	if err := pool.QueryRow(ctx, `
select stripe_subscription_event_at,
       (stripe_subscription_event_marks ->> 'sub_plan')::timestamptz,
       (stripe_subscription_event_marks ->> 'sub_addon')::timestamptz
from billing.accounts where user_id = $1::uuid`, profileID).Scan(&stamp, &planMark, &addonMark); err != nil {
		t.Fatal(err)
	}
	if !stamp.Equal(base.Add(10 * time.Minute)) {
		t.Fatalf("profile-wide stamp = %s; an older event rewound it", stamp)
	}
	if !planMark.Equal(base.Add(time.Minute)) || !addonMark.Equal(base.Add(10*time.Minute)) {
		t.Fatalf("marks plan=%s addon=%s", planMark, addonMark)
	}

	// Marks too old to meet a Stripe retry are dropped on the next write.
	if _, err := pool.Exec(ctx, `
update billing.accounts
set stripe_subscription_event_marks = stripe_subscription_event_marks
  || jsonb_build_object('sub_ancient', now() - interval '200 days')
where user_id = $1::uuid`, profileID); err != nil {
		t.Fatal(err)
	}
	if !apply("sub_addon", base.Add(11*time.Minute)) {
		t.Fatal("newer add-on event skipped")
	}
	var keys []string
	if err := pool.QueryRow(ctx, `
select array(select jsonb_object_keys(stripe_subscription_event_marks) order by 1)
from billing.accounts where user_id = $1::uuid`, profileID).Scan(&keys); err != nil {
		t.Fatal(err)
	}
	if len(keys) != 2 || keys[0] != "sub_addon" || keys[1] != "sub_plan" {
		t.Fatalf("marks after prune = %v", keys)
	}
}

func TestListBillableAddonSubscriptionIDsPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	engine := newOwnedEngine(repo.db)

	rows := []struct{ offer, sub, status string }{
		{"live", "sub_addon_a", "active"},
		{"same-sub", "sub_addon_a", "active"},
		{"dunning", "sub_addon_b", "past_due"},
		{"gone", "sub_addon_c", "canceled"},
		{"legacy", "", "active"},
	}
	offerIDs := make([]string, 0, len(rows))
	for _, row := range rows {
		offerIDs = append(offerIDs, "withdrawal-"+row.offer+"-"+profileID)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = $1::uuid`, profileID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1::uuid`, profileID)
		_, _ = pool.Exec(ctx, `delete from billing.offers where id = any($1::text[])`, offerIDs)
	})
	for i, row := range rows {
		if _, err := pool.Exec(ctx, `
insert into billing.offers (id, kind, title, active) values ($1, 'addon_recurring', 'Withdrawal add-on', false)`,
			offerIDs[i]); err != nil {
			t.Fatal(err)
		}
		if err := engine.UpsertSubscriptionItem(ctx, entitlement.SubscriptionItem{
			ProfileID: profileID, OfferID: offerIDs[i], Quantity: 1,
			StripeSubscriptionItemID: "si_" + row.offer, StripeSubscriptionID: row.sub, Status: row.status,
		}); err != nil {
			t.Fatal(err)
		}
	}
	got, err := repo.ListBillableAddonSubscriptionIDs(ctx, profileID)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0] != "sub_addon_a" || got[1] != "sub_addon_b" {
		t.Fatalf("billable add-on subscriptions = %v, want [sub_addon_a sub_addon_b]", got)
	}
}

// billing.purchases carried amount_cents 0 for every paid order: the
// fulfilment never passed the session total through.
func TestOfferPurchaseRecordsCheckoutAmountPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	offerID, _, _ := seedRefundableOffer(t, pool, profileID)
	sessionID := "cs_amount_" + profileID
	h := NewHandler(repo, nil, config.Config{})
	WithEngine(newOwnedEngine(repo.db))(h)
	if err := h.fulfillOfferCheckoutSession(scopedRequest(), profileID, &stripe.CheckoutSession{
		ID: sessionID, AmountTotal: 1700, Metadata: map[string]string{"offer_id": offerID},
	}); err != nil {
		t.Fatal(err)
	}
	var amount int
	if err := pool.QueryRow(context.Background(),
		`select amount_cents from billing.purchases where stripe_session_id = $1`, sessionID).Scan(&amount); err != nil {
		t.Fatal(err)
	}
	if amount != 1700 {
		t.Fatalf("amount_cents = %d, want 1700", amount)
	}
}

// A hidden offer is refused at checkout, so the public catalog must not list it.
func TestEngineCatalogOmitsHiddenOffersPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	shown, hidden := "catalog-shown-"+profileID, "catalog-hidden-"+profileID
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from billing.offers where id = any($1::text[])`, []string{shown, hidden})
	})
	if _, err := pool.Exec(ctx, `
insert into billing.offers (id, kind, title, visible, active, price_cents, stripe_price_id)
values ($1, 'pack_one_time', 'Shown', true, true, 500, 'price_' || $1),
       ($2, 'pack_one_time', 'Hidden', false, true, 500, 'price_' || $2)`, shown, hidden); err != nil {
		t.Fatal(err)
	}
	h := NewHandler(repo, nil, config.Config{})
	WithEngine(newOwnedEngine(repo.db))(h)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/catalog", nil))
	var cat entitlement.Catalog
	if err := json.Unmarshal(rec.Body.Bytes(), &cat); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("status=%d err=%v body=%s", rec.Code, err, rec.Body.String())
	}
	listed := map[string]bool{}
	for _, o := range cat.Offers {
		listed[o.ID] = true
	}
	if !listed[shown] || listed[hidden] {
		t.Fatalf("offers listed = %v, want %s only", listed, shown)
	}
}
