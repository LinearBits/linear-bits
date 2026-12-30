package billing

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestAddonIdempotencyKeyRotatesAcrossRemoveReadd(t *testing.T) {
	t0 := time.Unix(1_800_000_000, 0)
	base := addonIdempotencyKey("profile-1", "seats", "sub_123", 1, t0)

	if same := addonIdempotencyKey("profile-1", "seats", "sub_123", 1, t0); same != base {
		t.Fatal("the key must be stable within one attempt")
	}
	if k := addonIdempotencyKey("profile-1", "seats", "sub_123", 2, t0); k == base {
		t.Error("quantity change reuses the key, so Stripe replays the old quantity")
	}
	if k := addonIdempotencyKey("profile-1", "seats", "sub_123", 1, t0.Add(time.Second)); k == base {
		t.Error("a later attempt reuses the key, so a re-add replays the deleted item")
	}
	if k := addonIdempotencyKey("profile-1", "other", "sub_123", 1, t0); k == base {
		t.Error("different offers must not share a key")
	}
	if k := addonIdempotencyKey("profile-1", "seats", "sub_999", 1, t0); k == base {
		t.Error("different subscriptions must not share a key")
	}
	if k := addonIdempotencyKey("profile-2", "seats", "sub_123", 1, t0); k == base {
		t.Error("different profiles must not share a key")
	}
}

// TestSubscriptionItemForPrice backs the pre-create re-check: an add-on already
// present on the live subscription must be updated, never attached twice.
func TestSubscriptionItemForPrice(t *testing.T) {
	sub := &stripe.Subscription{Items: &stripe.SubscriptionItemList{
		Data: []*stripe.SubscriptionItem{
			nil,
			{ID: "si_plan", Price: &stripe.Price{ID: "price_plan"}},
			{ID: "si_addon", Price: &stripe.Price{ID: "price_addon"}},
		},
	}}
	if got := subscriptionItemForPrice(sub, "price_addon"); got == nil || got.ID != "si_addon" {
		t.Fatalf("existing add-on item not found: %+v", got)
	}
	if got := subscriptionItemForPrice(sub, "price_missing"); got != nil {
		t.Fatalf("unexpected match: %+v", got)
	}
	if got := subscriptionItemForPrice(nil, "price_addon"); got != nil {
		t.Fatalf("nil subscription should not match: %+v", got)
	}
}

func TestAddonSubscriptionOpenIncludesDunningAndPendingPayment(t *testing.T) {
	for _, status := range []string{"active", "trialing", "past_due", "unpaid", "incomplete", "paused"} {
		if !addonSubscriptionOpen(status) {
			t.Errorf("%s could still bill or resume", status)
		}
	}
	for _, status := range []string{"canceled", "incomplete_expired", "none"} {
		if addonSubscriptionOpen(status) {
			t.Errorf("%s should allow a new purchase", status)
		}
	}
}

func TestSyncActiveAddonWithoutPeriodEndDefersFulfillment(t *testing.T) {
	h := &Handler{engine: entitlement.NewMemoryEngine(nil, nil, nil)}
	sub := &stripe.Subscription{
		ID: "sub_missing_period", Status: stripe.SubscriptionStatus("active"),
		Items: &stripe.SubscriptionItemList{Data: []*stripe.SubscriptionItem{{
			ID: "si_missing_period", Price: &stripe.Price{ID: "price_addon"},
			Metadata: map[string]string{"offer_id": "addon"},
		}}},
	}
	err := h.syncSubscriptionAddons(httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil), "profile-1", sub)
	if err == nil || !strings.Contains(err.Error(), "no current period end") {
		t.Fatalf("sync error=%v; want retryable missing-period failure", err)
	}
}

