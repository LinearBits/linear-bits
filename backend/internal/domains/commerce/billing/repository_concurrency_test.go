package billing

import (
	"context"
	"errors"
	"fmt"
	"os"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func TestSubscriptionEventCapacityWaitHonorsCancellation(t *testing.T) {
	slots := make(chan struct{}, 1)
	slots <- struct{}{}
	repo := &Repository{subscriptionEventSlots: slots}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	applied, err := repo.WithSubscriptionEvent(ctx, "not-reached", "", time.Now(), func(Store) error {
		t.Fatal("callback ran after capacity wait cancellation")
		return nil
	})
	if applied || !errors.Is(err, context.Canceled) {
		t.Fatalf("applied=%v err=%v", applied, err)
	}
	if len(slots) != 1 {
		t.Fatalf("canceled waiter changed slot ownership: len=%d", len(slots))
	}
}

func billingIntegrationRepository(t *testing.T) (*Repository, *pgxpool.Pool, string) {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var profileID string
	if err := pool.QueryRow(ctx, `
insert into identity.users (display_name)
values ('Billing concurrency test')
returning id::text`).Scan(&profileID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1::uuid, 'free', 'none')`, profileID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.accounts where user_id = $1::uuid`, profileID)
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1::uuid`, profileID)
	})
	return newOwnedRepository(database.NewDB(pool)), pool, profileID
}

func TestWebhookClaimLeaseRejectsStaleOwnerPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	eventID := "evt_claim_" + profileID
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.stripe_webhook_events where event_id = $1`, eventID)
	})

	claimed, err := repo.TryRecordWebhookEvent(ctx, eventID, "test.event", "owner-a")
	if err != nil || !claimed {
		t.Fatalf("first claim = (%v, %v)", claimed, err)
	}
	if _, err := pool.Exec(ctx, `
update billing.stripe_webhook_events
set processed_at = now() - interval '16 minutes'
where event_id = $1`, eventID); err != nil {
		t.Fatal(err)
	}
	claimed, err = repo.TryRecordWebhookEvent(ctx, eventID, "test.event", "owner-b")
	if err != nil || !claimed {
		t.Fatalf("lease reclaim = (%v, %v)", claimed, err)
	}
	if err := repo.MarkWebhookEventProcessed(ctx, eventID, "owner-a"); err == nil {
		t.Fatal("stale owner completed a reclaimed event")
	}
	if err := repo.ReleaseWebhookEvent(ctx, eventID, "owner-a"); err != nil {
		t.Fatal(err)
	}
	var status, token string
	if err := pool.QueryRow(ctx, `
select status, claim_token
from billing.stripe_webhook_events
where event_id = $1`, eventID).Scan(&status, &token); err != nil {
		t.Fatal(err)
	}
	if status != "processing" || token != "owner-b" {
		t.Fatalf("stale release changed current claim: status=%q token=%q", status, token)
	}
	if err := repo.MarkWebhookEventProcessed(ctx, eventID, "owner-b"); err != nil {
		t.Fatal(err)
	}
	if err := repo.ReleaseWebhookEvent(ctx, eventID, "owner-b"); err != nil {
		t.Fatal(err)
	}
	processed, err := repo.WebhookEventProcessed(ctx, eventID)
	if err != nil || !processed {
		t.Fatalf("completed claim was not durable: processed=%v err=%v", processed, err)
	}
}

func TestWebhookFailureStaysOnRecordAndIsReclaimablePostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	eventID := "evt_fail_" + profileID
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.stripe_webhook_events where event_id = $1`, eventID)
	})

	if claimed, err := repo.TryRecordWebhookEvent(ctx, eventID, "test.event", "owner-a"); err != nil || !claimed {
		t.Fatalf("claim = (%v, %v)", claimed, err)
	}
	if err := repo.FailWebhookEvent(ctx, eventID, "owner-stale", "HTTP 500: stale"); err != nil {
		t.Fatal(err)
	}
	if err := repo.FailWebhookEvent(ctx, eventID, "owner-a", "HTTP 502: stripe fetch failed"); err != nil {
		t.Fatal(err)
	}
	var status, reason string
	if err := pool.QueryRow(ctx, `
