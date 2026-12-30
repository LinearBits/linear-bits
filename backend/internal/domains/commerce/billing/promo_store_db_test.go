//go:build integration

package billing

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// The capacity rule, the session upsert and the monotonic status flow live in
// SQL, so they are proven against Postgres.
func TestPromoCodeStoreRedemptionLifecycle(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const alice = "56000000-0000-4000-8000-000000000336"
	const bob = "56000000-0000-4000-8000-000000000337"
	clean := func() {
		_, _ = pool.Exec(ctx, `delete from billing.promo_codes where code = 'ITEST-336'`)
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id in ($1::uuid, $2::uuid)`, alice, bob)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1::uuid, $2::uuid)`, alice, bob)
	}
	clean()
	t.Cleanup(clean)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1::uuid, 'promo-alice-336@example.com', 'Alice', false),
       ($2::uuid, 'promo-bob-336@example.com', 'Bob', false)`, alice, bob); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1::uuid, 'free', 'none'),
       ($2::uuid, 'free', 'none')`, alice, bob); err != nil {
		t.Fatal(err)
	}
	var promoID string
	if err := pool.QueryRow(ctx, `
insert into billing.promo_codes (code, trial_days, max_redemptions)
values ('ITEST-336', 30, 1) returning id::text`).Scan(&promoID); err != nil {
		t.Fatal(err)
	}

	store := newOwnedPromoCodeStore(pool)
	code, err := store.FindPromoCode(ctx, "itest-336")
	if err != nil || code == nil || code.ID != promoID || code.TrialDays != 30 ||
		len(code.PlanIDs) != 1 || code.PlanIDs[0] != "pro" || !code.NewCustomersOnly {
		t.Fatalf("FindPromoCode = %+v, %v", code, err)
	}
	if missing, err := store.FindPromoCode(ctx, "NOPE-336"); err != nil || missing != nil {
		t.Fatalf("unknown code = %+v, %v; want nil, nil", missing, err)
	}
	if paid, err := store.CustomerPaidBefore(ctx, alice); err != nil || paid {
		t.Fatalf("CustomerPaidBefore(new account) = %v, %v", paid, err)
	}

	check := func(c *PromoCode, u PromoUsage) string {
		return promoIneligibility(c, promoCheck{PlanID: "pro", Interval: "month", Now: time.Now(), Usage: u, SignedIn: true})
	}
	reserve := func(profileID string) (string, string) {
		t.Helper()
		id, reason, err := store.ReservePromoRedemption(ctx, PromoReservation{
			PromoCodeID: promoID, ProfileID: profileID, PlanID: "pro", Interval: "month", TrialDays: 30,
		}, check)
		if err != nil {
			t.Fatal(err)
		}
		return id, reason
	}

	first, reason := reserve(alice)
	if first == "" || reason != "" {
		t.Fatalf("first reservation = %q, %q", first, reason)
	}
	// Alice's in-flight checkout holds the only slot against everyone else…
	if _, reason := reserve(bob); reason != PromoReasonExhausted {
		t.Fatalf("bob reason = %q, want exhausted", reason)
	}
	// …but not against Alice re-opening her own abandoned Checkout.
	retry, reason := reserve(alice)
	if retry == "" || reason != "" {
		t.Fatalf("alice retry = %q, %q", retry, reason)
	}
	if err := store.AttachPromoCheckoutSession(ctx, first, "cs_itest_336"); err != nil {
		t.Fatal(err)
	}
	// An Idempotency-Key replay hands back the same session: the duplicate
	// reservation is dropped rather than failing on the unique session id.
	if err := store.AttachPromoCheckoutSession(ctx, retry, "cs_itest_336"); err != nil {
		t.Fatal(err)
	}
	var rows int
	if err := pool.QueryRow(ctx, `select count(*) from billing.promo_redemptions where promo_code_id = $1::uuid`, promoID).Scan(&rows); err != nil || rows != 1 {
		t.Fatalf("redemptions after replay = %d, %v; want 1", rows, err)
	}

	if err := store.MarkPromoTrialing(ctx, PromoTrialStart{
		CheckoutSessionID: "cs_itest_336", StripeSubscriptionID: "sub_itest_336", PromoCodeID: promoID,
		ProfileID: alice, PlanID: "pro", Interval: "month", TrialDays: 30,
	}); err != nil {
		t.Fatal(err)
	}
	status := func() string {
		t.Helper()
		var s string
		if err := pool.QueryRow(ctx, `select status from billing.promo_redemptions where checkout_session_id = 'cs_itest_336'`).Scan(&s); err != nil {
			t.Fatal(err)
		}
		return s
	}
	if got := status(); got != "trialing" {
		t.Fatalf("after checkout completed: %q, want trialing", got)
	}
	if usage, err := store.PromoCodeUsage(ctx, promoID, alice); err != nil || usage.Held != 1 || usage.Customer != 1 {
		t.Fatalf("usage = %+v, %v; want held 1, customer 1", usage, err)
	}

	if err := store.MarkPromoSubscription(ctx, "sub_itest_336", promoID, alice, promoOutcomeConverted); err != nil {
		t.Fatal(err)
	}
	if got := status(); got != "converted" {
		t.Fatalf("after first paid period: %q, want converted", got)
	}
	// A late deletion never undoes a conversion.
	if err := store.MarkPromoSubscription(ctx, "sub_itest_336", promoID, alice, promoOutcomeCanceled); err != nil {
		t.Fatal(err)
	}
	if got := status(); got != "converted" {
		t.Fatalf("after deletion: %q, want converted", got)
	}

	// A completed Checkout whose started row was never written is still recorded.
	if err := store.MarkPromoTrialing(ctx, PromoTrialStart{
		CheckoutSessionID: "cs_itest_336_b", StripeSubscriptionID: "sub_itest_336_b", PromoCodeID: promoID,
		ProfileID: bob, PlanID: "pro", Interval: "year", TrialDays: 30,
	}); err != nil {
		t.Fatal(err)
	}
	if err := store.MarkPromoSubscription(ctx, "sub_itest_336_b", promoID, bob, promoOutcomeCanceled); err != nil {
		t.Fatal(err)
	}
	var bobStatus, bobInterval string
	if err := pool.QueryRow(ctx, `
select status, "interval" from billing.promo_redemptions where checkout_session_id = 'cs_itest_336_b'`,
	).Scan(&bobStatus, &bobInterval); err != nil || bobStatus != "canceled" || bobInterval != "year" {
		t.Fatalf("bob = %q/%q, %v; want canceled/year", bobStatus, bobInterval, err)
	}

	// Leftovers beside a trial: Carol opens two Checkouts on a two-slot code
	// and finishes one. Her leftover neither holds a second slot nor stays
	// "started", and Supersede closes an older open session.
	const carol = "56000000-0000-4000-8000-000000000338"
	_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = $1::uuid`, carol)
	_, _ = pool.Exec(ctx, `delete from identity.users where id = $1::uuid`, carol)
	t.Cleanup(func() {
		_, _ = pool.Exec(ctx, `delete from billing.accounts where user_id = $1::uuid`, carol)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1::uuid`, carol)
	})
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1::uuid, 'promo-carol-336@example.com', 'Carol', false)`, carol); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1::uuid, 'free', 'none')`, carol); err != nil {
		t.Fatal(err)
	}
	var twoSlot string
	if err := pool.QueryRow(ctx, `
insert into billing.promo_codes (code, trial_days, max_redemptions)
values ('ITEST-336-TWO', 30, 2) returning id::text`).Scan(&twoSlot); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = pool.Exec(ctx, `delete from billing.promo_codes where id = $1::uuid`, twoSlot) })
	reserveTwo := func(profileID, session string) string {
		t.Helper()
		id, reason, err := store.ReservePromoRedemption(ctx, PromoReservation{
			PromoCodeID: twoSlot, ProfileID: profileID, PlanID: "pro", Interval: "month", TrialDays: 30,
		}, func(c *PromoCode, u PromoUsage) string {
			return promoIneligibility(c, promoCheck{PlanID: "pro", Interval: "month", Now: time.Now(), Usage: u, SignedIn: true})
		})
		if err != nil || reason != "" {
			t.Fatalf("reserve = %q, %q, %v", id, reason, err)
		}
		if err := store.AttachPromoCheckoutSession(ctx, id, session); err != nil {
			t.Fatal(err)
		}
		return id
	}
	reserveTwo(carol, "cs_itest_carol_a")
	newer := reserveTwo(carol, "cs_itest_carol_b")
	superseded, err := store.SupersedePromoSessions(ctx, newer)
	if err != nil || len(superseded) != 1 || superseded[0] != "cs_itest_carol_a" {
		t.Fatalf("superseded = %v, %v; want the older session", superseded, err)
	}
	reserveTwo(carol, "cs_itest_carol_c")
	if err := store.MarkPromoTrialing(ctx, PromoTrialStart{
		CheckoutSessionID: "cs_itest_carol_b", StripeSubscriptionID: "sub_itest_carol", PromoCodeID: twoSlot,
		ProfileID: carol, PlanID: "pro", Interval: "month", TrialDays: 30,
	}); err != nil {
		t.Fatal(err)
	}
	var open int
	if err := pool.QueryRow(ctx, `select count(*) from billing.promo_redemptions
where promo_code_id = $1::uuid and status = 'started'`, twoSlot).Scan(&open); err != nil || open != 0 {
		t.Fatalf("started rows after the trial began = %d, %v; want the leftovers expired", open, err)
	}
	usage, err := store.PromoCodeUsage(ctx, twoSlot, bob)
	if err != nil || usage.Held != 1 {
		t.Fatalf("held = %+v, %v; want Carol's one trial, not her leftovers", usage, err)
	}
	// A completed Checkout for a subscription already recorded (settled by the
	// subscription fallback first) never adds a second row.
	if err := store.MarkPromoTrialing(ctx, PromoTrialStart{
		CheckoutSessionID: "cs_itest_carol_late", StripeSubscriptionID: "sub_itest_carol", PromoCodeID: twoSlot,
		ProfileID: carol, PlanID: "pro", Interval: "month", TrialDays: 30,
	}); err != nil {
		t.Fatal(err)
	}
	var forSub int
	if err := pool.QueryRow(ctx, `select count(*) from billing.promo_redemptions
where stripe_subscription_id = 'sub_itest_carol'`).Scan(&forSub); err != nil || forSub != 1 {
		t.Fatalf("rows for one subscription = %d, %v; want 1", forSub, err)
	}
}