func TestExistingStandaloneAddonUpdatesWithoutSecondCheckoutPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	offerID, priceID := "addon_"+profileID, "price_"+profileID
	if _, err := pool.Exec(ctx, `
insert into billing.offers (id, kind, title, price_cents, stripe_price_id, max_quantity)
values ($1, 'addon_recurring', 'Test add-on', 500, $2, 5)`, offerID, priceID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.subscription_items where profile_id = $1::uuid and offer_id = $2`, profileID, offerID)
		_, _ = pool.Exec(context.Background(), `delete from billing.offers where id = $1`, offerID)
	})
	engine := newOwnedEngine(database.NewDB(pool))
	periodEnd := time.Now().UTC().Add(24 * time.Hour)
	subscriptionID, itemID := "sub_standalone_"+profileID, "si_existing_"+profileID
	if err := engine.UpsertSubscriptionItem(ctx, entitlement.SubscriptionItem{
		ProfileID: profileID, OfferID: offerID, Quantity: 1,
		StripeSubscriptionID: subscriptionID, StripeSubscriptionItemID: itemID,
		Status: "active", CurrentPeriodEnd: &periodEnd,
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status, stripe_subscription_id)
values ($1::uuid, 'pro', 'active', $2)
on conflict (user_id) do update
set plan_id = 'pro', subscription_status = 'active', stripe_subscription_id = $2`, profileID, "sub_plan_"+profileID); err != nil {
		t.Fatal(err)
	}
	var updates atomic.Int32
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/v1/subscriptions/"+subscriptionID:
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id": subscriptionID, "object": "subscription", "status": "active",
				"items": map[string]any{"object": "list", "data": []any{map[string]any{
					"id": itemID, "object": "subscription_item", "price": map[string]any{"id": priceID},
					"current_period_end": periodEnd.Unix(),
				}}},
			})
		case r.Method == http.MethodPost && r.URL.Path == "/v1/subscription_items/"+itemID:
			if err := r.ParseForm(); err != nil || r.Form.Get("quantity") != "2" {
				t.Errorf("update quantity=%q err=%v", r.Form.Get("quantity"), err)
			}
			updates.Add(1)
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id": itemID, "object": "subscription_item",
			})
		default:
			t.Errorf("unexpected Stripe request %s %s", r.Method, r.URL.Path)
			http.Error(w, "unexpected Stripe request", http.StatusBadRequest)
		}
	}))
	h := NewHandler(repo, addonTestAuth{p: &identitykit.Profile{ID: profileID}}, checkoutEnabledConfig())
	WithEngine(engine)(h)
	req := httptest.NewRequest(http.MethodPost, "/api/billing/addons", nil)
	item, err := h.addAddonToExistingSubscription(req, &identitykit.Profile{ID: profileID}, offerID, 2)
	if err != nil || item == nil || item.StripeSubscriptionID != subscriptionID || updates.Load() != 1 {
		t.Fatalf("standalone add-on update item=%+v err=%v Stripe updates=%d", item, err, updates.Load())
	}
	stored, err := engine.GetSubscriptionItem(ctx, profileID, offerID)
	if err != nil || stored == nil || stored.StripeSubscriptionID != subscriptionID || stored.Quantity != 2 || stored.CurrentPeriodEnd == nil || !stored.CurrentPeriodEnd.Equal(periodEnd.Truncate(time.Second)) {
		t.Fatalf("stored add-on=%+v err=%v", stored, err)
	}

	mux := http.NewServeMux()
	h.Register(mux)
	checkout := httptest.NewRecorder()
	buy := httptest.NewRequest(http.MethodPost, "/api/billing/checkout",
		strings.NewReader(fmt.Sprintf(`{"kind":"offer","id":%q}`, offerID)))
	mux.ServeHTTP(checkout, buy)
	if checkout.Code != http.StatusConflict || !strings.Contains(checkout.Body.String(), ErrAlreadySubscribed.Error()) {
		t.Fatalf("duplicate offer checkout status=%d body=%s", checkout.Code, checkout.Body.String())
	}
	if err := engine.UpsertSubscriptionItem(ctx, entitlement.SubscriptionItem{
		ProfileID: profileID, OfferID: offerID, Quantity: 2,
		StripeSubscriptionID: subscriptionID, StripeSubscriptionItemID: itemID,
		Status: "past_due", CurrentPeriodEnd: &periodEnd,
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := h.addAddonToExistingSubscription(req, &identitykit.Profile{ID: profileID}, offerID, 3); !errors.Is(err, ErrAlreadySubscribed) || updates.Load() != 1 {
		t.Fatalf("dunning add-on update err=%v Stripe updates=%d; want no second charge", err, updates.Load())
	}
}

func TestAddonCheckoutRequiresItsPurchasedOfferPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	expectedID, otherID := "expected_"+profileID, "other_"+profileID
	for _, id := range []string{expectedID, otherID} {
		if _, err := pool.Exec(ctx, `
insert into billing.offers (id, kind, title, price_cents, stripe_price_id)
values ($1, 'addon_recurring', 'Test add-on', 500, $2)`, id, "price_"+id); err != nil {
			t.Fatal(err)
		}
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.purchases where profile_id = $1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from billing.subscription_items where profile_id = $1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from billing.offers where id = any($1::text[])`, []string{expectedID, otherID})
	})
	subscriptionID := "sub_checkout_" + profileID
	end := time.Now().UTC().Add(24 * time.Hour).Truncate(time.Second)
	type servedItem struct{ priced, metadata string }
	var served atomic.Value
	served.Store(servedItem{otherID, otherID})
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet || r.URL.Path != "/v1/subscriptions/"+subscriptionID {
			t.Errorf("unexpected Stripe request %s %s", r.Method, r.URL.Path)
			http.Error(w, "unexpected request", http.StatusBadRequest)
			return
		}
		item := served.Load().(servedItem)
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"id": subscriptionID, "object": "subscription", "status": "active",
			"items": map[string]any{"object": "list", "data": []any{map[string]any{
				"id": "si_" + item.priced, "object": "subscription_item",
				"price":              map[string]any{"id": "price_" + item.priced},
				"metadata":           map[string]string{"offer_id": item.metadata},
				"current_period_end": end.Unix(),
			}}},
		})
	}))
	engine := newOwnedEngine(database.NewDB(pool))
	h := NewHandler(repo, nil, checkoutEnabledConfig())
	WithEngine(engine)(h)
	req := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil)
	session := &stripe.CheckoutSession{
		ID:           "cs_mismatch_" + profileID,
		Metadata:     map[string]string{"offer_id": expectedID},
		Subscription: &stripe.Subscription{ID: subscriptionID},
	}
	if err := h.fulfillAddonCheckoutSession(req, profileID, session); err == nil || !strings.Contains(err.Error(), "did not contain offer") {
		t.Fatalf("mismatched add-on fulfillment error=%v", err)
	}
	if engine.HasOfferAccess(ctx, profileID, expectedID) || engine.HasOfferAccess(ctx, profileID, otherID) {
		t.Fatal("a mismatched checkout granted an add-on before validating its Stripe subscription")
	}
	served.Store(servedItem{otherID, expectedID})
	session.ID = "cs_wrong_price_" + profileID
	if err := h.fulfillAddonCheckoutSession(req, profileID, session); err == nil || !strings.Contains(err.Error(), "conflicts with price offer") {
		t.Fatalf("wrong-priced add-on fulfillment error=%v", err)
	}
	if engine.HasOfferAccess(ctx, profileID, expectedID) || engine.HasOfferAccess(ctx, profileID, otherID) {
		t.Fatal("a wrong-priced checkout granted an add-on")
	}
	served.Store(servedItem{expectedID, expectedID})
	session.ID = "cs_match_" + profileID
	if err := h.fulfillAddonCheckoutSession(req, profileID, session); err != nil {
		t.Fatal(err)
	}
	item, err := engine.GetSubscriptionItem(ctx, profileID, expectedID)
	if err != nil || item == nil || item.StripeSubscriptionID != subscriptionID || item.CurrentPeriodEnd == nil || !engine.HasOfferAccess(ctx, profileID, expectedID) {
		t.Fatalf("matched add-on=%+v err=%v access=%v", item, err, engine.HasOfferAccess(ctx, profileID, expectedID))
	}
}

// A checkout event Stripe applies after the add-on subscription was already
// cancelled (in the portal, by a dispute, by account closure) can never
// fulfil. Failing it made Stripe redeliver it for three days; it must be
// acknowledged with the add-on closed and no access granted.
func TestAddonCheckoutForEndedSubscriptionIsAcknowledgedPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	offerID := "ended_" + profileID
	if _, err := pool.Exec(ctx, `
insert into billing.offers (id, kind, title, price_cents, stripe_price_id)
values ($1, 'addon_recurring', 'Test add-on', 500, $2)`, offerID, "price_"+offerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.purchases where profile_id = $1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from billing.subscription_items where profile_id = $1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from billing.offers where id = $1`, offerID)
	})
	subscriptionID := "sub_ended_" + profileID
	end := time.Now().UTC().Add(24 * time.Hour).Truncate(time.Second)
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet || r.URL.Path != "/v1/subscriptions/"+subscriptionID {
			t.Errorf("unexpected Stripe request %s %s", r.Method, r.URL.Path)
			http.Error(w, "unexpected request", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"id": subscriptionID, "object": "subscription", "status": "canceled",
			"items": map[string]any{"object": "list", "data": []any{map[string]any{
				"id": "si_" + offerID, "object": "subscription_item",
				"price":              map[string]any{"id": "price_" + offerID},
				"metadata":           map[string]string{"offer_id": offerID},
				"current_period_end": end.Unix(),
			}}},
		})
	}))
	engine := newOwnedEngine(database.NewDB(pool))
	h := NewHandler(repo, nil, checkoutEnabledConfig())
	WithEngine(engine)(h)
	session := &stripe.CheckoutSession{
		ID:           "cs_ended_" + profileID,
		Metadata:     map[string]string{"offer_id": offerID},
		Subscription: &stripe.Subscription{ID: subscriptionID},
	}
	if err := h.fulfillAddonCheckoutSession(httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil), profileID, session); err != nil {
		t.Fatalf("ended add-on checkout must be acknowledged, got %v", err)
	}
	if engine.HasOfferAccess(ctx, profileID, offerID) {
		t.Fatal("an add-on whose subscription had ended was granted")
	}
	item, err := engine.GetSubscriptionItem(ctx, profileID, offerID)
	if err != nil || item == nil || item.Status != "canceled" {
		t.Fatalf("ended add-on row = %+v err=%v, want it recorded canceled", item, err)
	}
}