select status, coalesce(error, '') from billing.stripe_webhook_events where event_id = $1`,
		eventID).Scan(&status, &reason); err != nil {
		t.Fatal(err)
	}
	if status != "failed" || reason != "HTTP 502: stripe fetch failed" {
		t.Fatalf("failed apply left status=%q error=%q", status, reason)
	}
	if processed, err := repo.WebhookEventProcessed(ctx, eventID); err != nil || processed {
		t.Fatalf("a failed event must not read as processed: processed=%v err=%v", processed, err)
	}
	if claimed, err := repo.TryRecordWebhookEvent(ctx, eventID, "test.event", "owner-b"); err != nil || !claimed {
		t.Fatalf("Stripe's retry must reclaim a failed event: (%v, %v)", claimed, err)
	}
}

// An operator dismissed the failure they saw (migration 347); the event failing
// again is a new failure, so the dismissal is cleared and the backlog pages.
func TestWebhookFailingAgainClearsItsDismissalPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	eventID := "evt_refail_" + profileID
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.stripe_webhook_events where event_id = $1`, eventID)
	})
	if claimed, err := repo.TryRecordWebhookEvent(ctx, eventID, "test.event", "owner-a"); err != nil || !claimed {
		t.Fatalf("claim = (%v, %v)", claimed, err)
	}
	if err := repo.FailWebhookEvent(ctx, eventID, "owner-a", "HTTP 500: first"); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
update billing.stripe_webhook_events set dismissed_at = now(), dismissed_by = $2::uuid where event_id = $1`,
		eventID, profileID); err != nil {
		t.Fatal(err)
	}
	if claimed, err := repo.TryRecordWebhookEvent(ctx, eventID, "test.event", "owner-b"); err != nil || !claimed {
		t.Fatalf("reclaim = (%v, %v)", claimed, err)
	}
	if err := repo.FailWebhookEvent(ctx, eventID, "owner-b", "HTTP 500: again"); err != nil {
		t.Fatal(err)
	}
	var dismissedAt *time.Time
	var dismissedBy *string
	if err := pool.QueryRow(ctx, `
select dismissed_at, dismissed_by::text from billing.stripe_webhook_events where event_id = $1`,
		eventID).Scan(&dismissedAt, &dismissedBy); err != nil {
		t.Fatal(err)
	}
	if dismissedAt != nil || dismissedBy != nil {
		t.Fatalf("a new failure kept the old dismissal: at=%v by=%v", dismissedAt, dismissedBy)
	}
}

func TestSubscriptionEventTransactionRejectsOlderConcurrentSnapshotPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	newerAt := time.Now().UTC().Truncate(time.Microsecond)
	olderAt := newerAt.Add(-time.Minute)
	newerEntered := make(chan struct{})
	releaseNewer := make(chan struct{})
	type result struct {
		applied bool
		err     error
	}
	newerResult := make(chan result, 1)
	olderResult := make(chan result, 1)
	var olderCallbackCalls atomic.Int32

	go func() {
		applied, err := repo.WithSubscriptionEvent(ctx, profileID, "sub_new", newerAt, func(store Store) error {
			close(newerEntered)
			<-releaseNewer
			return store.UpdateSubscription(ctx, profileID, PlanPro, "active", "sub_new", nil)
		})
		newerResult <- result{applied: applied, err: err}
	}()
	<-newerEntered
	go func() {
		applied, err := repo.WithSubscriptionEvent(ctx, profileID, "sub_new", olderAt, func(store Store) error {
			olderCallbackCalls.Add(1)
			return store.UpdateSubscription(ctx, profileID, PlanPro, "past_due", "sub_old", nil)
		})
		olderResult <- result{applied: applied, err: err}
	}()

	select {
	case got := <-olderResult:
		t.Fatalf("older event bypassed the held profile lock: %+v", got)
	case <-time.After(100 * time.Millisecond):
	}
	close(releaseNewer)
	if got := <-newerResult; got.err != nil || !got.applied {
		t.Fatalf("newer result = %+v", got)
	}
	if got := <-olderResult; got.err != nil || got.applied {
		t.Fatalf("older result = %+v", got)
	}
	if olderCallbackCalls.Load() != 0 {
		t.Fatalf("older callback ran %d times", olderCallbackCalls.Load())
	}

	var status, subscriptionID string
	var marker time.Time
	if err := pool.QueryRow(ctx, `
select subscription_status, stripe_subscription_id, stripe_subscription_event_at
from billing.accounts
where user_id = $1::uuid`, profileID).Scan(&status, &subscriptionID, &marker); err != nil {
		t.Fatal(err)
	}
	if status != "active" || subscriptionID != "sub_new" || !marker.Equal(newerAt) {
		t.Fatalf("final snapshot status=%q subscription=%q marker=%s", status, subscriptionID, marker)
	}
	equalCalls := 0
	equalApplied, err := repo.WithSubscriptionEvent(ctx, profileID, "sub_new", newerAt, func(store Store) error {
		equalCalls++
		return store.UpdateSubscription(ctx, profileID, PlanPro, "active", "sub_new", nil)
	})
	if err != nil || !equalApplied || equalCalls != 1 {
		t.Fatalf("equal-second distinct event applied=%v calls=%d err=%v", equalApplied, equalCalls, err)
	}
}

func TestSubscriptionEventAllowsEntitlementChildWritesPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	serviceID := "serializer-fk-service-" + profileID
	meterKey := "serializer_fk_meter_" + profileID
	offerID := "serializer-fk-offer-" + profileID
	if _, err := pool.Exec(ctx, `