// An add-on bought through its own Checkout is a separate Stripe subscription
// that keeps billing after the plan ends. Deleting the plan subscription must
// end only the add-ons that rode on it.
func TestPlanDeletionKeepsSeparatelyBilledAddonPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	onPlanID, standaloneID := "on_plan_"+profileID, "standalone_"+profileID
	for _, id := range []string{onPlanID, standaloneID} {
		if _, err := pool.Exec(ctx, `
insert into billing.offers (id, kind, title, price_cents, stripe_price_id)
values ($1, 'addon_recurring', 'Test add-on', 300, $2)`, id, "price_"+id); err != nil {
			t.Fatal(err)
		}
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.subscription_items where profile_id = $1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from billing.offers where id = any($1::text[])`, []string{onPlanID, standaloneID})
	})
	planSub, addonSub := "sub_plan_"+profileID, "sub_addon_"+profileID
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status, stripe_subscription_id)
values ($1::uuid, 'pro', 'active', $2)
on conflict (user_id) do update
set plan_id = 'pro', subscription_status = 'active', stripe_subscription_id = $2`, profileID, planSub); err != nil {
		t.Fatal(err)
	}
	engine := newOwnedEngine(database.NewDB(pool))
	end := time.Now().UTC().Add(20 * 24 * time.Hour)
	for _, item := range []entitlement.SubscriptionItem{
		{ProfileID: profileID, OfferID: onPlanID, Quantity: 1, StripeSubscriptionID: planSub,
			StripeSubscriptionItemID: "si_" + onPlanID, Status: "active", CurrentPeriodEnd: &end},
		{ProfileID: profileID, OfferID: standaloneID, Quantity: 1, StripeSubscriptionID: addonSub,
			StripeSubscriptionItemID: "si_" + standaloneID, Status: "active", CurrentPeriodEnd: &end},
	} {
		if err := engine.UpsertSubscriptionItem(ctx, item); err != nil {
			t.Fatal(err)
		}
	}
	h := NewHandler(repo, nil, config.Config{})
	WithEngine(engine)(h)
	deleted := &stripe.Subscription{ID: planSub, Metadata: map[string]string{"profile_id": profileID}}
	if err := h.clearSubscription(httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil), deleted); err != nil {
		t.Fatal(err)
	}
	if engine.HasOfferAccess(ctx, profileID, onPlanID) {
		t.Fatal("an add-on on the deleted plan subscription kept its access")
	}
	if !engine.HasOfferAccess(ctx, profileID, standaloneID) {
		t.Fatal("ending the plan cancelled an add-on Stripe is still billing on its own subscription")
	}
}

// A full refund or a dispute of a separately billed add-on's charge ends that
// add-on: Stripe stops renewing it and its access closes at once. A partial
// refund changes nothing, and the plan is never touched.
func TestRefundOrDisputeOfAddonChargeEndsThatAddonPostgres(t *testing.T) {
	for _, tc := range []struct {
		name   string
		reason string
		charge func(*stripe.Charge)
		ends   bool
	}{
		{"dispute", "dispute", func(*stripe.Charge) {}, true},
		{"full refund", "refund", func(ch *stripe.Charge) { ch.Amount, ch.AmountRefunded = 300, 300 }, true},
		{"partial refund", "refund", func(ch *stripe.Charge) { ch.Amount, ch.AmountRefunded = 300, 100 }, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			repo, pool, profileID := billingIntegrationRepository(t)
			ctx := context.Background()
			offerID := "refund_addon_" + profileID
			if _, err := pool.Exec(ctx, `
insert into billing.offers (id, kind, title, price_cents, stripe_price_id)
values ($1, 'addon_recurring', 'Test add-on', 300, $2)`, offerID, "price_"+offerID); err != nil {
				t.Fatal(err)
			}
			t.Cleanup(func() {
				_, _ = pool.Exec(context.Background(), `delete from billing.subscription_items where profile_id = $1::uuid`, profileID)
				_, _ = pool.Exec(context.Background(), `delete from billing.offers where id = $1`, offerID)
			})
			planSub, addonSub := "sub_plan_"+profileID, "sub_addon_"+profileID
			if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status, stripe_subscription_id)
values ($1::uuid, 'pro', 'active', $2)
on conflict (user_id) do update
set plan_id = 'pro', subscription_status = 'active', stripe_subscription_id = $2`, profileID, planSub); err != nil {
				t.Fatal(err)
			}
			engine := newOwnedEngine(database.NewDB(pool))
			end := time.Now().UTC().Add(20 * 24 * time.Hour)
			if err := engine.UpsertSubscriptionItem(ctx, entitlement.SubscriptionItem{
				ProfileID: profileID, OfferID: offerID, Quantity: 1, StripeSubscriptionID: addonSub,
				StripeSubscriptionItemID: "si_" + offerID, Status: "active", CurrentPeriodEnd: &end,
			}); err != nil {
				t.Fatal(err)
			}
			var cancels atomic.Int32
			installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				switch {
				case r.URL.Path == "/v1/checkout/sessions":
					checkoutSessionsListHandler("cs_"+offerID, addonSub).ServeHTTP(w, r)
				case r.URL.Path == "/v1/invoice_payments":
					emptyStripeListHandler("/v1/invoice_payments").ServeHTTP(w, r)
				case r.URL.Path == "/v1/subscriptions/"+addonSub && r.Method == http.MethodDelete:
					cancels.Add(1)
					w.Header().Set("Content-Type", "application/json")
					_, _ = w.Write(canceledSubscriptionJSON(addonSub, profileID))
				default:
					t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
					http.NotFound(w, r)
				}
			}))
			h := NewHandler(repo, nil, config.Config{StripeSecretKey: "sk_test"})
			WithEngine(engine)(h)
			ch := &stripe.Charge{
				ID: "ch_" + offerID, PaymentIntent: &stripe.PaymentIntent{ID: "pi_" + offerID},
				Metadata: map[string]string{"profile_id": profileID},
			}
			tc.charge(ch)
			if err := h.revokeCharge(scopedRequest(), ch, tc.reason); err != nil {
				t.Fatal(err)
			}
			wantCancels := int32(0)
			if tc.ends {
				wantCancels = 1
			}
			if got := cancels.Load(); got != wantCancels {
				t.Fatalf("Stripe cancels of the add-on subscription = %d, want %d", got, wantCancels)
			}
			if access := engine.HasOfferAccess(ctx, profileID, offerID); access == tc.ends {
				t.Fatalf("add-on access after %s = %v", tc.name, access)
			}
			state, err := repo.GetByProfileID(ctx, profileID)
			if err != nil || state == nil || state.PlanID != PlanPro || state.SubscriptionStatus != "active" {
				t.Fatalf("an add-on charge touched the plan: state=%+v err=%v", state, err)
			}
			// Redelivery finds the add-on already closed and calls Stripe no more.
			if err := h.revokeCharge(scopedRequest(), ch, tc.reason); err != nil {
				t.Fatal(err)
			}
			if got := cancels.Load(); got != wantCancels {
				t.Fatalf("a redelivered %s cancelled again: %d calls", tc.name, got)
			}
		})
	}
}

// Buying an add-on through its own Checkout opens a Stripe subscription, but it
// is not having tried the plan: it must not cost the customer an advertised
// trial. A plan subscription, or one this catalog cannot place, still does.
func TestAddonOnlySubscriptionKeepsPlanTrialPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	offerID := "trial_addon_" + profileID
	if _, err := pool.Exec(ctx, `
insert into billing.offers (id, kind, title, price_cents, stripe_price_id)
values ($1, 'addon_recurring', 'Test add-on', 300, $2)`, offerID, "price_"+offerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.offers where id = $1`, offerID)
	})
	subscriptionJSON := func(status, priceID string, metadata map[string]string) map[string]any {
		return map[string]any{
			"id": "sub_" + priceID + "_" + status, "object": "subscription", "status": status,
			"metadata": metadata,
			"items": map[string]any{"object": "list", "data": []any{map[string]any{
				"id": "si_" + priceID, "object": "subscription_item",
				"price": map[string]any{"id": priceID, "object": "price"},
			}}},
		}
	}
	var listed []any
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/subscriptions" || r.Method != http.MethodGet {
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		body, _ := json.Marshal(map[string]any{
			"object": "list", "url": "/v1/subscriptions", "has_more": false, "data": listed,
		})
		_, _ = w.Write(body)
	}))
	h := NewHandler(repo, nil, config.Config{StripeSecretKey: "sk_test"})
	WithEngine(newOwnedEngine(database.NewDB(pool)))(h)
	addonSub := subscriptionJSON("active", "price_"+offerID, map[string]string{"offer_id": offerID})
	for _, tc := range []struct {
		name string
		subs []any
		ever bool
	}{
		{"no subscriptions", nil, false},
		{"add-on only", []any{addonSub}, false},
		{"plan by metadata", []any{addonSub, subscriptionJSON("canceled", "price_retired_plan", map[string]string{"plan_id": "pro"})}, true},
		{"unknown price", []any{subscriptionJSON("canceled", "price_nobody_knows", nil)}, true},
	} {
		listed = tc.subs
		ever, err := h.customerEverSubscribed(scopedRequest(), "cus_trial")
		if err != nil || ever != tc.ever {
			t.Fatalf("%s: ever=%v err=%v, want %v", tc.name, ever, err, tc.ever)
		}
	}
}