insert into billing.services (id, name) values ($1, 'Serializer FK service')`, serviceID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.entitlements (key, service_id, kind, reset_period, display_name)
values ($1, $2, 'meter', 'billing_cycle', 'Serializer FK meter')`, meterKey, serviceID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.offers (id, kind, title, active)
values ($1, 'addon_recurring', 'Serializer FK offer', false)`, offerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cleanupCancel()
		_, _ = pool.Exec(cleanupCtx, `delete from billing.accounts where user_id = $1::uuid`, profileID)
		_, _ = pool.Exec(cleanupCtx, `delete from identity.users where id = $1::uuid`, profileID)
		_, _ = pool.Exec(cleanupCtx, `delete from billing.offers where id = $1`, offerID)
		_, _ = pool.Exec(cleanupCtx, `delete from billing.entitlements where key = $1`, meterKey)
		_, _ = pool.Exec(cleanupCtx, `delete from billing.services where id = $1`, serviceID)
	})

	engine := newOwnedEngine(repo.db)
	var periodGranted bool
	applied, err := repo.WithSubscriptionEvent(ctx, profileID, "", time.Time{}, func(Store) error {
		if err := engine.UpsertSubscriptionItem(ctx, entitlement.SubscriptionItem{
			ProfileID: profileID,
			OfferID:   offerID,
			Quantity:  1,
			Status:    "active",
		}); err != nil {
			return fmt.Errorf("upsert subscription item outside serializer transaction: %w", err)
		}
		var err error
		periodGranted, err = engine.GrantPeriod(ctx, profileID, meterKey, 3, "cycle:test")
		if err != nil {
			return fmt.Errorf("grant period outside serializer transaction: %w", err)
		}
		return nil
	})
	if err != nil || !applied {
		t.Fatalf("serialized child writes applied=%v err=%v", applied, err)
	}
	if !periodGranted {
		t.Fatal("billing-cycle period grant was not recorded")
	}

	var itemCount, meterBalance int
	if err := pool.QueryRow(ctx, `
select count(*) from billing.subscription_items
where profile_id = $1::uuid and offer_id = $2`, profileID, offerID).Scan(&itemCount); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
select balance from billing.meter_balances
where profile_id = $1::uuid and meter_key = $2`, profileID, meterKey).Scan(&meterBalance); err != nil {
		t.Fatal(err)
	}
	if itemCount != 1 || meterBalance != 3 {
		t.Fatalf("subscription items=%d meter balance=%d", itemCount, meterBalance)
	}
}

// ClearSubscription was two writes: a failure between them left "Cancels on"
// behind, and billing_interval was never cleared at all.
func TestClearSubscriptionResetsCycleAndCancellationPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status, stripe_subscription_id, billing_interval, subscription_cancel_at_period_end, subscription_cancel_at)
values ($1::uuid, 'pro', 'active', 'sub_clear', 'year', true, now() + interval '3 days')
on conflict (user_id) do update
set plan_id = excluded.plan_id,
    subscription_status = excluded.subscription_status,
    stripe_subscription_id = excluded.stripe_subscription_id,
    billing_interval = excluded.billing_interval,
    subscription_cancel_at_period_end = excluded.subscription_cancel_at_period_end,
    subscription_cancel_at = excluded.subscription_cancel_at`, profileID); err != nil {
		t.Fatal(err)
	}
	if err := repo.ClearSubscription(ctx, profileID); err != nil {
		t.Fatal(err)
	}
	var plan string
	var interval *string
	var cancelAtPeriodEnd bool
	var cancelAt *time.Time
	if err := pool.QueryRow(ctx, `
select plan_id, billing_interval, subscription_cancel_at_period_end, subscription_cancel_at
from billing.accounts where user_id = $1::uuid`, profileID).Scan(&plan, &interval, &cancelAtPeriodEnd, &cancelAt); err != nil {
		t.Fatal(err)
	}
	if plan != "free" || interval != nil || cancelAtPeriodEnd || cancelAt != nil {
		t.Fatalf("after clear: plan=%s interval=%v cancel_at_period_end=%v cancel_at=%v", plan, interval, cancelAtPeriodEnd, cancelAt)
	}
}