// A trial covers every item on the trialing subscription, so attaching an
// add-on there would run it free. The attach answers "no subscription", which
// sends the purchase to its own Checkout, billed now.
func TestAddonAttachToTrialingPlanGoesToCheckoutPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	offerID, priceID := "trial_attach_"+profileID, "price_trial_attach_"+profileID
	if _, err := pool.Exec(ctx, `
insert into billing.offers (id, kind, title, price_cents, stripe_price_id)
values ($1, 'addon_recurring', 'Test add-on', 500, $2)`, offerID, priceID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.subscription_items where profile_id = $1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from billing.offers where id = $1`, offerID)
	})
	planSub := "sub_trial_plan_" + profileID
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status, stripe_subscription_id, current_period_end)
values ($1::uuid, 'pro', 'trialing', $2, now() + interval '7 days')
on conflict (user_id) do update
set plan_id = 'pro', subscription_status = 'trialing',
  stripe_subscription_id = $2, current_period_end = now() + interval '7 days'`, profileID, planSub); err != nil {
		t.Fatal(err)
	}
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet || r.URL.Path != "/v1/subscriptions/"+planSub {
			t.Errorf("unexpected Stripe request %s %s", r.Method, r.URL.Path)
			http.Error(w, "unexpected Stripe request", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"id": planSub, "object": "subscription", "status": "trialing",
			"items": map[string]any{"object": "list", "data": []any{map[string]any{
				"id": "si_plan", "object": "subscription_item", "price": map[string]any{"id": "price_pro"},
			}}},
		})
	}))
	engine := newOwnedEngine(database.NewDB(pool))
	h := NewHandler(repo, nil, checkoutEnabledConfig())
	WithEngine(engine)(h)
	req := httptest.NewRequest(http.MethodPost, "/api/billing/addons", nil)
	if _, err := h.addAddonToExistingSubscription(req, &identitykit.Profile{ID: profileID}, offerID, 1); !errors.Is(err, ErrNoActiveSubscription) {
		t.Fatalf("attach to a trialing plan err=%v, want ErrNoActiveSubscription", err)
	}
	if item, err := engine.GetSubscriptionItem(ctx, profileID, offerID); err != nil || item != nil {
		t.Fatalf("trialing attach stored add-on=%+v err=%v", item, err)
	}
}

// A Checkout add-on is its own subscription with its own period end. Its
// fulfilment must not claim the plan's billing-cycle meters under that end:
// the fresh cycle ref refilled a spent plan allowance mid-cycle.
func TestAddonCheckoutLeavesPlanCycleMetersAlonePostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	serviceID, meterKey := "addon-cycle-service-"+profileID, "addon_cycle_meter_"+profileID
	offerID, priceID := "cycle_addon_"+profileID, "price_cycle_addon_"+profileID
	if _, err := pool.Exec(ctx, `insert into billing.services (id, name) values ($1, 'Add-on cycle service')`, serviceID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.entitlements (key, service_id, kind, reset_period, display_name)
values ($1, $2, 'meter', 'billing_cycle', 'Add-on cycle meter')`, meterKey, serviceID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.grant_rules (source_kind, source_id, entitlement_key, amount)
values ('plan', 'pro', $1, 200)`, meterKey); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.offers (id, kind, title, price_cents, stripe_price_id)
values ($1, 'addon_recurring', 'Test add-on', 500, $2)`, offerID, priceID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from billing.purchases where profile_id = $1::uuid`, profileID)
		_, _ = pool.Exec(bg, `delete from billing.subscription_items where profile_id = $1::uuid`, profileID)
		_, _ = pool.Exec(bg, `delete from billing.offers where id = $1`, offerID)
		_, _ = pool.Exec(bg, `delete from billing.accounts where user_id = $1::uuid`, profileID)
		_, _ = pool.Exec(bg, `delete from identity.users where id = $1::uuid`, profileID)
		_, _ = pool.Exec(bg, `delete from billing.entitlements where key = $1`, meterKey)
		_, _ = pool.Exec(bg, `delete from billing.services where id = $1`, serviceID)
	})
	planEnd := time.Now().UTC().Add(20 * 24 * time.Hour).Truncate(time.Second)
	addonEnd := time.Now().UTC().Add(29 * 24 * time.Hour).Truncate(time.Second)
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status, stripe_subscription_id, current_period_end)
values ($1::uuid, 'pro', 'active', $2, $3)
on conflict (user_id) do update
set plan_id = 'pro', subscription_status = 'active',
  stripe_subscription_id = $2, current_period_end = $3`, profileID, "sub_plan_"+profileID, planEnd); err != nil {
		t.Fatal(err)
	}
	engine := newOwnedEngine(database.NewDB(pool))
	if err := grantBillingCycleMeter(ctx, engine, profileID, meterKey, 200, planEnd); err != nil {
		t.Fatal(err)
	}
	if res, err := engine.Spend(ctx, profileID, meterKey, 200, "test", "spend-all"); err != nil || !res.OK {
		t.Fatalf("spend: %+v err=%v", res, err)
	}
	addonSub := "sub_cycle_addon_" + profileID
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet || r.URL.Path != "/v1/subscriptions/"+addonSub {
			t.Errorf("unexpected Stripe request %s %s", r.Method, r.URL.Path)
			http.Error(w, "unexpected request", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"id": addonSub, "object": "subscription", "status": "active",
			"items": map[string]any{"object": "list", "data": []any{map[string]any{
				"id": "si_cycle_addon", "object": "subscription_item",
				"price":              map[string]any{"id": priceID},
				"metadata":           map[string]string{"offer_id": offerID},
				"current_period_end": addonEnd.Unix(),
			}}},
		})
	}))
	h := NewHandler(repo, nil, checkoutEnabledConfig())
	WithEngine(engine)(h)
	session := &stripe.CheckoutSession{
		ID:           "cs_cycle_addon_" + profileID,
		Metadata:     map[string]string{"offer_id": offerID},
		Subscription: &stripe.Subscription{ID: addonSub},
	}
	if err := h.fulfillAddonCheckoutSession(httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil), profileID, session); err != nil {
		t.Fatal(err)
	}
	if !engine.HasOfferAccess(ctx, profileID, offerID) {
		t.Fatal("the add-on was not fulfilled")
	}
	if bal, err := engine.Balance(ctx, profileID, meterKey, 0); err != nil || bal != 0 {
		t.Fatalf("plan cycle meter after add-on checkout: balance=%d err=%v, want the spent 0", bal, err)
	}
}

// Removing a Checkout add-on ends its own subscription with the paid period,
// keeping access until then; adding it back before then keeps it running. A
// row stored without its Stripe item id is found on its subscription, and one
// that names no subscription is refused rather than closed while Stripe bills.
func TestRemoveAddonEndsWithPaidPeriodAndResolvesLegacyRowsPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	ownID, legacyID, orphanID := "own_"+profileID, "legacy_"+profileID, "orphan_"+profileID
	for _, id := range []string{ownID, legacyID, orphanID} {
		if _, err := pool.Exec(ctx, `
insert into billing.offers (id, kind, title, price_cents, stripe_price_id)
values ($1, 'addon_recurring', 'Test add-on', 300, $2)`, id, "price_"+id); err != nil {
			t.Fatal(err)
		}
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.subscription_items where profile_id = $1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from billing.offers where id = any($1::text[])`, []string{ownID, legacyID, orphanID})
	})
	planSub, ownSub := "sub_plan_"+profileID, "sub_own_"+profileID
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status, stripe_subscription_id, current_period_end)
values ($1::uuid, 'pro', 'active', $2, now() + interval '20 days')
on conflict (user_id) do update
set plan_id = 'pro', subscription_status = 'active',
  stripe_subscription_id = $2, current_period_end = now() + interval '20 days'`, profileID, planSub); err != nil {
		t.Fatal(err)
	}
	engine := newOwnedEngine(database.NewDB(pool))
	end := time.Now().UTC().Add(25 * 24 * time.Hour).Truncate(time.Second)
	for _, item := range []entitlement.SubscriptionItem{
		{OfferID: ownID, StripeSubscriptionItemID: "si_own", StripeSubscriptionID: ownSub},
		{OfferID: legacyID, StripeSubscriptionID: planSub},
		{OfferID: orphanID},
	} {
		item.ProfileID, item.Quantity, item.Status, item.CurrentPeriodEnd = profileID, 1, "active", &end
		if err := engine.UpsertSubscriptionItem(ctx, item); err != nil {
			t.Fatal(err)
		}
	}
	itemJSON := func(id, priceID string) map[string]any {
		return map[string]any{
			"id": id, "object": "subscription_item", "price": map[string]any{"id": priceID},
			"current_period_end": end.Unix(),
		}
	}
	var mu sync.Mutex
	var calls []string
	cancelAtPeriodEnd := false
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if err := r.ParseForm(); err != nil {
			t.Error(err)
		}
		mu.Lock()
		defer mu.Unlock()
		if r.Method != http.MethodGet {
			calls = append(calls, r.Method+" "+r.URL.Path+" "+r.Form.Encode())
		}
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/v1/subscription_items/si_own":
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "si_own", "object": "subscription_item", "subscription": ownSub})
		case r.Method == http.MethodGet && r.URL.Path == "/v1/subscription_items/si_legacy":
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "si_legacy", "object": "subscription_item", "subscription": planSub})
		case r.Method == http.MethodGet && r.URL.Path == "/v1/subscriptions/"+ownSub:
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id": ownSub, "object": "subscription", "status": "active", "cancel_at_period_end": cancelAtPeriodEnd,
				"items": map[string]any{"object": "list", "data": []any{itemJSON("si_own", "price_"+ownID)}},
			})
		case r.Method == http.MethodGet && r.URL.Path == "/v1/subscriptions/"+planSub:
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id": planSub, "object": "subscription", "status": "active",
				"items": map[string]any{"object": "list", "data": []any{
					itemJSON("si_plan", "price_pro"), itemJSON("si_legacy", "price_"+legacyID),
				}},
			})
		case r.Method == http.MethodPost && r.URL.Path == "/v1/subscriptions/"+ownSub:
			cancelAtPeriodEnd = r.Form.Get("cancel_at_period_end") == "true"
			_ = json.NewEncoder(w).Encode(map[string]any{"id": ownSub, "object": "subscription", "status": "active", "cancel_at_period_end": cancelAtPeriodEnd})
		case r.Method == http.MethodPost && r.URL.Path == "/v1/subscription_items/si_own":
			_ = json.NewEncoder(w).Encode(itemJSON("si_own", "price_"+ownID))
		case r.Method == http.MethodDelete && r.URL.Path == "/v1/subscription_items/si_legacy":
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "si_legacy", "object": "subscription_item", "deleted": true})
		default:
			t.Errorf("unexpected Stripe request %s %s", r.Method, r.URL.Path)
			http.Error(w, "unexpected request", http.StatusBadRequest)
		}
	}))
	p := &identitykit.Profile{ID: profileID}
	h := NewHandler(repo, addonTestAuth{p: p}, checkoutEnabledConfig())
	WithEngine(engine)(h)
	mux := http.NewServeMux()
	h.Register(mux)
	remove := func(offerID string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, "/api/billing/addons/"+offerID, nil))
		return rec
	}
	status := func(offerID string) string {
		item, err := engine.GetSubscriptionItem(ctx, profileID, offerID)
		if err != nil || item == nil {
			t.Fatalf("add-on %s row=%+v err=%v", offerID, item, err)
		}
		return item.Status
	}
	takeCalls := func() []string {
		mu.Lock()
		defer mu.Unlock()
		out := calls
		calls = nil
		return out
	}

	rec := remove(ownID)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"cancel_at_period_end":true`) {
		t.Fatalf("remove Checkout add-on status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := takeCalls(); len(got) != 1 || got[0] != "POST /v1/subscriptions/"+ownSub+" cancel_at_period_end=true" {
		t.Fatalf("Stripe calls=%v, want only cancel at period end", got)
	}
	if status(ownID) != "active" || !engine.HasOfferAccess(ctx, profileID, ownID) {
		t.Fatal("the paid period's access ended with the removal")
	}
	req := httptest.NewRequest(http.MethodPost, "/api/billing/addons", nil)
	if _, err := h.addAddonToExistingSubscription(req, p, ownID, 1); err != nil {
		t.Fatal(err)
	}
	if got := takeCalls(); len(got) != 2 || got[0] != "POST /v1/subscriptions/"+ownSub+" cancel_at_period_end=false" {
		t.Fatalf("re-add Stripe calls=%v, want the scheduled cancel lifted first", got)
	}

	if rec := remove(legacyID); rec.Code != http.StatusOK {
		t.Fatalf("remove legacy add-on status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := takeCalls(); len(got) != 1 || got[0] != "DELETE /v1/subscription_items/si_legacy " {
		t.Fatalf("legacy Stripe calls=%v, want its item deleted", got)
	}
	if status(legacyID) != "canceled" {
		t.Fatal("legacy add-on row stayed open after Stripe stopped billing it")
	}

	if rec := remove(orphanID); rec.Code != http.StatusConflict {
		t.Fatalf("remove add-on with no Stripe reference status=%d body=%s, want 409", rec.Code, rec.Body.String())
	}
	if got := takeCalls(); len(got) != 0 {
		t.Fatalf("orphan Stripe calls=%v", got)
	}
	if status(orphanID) != "active" {
		t.Fatal("an add-on Stripe may still bill was closed locally")
	}
}
